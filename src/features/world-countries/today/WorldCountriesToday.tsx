import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { AnswerMode } from '@/core/types'
import { useSettings } from '@/app/settings/SettingsContext'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import { continentIdFor, getSubregionDefinition, type ContinentId, type SubregionId } from '@/features/world-countries/data/subregions'
import { useCountryPopulation } from '@/features/world-countries/CountryPopulationContext'
import { isWorldCountriesCountryLayerEstablished, isWorldCountriesFlagLayerEstablished } from '@/features/world-countries/learning/learningReadiness'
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
import { deriveWorldCountriesJourneyPresentation, type WorldCountriesJourneyPresentation } from './journeyPresentation'
import type { WorldCountriesTodayLearningRecommendation } from './todayPlan'
import { deriveTodayFocus, deriveTodayHubActions, getJourneyActionLabel, type TodayHubActionDescriptor } from './todayHubModel'
import { useTodayScopeData } from './useTodayScopeData'
import { useTodayActivity, type JourneyLearningRun } from './useTodayActivity'
import { useTodayContinentCompletion } from './useTodayContinentCompletion'

export type WorldCountriesTodayNavigation =
  | {
      area: 'drill'
      scope:
        | { kind: 'world' }
        | { kind: 'subregion'; subregionId: SubregionId }
    }
  | { area: 'recite' }
  | { area: 'play' }

function isSameLearningRecommendation(
  current: WorldCountriesTodayLearningRecommendation,
  next: WorldCountriesTodayLearningRecommendation,
): boolean {
  return current.track === next.track
    && current.subregionId === next.subregionId
    && current.countryIds.length === next.countryIds.length
    && current.countryIds.every((countryId, index) => countryId === next.countryIds[index])
}

function createCompletionHandoff({
  currentRecommendation,
  nextRecommendation,
  regionLearned,
  onContinue,
  onStop,
  originatingScopeLabel,
}: {
  currentRecommendation: WorldCountriesTodayLearningRecommendation
  nextRecommendation: WorldCountriesTodayLearningRecommendation | null
  regionLearned: boolean
  onContinue: () => void
  onStop: () => void
  originatingScopeLabel: string
}): LearningCompletionHandoff | undefined {
  if (!nextRecommendation || isSameLearningRecommendation(currentRecommendation, nextRecommendation)) return undefined
  const nextLabel = getJourneyActionLabel(nextRecommendation)
  if (regionLearned && nextRecommendation.subregionId !== currentRecommendation.subregionId) {
    return {
      description: `Next region: ${nextRecommendation.subregionLabel}`,
      label: `Start ${nextRecommendation.subregionLabel}`,
      onContinue,
      stopLabel: `Back to ${originatingScopeLabel}`,
      onStop,
    }
  }
  const isCountryToCapital = currentRecommendation.track === 'learn-countries'
    && nextRecommendation.track === 'learn-capitals'
    && nextRecommendation.subregionId === currentRecommendation.subregionId
  return isCountryToCapital
    ? { description: 'Next: add the capitals to these countries.', label: 'Add the capitals', onContinue }
    : {
        description: `Next: ${(nextLabel ?? (nextRecommendation.track === 'learn-capitals' ? 'Add the capitals' : 'Learn the countries')).toLowerCase()} in ${nextRecommendation.subregionLabel}.`,
        label: nextLabel ?? (nextRecommendation.track === 'learn-capitals' ? 'Add the capitals' : 'Learn the countries'),
        onContinue,
      }
}

/** Map-centered Today orchestration for derived World Countries review. */
export function WorldCountriesToday({
  answerMode: _answerMode,
  onNavigate,
  continent = null,
  worldJourneyContinent = null,
  onSelectContinent,
  onWorld,
  onOpenProgress,
}: {
  answerMode: AnswerMode
  onNavigate: (navigation: WorldCountriesTodayNavigation) => void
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
    progress,
    scopeStatus,
    statusMap,
    continentLearningComplete,
    worldLearningComplete,
    scopeSummaries,
  } = useTodayScopeData({ activeCountries, continent, preferredJourneyContinent })

  const {
    activity,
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
  } = useTodayActivity({ continent, scopedCountries, loadEvidence })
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
  const learningRun = activity.kind === 'learning' && activity.run.kind !== 'flags' ? activity.run : null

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
    activeLearningRecommendation,
    hubJourneyRecommendation,
  } = deriveTodayFocus({ plan, scopedCountries, selectedSubregionId })
  const journey = useMemo<WorldCountriesJourneyPresentation | null>(() => {
    if (evidenceStatus !== 'ready' || !activeSubregionId) return null
    return deriveWorldCountriesJourneyPresentation({
      subregionId: activeSubregionId,
      entries: scopedCountries,
      learningState: learningStates.find(state => state.subregionId === activeSubregionId),
      recallProgress: recallProgress ?? new Map(),
    })
  }, [activeSubregionId, evidenceStatus, learningStates, recallProgress, scopedCountries])
  const selectedCompletedSubregionId = continent && validSelectedSubregionId && journey?.regionLearned
    ? validSelectedSubregionId
    : null

  const flagEntries = activeSubregionId
    ? geographicOrder.countries.filter(country => country.subregionId === activeSubregionId)
    : []
  const flagLearning = activeSubregionId && flagEntries.length > 0 ? {
    subregionId: activeSubregionId,
    established: isWorldCountriesFlagLayerEstablished(
      flagEntries,
      activeSubregionId,
      learningStates.find(state => state.subregionId === activeSubregionId),
      recallProgress ?? new Map(),
    ),
  } : undefined

  const startFlagLearning = () => {
    if (!flagLearning || evidenceStatus !== 'ready') return
    const { subregionId, established } = flagLearning
    launchLearning({
      kind: 'flags',
      subregionId,
      continent: flagEntries[0]!.continent,
      countryEntries: flagEntries,
      recordCompletion: !established,
    })
  }

  const launchLearningRecommendation = (
    recommendation: WorldCountriesTodayLearningRecommendation,
    options: { focusSubregion?: boolean; kind?: JourneyLearningRun['kind'] } = {},
  ) => {
    const countriesById = new Map(geographicOrder.countries.map(country => [country.id, country]))
    const countryEntries = recommendation.countryIds
      .map(countryId => countriesById.get(countryId))
      .filter((country): country is Country => Boolean(country))
    if (countryEntries.length !== recommendation.countryIds.length) return
    if (options.focusSubregion && continent) setSelectedSubregionId(recommendation.subregionId)
    launchLearning({ kind: options.kind ?? 'curriculum', recommendation, countryEntries })
  }

  const startReview = () => {
    if (!plan?.reviewOpportunity || evidenceStatus !== 'ready' || scopedCountries.length === 0) return
    launchReview(plan.reviewOpportunity)
  }

  const startJourney = () => {
    if (!hubJourneyRecommendation || evidenceStatus !== 'ready' || scopedCountries.length === 0) return
    const recommendationContinentId = continentIdFor(hubJourneyRecommendation.continent)
    const currentWorldJourneyContinentId = worldJourneyContinent ? continentIdFor(worldJourneyContinent) : null
    if (
      continent
      && worldJourneyContinent
      && recommendationContinentId
      && currentWorldJourneyContinentId
      && recommendationContinentId !== currentWorldJourneyContinentId
      && recommendationContinentId !== preferredJourneyContinent
    ) {
      setJourneySwitchPrompt({ recommendation: hubJourneyRecommendation, currentContinent: worldJourneyContinent })
      return
    }
    launchLearningRecommendation(hubJourneyRecommendation)
  }

  const buildRelearnRecommendation = (track: WorldCountriesTodayLearningRecommendation['track']): WorldCountriesTodayLearningRecommendation | null => {
    if (!selectedCompletedSubregionId) return null
    const countryEntries = geographicOrder.countries.filter(country => country.subregionId === selectedCompletedSubregionId)
    if (countryEntries.length === 0) return null
    return {
      track,
      subregionId: selectedCompletedSubregionId,
      continent: countryEntries[0]!.continent,
      subregionLabel: getSubregionDefinition(selectedCompletedSubregionId).label,
      countryIds: countryEntries.map(country => country.id),
    }
  }
  const launchRelearn = (track: WorldCountriesTodayLearningRecommendation['track']) => {
    const recommendation = buildRelearnRecommendation(track)
    if (!recommendation) return
    launchLearningRecommendation(recommendation, { kind: 'relearn' })
  }
  const onRelearnCountries = selectedCompletedSubregionId ? () => launchRelearn('learn-countries') : undefined
  const onRelearnCapitals = selectedCompletedSubregionId ? () => launchRelearn('learn-capitals') : undefined
  const completedLearningJourney = useMemo<WorldCountriesJourneyPresentation | null>(() => {
    if (!learningRun || evidenceStatus !== 'ready') return null
    return deriveWorldCountriesJourneyPresentation({
      subregionId: learningRun.recommendation.subregionId,
      entries: scopedCountries,
      learningState: learningStates.find(state => state.subregionId === learningRun.recommendation.subregionId),
      recallProgress: recallProgress ?? new Map(),
    })
  }, [evidenceStatus, learningRun, learningStates, recallProgress, scopedCountries])
  /**
   * Whether the completed run's Continent is fully learned. Continent celebration semantics derive
   * from learning completeness, never from the run's Subregion position in the Continent order.
   */
  const completedRunContinentFullyLearned = useMemo(() => {
    if (!learningRun) return false
    const continentCountries = activeCountries.filter(country => country.continent === learningRun.recommendation.continent)
    if (continentCountries.length === 0) return false
    return continentCountries.every(country => (
      learningReadinessByCountry.get(country.id) === 'COUNTRIES_AND_CAPITALS_LEARNED'
    ))
  }, [activeCountries, learningReadinessByCountry, learningRun])
  const finishLearning = () => {
    const nextRecommendation = plan?.curriculumRecommendation
    if (
      learningRun
      && selectedSubregionId === learningRun.recommendation.subregionId
      && learningRun.kind === 'curriculum'
      && completedLearningJourney?.regionLearned
      && nextRecommendation
      && nextRecommendation.subregionId !== learningRun.recommendation.subregionId
    ) {
      setSelectedSubregionId(null)
    }
    void returnFromLearning()
  }
  const completeLearning = () => {
    const completedRelearnContinent = learningRun?.kind === 'relearn'
      && continent
      && learningRun.recommendation.continent === continent
      && completedRunContinentFullyLearned
      ? learningRun.recommendation.continent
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
    && learningRun.recommendation.subregionId === validSelectedSubregionId
    ? selectedLearningRecommendation ?? plannerNextRecommendation
    : plannerNextRecommendation
  const completionHandoff = learningRun?.kind === 'curriculum' && evidenceStatus === 'ready' && continuationRecommendation
    ? createCompletionHandoff({
        currentRecommendation: learningRun.recommendation,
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
  const regionCompletion: LearningRegionCompletion | undefined = completedLearningJourney?.regionLearned
    ? { masteryStatus: completedLearningJourney.masteryStatus }
    : undefined
  const completionCelebration: LearningCompletionCelebration | undefined = useMemo(() => {
    if (!learningRun || !regionCompletion) return undefined
    return completedRunContinentFullyLearned ? 'continent' : 'subregion'
  }, [completedRunContinentFullyLearned, learningRun, regionCompletion])
  const completedRegionAction: LearningCompletedRegionAction | undefined = learningRun?.kind === 'curriculum' && regionCompletion
    ? {
        label: `Drill ${learningRun.recommendation.subregionLabel}`,
        onAction: () => onNavigate({ area: 'drill', scope: { kind: 'subregion', subregionId: learningRun.recommendation.subregionId } }),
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
      onBack={closeProgress}
    />
  }

  if (activity.kind === 'learning' && activity.run.kind === 'flags') {
    const { subregionId, continent: runContinent, countryEntries, recordCompletion } = activity.run
    return <FlagLearningFlow
      key={subregionId}
      continent={runContinent}
      subregion={subregionId}
      entries={countryEntries}
      activeCountries={activeCountries}
      newItemsPerSet={settings.worldCountriesNewItemsPerSet}
      schedulerSettings={{ sessionUnmasteredShare: settings.sessionUnmasteredShare }}
      fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching}
      onPhaseChange={() => undefined}
      onExit={returnFromLearning}
      onDone={returnFromLearning}
      doneLabel={`Back to ${continent ?? 'World'}`}
      recordCompletion={recordCompletion}
      recordFinalRecallEvidence
    />
  }

  if (learningRun) {
    const { recommendation, countryEntries } = learningRun
    const schedulerSettings = {
      sessionUnmasteredShare: settings.sessionUnmasteredShare,
    }
    const learningState = learningStates.find(state => state.subregionId === recommendation.subregionId)
    const countriesEstablished = isWorldCountriesCountryLayerEstablished(countryEntries, recommendation.subregionId, learningState, recallProgress ?? new Map())
    const LearningFlow = recommendation.track === 'learn-countries' ? CountryLearningFlow : CapitalLearningFlow
    return <LearningFlow
      key={`${recommendation.track}:${recommendation.subregionId}`}
      continent={recommendation.continent}
      subregion={recommendation.subregionId}
      entries={countryEntries}
      activeCountries={activeCountries}
      newItemsPerSet={settings.worldCountriesNewItemsPerSet}
      schedulerSettings={schedulerSettings}
      countriesEstablished={countriesEstablished}
      capitalsEstablished={Boolean(learningState?.capitalsLearnedAt)}
      recallProgress={recallProgress ?? new Map()}
      fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching}
      onPhaseChange={() => undefined}
      onExit={finishLearning}
      onDone={completeLearning}
      doneLabel={`Back to ${continent ?? 'World'}`}
      completionHandoff={learningRun.kind === 'curriculum' ? completionHandoff : undefined}
      regionCompletion={regionCompletion}
      completedRegionAction={learningRun.kind === 'curriculum' ? completedRegionAction : undefined}
      recordCompletion={learningRun.kind === 'curriculum'}
      recordFinalRecallEvidence={true}
      completionCelebration={completionCelebration}
    />
  }

  if (activity.kind === 'review') {
    return <TodayReviewSession
      candidates={activity.candidates}
      activeCountries={scopedCountries}
      fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching}
      mode={activity.mode}
      onDone={finishReview}
      onExit={exitReview}
    />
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
    flagLearning,
  })
  const bindHubAction = (action: TodayHubActionDescriptor): TodayHubAction => {
    switch (action.id) {
      case 'review':
      case 'strengthen':
        return { ...action, onAction: startReview }
      case 'flags':
        return { ...action, onAction: startFlagLearning }
      case 'journey':
        return { ...action, onAction: startJourney }
      case 'playground':
        return { ...action, onAction: () => onNavigate({ area: 'play' }) }
      case 'drill':
        return {
          ...action,
          onAction: () => {
            if (selectedCompletedSubregionId) {
              onNavigate({ area: 'drill', scope: { kind: 'subregion', subregionId: selectedCompletedSubregionId } })
            }
          },
        }
    }
  }
  const todayHubActions = actionDescriptors && {
    recommended: bindHubAction(actionDescriptors.recommended),
    otherActions: actionDescriptors.otherActions.map(bindHubAction),
  }
  return (
    <>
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
          activeLearningAvailable={Boolean(activeLearningRecommendation)}
          onRelearnCountries={onRelearnCountries}
          onRelearnCapitals={onRelearnCapitals}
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
            feedbackOverlay={worldLearningComplete ? <LearningMilestoneCelebration level="world" /> : undefined}
            dock={todayHubActions ? <TodayActionHub {...todayHubActions} disabled={refreshing} focusRequest={hubFocusRequest} /> : undefined}
            dockPlacement="attached"
            className="animate-fade-in"
          />
        </div>
      </section>
    </>
  )
}
