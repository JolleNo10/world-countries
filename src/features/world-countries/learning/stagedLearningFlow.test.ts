import { describe, expect, it } from 'vitest'
import type { LearningPresentationTrack } from './stagedLearningPlan'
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
} from './stagedLearningFlow'

const settings = { sessionUnmasteredShare: 0.5 }
const random = () => 0

function create(track: LearningPresentationTrack, countryIds = ['A', 'B', 'C', 'D']) {
  return createStagedLearningFlow({ track, countryIds, maximum: 3, schedulerSettings: settings })
}

function startSetPractice(state: StagedLearningFlowState) {
  const next = continueStagedLearningWalkthrough(state, random)
  expect(next.phase).toBe(state.track === 'countries' ? 'recognition-practice' : 'practice')
  return next.phase === 'recognition-practice' ? skipStagedLearning(next, random) : next
}

function completePractice(state: StagedLearningFlowState) {
  let seed = 1
  const nextRandom = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  for (let answer = 0; answer < 128; answer += 1) {
    if (state.phase !== 'practice' && state.phase !== 'combined-practice') return state
    state = submitStagedLearningPractice(state, true, 100, nextRandom).state
  }
  throw new Error('Practice never reached its checkpoint')
}

function beginCombined(flow: StagedLearningFlowState) {
  const secondSet = skipStagedLearning(startSetPractice(flow), random)
  expect(secondSet.phase).toBe('walkthrough')
  expect(secondSet.stageIndex).toBe(1)
  const combined = skipStagedLearning(startSetPractice(secondSet), random)
  expect(combined.phase).toBe('combined-practice')
  expect(combined.recognition).toBeNull()
  return combined
}

describe.each(['countries', 'capitals'] as const)('staged Learning for %s', track => {
  it('initializes a deduplicated plan in requested order and clamps walkthrough movement', () => {
    const initial = create(track, ['B', 'A', 'B', 'D', 'C'])
    expect(initial).toMatchObject({
      track, countryIds: ['B', 'A', 'D', 'C'], maximum: 3, schedulerSettings: settings,
      phase: 'walkthrough', stageIndex: 0, walkthroughIndex: 0, recognition: null, practice: null, ordered: null,
      finalScopeReady: false, finalRecallOrigin: null, rewindOnError: 2,
    })
    expect(initial.plan.map(stage => stage.kind)).toEqual(['set', 'set', 'combined', 'final'])
    expect(currentStagedLearningIds(initial)).toEqual(['B', 'A'])
    expect(moveStagedLearningWalkthrough(initial, -1).walkthroughIndex).toBe(0)
    const moved = moveStagedLearningWalkthrough(initial, 1)
    expect(moveStagedLearningWalkthrough(moved, 1).walkthroughIndex).toBe(1)
    const practice = startSetPractice(moved)
    expect(moveStagedLearningWalkthrough(practice, -1)).toBe(practice)
  })

  it.each([
    ['advancing', advanceStagedLearningPlan],
    ['skipping', skipStagedLearning],
  ] as const)('starts Final recall directly when %s a ready one-Set checkpoint', (_, next) => {
    const ready = completePractice(startSetPractice(create(track, ['A'])))
    expect(ready.phase).toBe('set-ready')
    expect(next(ready, random)).toMatchObject({
      phase: 'final-recall', finalScopeReady: true, ordered: { order: ['A'] },
    })
    expect(backStagedLearning(ready, random)).toMatchObject({ phase: 'walkthrough', walkthroughIndex: 0 })
    const resumed = keepStagedLearningPractising(ready, random)
    expect(resumed.phase).toBe('practice')
    expect(resumed.practice?.round).toBe(ready.practice?.round)
  })

  it('skips unfinished one-Set practice to the gate and can resume or finish in order', () => {
    const practice = startSetPractice(create(track, ['A']))
    const gate = skipStagedLearning(practice, random)
    expect(gate).toMatchObject({ phase: 'final-gate', finalScopeReady: false, ordered: null })
    expect(gate.practice).toBe(practice.practice)
    const resumed = keepStagedLearningPractising(gate, random)
    expect(resumed).toMatchObject({ phase: 'practice', stageIndex: 0, recognition: null })
    expect(resumed.practice?.round).toBe(practice.practice?.round)
    expect(backStagedLearning(gate, random)).toMatchObject({ phase: 'walkthrough', stageIndex: 0, practice: null })
    const final = startStagedLearningFinalRecall(gate)
    expect(final.ordered?.order).toEqual(['A'])
    expect(submitStagedLearningFinalAnswer(final, true).state.phase).toBe('complete')
  })

  it('enters cumulative practice after the second Set and reserves readiness for the final cumulative stage', () => {
    const ids = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']
    const combined = beginCombined(create(track, ids))
    expect(currentStagedLearningIds(combined)).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
    expect(combined.practice?.keys).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
    expect(backStagedLearning(combined, random)).toMatchObject({ phase: 'walkthrough', stageIndex: 1, practice: null })
    const ready = completePractice(combined)
    expect(ready).toMatchObject({ phase: 'combined-ready', finalScopeReady: false })
    const resumed = keepStagedLearningPractising(ready, random)
    expect(resumed.phase).toBe('combined-practice')
    expect(resumed.practice?.round).toBe(ready.practice?.round)
    const lastSet = advanceStagedLearningPlan(ready, random)
    const full = skipStagedLearning(startSetPractice(lastSet), random)
    expect(currentStagedLearningIds(full)).toEqual(ids)
    const fullReady = completePractice(full)
    expect(fullReady).toMatchObject({ phase: 'combined-ready', finalScopeReady: true })
    expect(skipStagedLearning(fullReady, random)).toMatchObject({
      phase: 'final-recall', finalScopeReady: true, ordered: { order: ids },
    })
  })

  it('skips unfinished Combined practice to the gate with its round still available', () => {
    const combined = beginCombined(create(track))
    const gate = skipStagedLearning(combined, random)
    expect(gate).toMatchObject({ phase: 'final-gate', finalScopeReady: false })
    expect(gate.practice).toBe(combined.practice)
    const resumed = keepStagedLearningPractising(gate, random)
    expect(resumed).toMatchObject({ phase: 'combined-practice', stageIndex: 2, recognition: null })
    expect(resumed.practice?.round).toBe(combined.practice?.round)
    let final = startStagedLearningFinalRecall(gate)
    expect(final.phase).toBe('final-recall')
    for (const id of ['A', 'B', 'C', 'D']) {
      const answer = submitStagedLearningFinalAnswer(final, true)
      expect(answer.result.expectedId).toBe(id)
      final = answer.state
    }
    expect(final.phase).toBe('complete')
  })

  it('supports the initial Final recall shortcut, Back, and confirmed gate skip', () => {
    const initial = create(track)
    const moved = moveStagedLearningWalkthrough(initial, 1)
    const later = { ...initial, stageIndex: 1 }
    expect(jumpStagedLearningToFinalRecall(moved)).toBe(moved)
    expect(jumpStagedLearningToFinalRecall(later)).toBe(later)
    expect(skipStagedLearningFinalRecall(initial)).toBe(initial)
    const gate = jumpStagedLearningToFinalRecall(initial)
    expect(gate.stageIndex).toBe(gate.plan.length - 1)
    expect(gate.plan[gate.stageIndex]?.kind).toBe('final')
    expect(gate).toMatchObject({
      phase: 'final-gate', ordered: null, finalScopeReady: false, finalRecallOrigin: 'initial-walkthrough',
      recognition: null, practice: null,
    })
    expect(currentStagedLearningIds(gate)).toEqual(initial.countryIds)
    expect(backStagedLearning(gate, random)).toEqual(initial)
    expect(skipStagedLearning(gate, random)).toBe(gate)
    expect(skipStagedLearningFinalRecall(gate)).toMatchObject({ phase: 'complete', ordered: null })
    const final = startStagedLearningFinalRecall(gate)
    expect(final).toMatchObject({
      phase: 'final-recall', finalRecallOrigin: null, ordered: { order: ['A', 'B', 'C', 'D'], rewindOnError: 2 },
    })
    expect(skipStagedLearningFinalRecall(final)).toBe(final)
  })

  it('rewinds for repair, restarts the clean pass, and restarts recall from the gate after Back', () => {
    const initial = createStagedLearningFlow({ track, countryIds: ['C', 'B', 'A'], maximum: 3, schedulerSettings: settings, rewindOnError: 1 })
    const gate = jumpStagedLearningToFinalRecall(initial)
    let final = startStagedLearningFinalRecall(gate)
    final = submitStagedLearningFinalAnswer(final, true).state
    final = submitStagedLearningFinalAnswer(final, true).state
    final = submitStagedLearningFinalAnswer(final, false).state
    expect(final.ordered).toMatchObject({ mode: 'repair', currentIndex: 1 })
    const repairing = final
    final = submitStagedLearningFinalAnswer(final, true).state
    const repaired = submitStagedLearningFinalAnswer(final, true)
    expect(repaired.result).toMatchObject({ expectedId: 'A', restartedCleanPass: true, completedNow: false })
    expect(repaired.state.ordered).toMatchObject({ mode: 'clean', currentIndex: 0 })
    const backed = backStagedLearning(repairing, random)
    expect(backed).toMatchObject({ phase: 'final-gate', ordered: null, finalRecallOrigin: null })
    expect(startStagedLearningFinalRecall(backed).ordered).toMatchObject({ mode: 'clean', currentIndex: 0, rewindOnError: 1 })
  })

  it('retains the existing empty and missing-stage fallbacks', () => {
    const empty = create(track, [])
    expect(empty.plan).toEqual([])
    expect(currentStagedLearningIds(empty)).toEqual([])
    expect(continueStagedLearningWalkthrough(empty, random)).toBe(empty)
    expect(jumpStagedLearningToFinalRecall(empty)).toBe(empty)
    expect(moveStagedLearningWalkthrough(empty, 1).walkthroughIndex).toBe(0)
    expect(advanceStagedLearningPlan(empty, random)).toMatchObject({
      phase: 'final-gate', stageIndex: track === 'countries' ? 0 : 1, practice: null, finalScopeReady: false,
    })
    const ready = completePractice(startSetPractice(create(track, ['A'])))
    const truncated = { ...ready, plan: ready.plan.slice(0, 1) }
    const gate = advanceStagedLearningPlan(truncated, random)
    expect(gate.phase).toBe('final-gate')
    expect(gate.stageIndex).toBe(track === 'countries' ? 0 : 1)
    expect(gate.practice).toBe(track === 'countries' ? ready.practice : null)
    expect(gate.finalScopeReady).toBe(track === 'countries')
    expect(currentStagedLearningIds(gate)).toEqual(['A'])
  })

  it('rejects submissions outside the active phase even when a scheduler is retained', () => {
    const initial = create(track, ['A'])
    const ready = completePractice(startSetPractice(initial))
    expect(ready.practice).not.toBeNull()
    expect(() => submitStagedLearningPractice(ready, true, 100, random)).toThrow('practice is not active')
    expect(() => submitStagedLearningRecognition(initial, true, 100, random)).toThrow('Recognition practice is not active')
    expect(() => submitStagedLearningFinalAnswer(initial, true)).toThrow(/final recall is not active/i)
  })
})

describe('track-specific staged Learning', () => {
  it('keeps Country Find before typed recall, with independent sessions and retained Find progress', () => {
    const initial = create('countries', ['A'])
    const find = skipStagedLearning(initial, random)
    expect(find).toMatchObject({ phase: 'recognition-practice', practice: null, finalScopeReady: false })
    const backed = backStagedLearning(find, random)
    expect(backed).toMatchObject({ phase: 'walkthrough', walkthroughIndex: 0, recognition: null })
    const typedBeforeFindReady = skipStagedLearning(find, random)
    expect(typedBeforeFindReady.phase).toBe('practice')
    expect(backStagedLearning(typedBeforeFindReady, random)).toMatchObject({ phase: 'recognition-practice', recognition: find.recognition, practice: null })
    let found = find
    for (let answer = 0; answer < 32 && found.phase === 'recognition-practice'; answer += 1) {
      found = submitStagedLearningRecognition(found, true, 100, random).state
    }
    expect(found).toMatchObject({ phase: 'recognition-ready', practice: null, finalScopeReady: false })
    expect(backStagedLearning(found, random)).toMatchObject({ phase: 'walkthrough', recognition: found.recognition })
    const resumedFind = startStagedLearningRecognition(found, random)
    expect(resumedFind.phase).toBe('recognition-practice')
    expect(resumedFind.recognition?.round).toBe(found.recognition?.round)
    const typed = skipStagedLearning(found, random)
    expect(typed).toMatchObject({ phase: 'practice', practice: { currentKey: 'A', round: { seq: 0 } } })
    expect(backStagedLearning(typed, random)).toMatchObject({ phase: 'recognition-ready', recognition: found.recognition, practice: null })
    const ready = completePractice(typed)
    expect(startStagedLearningPractice(ready, random).practice?.round.seq).toBe(0)
    const revisiting = backStagedLearning(ready, random)
    expect(revisiting.practice).toBe(ready.practice)
    expect(startStagedLearningRecognition(revisiting, random)).toMatchObject({
      phase: 'recognition-practice', practice: null, recognition: { round: { seq: 0 } },
    })
    const withoutFind = startStagedLearningPractice(initial, random)
    expect(withoutFind.phase).toBe('practice')
    expect(backStagedLearning(withoutFind, random)).toBe(withoutFind)
  })

  it('uses the same checkpoints, Set partition, cumulative Mix and final order for Flags', () => {
    const countryIds = ['NO', 'SE', 'FI', 'IS']
    const initial = createStagedLearningFlow({
      track: 'flags', countryIds, maximum: 3, schedulerSettings: settings,
      flagDistractorIds: [...countryIds, 'JP'],
    })
    let flow = continueStagedLearningWalkthrough(initial, random)
    expect(flow.phase).toBe('recognition-practice')
    expect(flow.recognition?.keys).toEqual(['NO', 'SE'])
    expect(flow.flagOptions).toHaveLength(4)
    expect(flow.flagOptions).toEqual(expect.arrayContaining(['NO', 'SE']))
    for (let answer = 0; answer < 32 && flow.phase === 'recognition-practice'; answer++) {
      flow = submitStagedLearningRecognition(flow, true, 500, random).state
    }
    expect(flow).toMatchObject({ phase: 'recognition-ready', flagOptions: null })
    const resumed = startStagedLearningRecognition(flow, random)
    expect(resumed).toMatchObject({ phase: 'recognition-practice', flagOptions: expect.arrayContaining(['NO', 'SE']) })
    expect(resumed.recognition?.round).toBe(flow.recognition?.round)
    const recall = startStagedLearningPractice(flow, random)
    expect(backStagedLearning(recall, random)).toMatchObject({ phase: 'recognition-ready', recognition: flow.recognition })

    flow = advanceStagedLearningPlan(completePractice(recall), random)
    expect(currentStagedLearningIds(flow)).toEqual(['FI', 'IS'])
    flow = skipStagedLearning(continueStagedLearningWalkthrough(flow, random), random)
    flow = advanceStagedLearningPlan(completePractice(flow), random)
    expect(flow.phase).toBe('combined-practice')
    expect(flow.practice?.keys).toEqual(countryIds)
    flow = advanceStagedLearningPlan(completePractice(flow), random)
    expect(flow).toMatchObject({ phase: 'final-recall', ordered: { order: countryIds } })
    expect(startStagedLearningFinalRecall(jumpStagedLearningToFinalRecall(initial)).ordered?.order).toEqual(countryIds)
  })

  it.each([['TD'], ['TD', 'RO']])('bypasses recognition when every usable flag is indistinguishable', (...population) => {
    const initial = createStagedLearningFlow({
      track: 'flags', countryIds: ['TD'], maximum: 3, schedulerSettings: settings,
      flagDistractorIds: population,
    })
    const recall = continueStagedLearningWalkthrough(initial, random)
    expect(recall).toMatchObject({ phase: 'practice', recognition: null, flagOptions: null })
    expect(backStagedLearning(recall, random).phase).toBe('walkthrough')
  })

  it('starts Capital typed practice directly, rejects Find, and backs up to walkthrough', () => {
    const initial = create('capitals', ['A', 'B'])
    const walkthrough = moveStagedLearningWalkthrough(initial, 1)
    expect(startStagedLearningRecognition(walkthrough, random)).toBe(walkthrough)
    const practice = skipStagedLearning(walkthrough, random)
    expect(practice).toMatchObject({ phase: 'practice', recognition: null })
    expect(backStagedLearning(practice, random)).toEqual(initial)
    const ready = completePractice(practice)
    expect(ready).toMatchObject({ phase: 'set-ready', recognition: null })
    expect(startStagedLearningPractice(ready, random)).toBe(ready)
  })
})
