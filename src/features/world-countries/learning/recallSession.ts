import type { CountryId } from '@/features/world-countries/data/countries'
import type { RecallSkill } from './recallTargets'

export interface RecallSessionConfig<Skill extends string = RecallSkill> {
  countryIds: readonly CountryId[]
  skills: readonly Skill[]
  /** Optional order supplied by the workflow that owns the run. */
  countryOrder?: readonly CountryId[]
  stepOrder?: readonly RecallStep<Skill>[]
}

export interface RecallSessionState<Skill extends string = RecallSkill> {
  countryIds: readonly CountryId[]
  countryOrder: readonly CountryId[]
  skills: readonly Skill[]
  countryIndex: number
  stepIndex: number
  phase: 'active' | 'complete'
  stepOrder?: readonly RecallStep<Skill>[]
  stepCursor?: number
}

export interface RecallStep<Skill extends string = RecallSkill> {
  countryId: CountryId
  skill: Skill
}

export interface RecallAdvanceResult<Skill extends string = RecallSkill> {
  state: RecallSessionState<Skill>
  step: RecallStep<Skill> | null
  completedCountryNow: boolean
  completedNow: boolean
}

/** Create the finite Country/skill cursor shared by Drill and Practice. */
export function createRecallSession<Skill extends string>(
  config: RecallSessionConfig<Skill>,
): RecallSessionState<Skill> {
  const countryIds = [...new Set(config.countryIds)]
  const allowed = new Set(countryIds)
  const proposedOrder = [...new Set(config.countryOrder ?? countryIds)]
  const countryOrder = [
    ...proposedOrder.filter(countryId => allowed.has(countryId)),
    ...countryIds.filter(countryId => !proposedOrder.includes(countryId)),
  ]
  const skills = [...config.skills]

  return {
    countryIds,
    countryOrder,
    skills,
    ...(config.stepOrder ? { stepOrder: [...config.stepOrder], stepCursor: 0 } : {}),
    countryIndex: 0,
    stepIndex: 0,
    phase: countryOrder.length === 0 || skills.length === 0 ? 'complete' : 'active',
  }
}

export function getCurrentRecallStep<Skill extends string>(
  state: RecallSessionState<Skill>,
): RecallStep<Skill> | null {
  if (state.phase === 'complete') return null
  if (state.stepOrder) return state.stepOrder[state.stepCursor ?? 0] ?? null
  const countryId = state.countryOrder[state.countryIndex]
  const skill = state.skills[state.stepIndex]
  return countryId === undefined || skill === undefined ? null : { countryId, skill }
}

export function getRecallSessionTotalSteps<Skill extends string>(state: RecallSessionState<Skill>): number {
  return state.stepOrder?.length ?? state.countryOrder.length * state.skills.length
}

/** Advance the cursor one finite step; answer scoring stays with the caller. */
export function advanceRecallStep<Skill extends string>(
  state: RecallSessionState<Skill>,
): RecallAdvanceResult<Skill> {
  const step = getCurrentRecallStep(state)
  if (!step) {
    return { state, step: null, completedCountryNow: false, completedNow: false }
  }

  if (state.stepOrder) {
    const cursor = (state.stepCursor ?? 0) + 1
    const next = state.stepOrder[cursor]
    const completedCountryNow = !state.stepOrder.slice(cursor).some(item => item.countryId === step.countryId)
    const nextCountryIndex = next ? state.countryOrder.indexOf(next.countryId) : state.countryOrder.length - 1
    return {
      state: { ...state, stepCursor: cursor, countryIndex: Math.max(0, nextCountryIndex), stepIndex: 0, ...(next ? {} : { phase: 'complete' as const }) },
      step,
      completedCountryNow,
      completedNow: !next,
    }
  }

  const lastStep = state.stepIndex === state.skills.length - 1
  const lastCountry = state.countryIndex === state.countryOrder.length - 1
  if (!lastStep) {
    return {
      state: { ...state, stepIndex: state.stepIndex + 1 },
      step,
      completedCountryNow: false,
      completedNow: false,
    }
  }
  if (!lastCountry) {
    return {
      state: { ...state, countryIndex: state.countryIndex + 1, stepIndex: 0 },
      step,
      completedCountryNow: true,
      completedNow: false,
    }
  }
  return {
    state: { ...state, phase: 'complete' },
    step,
    completedCountryNow: true,
    completedNow: true,
  }
}
