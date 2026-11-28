import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnswerMode } from '@/core/types'
import { useSettings } from '@/app/settings/SettingsContext'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import { continentIdFor, getSubregionDefinition, type ContinentId, type SubregionId } from '@/features/world-countries/data/subregions'
import { useCountryPopulation } from '@/features/world-countries/CountryPopulationContext'
import { getWorldCountriesInEffectiveOrder } from '@/features/world-countries/geography/effectiveOrder'
import type { getAllSubregionLearningStates } from '@/features/world-countries/learning/subregionLearningStore'
import { deriveRecallSnapshot } from '@/features/world-countries/learning/recallProgress'
import { isWorldCountriesCountryLayerEstablished } from '@/features/world-countries/learning/learningReadiness'
import { loadRecallHistory } from '@/features/world-countries/learning/recallHistory'
import { CORE_RECALL_SKILLS } from '@/features/world-countries/learning/recallTargets'
import { CountryLearningFlow } from '@/features/world-countries/learning/flows/CountryLearningFlow'
import { CapitalLearningFlow } from '@/features/world-countries/learning/flows/CapitalLearningFlow'
import type { LearningCompletedRegionAction, LearningCompletionCelebration, LearningCompletionHandoff, LearningRegionCompletion } from '@/features/world-countries/learning/flows/LearningComplete'
import { LearningMilestoneCelebration } from '@/features/world-countries/learning/flows/LearningCelebration'
import type { LearningSetMaximum } from '@/features/world-countries/learning/stagedLearningPlan'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { MapSurface } from '@/features/world-countries/ui/MapSurface'
import { WorldCountriesMapHeader } from '@/features/world-countries/ui/WorldCountriesMapHeader'
import { TodayReviewSession, type WorldCountriesTodayReviewCheckpoint, type WorldCountriesTodayReviewCompletion } from './TodayReviewSession'
import type { WorldCountriesGuidedRecallMode } from './TodayRails'
import { GuidedHomeRails } from './GuidedHomeRails'
import { TodayActionHub, type TodayHubAction } from './TodayActionHub'
import { WorldCountriesProgressView } from './WorldCountriesProgressView'
import { JourneyContinentSwitchDialog } from './JourneyContinentSwitchDialog'
import { ContinentCompletionDialog } from './ContinentCompletionDialog'
import { ReviewCompletionDialog } from './ReviewCompletionDialog'
import { clearPreferredJourneyContinent, getPreferredJourneyContinent, setPreferredJourneyContinent } from './journeyPreferenceStore'
import { deriveWorldCountriesJourneyPresentation, type WorldCountriesJourneyPresentation } from './journeyPresentation'
import { buildWorldCountriesTodayPlan, type WorldCountriesTodayLearningRecommendation, type WorldCountriesTodayPlan, type WorldCountriesTodayReviewOpportunity } from './todayPlan'
import { deriveTodayFocus, deriveTodayHubActions, getJourneyActionLabel, type TodayHubActionDescriptor } from './todayHubModel'
import { useTodayScopeData } from './useTodayScopeData'

export type WorldCountriesTodayNavigation =
  | {
      area: 'drill'
      scope:
        | { kind: 'world' }
        | { kind: 'subregion'; subregionId: SubregionId }
    }
  | { area: 'recite' }
  | { area: 'play' }
interface LearningRun {
  kind: 'curriculum' | 'relearn'
  recommendation: WorldCountriesTodayLearningRecommendation
  countryEntries: readonly Country[]
}

interface ContinentCompletionCelebration {
  continent: Continent
  /** Absent once the World Journey has no remaining Continent to hand off to. */
  nextContinent?: Continent
}

interface ContinentCompletionLookup {
  continent: Continent
  activeCountries: readonly Country[]
  learningStates: ReturnType<typeof getAllSubregionLearningStates>
  preferredJourneyContinent: ContinentId | null
}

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
  const [reviewCandidates, setReviewCandidates] = useState<WorldCountriesTodayPlan['reviewQueue'] | null>(null)
  const [reviewMode, setReviewMode] = useState<WorldCountriesGuidedRecallMode>('review')
  const [reviewing, setReviewing] = useState(false)
  const [hubFocusRequest, setHubFocusRequest] = useState(0)
  const [reviewCompletion, setReviewCompletion] = useState<WorldCountriesTodayReviewCompletion | null>(null)
  const [reviewCompletionDialogOpen, setReviewCompletionDialogOpen] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [learningRun, setLearningRun] = useState<LearningRun | null>(null)
  const [selectedSubregionId, setSelectedSubregionId] = useState<SubregionId | null>(null)
  const [showProgress, setShowProgress] = useState(false)
  const [preferredJourneyContinent, setPreferredJourneyContinentState] = useState<ContinentId | null>(getPreferredJourneyContinent)
  const [journeySwitchPrompt, setJourneySwitchPrompt] = useState<{
    recommendation: WorldCountriesTodayLearningRecommendation
    currentContinent: Continent
  } | null>(null)
  const completionObservedRef = useRef<boolean | null>(null)
  const [continentCompletionCelebration, setContinentCompletionCelebration] = useState<ContinentCompletionCelebration | null>(null)
  const [continentCompletionLookup, setContinentCompletionLookup] = useState<ContinentCompletionLookup | null>(null)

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

  useEffect(() => {
    setSelectedSubregionId(current => current && scopedCountries.some(country => country.subregionId === current) ? current : null)
    setReviewCompletion(null)
    setReviewCompletionDialogOpen(false)
  }, [continent, scopedCountries])
  useEffect(() => {
    completionObservedRef.current = null
    setContinentCompletionCelebration(null)
    setContinentCompletionLookup(null)
  }, [continent])

  const requestContinentCompletionHandoff = useCallback((completedContinent: Continent) => {
    setContinentCompletionLookup({
      continent: completedContinent,
      activeCountries,
      learningStates,
      preferredJourneyContinent,
    })
  }, [activeCountries, learningStates, preferredJourneyContinent])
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
  useEffect(() => {
    if (!continent || evidenceStatus !== 'ready') return
    if (completionObservedRef.current === null) {
      completionObservedRef.current = continentLearningComplete
      return
    }
    const wasComplete = completionObservedRef.current
    completionObservedRef.current = continentLearningComplete
    if (wasComplete || !continentLearningComplete) return
    requestContinentCompletionHandoff(continent)
  }, [continent, continentLearningComplete, evidenceStatus, requestContinentCompletionHandoff])
  useEffect(() => {
    if (!continentCompletionLookup || continentCompletionLookup.continent !== continent) return
    let cancelled = false
    const resolveNextContinent = async () => {
      try {
        const worldRecallConfig = {
          countryIds: continentCompletionLookup.activeCountries.map(country => country.id),
          skills: CORE_RECALL_SKILLS,
        }
        const history = await loadRecallHistory(worldRecallConfig)
        if (cancelled || continentCompletionLookup.continent !== continent) return
        const worldOrder = getWorldCountriesInEffectiveOrder(continentCompletionLookup.activeCountries)
        const worldPlan = buildWorldCountriesTodayPlan({
          activeCountries: continentCompletionLookup.activeCountries,
          recallSnapshot: deriveRecallSnapshot(worldRecallConfig, history),
          learningStates: continentCompletionLookup.learningStates,
          effectiveCountries: worldOrder.countries,
          effectiveSubregionIds: worldOrder.subregionIds,
          preferredJourneyContinent: continentCompletionLookup.preferredJourneyContinent,
        })
        const nextRecommendation = worldPlan.curriculumRecommendation
        if (cancelled || continentCompletionLookup.continent !== continent) return
        // Remaining Journey work inside this Continent means it is not complete after all.
        if (nextRecommendation && nextRecommendation.continent === continentCompletionLookup.continent) return
        setContinentCompletionCelebration({
          continent: continentCompletionLookup.continent,
          ...(nextRecommendation ? { nextContinent: nextRecommendation.continent } : {}),
        })
      } catch {
        // This optional handoff must not block the completed Continent hub.
      }
    }
    void resolveNextContinent()
    return () => { cancelled = true }
  }, [continent, continentCompletionLookup])
  const refreshAfterActivity = async () => {
    setRefreshing(true)
    await loadEvidence()
    setRefreshing(false)
  }

  const refreshAfterReview = async () => {
    await refreshAfterActivity()
    setHubFocusRequest(request => request + 1)
  }

  const launchReviewOpportunity = (opportunity: Exclude<WorldCountriesTodayReviewOpportunity, null>) => {
    setLearningRun(null)
    setReviewCompletion(null)
    setReviewCompletionDialogOpen(false)
    setReviewCandidates(opportunity.candidates)
    setReviewMode(opportunity.kind === 'consolidate' ? 'consolidation' : 'review')
    setReviewing(true)
  }

  const launchLearningRecommendation = (
    recommendation: WorldCountriesTodayLearningRecommendation,
    options: { focusSubregion?: boolean; kind?: LearningRun['kind'] } = {},
  ) => {
    const countriesById = new Map(geographicOrder.countries.map(country => [country.id, country]))
    const countryEntries = recommendation.countryIds
      .map(countryId => countriesById.get(countryId))
      .filter((country): country is Country => Boolean(country))
    if (countryEntries.length !== recommendation.countryIds.length) return
    setReviewing(false)
    setReviewCandidates(null)
    setReviewCompletion(null)
    setReviewCompletionDialogOpen(false)
    if (options.focusSubregion && continent) setSelectedSubregionId(recommendation.subregionId)
    setLearningRun({ kind: options.kind ?? 'curriculum', recommendation, countryEntries })
  }

  const startReview = () => {
    if (!plan?.reviewOpportunity || evidenceStatus !== 'ready' || scopedCountries.length === 0) return
    launchReviewOpportunity(plan.reviewOpportunity)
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

  const finishReview = async (checkpoint: WorldCountriesTodayReviewCheckpoint) => {
    const completionMode = reviewMode
    setReviewing(false)
    setReviewCandidates(null)
    setReviewMode('review')
    setReviewCompletionDialogOpen(false)
    await refreshAfterActivity()
    setReviewCompletion({ checkpoint, mode: completionMode })
    setReviewCompletionDialogOpen(true)
  }

  const exitReview = async () => {
    setReviewing(false)
    setReviewCandidates(null)
    setReviewMode('review')
    setReviewCompletion(null)
    setReviewCompletionDialogOpen(false)
    await refreshAfterReview()
  }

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
    setLearningRun(null)
    setReviewCompletion(null)
    void refreshAfterActivity()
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
  planRef.current = plan
  const backFromReviewCompletion = () => {
    setReviewCompletionDialogOpen(false)
    setHubFocusRequest(request => request + 1)
  }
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
    if (!continuation || !sameCandidates) {
      backFromReviewCompletion()
      return
    }
    setReviewCompletionDialogOpen(false)
    launchReviewOpportunity(continuation)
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
  const dismissContinentCompletion = useCallback(() => {
    setContinentCompletionCelebration(null)
    setContinentCompletionLookup(null)
  }, [])

  if (showProgress) {
    return <WorldCountriesProgressView
      scopeLabel={scopeLabel}
      scopeContinent={continent ?? undefined}
      scopeCountries={scopedCountries}
      progress={progress}
      countryProgressById={countryProgressById}
      readinessByCountry={learningReadinessByCountry}
      recallProgress={recallProgress}
      learningStates={learningStates}
      onBack={() => setShowProgress(false)}
    />
  }

  if (learningRun) {
    const { recommendation, countryEntries } = learningRun
    const schedulerSettings = {
      sessionUnmasteredShare: settings.sessionUnmasteredShare,
    }
    const learningState = learningStates.find(state => state.subregionId === recommendation.subregionId)
    const countriesEstablished = isWorldCountriesCountryLayerEstablished(countryEntries, recommendation.subregionId, learningState, recallProgress ?? new Map())
    if (recommendation.track === 'learn-countries') {
      return <CountryLearningFlow
        key={`${recommendation.track}:${recommendation.subregionId}`}
        continent={recommendation.continent}
        subregion={recommendation.subregionId}
        entries={countryEntries}
        activeCountries={activeCountries}
        newItemsPerSet={settings.worldCountriesNewItemsPerSet as LearningSetMaximum}
        schedulerSettings={schedulerSettings}
        fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching}
        countriesEstablished={countriesEstablished}
        capitalsEstablished={Boolean(learningState?.capitalsLearnedAt)}
        recallProgress={recallProgress ?? new Map()}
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
    return <CapitalLearningFlow
      key={`${recommendation.track}:${recommendation.subregionId}`}
      continent={recommendation.continent}
      subregion={recommendation.subregionId}
      entries={countryEntries}
      activeCountries={activeCountries}
      newItemsPerSet={settings.worldCountriesNewItemsPerSet as LearningSetMaximum}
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

  if (reviewing && reviewCandidates) {
    return <TodayReviewSession
      candidates={reviewCandidates}
      activeCountries={scopedCountries}
      fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching}
      mode={reviewMode}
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
  })
  const bindHubAction = (action: TodayHubActionDescriptor): TodayHubAction => {
    switch (action.id) {
      case 'review':
      case 'strengthen':
        return { ...action, onAction: startReview }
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
          onBack={backFromReviewCompletion}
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
            setShowProgress(true)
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
