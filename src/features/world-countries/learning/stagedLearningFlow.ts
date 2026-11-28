import type { CountryId } from '@/features/world-countries/data/countries'
import { createFlagOptions, hasFlagDistractor } from './flagRecognition'
import {
  createOrderedRecallSession,
  submitOrderedRecall,
  type OrderedRecallResult,
  type OrderedRecallState,
} from './orderedRecallSession'
import {
  buildLearningPlan,
  type LearningPlanStage,
  type LearningPresentationTrack,
  type LearningSetMaximum,
} from './stagedLearningPlan'
import {
  createSchedulerLearningSession,
  resumeSchedulerLearningSession,
  submitSchedulerLearningAnswer,
  type SchedulerLearningResult,
  type SchedulerLearningSession,
  type LearningSchedulerSettings,
} from './schedulerLearningSession'

export type StagedLearningPhase =
  | 'walkthrough'
  | 'recognition-practice'
  | 'recognition-ready'
  | 'practice'
  | 'set-ready'
  | 'combined-practice'
  | 'combined-ready'
  | 'final-gate'
  | 'final-recall'
  | 'complete'

export interface StagedLearningConfig {
  track: LearningPresentationTrack
  countryIds: readonly CountryId[]
  maximum: LearningSetMaximum
  schedulerSettings: LearningSchedulerSettings
  flagDistractorIds?: readonly CountryId[]
  rewindOnError?: number
}

export interface StagedLearningFlowState {
  track: LearningPresentationTrack
  phase: StagedLearningPhase
  countryIds: readonly CountryId[]
  plan: readonly LearningPlanStage<CountryId>[]
  stageIndex: number
  walkthroughIndex: number
  recognition: SchedulerLearningSession | null
  flagDistractorIds: readonly CountryId[]
  flagOptions: readonly CountryId[] | null
  practice: SchedulerLearningSession | null
  ordered: OrderedRecallState<CountryId> | null
  finalScopeReady: boolean
  finalRecallOrigin: 'initial-walkthrough' | null
  rewindOnError: number
  schedulerSettings: LearningSchedulerSettings
  maximum: LearningSetMaximum
}

function currentStage(state: StagedLearningFlowState) {
  return state.plan[state.stageIndex]
}

function enterStage(
  state: StagedLearningFlowState,
  stageIndex: number,
  random: () => number,
): StagedLearningFlowState {
  const stage = state.plan[stageIndex]
  if (!stage) return { ...state, phase: 'final-gate', stageIndex, recognition: null, flagOptions: null, practice: null, ordered: null, finalRecallOrigin: null }
  if (stage.kind === 'set') {
    return { ...state, stageIndex, phase: 'walkthrough', walkthroughIndex: 0, recognition: null, flagOptions: null, practice: null, ordered: null, finalRecallOrigin: null }
  }
  if (stage.kind === 'combined') {
    return {
      ...state,
      stageIndex,
      phase: 'combined-practice',
      recognition: null,
      flagOptions: null,
      practice: createSchedulerLearningSession(stage.ids, state.schedulerSettings, random),
      ordered: null,
      finalRecallOrigin: null,
    }
  }
  return { ...state, stageIndex, phase: 'final-gate', ordered: null, finalRecallOrigin: null }
}

function enterFinalRecall(state: StagedLearningFlowState, stageIndex: number): StagedLearningFlowState {
  return {
    ...state,
    stageIndex,
    phase: 'final-recall',
    ordered: createOrderedRecallSession({ order: state.countryIds, rewindOnError: state.rewindOnError }),
    finalRecallOrigin: null,
  }
}

export function createStagedLearningFlow(
  config: StagedLearningConfig,
): StagedLearningFlowState {
  const countryIds = [...new Set(config.countryIds)]
  return {
    track: config.track,
    flagDistractorIds: [...new Set(config.flagDistractorIds)],
    phase: 'walkthrough',
    countryIds,
    plan: buildLearningPlan(countryIds, config.maximum),
    stageIndex: 0,
    walkthroughIndex: 0,
    recognition: null,
    flagOptions: null,
    practice: null,
    ordered: null,
    finalScopeReady: false,
    finalRecallOrigin: null,
    rewindOnError: config.rewindOnError ?? 2,
    schedulerSettings: config.schedulerSettings,
    maximum: config.maximum,
  }
}

export function currentStagedLearningIds(state: StagedLearningFlowState): readonly CountryId[] {
  const stage = currentStage(state)
  if (!stage || stage.kind === 'final') return state.countryIds
  return stage.kind === 'set' ? stage.set.ids : stage.ids
}

export function moveStagedLearningWalkthrough(
  state: StagedLearningFlowState,
  offset: -1 | 1,
): StagedLearningFlowState {
  if (state.phase !== 'walkthrough') return state
  const ids = currentStagedLearningIds(state)
  return { ...state, walkthroughIndex: Math.max(0, Math.min(ids.length - 1, state.walkthroughIndex + offset)) }
}

export function canRecognizeStagedLearningSet(state: StagedLearningFlowState): boolean {
  const stage = currentStage(state)
  if (stage?.kind !== 'set' || state.track === 'capitals') return false
  if (state.track === 'countries') return true
  return stage.set.ids.every(id => state.flagDistractorIds.includes(id) && hasFlagDistractor(id, state.flagDistractorIds))
}

function commitRecognitionPrompt(
  state: StagedLearningFlowState,
  recognition: SchedulerLearningSession,
  random: () => number,
): StagedLearningFlowState {
  const flagOptions = state.track === 'flags' && recognition.currentKey !== null
    ? createFlagOptions(recognition.currentKey, recognition.keys, state.flagDistractorIds, random)
    : null
  return {
    ...state,
    phase: recognition.ready ? 'recognition-ready' : 'recognition-practice',
    recognition,
    flagOptions,
  }
}

export function startStagedLearningRecognition(
  state: StagedLearningFlowState,
  random: () => number = Math.random,
): StagedLearningFlowState {
  const stage = currentStage(state)
  if ((state.phase !== 'walkthrough' && state.phase !== 'recognition-ready')
    || stage?.kind !== 'set' || !canRecognizeStagedLearningSet(state)) return state
  if (state.phase === 'recognition-ready' && state.recognition) {
    return commitRecognitionPrompt(state, resumeSchedulerLearningSession(state.recognition, state.schedulerSettings, random), random)
  }
  return commitRecognitionPrompt(
    { ...state, practice: null },
    createSchedulerLearningSession(stage.set.ids, state.schedulerSettings, random),
    random,
  )
}

export function submitStagedLearningRecognition(
  state: StagedLearningFlowState,
  correct: boolean,
  latencyMs: number,
  random: () => number = Math.random,
): { state: StagedLearningFlowState; result: SchedulerLearningResult } {
  if (!state.recognition || state.phase !== 'recognition-practice') throw new Error('Recognition practice is not active')
  const result = submitSchedulerLearningAnswer(state.recognition, { correct, latencyMs }, state.schedulerSettings, random)
  return {
    state: commitRecognitionPrompt(state, result.session, random),
    result,
  }
}

export function startStagedLearningPractice(
  state: StagedLearningFlowState,
  random: () => number = Math.random,
): StagedLearningFlowState {
  const stage = currentStage(state)
  const canStart = state.phase === 'walkthrough' || (
    state.track !== 'capitals' && (state.phase === 'recognition-practice' || state.phase === 'recognition-ready' || state.phase === 'set-ready')
  )
  if (!canStart || stage?.kind !== 'set') return state
  return {
    ...state,
    phase: 'practice',
    practice: createSchedulerLearningSession(stage.set.ids, state.schedulerSettings, random),
  }
}

export function continueStagedLearningWalkthrough(
  state: StagedLearningFlowState,
  random: () => number = Math.random,
): StagedLearningFlowState {
  if (state.phase !== 'walkthrough') return state
  return canRecognizeStagedLearningSet(state) ? startStagedLearningRecognition(state, random) : startStagedLearningPractice(state, random)
}

export function submitStagedLearningPractice(
  state: StagedLearningFlowState,
  correct: boolean,
  latencyMs: number,
  random: () => number = Math.random,
): { state: StagedLearningFlowState; result: SchedulerLearningResult } {
  const combined = state.phase === 'combined-practice'
  if (!state.practice || (!combined && state.phase !== 'practice')) {
    if (combined) throw new Error('Combined practice is not active')
    throw new Error('Typed practice is not active')
  }
  const result = submitSchedulerLearningAnswer(state.practice, { correct, latencyMs }, state.schedulerSettings, random)
  const { session } = result
  if (!combined) {
    return { state: { ...state, phase: session.ready ? 'set-ready' : 'practice', practice: session }, result }
  }
  return {
    state: {
      ...state,
      phase: session.ready ? 'combined-ready' : 'combined-practice',
      practice: session,
      finalScopeReady: session.ready && currentStage(state)?.kind === 'combined' && state.stageIndex === state.plan.length - 2,
    },
    result,
  }
}

export function advanceStagedLearningPlan(
  state: StagedLearningFlowState,
  random: () => number = Math.random,
  startFinalRecall = true,
): StagedLearningFlowState {
  const nextIndex = state.stageIndex + 1
  const next = state.plan[nextIndex]
  // Country Learning retains its current checkpoint when there is no next stage.
  // Capital Learning enters the missing stage and clears its sessions.
  if (!next && state.track === 'countries') {
    return { ...state, phase: 'final-gate', ordered: null, finalScopeReady: state.phase === 'set-ready' || state.finalScopeReady }
  }
  if (next?.kind === 'final') {
    const nextState = { ...state, finalScopeReady: state.phase === 'set-ready' || state.finalScopeReady }
    return startFinalRecall ? enterFinalRecall(nextState, nextIndex) : enterStage({ ...nextState, finalScopeReady: false }, nextIndex, random)
  }
  return enterStage(state, nextIndex, random)
}

export function skipStagedLearning(
  state: StagedLearningFlowState,
  random: () => number = Math.random,
): StagedLearningFlowState {
  if (state.phase === 'walkthrough') return continueStagedLearningWalkthrough(state, random)
  if (state.phase === 'recognition-ready' || state.phase === 'recognition-practice') return startStagedLearningPractice(state, random)
  if (state.phase === 'set-ready' || state.phase === 'combined-ready') {
    return advanceStagedLearningPlan(state, random)
  }
  if (state.phase === 'practice' || state.phase === 'combined-practice') {
    return advanceStagedLearningPlan({ ...state, finalScopeReady: false }, random, false)
  }
  return state
}

export function keepStagedLearningPractising(
  state: StagedLearningFlowState,
  random: () => number = Math.random,
): StagedLearningFlowState {
  if (state.phase === 'set-ready' && state.practice) return { ...state, phase: 'practice', practice: resumeSchedulerLearningSession(state.practice, state.schedulerSettings, random) }
  if (state.phase === 'combined-ready' && state.practice) return { ...state, phase: 'combined-practice', practice: resumeSchedulerLearningSession(state.practice, state.schedulerSettings, random) }
  if (state.phase === 'final-gate' && state.stageIndex > 0) {
    const previous = state.plan[state.stageIndex - 1]
    if (state.practice && previous && (previous.kind === 'combined' || previous.kind === 'set')) {
      return { ...state, stageIndex: state.stageIndex - 1, phase: previous.kind === 'combined' ? 'combined-practice' : 'practice', practice: resumeSchedulerLearningSession(state.practice, state.schedulerSettings, random), recognition: null, flagOptions: null, ordered: null }
    }
  }
  return state
}

export function backStagedLearning(
  state: StagedLearningFlowState,
  random: () => number = Math.random,
): StagedLearningFlowState {
  if ((state.phase === 'final-gate' || state.phase === 'final-recall') && state.finalRecallOrigin === 'initial-walkthrough') {
    return {
      ...state,
      phase: 'walkthrough',
      stageIndex: 0,
      walkthroughIndex: 0,
      recognition: null,
      flagOptions: null,
      practice: null,
      ordered: null,
      finalScopeReady: false,
      finalRecallOrigin: null,
    }
  }
  if (state.phase === 'final-recall') return { ...state, phase: 'final-gate', ordered: null }
  if (state.phase === 'final-gate' && state.stageIndex > 0) return enterStage(state, state.stageIndex - 1, random)
  if (state.track !== 'capitals') {
    if (state.phase === 'recognition-practice') return { ...state, phase: 'walkthrough', walkthroughIndex: 0, recognition: null, flagOptions: null }
    if (state.phase === 'practice' && state.recognition) return { ...state, phase: state.recognition.ready ? 'recognition-ready' : 'recognition-practice', practice: null }
    if (state.phase === 'recognition-ready') return { ...state, phase: 'walkthrough', walkthroughIndex: 0 }
  }
  if (state.phase === 'practice' && state.track !== 'countries') {
    return { ...state, phase: 'walkthrough', walkthroughIndex: 0, practice: null }
  }
  if (state.phase === 'set-ready') return { ...state, phase: 'walkthrough', walkthroughIndex: 0 }
  if (state.phase === 'combined-ready' || state.phase === 'combined-practice') return state.stageIndex > 0 ? enterStage(state, state.stageIndex - 1, random) : state
  return state
}

export function startStagedLearningFinalRecall(
  state: StagedLearningFlowState,
): StagedLearningFlowState {
  if (state.phase !== 'final-gate') return state
  return enterFinalRecall(state, state.stageIndex)
}

export function jumpStagedLearningToFinalRecall(
  state: StagedLearningFlowState,
): StagedLearningFlowState {
  const finalStageIndex = state.plan.length - 1
  if (state.phase !== 'walkthrough' || state.stageIndex !== 0 || state.walkthroughIndex !== 0 || state.plan[finalStageIndex]?.kind !== 'final') return state
  return {
    ...state,
    stageIndex: finalStageIndex,
    phase: 'final-gate',
    walkthroughIndex: 0,
    recognition: null,
    flagOptions: null,
    practice: null,
    ordered: null,
    finalScopeReady: false,
    finalRecallOrigin: 'initial-walkthrough',
  }
}

export function skipStagedLearningFinalRecall(
  state: StagedLearningFlowState,
): StagedLearningFlowState {
  if (state.phase !== 'final-gate') return state
  return { ...state, phase: 'complete', ordered: null }
}

export function submitStagedLearningFinalAnswer(
  state: StagedLearningFlowState,
  correct: boolean,
): { state: StagedLearningFlowState; result: OrderedRecallResult<CountryId> } {
  if (!state.ordered || state.phase !== 'final-recall') throw new Error('Final recall is not active')
  const result = submitOrderedRecall(state.ordered, correct)
  return { state: { ...state, ordered: result.state, phase: result.completedNow ? 'complete' : 'final-recall', finalRecallOrigin: result.completedNow ? null : state.finalRecallOrigin }, result }
}
