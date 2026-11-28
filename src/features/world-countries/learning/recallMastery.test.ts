import { describe, expect, it } from 'vitest'
import {
  deriveAtomicRecallProgress,
  evaluateAtomicRecallProgress,
} from './recallMastery'
import { recallTargetIdFor } from './recallTargets'

const itemId = recallTargetIdFor('NO', 'location-to-country')
const flagItemId = recallTargetIdFor('NO', 'flag-to-country')

function attempt(
  at: number,
  localDate: string,
  attemptType: string | undefined,
  ok = true,
) {
  return {
    at,
    ok,
    ms: 500,
    localDate,
    evidenceKind: 'recall' as const,
    ...(attemptType === undefined ? {} : { attemptType }),
  }
}

describe('World Countries atomic mastery evaluation', () => {
  it('counts explicit Flag Learning as acquisition and recognition as non-qualifying performance', () => {
    const learning = [
      attempt(1, '2026-09-01', 'learning'),
      attempt(2, '2026-09-02', 'learning'),
      attempt(3, '2026-09-03', 'learning', false),
    ]
    const acquisition = evaluateAtomicRecallProgress(flagItemId, learning)
    expect(acquisition.steps.map(step => step.evaluatedAs)).toEqual(['acquisition', 'acquisition', 'acquisition'])
    expect(acquisition.progress).toMatchObject({ proficiency: 'learned', mastered: false, hasEverMastered: false })
    expect(acquisition.masteryQualifyingRecallDates).toEqual([])

    const recognition = ['2026-09-04', '2026-09-05', '2026-09-06'].map((date, index) => ({
      ...attempt(index + 4, date, 'review'),
      evidenceKind: 'recognition' as const,
    }))
    const combined = evaluateAtomicRecallProgress(flagItemId, [...learning, ...recognition])
    expect(combined.masteryQualifyingRecallDates).toEqual([])
    expect(combined.progress).toMatchObject({ proficiency: 'strong', mastered: false, hasEverMastered: false })
  })

  it('masters Flag recall across local dates and applies the shared lapse and recovery rules', () => {
    const evidence = [
      attempt(1, '2026-09-01', 'review'),
      attempt(2, '2026-09-01', 'review'),
      attempt(3, '2026-09-02', 'strengthen'),
      attempt(4, '2026-09-03', 'drill'),
      attempt(5, '2026-09-04', 'learning', false),
      attempt(6, '2026-09-05', 'review', false),
      attempt(7, '2026-09-05', 'review'),
      attempt(8, '2026-09-06', 'review'),
    ]
    const mastered = evaluateAtomicRecallProgress(flagItemId, evidence.slice(0, 5))
    expect(mastered.progress).toMatchObject({ mastered: true, hasEverMastered: true })
    expect(mastered.masteryQualifyingRecallDates).toEqual(['2026-09-01', '2026-09-02', '2026-09-03'])
    expect(deriveAtomicRecallProgress(flagItemId, evidence.slice(0, 7))).toMatchObject({
      proficiency: 'strong', mastered: false, hasEverMastered: true,
    })
    expect(deriveAtomicRecallProgress(flagItemId, evidence)).toMatchObject({ mastered: true, hasEverMastered: true })
  })

  it('infers historical acquisition only for Country and Capital core targets', () => {
    const evidence = [
      attempt(1, '2026-09-01', undefined),
      attempt(2, '2026-09-01', 'legacy'),
      attempt(3, '2026-09-02', 'legacy'),
      attempt(4, '2026-09-03', 'legacy'),
    ]
    for (const skill of ['location-to-country', 'country-to-capital'] as const) {
      const result = evaluateAtomicRecallProgress(recallTargetIdFor('NO', skill), evidence)
      expect(result.steps.map(step => step.evaluatedAs)).toEqual(['acquisition', 'acquisition', 'performance', 'performance'])
      expect(result.progress.mastered).toBe(false)
    }
    const flags = evaluateAtomicRecallProgress(flagItemId, evidence)
    expect(flags.steps.every(step => step.evaluatedAs === 'performance')).toBe(true)
    expect(flags.progress.mastered).toBe(true)
  })

  it('keeps a long recognition streak strong without earning mastery dates', () => {
    const evidence = Array.from({ length: 512 }, (_, index) => ({
      ...attempt(index + 1, '2026-09-01', 'review'),
      evidenceKind: 'recognition' as const,
    }))
    expect(deriveAtomicRecallProgress(itemId, evidence)).toMatchObject({
      correct: 512, consecutiveCorrect: 512, proficiency: 'strong', mastered: false, hasEverMastered: false,
    })
  })

  it('keeps successes across repeated same-date failures and resets at a new boundary', () => {
    const evidence = [
      attempt(1, '2026-09-01', 'learning'),
      attempt(2, '2026-09-02', 'legacy', false),
      attempt(3, '2026-09-02', 'review'),
      attempt(4, '2026-09-02', 'review', false),
      { ...attempt(5, '2026-09-02', 'review'), evidenceKind: 'recognition' as const },
      attempt(6, '2026-09-03', 'review', false),
      attempt(7, '2026-09-04', 'review'),
      attempt(8, '2026-09-05', 'review'),
      attempt(9, '2026-09-06', 'review'),
      attempt(10, '2026-09-07', 'review', false),
      attempt(11, '2026-09-08', 'review'),
    ]

    const evaluation = evaluateAtomicRecallProgress(itemId, evidence)
    expect(evaluation.steps.map(step => step.proficiencyAfter)).toEqual([
      'learned', 'weak', 'developing', 'developing', 'strong',
      'developing', 'developing', 'strong', 'mastered', 'strong', 'mastered',
    ])
    expect(evaluation.masteryQualifyingRecallDates).toEqual(['2026-09-08'])
    expect(evaluation.progress).toEqual(deriveAtomicRecallProgress(itemId, evidence))
  })

  it('treats all Legacy evidence as performance once explicit Learning exists', () => {
    const developing = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'learning'),
      attempt(2, '2026-09-02', 'legacy'),
    ])
    const strong = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'learning'),
      attempt(2, '2026-09-02', 'legacy'),
      attempt(3, '2026-09-03', 'legacy'),
    ])
    const mastered = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'learning'),
      attempt(2, '2026-09-02', 'legacy'),
      attempt(3, '2026-09-03', 'legacy'),
      attempt(4, '2026-09-04', 'legacy'),
    ])

    expect(developing.proficiency).toBe('developing')
    expect(strong.proficiency).toBe('strong')
    expect(mastered.proficiency).toBe('mastered')
    expect(mastered.hasEverMastered).toBe(true)
  })

  it('keeps the first Legacy cluster as acquisition when Learning is absent', () => {
    const developing = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'legacy'),
      attempt(2, '2026-09-02', 'legacy'),
    ])
    const strong = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'legacy'),
      attempt(2, '2026-09-02', 'legacy'),
      attempt(3, '2026-09-03', 'legacy'),
    ])
    const mastered = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'legacy'),
      attempt(2, '2026-09-02', 'legacy'),
      attempt(3, '2026-09-03', 'legacy'),
      attempt(4, '2026-09-04', 'legacy'),
    ])

    expect(developing.proficiency).toBe('developing')
    expect(strong.proficiency).toBe('strong')
    expect(mastered.proficiency).toBe('mastered')
  })

  it('applies the same explicit Learning rule independently to Capital targets', () => {
    const capitalId = recallTargetIdFor('NO', 'country-to-capital')
    const progress = deriveAtomicRecallProgress(capitalId, [
      attempt(1, '2026-09-01', 'learning'),
      attempt(2, '2026-09-02', 'legacy'),
      attempt(3, '2026-09-03', 'legacy'),
    ])

    expect(progress.proficiency).toBe('strong')
  })

  it('treats a later Legacy failure as performance, while Learning failures remain acquisition-only', () => {
    const performanceFailure = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'learning'),
      attempt(2, '2026-09-02', 'legacy'),
      attempt(3, '2026-09-03', 'legacy'),
      attempt(4, '2026-09-04', 'legacy', false),
    ])
    const learningFailure = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'learning', false),
      attempt(2, '2026-09-02', 'learning', true),
    ])

    expect(performanceFailure.proficiency).toBe('developing')
    expect(learningFailure.proficiency).toBe('learned')
  })

  it('keeps untyped and unknown provenance on the Legacy compatibility path', () => {
    const untyped = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', undefined),
      attempt(2, '2026-09-02', undefined),
    ])
    const unknown = deriveAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', 'future-activity'),
      attempt(2, '2026-09-02', 'future-activity'),
    ])

    expect(untyped.proficiency).toBe('developing')
    expect(unknown.proficiency).toBe('developing')
  })

  it('returns an evaluator-owned trace using the complete-history classification', () => {
    const attempts = [
      attempt(1, '2026-09-01', 'learning'),
      attempt(2, '2026-09-02', 'legacy'),
      attempt(3, '2026-09-03', 'legacy'),
      attempt(4, '2026-09-04', 'legacy'),
    ]
    const evaluation = evaluateAtomicRecallProgress(itemId, attempts)
    const progress = deriveAtomicRecallProgress(itemId, attempts)

    expect(evaluation.progress).toEqual(progress)
    expect(evaluation.steps.map(step => [step.evaluatedAs, step.proficiencyAfter, step.masteredAfter])).toEqual([
      ['acquisition', 'learned', false],
      ['performance', 'developing', false],
      ['performance', 'strong', false],
      ['performance', 'mastered', true],
    ])
    expect(evaluation.steps.map(step => step.masteryEligibleRecall)).toEqual([false, true, true, true])
    expect(evaluation.masteryQualifyingRecallDates).toEqual([
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
    ])
  })

  it('shows raw missing provenance separately from effective Legacy classification', () => {
    const evaluation = evaluateAtomicRecallProgress(itemId, [
      attempt(1, '2026-09-01', undefined),
      attempt(2, '2026-09-02', 'legacy'),
    ])

    expect(evaluation.steps[0]).toMatchObject({
      attemptType: undefined,
      effectiveAttemptType: 'legacy',
      evaluatedAs: 'acquisition',
    })
    expect(evaluation.steps[1]).toMatchObject({
      attemptType: 'legacy',
      effectiveAttemptType: 'legacy',
      evaluatedAs: 'performance',
    })
  })
})
