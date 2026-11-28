import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { countries, type Country, type CountryId } from '@/features/world-countries/data/countries'
import { getCountryFlagUrl } from '@/features/world-countries/data/countryFlags'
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
  startStagedLearningRecognition,
  startStagedLearningPractice,
  submitStagedLearningFinalAnswer,
  submitStagedLearningRecognition,
  submitStagedLearningPractice,
  type StagedLearningFlowState,
  type StagedLearningPhase,
} from '../stagedLearningFlow'
import { markSubregionCapitalsLearned, markSubregionCountriesLearned, markSubregionFlagsLearned } from '../subregionLearningStore'
import { activeMembershipFingerprint } from '../subregionLearningPersistence'
import type { CurriculumRecallSkill } from '../recallTargets'
import { useLearningCountryOrderAuthoring } from './useLearningCountryOrderAuthoring'

const FINAL_RECALL_SKILL: Record<LearningPresentationTrack, CurriculumRecallSkill> = {
  countries: 'location-to-country',
  capitals: 'country-to-capital',
  flags: 'flag-to-country',
}

const MARK_LEARNED: Record<LearningPresentationTrack, typeof markSubregionCountriesLearned> = {
  countries: markSubregionCountriesLearned,
  capitals: markSubregionCapitalsLearned,
  flags: markSubregionFlagsLearned,
}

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
    const population = activeCountries ? [...activeCountries] : undefined
    const recognitionCountriesById = new Map<CountryId, Country>()
    if (track === 'flags') {
      for (const country of population ?? entries) {
        if (getCountryFlagUrl(country.id)) recognitionCountriesById.set(country.id, country)
      }
    }
    const flagDistractorIds = [...recognitionCountriesById.keys()]
    const wholeSubregion = Boolean(subregion && entriesById.size > 0
      && [...entriesById.values()].every(country => country.subregionId === subregion)
      && activeMembershipFingerprint(subregion, [...entriesById.values()])
        === activeMembershipFingerprint(subregion, population ?? countries))
    return { entriesById, activeCountries: population, authoringCountries, flagDistractorIds, wholeSubregion, recognitionCountriesById }
  })
  const [flow, setFlow] = useState(() => createStagedLearningFlow({
    track, countryIds: [...launch.entriesById.keys()], maximum: newItemsPerSet, schedulerSettings, flagDistractorIds: launch.flagDistractorIds,
  }))
  const currentFlow = useRef<StagedLearningFlowState | null>(flow)
  const completionReported = useRef(false)
  const [flagMilestoneGranted, setFlagMilestoneGranted] = useState(false)
  const pendingEvidence = useRef(new Set<Promise<void>>())
  const pendingReturn = useRef<object | null>(null)
  const recordedPrompt = useRef<StagedLearningFlowState['ordered']>(null)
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
  const activeSchedulerSession = flow.phase === 'recognition-practice' ? flow.recognition
    : flow.phase === 'practice' || flow.phase === 'combined-practice' ? flow.practice
      : null
  const practiceProgress = activeSchedulerSession ? deriveLearningPracticeProgress(activeSchedulerSession, flow.schedulerSettings) : null

  // Reject callbacks from an earlier phase, prompt, or run even before React re-renders.
  useLayoutEffect(() => {
    currentFlow.current = flow
    return () => { currentFlow.current = null }
  }, [flow])

  useLayoutEffect(() => () => { pendingReturn.current = null }, [])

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
  const isCurrent = () => currentFlow.current === flow && pendingReturn.current === null
  const run = (apply: (state: StagedLearningFlowState) => StagedLearningFlowState) => {
    if (isCurrent()) transition(apply(flow))
  }

  const finalRecallSkill = FINAL_RECALL_SKILL[flow.track]
  const mayWriteMilestone = recordCompletion && subregion !== undefined
    && (flow.track !== 'flags' || (launch.wholeSubregion && !flagMilestoneGranted))
  const trackEvidenceWrite = (write: Promise<void>) => {
    const writes = pendingEvidence.current
    writes.add(write)
    void write.then(() => writes.delete(write), () => writes.delete(write))
  }
  const reportCompletion = (assertedCountryIds?: readonly CountryId[]) => {
    if (completionReported.current) return
    completionReported.current = true
    if (!mayWriteMilestone || !subregion) return
    if (assertedCountryIds) trackEvidenceWrite(recordWorldCountriesFinalRecallPass(assertedCountryIds, finalRecallSkill))
    MARK_LEARNED[flow.track](subregion, Date.now(), launch.activeCountries)
    if (flow.track === 'flags') setFlagMilestoneGranted(true)
  }

  // Lock the run before waiting. A replaced flow must never invoke the destination.
  const afterEvidence = (onReturn: () => void) => () => {
    if (!isCurrent()) return
    const request = {}
    pendingReturn.current = request
    const finish = () => {
      if (pendingReturn.current === request) onReturn()
    }
    if (pendingEvidence.current.size === 0) finish()
    else void Promise.allSettled(pendingEvidence.current).then(finish)
  }
  const submitFinalAnswer = (correct: boolean) => {
    if (!isCurrent()) return
    const { state, result } = submitStagedLearningFinalAnswer(flow, correct)
    transition(state)
    if (result.completedNow) reportCompletion()
  }
  const recordFinalAnswer = recordFinalRecallEvidence
    ? (country: Country, correct: boolean, latencyMs: number) => {
        const prompt = flow.ordered
        if (!isCurrent() || flow.phase !== 'final-recall' || !prompt || prompt.completed
          || prompt.order[prompt.currentIndex] !== country.id || recordedPrompt.current === prompt) return
        recordedPrompt.current = prompt
        trackEvidenceWrite(recordWorldCountriesFinalRecallAnswer(country.id, finalRecallSkill, correct, latencyMs))
      }
    : undefined

  const skip = () => {
    if (!isCurrent()) return
    if (flow.phase !== 'final-gate') {
      transition(skipStagedLearning(flow))
      return
    }
    const confirmation = {}
    pendingSkip.current = confirmation
    setSkipConfirmation(confirmation)
  }
  const confirmFinalRecallSkip = () => {
    if (!skipConfirmation || pendingSkip.current !== skipConfirmation || !isCurrent() || flow.phase !== 'final-gate') return
    dismissFinalRecallSkip()
    transition(skipStagedLearningFinalRecall(flow))
    reportCompletion(flow.countryIds)
  }
  const restart = () => {
    if (!isCurrent() || flow.phase !== 'complete') return
    completionReported.current = false
    transition(createStagedLearningFlow({
      track: flow.track, countryIds: flow.countryIds, maximum: newItemsPerSet, schedulerSettings, flagDistractorIds: launch.flagDistractorIds,
    }))
  }
  const onOrderSaved = (draft: readonly Country[]) => {
    if (!isCurrent() || !inWalkthrough) return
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
    persistsSkipAsCompleted: mayWriteMilestone,
    afterEvidence,
    recognitionCountriesById: launch.recognitionCountriesById,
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
      startRecognition: () => run(startStagedLearningRecognition),
      startPractice: () => run(startStagedLearningPractice),
      submitRecognition: (correct: boolean, latencyMs: number) => run(state => submitStagedLearningRecognition(state, correct, latencyMs).state),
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
