import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { getSubregionDefinition, type SubregionId } from '@/features/world-countries/data/subregions'
import { recordWorldCountriesFinalRecallAnswer, recordWorldCountriesFinalRecallPass } from '../finalRecallEvidence'
import { deriveLearningPracticeProgress } from '../learningPracticeProgress'
import type { LearningSchedulerSettings } from '../schedulerLearningSession'
import {
  deriveLearningStagePresentation,
  getLearningSetContextLabel,
  rebuildLearningPlanAfterCountryOrderSave,
  type LearningPresentationTrack,
  type LearningSetMaximum,
} from '../stagedLearningPlan'
import {
  advanceStagedLearningPlan,
  backStagedLearning,
  continueStagedLearningWalkthrough,
  createStagedLearningFlow,
  currentStagedLearningIds,
  jumpStagedLearningToFinalRecall,
  keepStagedLearningPractising,
  moveStagedLearningWalkthrough,
  skipStagedLearning,
  skipStagedLearningFinalRecall,
  startStagedLearningFinalRecall,
  startStagedLearningLocation,
  startStagedLearningPractice,
  submitStagedLearningFinalAnswer,
  submitStagedLearningLocation,
  submitStagedLearningPractice,
  type StagedLearningFlowState,
  type StagedLearningPhase,
} from '../stagedLearningFlow'
import { markSubregionCapitalsLearned, markSubregionCountriesLearned } from '../subregionLearningStore'
import { useLearningCountryOrderAuthoring } from './useLearningCountryOrderAuthoring'

function resolveEntries(ids: readonly CountryId[], entriesById: ReadonlyMap<CountryId, Country>) {
  return ids.map(id => entriesById.get(id)).filter(entry => entry !== undefined)
}

export function useStagedLearningFlow({
  track,
  entries,
  activeCountries,
  subregion,
  scopeLabel,
  newItemsPerSet,
  schedulerSettings,
  recordCompletion,
  recordFinalRecallEvidence,
  onPhaseChange,
}: {
  track: LearningPresentationTrack
  entries: readonly Country[]
  activeCountries?: readonly Country[]
  subregion?: SubregionId
  scopeLabel?: string
  newItemsPerSet: LearningSetMaximum
  schedulerSettings: LearningSchedulerSettings
  recordCompletion: boolean
  recordFinalRecallEvidence: boolean
  onPhaseChange: (phase: StagedLearningPhase) => void
}) {
  const [launch] = useState(() => {
    const entriesById = new Map<CountryId, Country>()
    for (const entry of entries) {
      if (!entriesById.has(entry.id)) entriesById.set(entry.id, entry)
    }
    // Order reset and save treat Countries outside the launched scope as hidden.
    const authoringCountries = (activeCountries ?? entries).filter(
      country => country.subregionId !== subregion || entriesById.has(country.id),
    )
    return { entriesById, activeCountries, authoringCountries }
  })
  const [flow, setFlow] = useState(() => createStagedLearningFlow({
    track, countryIds: [...launch.entriesById.keys()], maximum: newItemsPerSet, schedulerSettings,
  }))
  const currentFlow = useRef<StagedLearningFlowState | null>(flow)
  const completionReported = useRef(false)
  const [skipConfirmation, setSkipConfirmation] = useState<object | null>(null)
  const pendingSkip = useRef<object | null>(null)
  const [orderDraft, setOrderDraft] = useState<readonly Country[] | null>(null)
  const [editingOrder, setEditingOrder] = useState(false)
  const [hoveredCountryId, setHoveredCountryId] = useState<CountryId | null>(null)

  const { entriesById } = launch
  const committedEntries = useMemo(() => resolveEntries(flow.countryIds, entriesById), [entriesById, flow.countryIds])
  const inWalkthrough = flow.phase === 'walkthrough'
  const { allPresentationEntries, mapPresentation, onClickOrderStateChange, onClickOrderToggle } = useLearningCountryOrderAuthoring({
    entries: committedEntries,
    orderDraft: inWalkthrough ? orderDraft : null,
    editingOrder: inWalkthrough && editingOrder,
  })
  const stageIds = currentStagedLearningIds(flow)
  const stageEntries = useMemo(() => resolveEntries(stageIds, entriesById), [entriesById, stageIds])
  const stagePresentation = deriveLearningStagePresentation(flow.plan, flow.stageIndex)
  const walkthroughCountry = stageEntries[flow.walkthroughIndex]
  const activeSchedulerSession = flow.phase === 'location-practice' ? flow.location
    : flow.phase === 'practice' || flow.phase === 'combined-practice' ? flow.practice
      : null
  const practiceProgress = activeSchedulerSession ? deriveLearningPracticeProgress(activeSchedulerSession, schedulerSettings) : null

  // Reject callbacks from an earlier phase, prompt, or run even before React re-renders.
  useLayoutEffect(() => {
    currentFlow.current = flow
    return () => { currentFlow.current = null }
  }, [flow])

  const dismissFinalRecallSkip = useCallback(() => {
    pendingSkip.current = null
    setSkipConfirmation(null)
  }, [])

  const transition = (next: StagedLearningFlowState) => {
    currentFlow.current = next
    if (next.phase !== flow.phase) {
      if (pendingSkip.current) dismissFinalRecallSkip()
      if (inWalkthrough) setOrderDraft(null)
      onPhaseChange(next.phase)
    }
    setFlow(next)
  }
  const run = (apply: (state: StagedLearningFlowState) => StagedLearningFlowState) => {
    if (currentFlow.current === flow) transition(apply(flow))
  }

  const finalRecallSkill = flow.track === 'countries' ? 'location-to-country' : 'country-to-capital'
  const reportCompletion = (assertedCountryIds?: readonly CountryId[]) => {
    if (completionReported.current) return
    completionReported.current = true
    if (!recordCompletion || !subregion) return
    if (assertedCountryIds) void recordWorldCountriesFinalRecallPass(assertedCountryIds, finalRecallSkill)
    const markLearned = flow.track === 'countries' ? markSubregionCountriesLearned : markSubregionCapitalsLearned
    markLearned(subregion, Date.now(), launch.activeCountries)
  }
  const submitFinalAnswer = (correct: boolean) => {
    if (currentFlow.current !== flow) return
    const { state, result } = submitStagedLearningFinalAnswer(flow, correct)
    transition(state)
    if (result.completedNow) reportCompletion()
  }
  const recordFinalAnswer = recordFinalRecallEvidence
    ? (country: Country, correct: boolean, latencyMs: number) => {
        if (currentFlow.current !== flow || flow.phase !== 'final-recall') return
        void recordWorldCountriesFinalRecallAnswer(country.id, finalRecallSkill, correct, latencyMs)
      }
    : undefined

  const skip = () => {
    if (currentFlow.current !== flow) return
    if (flow.phase !== 'final-gate') {
      transition(skipStagedLearning(flow))
      return
    }
    const confirmation = {}
    pendingSkip.current = confirmation
    setSkipConfirmation(confirmation)
  }
  const confirmFinalRecallSkip = () => {
    if (!skipConfirmation || pendingSkip.current !== skipConfirmation || currentFlow.current !== flow || flow.phase !== 'final-gate') return
    dismissFinalRecallSkip()
    transition(skipStagedLearningFinalRecall(flow))
    reportCompletion(flow.countryIds)
  }
  const restart = () => {
    if (currentFlow.current !== flow || flow.phase !== 'complete') return
    completionReported.current = false
    transition(createStagedLearningFlow({
      track: flow.track, countryIds: flow.countryIds, maximum: newItemsPerSet, schedulerSettings,
    }))
  }
  const onOrderSaved = (draft: readonly Country[]) => {
    if (currentFlow.current !== flow || !inWalkthrough) return
    const nextIds = draft.map(country => country.id)
    if (nextIds.length !== flow.countryIds.length || !flow.countryIds.every(id => nextIds.includes(id))) return
    setOrderDraft(null)
    transition({ ...flow, ...rebuildLearningPlanAfterCountryOrderSave(nextIds, flow.maximum, flow.stageIndex) })
  }

  return {
    flow,
    learningScopeLabel: scopeLabel ?? (subregion ? getSubregionDefinition(subregion).label : 'Learning scope'),
    committedEntries,
    allPresentationEntries,
    stageEntries,
    currentPlanStage: flow.plan[flow.stageIndex],
    stagePresentation,
    walkthroughCountry,
    setContextLabel: getLearningSetContextLabel(stagePresentation, stageEntries.length, flow.track),
    practiceProgress,
    canGoBack: !inWalkthrough && flow.phase !== 'complete'
      && ((flow.phase !== 'combined-practice' && flow.phase !== 'combined-ready') || flow.stageIndex > 0),
    canSkip: flow.phase !== 'final-recall' && flow.phase !== 'complete',
    canJumpToFinalRecall: Boolean(subregion && inWalkthrough && flow.stageIndex === 0 && flow.walkthroughIndex === 0),
    finalRecallSkipDialogOpen: skipConfirmation !== null,
    persistsSkipAsCompleted: Boolean(recordCompletion && subregion),
    recordFinalAnswer,
    editingOrder: inWalkthrough && editingOrder,
    hoveredCountryId,
    orderMapPresentation: mapPresentation,
    orderRailProps: {
      activeCountries: launch.authoringCountries,
      onCountryHover: setHoveredCountryId,
      onOrderDraftChanged: setOrderDraft,
      onOrderEditingChange: setEditingOrder,
      onOrderSaved,
      onClickOrderStateChange,
      onClickOrderToggle,
    },
    actions: {
      moveWalkthrough: (offset: -1 | 1) => run(state => moveStagedLearningWalkthrough(state, offset)),
      continueWalkthrough: () => run(continueStagedLearningWalkthrough),
      back: () => run(backStagedLearning),
      advance: () => run(advanceStagedLearningPlan),
      skip,
      keepPractising: () => run(keepStagedLearningPractising),
      startLocation: () => run(startStagedLearningLocation),
      startPractice: () => run(startStagedLearningPractice),
      submitLocation: (correct: boolean, latencyMs: number) => run(state => submitStagedLearningLocation(state, correct, latencyMs).state),
      submitPractice: (correct: boolean, latencyMs: number) => run(state => submitStagedLearningPractice(state, correct, latencyMs).state),
      jumpToFinalRecall: () => run(jumpStagedLearningToFinalRecall),
      startFinalRecall: () => run(startStagedLearningFinalRecall),
      submitFinalAnswer,
      dismissFinalRecallSkip,
      confirmFinalRecallSkip,
      restart,
    },
  }
}
