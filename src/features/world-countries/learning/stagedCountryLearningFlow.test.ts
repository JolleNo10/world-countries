import { describe, expect, it } from 'vitest'
import {
  advanceStagedCountryPlan,
  createStagedCountryLearningFlow,
  backStagedCountry,
  jumpStagedCountryToFinalRecall,
  skipStagedCountry,
  skipStagedCountryFinalRecall,
  startStagedCountryFinalRecall,
  startStagedCountryPractice,
  submitStagedCountryFinalAnswer,
  submitStagedCountryLocation,
  submitStagedCountryPractice,
} from './stagedCountryLearningFlow'

const settings = { sessionUnmasteredShare: 0.5 }

function answerUntilReady(
  state: ReturnType<typeof createStagedCountryLearningFlow>,
  submit: (state: ReturnType<typeof createStagedCountryLearningFlow>) => ReturnType<typeof submitStagedCountryLocation>,
) {
  let current = state
  while (!current.location?.ready && current.phase === 'location-practice') current = submit(current).state
  return current
}

describe('staged country learning flow', () => {
  it('keeps Location and Country Practice as fresh scheduler scopes', () => {
    let flow = createStagedCountryLearningFlow({ countryIds: ['A'], maximum: 3, schedulerSettings: settings })
    flow = skipStagedCountry(flow)
    flow = answerUntilReady(flow, current => submitStagedCountryLocation(current, true, 100, () => 0))
    expect(flow.phase).toBe('location-ready')
    flow = startStagedCountryPractice(flow)
    expect(flow.phase).toBe('practice')
    expect(flow.practice?.round.seq).toBe(0)
    expect(flow.practice?.currentKey).toBe('A')
  })

  it('requires the final Combined scope before starting Final recall', () => {
    let flow = createStagedCountryLearningFlow({ countryIds: ['A', 'B', 'C', 'D'], maximum: 3, schedulerSettings: settings })
    expect(flow.plan.map(stage => stage.kind)).toEqual(['set', 'set', 'combined', 'final'])
    flow = skipStagedCountry(flow)
    expect(flow.phase).toBe('location-practice')
    flow = skipStagedCountry(flow)
    expect(flow.phase).toBe('practice')
    flow = skipStagedCountry(flow)
    expect(flow.phase).toBe('walkthrough')
    flow = skipStagedCountry(flow)
    flow = skipStagedCountry(flow)
    flow = skipStagedCountry(flow)
    expect(flow.phase).toBe('combined-practice')
    flow = skipStagedCountry(flow)
    expect(flow.phase).toBe('final-gate')
    expect(flow.finalScopeReady).toBe(false)
    flow = startStagedCountryFinalRecall(flow)
    expect(flow.phase).toBe('final-recall')
    for (const _ of flow.countryIds) flow = submitStagedCountryFinalAnswer(flow, true).state
    expect(flow.phase).toBe('complete')
  })

  it('starts Final recall directly when the one-Set plan is ready', () => {
    let flow = createStagedCountryLearningFlow({ countryIds: ['A'], maximum: 3, schedulerSettings: settings })
    flow = skipStagedCountry(flow)
    flow = answerUntilReady(flow, current => submitStagedCountryLocation(current, true, 100, () => 0))
    flow = startStagedCountryPractice(flow)
    while (flow.phase === 'practice') flow = submitStagedCountryPractice(flow, true, 100, () => 0).state
    expect(flow.phase).toBe('set-ready')
    flow = advanceStagedCountryPlan(flow)
    expect(flow.phase).toBe('final-recall')
    expect(flow.finalScopeReady).toBe(true)
  })

  it('uses the same direct Final recall path when Next skips a ready one-Set checkpoint', () => {
    let flow = createStagedCountryLearningFlow({ countryIds: ['A'], maximum: 3, schedulerSettings: settings })
    flow = skipStagedCountry(flow)
    flow = answerUntilReady(flow, current => submitStagedCountryLocation(current, true, 100, () => 0))
    flow = startStagedCountryPractice(flow)
    while (flow.phase === 'practice') flow = submitStagedCountryPractice(flow, true, 100, () => 0).state

    expect(flow.phase).toBe('set-ready')
    flow = skipStagedCountry(flow)
    expect(flow.phase).toBe('final-recall')
    expect(flow.finalScopeReady).toBe(true)
  })

  it('uses direct Final recall from a ready Combined checkpoint', () => {
    let flow = createStagedCountryLearningFlow({ countryIds: ['A', 'B', 'C', 'D'], maximum: 3, schedulerSettings: settings })
    flow = { ...flow, stageIndex: 2, phase: 'combined-ready', finalScopeReady: true }
    flow = skipStagedCountry(flow)
    expect(flow.phase).toBe('final-recall')
    expect(flow.finalScopeReady).toBe(true)
  })

  it('restarts Final recall after going Back from it', () => {
    let flow = createStagedCountryLearningFlow({ countryIds: ['A', 'B'], maximum: 3, schedulerSettings: settings })
    flow = skipStagedCountry(flow)
    flow = skipStagedCountry(flow)
    flow = advanceStagedCountryPlan(flow)
    flow = startStagedCountryFinalRecall(flow)
    flow = submitStagedCountryFinalAnswer(flow, false).state
    expect(flow.ordered?.mode).toBe('repair')
    flow = backStagedCountry(flow)
    expect(flow.phase).toBe('final-gate')
    flow = startStagedCountryFinalRecall(flow)
    expect(flow.ordered?.currentIndex).toBe(0)
    expect(flow.ordered?.mode).toBe('clean')
  })

  it('jumps from the initial walkthrough to the full Final recall gate with explicit origin state', () => {
    const initial = createStagedCountryLearningFlow({ countryIds: ['A', 'B', 'C', 'D'], maximum: 3, schedulerSettings: settings })
    const jumped = jumpStagedCountryToFinalRecall(initial)

    expect(jumped.phase).toBe('final-gate')
    expect(jumped.stageIndex).toBe(jumped.plan.length - 1)
    expect(jumped.plan[jumped.stageIndex]?.kind).toBe('final')
    expect(jumped.ordered).toBeNull()
    expect(jumped.finalScopeReady).toBe(false)
    expect(jumped.finalRecallOrigin).toBe('initial-walkthrough')
    expect(jumped.location).toBeNull()
    expect(jumped.practice).toBeNull()

    const started = startStagedCountryFinalRecall(jumped)
    expect(started.phase).toBe('final-recall')
    expect(started.ordered?.order).toEqual(['A', 'B', 'C', 'D'])
    expect(started.ordered?.rewindOnError).toBe(initial.rewindOnError)
    expect(started.finalRecallOrigin).toBeNull()
  })

  it('does not jump from a non-initial walkthrough state', () => {
    const initial = createStagedCountryLearningFlow({ countryIds: ['A', 'B', 'C', 'D'], maximum: 3, schedulerSettings: settings })
    const moved = { ...initial, walkthroughIndex: 1 }
    const laterStage = { ...initial, stageIndex: 1 }
    expect(jumpStagedCountryToFinalRecall(moved)).toBe(moved)
    expect(jumpStagedCountryToFinalRecall(laterStage)).toBe(laterStage)
  })

  it('returns a shortcut-origin Final recall gate directly to the first walkthrough item', () => {
    const initial = createStagedCountryLearningFlow({ countryIds: ['A', 'B', 'C', 'D'], maximum: 3, schedulerSettings: settings })
    const jumped = jumpStagedCountryToFinalRecall(initial)
    const backed = backStagedCountry(jumped)

    expect(backed).toMatchObject({
      phase: 'walkthrough',
      stageIndex: 0,
      walkthroughIndex: 0,
      finalScopeReady: false,
      finalRecallOrigin: null,
      location: null,
      practice: null,
      ordered: null,
    })
  })

  it('only skips Final recall from the Final gate', () => {
    let flow = createStagedCountryLearningFlow({ countryIds: ['A'], maximum: 3, schedulerSettings: settings })
    expect(skipStagedCountryFinalRecall(flow)).toBe(flow)

    flow = { ...flow, phase: 'final-gate', stageIndex: flow.plan.length - 1 }
    const skipped = skipStagedCountryFinalRecall(flow)
    expect(skipped.phase).toBe('complete')
    expect(skipped.ordered).toBeNull()

    const finalRecall = { ...flow, phase: 'final-recall' as const }
    expect(skipStagedCountryFinalRecall(finalRecall)).toBe(finalRecall)
  })
})
