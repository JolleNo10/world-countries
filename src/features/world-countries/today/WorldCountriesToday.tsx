import { VoiceAnswerSession } from '../ui/VoiceAnswerSession'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AnswerMode } from '@/core/types'
import { useSettings } from '@/app/settings/SettingsContext'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import { continentIdFor, getSubregionDefinition, type ContinentId, type SubregionId } from '@/features/world-countries/data/subregions'
import { useCountryPopulation } from '@/features/world-countries/CountryPopulationContext'
import type { LearningPresentationTrack } from '@/features/world-countries/learning/stagedLearningPlan'
import { isWorldCountriesCountryLayerEstablished } from '@/features/world-countries/learning/learningReadiness'
import { CountryLearningFlow } from '@/features/world-countries/learning/flows/CountryLearningFlow'
import { FlagLearningFlow } from '@/features/world-countries/learning/flows/FlagLearningFlow'
import { CapitalLearningFlow } from '@/features/world-countries/learning/flows/CapitalLearningFlow'
import type { LearningCompletedRegionAction, LearningCompletionCelebration, LearningCompletionHandoff, LearningRegionCompletion } from '@/features/world-countries/learning/flows/LearningComplete'
import { LearningMilestoneCelebration } from '@/features/world-countries/learning/flows/LearningCelebration'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { MapSurface } from '@/features/world-countries/ui/MapSurface'
import { WorldCountriesMapHeader } from '@/features/world-countries/ui/WorldCountriesMapHeader'
import { TodayReviewSession } from './TodayReviewSession'
import { GuidedHomeRails } from './GuidedHomeRails'
import { TodayActionHub, type TodayHubAction } from './TodayActionHub'
import { WorldCountriesProgressView } from './WorldCountriesProgressView'
import { JourneyContinentSwitchDialog } from './JourneyContinentSwitchDialog'
import { ContinentCompletionDialog } from './ContinentCompletionDialog'
import { ReviewCompletionDialog } from './ReviewCompletionDialog'
import { clearPreferredJourneyContinent, getPreferredJourneyContinent, setPreferredJourneyContinent } from './journeyPreferenceStore'
import { deriveWorldCountriesJourneyPresentation, getJourneyTrackLaunchPurpose, type WorldCountriesJourneyPresentation } from './journeyPresentation'
import type { WorldCountriesTodayLearningRecommendation } from './todayPlan'
import { deriveTodayFocus, deriveTodayHubActions, getJourneyActionLabel, type TodayHubActionDescriptor } from './todayHubModel'
import { useTodayScopeData } from './useTodayScopeData'
import { useTodayActivity, type LearningRun } from './useTodayActivity'
import { useTodayContinentCompletion } from './useTodayContinentCompletion'
import type { WorldCountriesDrillInitialScope } from '@/features/world-countries/WorldCountriesDrillScope'

export type WorldCountriesTodayNavigation =
  | { area: 'drill'; scope: WorldCountriesDrillInitialScope }

function isCurrentLearningRecommendation(
  run: LearningRun,
  recommendation: WorldCountriesTodayLearningRecommendation,
): boolean {
  return run.track === recommendation.track
    && run.subregionId === recommendation.subregionId
    && run.countryEntries.length === recommendation.countryIds.length
    && run.countryEntries.every((entry, index) => entry.id === recommendation.countryIds[index])
}

function createCompletionHandoff({
  run,
  nextRecommendation,
  regionLearned,
  onContinue,
  onStop,
  originatingScopeLabel,
}: {
  run: LearningRun
  nextRecommendation: WorldCountriesTodayLearningRecommendation | null
  regionLearned: boolean
  onContinue: () => void
  onStop: () => void
  originatingScopeLabel: string
}): LearningCompletionHandoff | undefined {
  if (!nextRecommendation || isCurrentLearningRecommendation(run, nextRecommendation)) return undefined
  const nextLabel = getJourneyActionLabel(nextRecommendation)
  const actions = { onContinue, stopLabel: `Back to ${originatingScopeLabel}`, onStop }
  if (regionLearned && nextRecommendation.subregionId !== run.subregionId) {
    return { description: `Next region: ${nextRecommendation.subregionLabel}`, label: `Start ${nextRecommendation.subregionLabel}`, ...actions }
  }
  const isCountryToCapital = run.track === 'countries'
    && nextRecommendation.track === 'capitals'
    && nextRecommendation.subregionId === run.subregionId
  return {
    description: isCountryToCapital
      ? 'Next: add the capitals to these countries.'
      : `Next: ${nextLabel.toLowerCase()} in ${nextRecommendation.subregionLabel}.`,
    label: nextLabel,
    ...actions,
  }
}

/** Map-centered Today orchestration for derived World Countries review. */
export function WorldCountriesToday({
  answerMode: _answerMode,
  onNavigate,
  navigation,
  continent = null,
  worldJourneyContinent = null,
  onSelectContinent,
  onWorld,
  onOpenProgress,
}: {
  answerMode: AnswerMode
  onNavigate: (navigation: WorldCountriesTodayNavigation) => void
  navigation?: ReactNode
  continent?: Continent | null
  worldJourneyContinent?: Continent | null
  onSelectContinent?: (continent: Continent, worldJourneyContinent: Continent | null) => void
  onWorld?: () => void
  onOpenProgress?: () => void
}) {
  const { settings } = useSettings()
  const activeCountries = useCountryPopulation()
  const [selectedSubregionId, setSelectedSubregionId] = useState<SubregionId | null>(null)
  const [preferredJourneyContinent, setPreferredJourneyContinentState] = useState<ContinentId | null>(getPreferredJourneyContinent)
  const [journeySwitchPrompt, setJourneySwitchPrompt] = useState<{
    recommendation: WorldCountriesTodayLearningRecommendation
    currentContinent: Continent
  } | null>(null)
  const {
    scopedCountries,
    evidenceStatus,
    loadEvidence,
    learningStates,
    geographicOrder,
    plan,
    recallProgress,
    learningReadinessByCountry,
    countryProgressById,
    establishedCountryIds,
    progress,
    scopeStatus,
    statusMap,
    continentLearningComplete,
    worldLearningComplete,
    scopeSummaries,
  } = useTodayScopeData({ activeCountries, continent, preferredJourneyContinent })

  const {
    activity,
    showWorldCelebration,
    reviewCompletion,
    reviewCompletionDialogOpen,
    refreshing,
    hubFocusRequest,
    launchReview,
    launchLearning,
    openProgress,
    closeProgress,
    finishReview,
    exitReview,
    returnFromLearning,
    dismissReviewCompletion,
  } = useTodayActivity({ continent, scopedCountries, loadEvidence, evidenceStatus, worldLearningComplete })
  const {
    celebration: continentCompletionCelebration,
    requestContinentCompletionHandoff,
    dismissContinentCompletion,
  } = useTodayContinentCompletion({
    continent,
    activeCountries,
    learningStates,
    preferredJourneyContinent,
    evidenceStatus,
    continentLearningComplete,
  })
  const learningRun = activity.kind === 'learning' ? activity.run : null
  const coreLearningRun = learningRun?.track === 'flags' ? null : learningRun

  useEffect(() => {
    setSelectedSubregionId(current => current && scopedCountries.some(country => country.subregionId === current) ? current : null)
  }, [continent, scopedCountries])
  useEffect(() => {
    if (!plan || !preferredJourneyContinent) return
    if (continent && continentIdFor(continent) !== preferredJourneyContinent) return
    const hasRemainingJourney = [...plan.curriculumRecommendationsBySubregion.values()].some(recommendation => (
      recommendation && continentIdFor(recommendation.continent) === preferredJourneyContinent
    ))
    if (hasRemainingJourney) return
    clearPreferredJourneyContinent()
    setPreferredJourneyContinentState(null)
  }, [continent, plan, preferredJourneyContinent])

  const {
    validSelectedSubregionId,
    activeSubregionId,
    selectedLearningRecommendation,
    hubJourneyRecommendation,
  } = deriveTodayFocus({ plan, scopedCountries, selectedSubregionId })
  const journey = useMemo<WorldCountriesJourneyPresentation | null>(() => {
    if (evidenceStatus !== 'ready' || !activeSubregionId) return null
    return deriveWorldCountriesJourneyPresentation({
      subregionId: activeSubregionId,
      entries: scopedCountries,
      establishedCountryIds,
      learningState: learningStates.find(state => state.subregionId === activeSubregionId),
      recallProgress: recallProgress ?? new Map(),
      recommendedTrack: selectedLearningRecommendation?.track ?? null,
    })
  }, [activeSubregionId, establishedCountryIds, evidenceStatus, learningStates, recallProgress, scopedCountries, selectedLearningRecommendation])
  const selectedCompletedSubregionId = continent && validSelectedSubregionId && journey?.regionLearned
    ? validSelectedSubregionId
    : null

  const launchLearningRecommendation = (
    recommendation: WorldCountriesTodayLearningRecommendation,
    options: { focusSubregion?: boolean } = {},
  ) => {
    const countriesById = new Map(geographicOrder.countries.map(country => [country.id, country]))
    const countryEntries = recommendation.countryIds
      .map(countryId => countriesById.get(countryId))
      .filter((country): country is Country => Boolean(country))
    if (countryEntries.length !== recommendation.countryIds.length) return
    if (options.focusSubregion && continent) setSelectedSubregionId(recommendation.subregionId)
    launchLearning({
      track: recommendation.track,
      purpose: 'curriculum',
      subregionId: recommendation.subregionId,
      continent: recommendation.continent,
      countryEntries,
    })
  }

  const startReview = () => {
    if (!plan?.reviewOpportunity || evidenceStatus !== 'ready' || scopedCountries.length === 0) return
    launchReview(plan.reviewOpportunity)
  }

  const confirmOrLaunchJourney = (recommendation: WorldCountriesTodayLearningRecommendation) => {
    const recommendationContinentId = continentIdFor(recommendation.continent)
    const currentWorldJourneyContinentId = worldJourneyContinent ? continentIdFor(worldJourneyContinent) : null
    if (
      continent
      && worldJourneyContinent
      && recommendationContinentId
      && currentWorldJourneyContinentId
      && recommendationContinentId !== currentWorldJourneyContinentId
      && recommendationContinentId !== preferredJourneyContinent
    ) {
      setJourneySwitchPrompt({ recommendation, currentContinent: worldJourneyContinent })
      return
    }
    launchLearningRecommendation(recommendation)
  }

  const startJourney = () => {
    if (!hubJourneyRecommendation || evidenceStatus !== 'ready' || scopedCountries.length === 0) return
    confirmOrLaunchJourney(hubJourneyRecommendation)
  }

  const launchFocusedTrack = (track: LearningPresentationTrack) => {
    if (!journey || evidenceStatus !== 'ready' || refreshing) return
    const stage = journey.stages.find(stage => stage.id === track)
    const purpose = stage && getJourneyTrackLaunchPurpose(journey, stage)
    if (!purpose) return
    if (track !== 'flags' && purpose === 'curriculum' && selectedLearningRecommendation?.track === track) {
      confirmOrLaunchJourney(selectedLearningRecommendation)
      return
    }
    const countryEntries = geographicOrder.countries.filter(country => country.subregionId === journey.subregionId)
    if (!countryEntries[0]) return
    launchLearning({
      track,
      purpose,
      subregionId: journey.subregionId,
      continent: countryEntries[0].continent,
      countryEntries,
    })
  }

  const completedLearningJourney = useMemo<WorldCountriesJourneyPresentation | null>(() => {
    if (!learningRun || evidenceStatus !== 'ready') return null
    return deriveWorldCountriesJourneyPresentation({
      subregionId: learningRun.subregionId,
      entries: scopedCountries,
      establishedCountryIds,
      learningState: learningStates.find(state => state.subregionId === learningRun.subregionId),
      recallProgress: recallProgress ?? new Map(),
      recommendedTrack: null,
    })
  }, [establishedCountryIds, evidenceStatus, learningRun, learningStates, recallProgress, scopedCountries])
  /**
   * Whether the completed run's Continent is fully learned. Continent celebration semantics derive
   * from learning completeness, never from the run's Subregion position in the Continent order.
   */
  const completedRunContinentFullyLearned = useMemo(() => {
    if (!coreLearningRun) return false
    const continentCountries = activeCountries.filter(country => country.continent === coreLearningRun.continent)
    if (continentCountries.length === 0) return false
    return continentCountries.every(country => (
      learningReadinessByCountry.get(country.id) === 'COUNTRIES_AND_CAPITALS_LEARNED'
    ))
  }, [activeCountries, learningReadinessByCountry, coreLearningRun])
  const finishLearning = () => {
    const nextRecommendation = plan?.curriculumRecommendation
    if (
      coreLearningRun
      && selectedSubregionId === coreLearningRun.subregionId
      && coreLearningRun.purpose === 'curriculum'
      && completedLearningJourney?.regionLearned
      && nextRecommendation
      && nextRecommendation.subregionId !== coreLearningRun.subregionId
    ) {
      setSelectedSubregionId(null)
    }
    void returnFromLearning()
  }
  const completeLearning = () => {
    const completedRelearnContinent = coreLearningRun?.purpose === 'relearn'
      && continent
      && coreLearningRun.continent === continent
      && completedRunContinentFullyLearned
      ? coreLearningRun.continent
      : null
    finishLearning()
    if (completedRelearnContinent) requestContinentCompletionHandoff(completedRelearnContinent)
  }

  const railScopeSummaries = useMemo(() => scopeSummaries.map(summary => {
    if (summary.kind === 'continent') {
      const selected = Boolean(activeSubregionId && summary.subregionIds.has(activeSubregionId))
      return {
        ...summary,
        onSelect: onSelectContinent ? () => onSelectContinent(summary.id, plan?.curriculumRecommendation?.continent ?? null) : undefined,
        selected,
        status: selected && activeSubregionId
          ? `Focus · ${getSubregionDefinition(activeSubregionId).label}`
          : undefined,
      }
    }
    const selected = summary.id === activeSubregionId
    return {
      ...summary,
      onSelect: () => setSelectedSubregionId(summary.id),
      selected,
      status: selected ? 'Selected focus' : undefined,
    }
  }), [activeSubregionId, onSelectContinent, plan, scopeSummaries])
  const scopeLabel = continent ?? 'World'
  const navigateWorld = onWorld ?? (() => undefined)
  const reviewCompletionContinuation = reviewCompletion?.mode === 'review'
    && plan?.reviewOpportunity?.kind === 'review'
    ? plan.reviewOpportunity
    : reviewCompletion?.mode === 'consolidation'
      && plan?.reviewOpportunity?.kind === 'consolidate'
      ? plan.reviewOpportunity
      : null
  const planRef = useRef(plan)
  useLayoutEffect(() => { planRef.current = plan }, [plan])
  const continueReviewCompletion = () => {
    const continuation = reviewCompletionContinuation
    const currentPlan = planRef.current
    const currentOpportunity = currentPlan?.reviewOpportunity
    const sameCandidates = continuation && currentOpportunity
      && continuation.kind === currentOpportunity.kind
      && continuation.candidates.length === currentOpportunity.candidates.length
      && continuation.candidates.every((candidate, index) => {
        const current = currentOpportunity.candidates[index]
        return current?.target?.countryId === candidate.target?.countryId
          && current?.target?.skill === candidate.target?.skill
      })
    if (!currentOpportunity || !sameCandidates) {
      dismissReviewCompletion()
      return
    }
    launchReview(currentOpportunity)
  }
  const plannerNextRecommendation = plan?.curriculumRecommendation ?? null
  const continuationRecommendation = learningRun
    && validSelectedSubregionId
    && learningRun.subregionId === validSelectedSubregionId
    ? selectedLearningRecommendation ?? plannerNextRecommendation
    : plannerNextRecommendation
  const completionHandoff = learningRun?.purpose === 'curriculum' && evidenceStatus === 'ready' && continuationRecommendation
    ? createCompletionHandoff({
        run: learningRun,
        nextRecommendation: continuationRecommendation,
        regionLearned: Boolean(completedLearningJourney?.regionLearned),
        onContinue: () => launchLearningRecommendation(continuationRecommendation, {
          focusSubregion: Boolean(
            continent
            && validSelectedSubregionId
            && continuationRecommendation.subregionId !== validSelectedSubregionId,
          ),
        }),
        onStop: finishLearning,
        originatingScopeLabel: continent ?? 'World',
      })
    : undefined
  const regionCompletion: LearningRegionCompletion | undefined = coreLearningRun && completedLearningJourney?.regionLearned
    ? { masteryStatus: completedLearningJourney.coreRecallComplete ? 'mastered' : 'building' }
    : undefined
  const completionCelebration: LearningCompletionCelebration | undefined = regionCompletion
    ? completedRunContinentFullyLearned ? 'continent' : 'subregion'
    : undefined
  const completedRegionAction: LearningCompletedRegionAction | undefined = coreLearningRun?.purpose === 'curriculum' && regionCompletion
    ? {
        label: `Drill ${getSubregionDefinition(coreLearningRun.subregionId).label}`,
        onAction: () => onNavigate({ area: 'drill', scope: { kind: 'subregion', subregionId: coreLearningRun.subregionId } }),
      }
    : undefined
  const dismissJourneySwitchPrompt = () => setJourneySwitchPrompt(null)
  const launchPromptedJourney = () => {
    const pending = journeySwitchPrompt
    if (!pending) return
    setJourneySwitchPrompt(null)
    launchLearningRecommendation(pending.recommendation)
  }
  const makePromptedJourneyCurrent = () => {
    const pending = journeySwitchPrompt
    if (!pending) return
    const nextContinentId = continentIdFor(pending.recommendation.continent)
    if (!nextContinentId) return
    setPreferredJourneyContinent(nextContinentId)
    setPreferredJourneyContinentState(nextContinentId)
    setJourneySwitchPrompt(null)
    launchLearningRecommendation(pending.recommendation)
  }

  if (activity.kind === 'progress') {
    return <WorldCountriesProgressView
      scopeLabel={scopeLabel}
      scopeContinent={continent ?? undefined}
      scopeCountries={scopedCountries}
      progress={progress}
      countryProgressById={countryProgressById}
      readinessByCountry={learningReadinessByCountry}
      recallProgress={recallProgress}
      learningStates={learningStates}
      establishedCountryIds={establishedCountryIds}
      recommendationsBySubregion={plan?.curriculumRecommendationsBySubregion}
      onBack={closeProgress}
    />
  }

  if (activity.kind === 'learning') {
    const { track, subregionId, continent: runContinent, countryEntries, purpose } = activity.run
    const flowProps = {
      continent: runContinent,
      subregion: subregionId,
      entries: countryEntries,
      activeCountries,
      newItemsPerSet: settings.worldCountriesNewItemsPerSet,
      schedulerSettings: { sessionUnmasteredShare: settings.sessionUnmasteredShare },
      fuzzyMatching: settings.worldCountriesFuzzyAnswerMatching,
      onPhaseChange: () => undefined,
      onExit: finishLearning,
      onDone: completeLearning,
      doneLabel: `Back to ${continent ?? 'World'}`,
      recordCompletion: purpose === 'curriculum',
      recordFinalRecallEvidence: true,
    }
    if (track === 'flags') return <VoiceAnswerSession scope={countryEntries} key={activity.launchId}><FlagLearningFlow key={activity.launchId} {...flowProps} completionHandoff={completionHandoff} /></VoiceAnswerSession>

    const learningState = learningStates.find(state => state.subregionId === subregionId)
    const countriesEstablished = isWorldCountriesCountryLayerEstablished(countryEntries, subregionId, learningState, recallProgress ?? new Map())
    const LearningFlow = track === 'countries' ? CountryLearningFlow : CapitalLearningFlow
    return <VoiceAnswerSession scope={countryEntries} key={activity.launchId}><LearningFlow
      key={activity.launchId}
      {...flowProps}
      countriesEstablished={countriesEstablished}
      capitalsEstablished={Boolean(learningState?.capitalsLearnedAt)}
      recallProgress={recallProgress ?? new Map()}
      completionHandoff={completionHandoff}
      regionCompletion={regionCompletion}
      completedRegionAction={completedRegionAction}
      completionCelebration={completionCelebration}
    /></VoiceAnswerSession>
  }

  if (activity.kind === 'review') {
    return <VoiceAnswerSession scope={scopedCountries}><TodayReviewSession
      candidates={activity.candidates}
      activeCountries={scopedCountries}
      fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching}
      mode={activity.mode}
      onDone={finishReview}
      onExit={exitReview}
    /></VoiceAnswerSession>
  }

  const reviewAvailableCount = plan?.reviewOpportunity?.kind === 'review'
    ? plan.dueCount
    : plan?.reviewOpportunity?.kind === 'consolidate'
      ? plan.consolidationCandidates.length
      : 0
  const activeSubregionLabel = activeSubregionId ? getSubregionDefinition(activeSubregionId).label : null
  const actionDescriptors = deriveTodayHubActions({
    evidenceStatus,
    activeCountryCount: scopedCountries.length,
    plan,
    hubJourneyRecommendation,
    selectedCompletedSubregionId,
  })
  const bindHubAction = (action: TodayHubActionDescriptor): TodayHubAction => {
    switch (action.id) {
      case 'review':
      case 'strengthen':
        return { ...action, onAction: startReview }
      case 'journey':
        return { ...action, onAction: startJourney }
      case 'drill':
        return {
          ...action,
          onAction: () => onNavigate({
            area: 'drill',
            scope: continent && validSelectedSubregionId
              ? { kind: 'subregion', subregionId: validSelectedSubregionId }
              : continent
                ? { kind: 'continent', continent }
                : { kind: 'world' },
          }),
        }
    }
  }
  const todayHubActions = actionDescriptors && {
    recommended: bindHubAction(actionDescriptors.recommended),
    otherActions: actionDescriptors.otherActions.map(bindHubAction),
  }
  return (
    <>
      {navigation}
      {journeySwitchPrompt && (
        <JourneyContinentSwitchDialog
          currentContinent={journeySwitchPrompt.currentContinent}
          nextContinent={journeySwitchPrompt.recommendation.continent}
          subregionLabel={journeySwitchPrompt.recommendation.subregionLabel}
          onDismiss={dismissJourneySwitchPrompt}
          onLearnOnly={launchPromptedJourney}
          onMakeCurrent={makePromptedJourneyCurrent}
        />
      )}
      {continentCompletionCelebration && (
        <ContinentCompletionDialog
          continent={continentCompletionCelebration.continent}
          nextContinent={continentCompletionCelebration.nextContinent}
          onContinue={continentCompletionCelebration.nextContinent ? () => {
            const nextContinent = continentCompletionCelebration.nextContinent
            dismissContinentCompletion()
            if (nextContinent) onSelectContinent?.(nextContinent, nextContinent)
          } : undefined}
          onWorld={() => {
            dismissContinentCompletion()
            navigateWorld()
          }}
          onDismiss={dismissContinentCompletion}
          onStrengthen={plan?.reviewOpportunity ? () => {
            dismissContinentCompletion()
            startReview()
          } : undefined}
        />
      )}
      {reviewCompletion && reviewCompletionDialogOpen && (evidenceStatus === 'ready' || evidenceStatus === 'error') && !refreshing && (
        <ReviewCompletionDialog
          completion={reviewCompletion}
          scopeLabel={scopeLabel}
          continueCount={reviewCompletionContinuation?.candidates.length}
          onContinue={reviewCompletionContinuation ? continueReviewCompletion : undefined}
          onBack={dismissReviewCompletion}
        />
      )}
      <section className="space-y-4 animate-fade-in" aria-labelledby="world-countries-today-heading">
        <GuidedHomeRails
          level={continent ? 'continent' : 'world'}
          continent={continent ?? undefined}
          activeCountryCount={scopedCountries.length}
          evidenceStatus={evidenceStatus}
          reviewOpportunity={plan?.reviewOpportunity ?? null}
          reviewAvailableCount={reviewAvailableCount}
          reviewCompletion={reviewCompletion}
          refreshing={refreshing}
          scopeSummaries={railScopeSummaries}
          scopeProgress={progress}
          scopeStatus={scopeStatus}
          journey={journey}
          onLaunchLearning={launchFocusedTrack}
          onWorld={navigateWorld}
          onOpenProgress={() => {
            if (evidenceStatus !== 'ready' || !progress) return
            openProgress()
            onOpenProgress?.()
          }}
        />

        <div className="space-y-4">
          <MapSurface
            context={(
              <WorldCountriesMapHeader
                headingId="world-countries-today-heading"
                title={continent ?? 'Your world'}
                qualifier={activeSubregionLabel ? <span data-active-subregion>Focus: {activeSubregionLabel}</span> : undefined}
                learningComplete={worldLearningComplete}
              />
            )}
            map={(
              <GeographyOverviewMap
                level={continent ? 'continent' : 'world'}
                continent={continent ?? undefined}
                countryPopulation={scopedCountries}
                countryColorsById={statusMap.countryColorsById}
                countryPatternsById={statusMap.countryPatternsById}
                countryInnerGlowsById={statusMap.countryInnerGlowsById}
                selectedSubregionIds={activeSubregionId ? [activeSubregionId] : undefined}
                selectionPresentation="outline-only"
                countryAccessibleDescriptionsById={statusMap.countryDescriptionsById}
                interactive
                onCountryClick={country => continent
                  ? setSelectedSubregionId(country.subregionId)
                  : onSelectContinent?.(country.continent, hubJourneyRecommendation?.continent ?? null)}
                ariaLabel={continent ? `${continent} learning map` : 'World Countries learning map'}
              />
            )}
            feedbackOverlay={showWorldCelebration ? <LearningMilestoneCelebration level="world" /> : undefined}
            dock={todayHubActions ? <TodayActionHub {...todayHubActions} disabled={refreshing} focusRequest={hubFocusRequest} /> : undefined}
            dockPlacement="attached"
            className="animate-fade-in"
          />
        </div>
      </section>
    </>
  )
}
