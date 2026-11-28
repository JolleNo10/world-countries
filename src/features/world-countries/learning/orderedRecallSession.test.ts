import { describe, expect, it } from 'vitest'
import { createOrderedRecallSession, submitOrderedRecall } from './orderedRecallSession'

describe('ordered recall session', () => {
  it('starts at the first item and advances on correct answers', () => {
    let state = createOrderedRecallSession({ order: ['A', 'B', 'C'], rewindOnError: 2 })
    expect(state).toMatchObject({ currentIndex: 0, promptSequence: 0 })
    state = submitOrderedRecall(state, 'A').state
    expect(state).toMatchObject({ currentIndex: 1, promptSequence: 1 })
  })

  it('rewinds two positions and enters repair mode on an error', () => {
    let state = createOrderedRecallSession({ order: ['A', 'B', 'C', 'D'], rewindOnError: 2 })
    state = submitOrderedRecall(state, 'A').state
    state = submitOrderedRecall(state, 'B').state
    state = submitOrderedRecall(state, 'C').state
    const error = submitOrderedRecall(state, 'wrong')
    expect(error.correct).toBe(false)
    expect(error.expectedId).toBe('D')
    expect(error.state.currentIndex).toBe(1)
    expect(error.state.mode).toBe('repair')
  })

  it.each([
    { rewindOnError: 2, repairIndex: 0 },
    { rewindOnError: 0, repairIndex: 1 },
  ])('creates distinct occurrences at an unchanged repair index $repairIndex', ({ rewindOnError, repairIndex }) => {
    let state = createOrderedRecallSession({ order: ['A', 'B'], rewindOnError })
    state = submitOrderedRecall(state, true).state
    for (const promptSequence of [2, 3, 4]) {
      const result = submitOrderedRecall(state, false)
      expect(result.state).toMatchObject({ currentIndex: repairIndex, mode: 'repair', promptSequence })
      state = result.state
    }
  })

  it('keeps the same state for submissions against empty, invalid, or completed sessions', () => {
    const state = createOrderedRecallSession({ order: ['A'], rewindOnError: 2 })
    const completed = submitOrderedRecall(state, true).state
    expect(completed).toMatchObject({ completed: true, promptSequence: 0 })
    for (const ignored of [completed, { ...state, currentIndex: 1 }, createOrderedRecallSession({ order: [], rewindOnError: 2 })]) {
      expect(submitOrderedRecall(ignored, true).state).toBe(ignored)
    }
  })

  it('requires a new clean pass after repair reaches the end', () => {
    let state = createOrderedRecallSession({ order: ['A', 'B'], rewindOnError: 2 })
    state = submitOrderedRecall(state, 'wrong').state
    state = submitOrderedRecall(state, 'A').state
    const restart = submitOrderedRecall(state, 'B')
    expect(restart.restartedCleanPass).toBe(true)
    expect(restart.completedNow).toBe(false)
    expect(restart.state.currentIndex).toBe(0)
    expect(restart.state).toMatchObject({ mode: 'clean', promptSequence: 3 })
    const first = submitOrderedRecall(restart.state, 'A').state
    const complete = submitOrderedRecall(first, 'B')
    expect(complete.completedNow).toBe(true)
  })

  it('an error during the restarted clean pass re-enters repair mode', () => {
    // Three countries; error at start rewinds to index 0, then repair completes the sequence.
    let state = createOrderedRecallSession({ order: ['A', 'B', 'C'], rewindOnError: 2 })
    // Initial error → repair mode, rewound to index 0
    state = submitOrderedRecall(state, false).state
    expect(state.mode).toBe('repair')
    expect(state.currentIndex).toBe(0)
    // Complete the repair pass (A → B → C) → restarts a clean pass
    state = submitOrderedRecall(state, 'A').state
    state = submitOrderedRecall(state, 'B').state
    const restart = submitOrderedRecall(state, 'C')
    expect(restart.restartedCleanPass).toBe(true)
    expect(restart.state.mode).toBe('clean')
    expect(restart.state.currentIndex).toBe(0)
    // Error mid clean pass → must re-enter repair, not complete
    state = submitOrderedRecall(restart.state, 'A').state
    const midPassError = submitOrderedRecall(state, false)
    expect(midPassError.correct).toBe(false)
    expect(midPassError.completedNow).toBe(false)
    expect(midPassError.state.mode).toBe('repair')
  })
})
