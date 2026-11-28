import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { createRecallSession, type RecallSessionState } from '@/features/world-countries/learning/recallSession'
import { summarizeRecallAnswers, type RecallResultSummary } from '@/features/world-countries/learning/recallSummary'
import type { RecallSkill } from '@/features/world-countries/learning/recallTargets'
import { snapshotPracticeCountries, shufflePracticeItems } from './practiceRunUtils'

export type PracticeRecallOutcome = 'exact' | 'fuzzy' | 'incorrect' | 'revealed'

/** Recall skills supported by the single-answer Practice Quiz seam. */
export type PracticeQuizSkill = Extract<RecallSkill, 'country-to-capital' | 'capital-to-country'>

export interface PracticeRecallAnswer {
  countryId: CountryId
  skill: PracticeQuizSkill
  outcome: PracticeRecallOutcome
  submittedAnswer?: string
}

/** Shape accepted by the existing map-backed Practice results surface. */
export interface PracticeResultAnswer {
  countryId: CountryId
  skill: RecallSkill
  correct: boolean
  answer?: string
  submittedAnswer?: string
}

export type PracticeQuestionCount = 10 | 20 | 50 | 'all'

export const PRACTICE_QUESTION_COUNTS: readonly PracticeQuestionCount[] = [10, 20, 50, 'all']

export interface PracticeQuizRun {
  countries: readonly Country[]
  countryIds: readonly CountryId[]
  skill: PracticeQuizSkill
  questionCount: PracticeQuestionCount
  session: RecallSessionState
}

export function getDefaultPracticeQuestionCount(countryCount: number): PracticeQuestionCount {
  if (countryCount >= 20) return 20
  if (countryCount >= 10) return 10
  return 'all'
}

export function isPracticeQuestionCountValid(
  questionCount: PracticeQuestionCount,
  countryCount: number,
): boolean {
  return questionCount === 'all' || questionCount <= countryCount
}

export function normalizePracticeQuestionCount(
  questionCount: PracticeQuestionCount,
  countryCount: number,
): PracticeQuestionCount {
  return isPracticeQuestionCountValid(questionCount, countryCount)
    ? questionCount
    : getDefaultPracticeQuestionCount(countryCount)
}

/** Create a randomized, snapshot-based single-skill Practice Quiz run. */
export function createPracticeQuizRun({
  scopeCountries,
  questionCount,
  skill,
  countryIds,
  random = Math.random,
}: {
  scopeCountries: readonly Country[]
  questionCount: PracticeQuestionCount
  skill: PracticeQuizSkill
  /** Supplied only by Retry missed; it bypasses the configured count. */
  countryIds?: readonly CountryId[]
  random?: () => number
}): PracticeQuizRun | null {
  const countriesById = new Map(snapshotPracticeCountries(scopeCountries).map(country => [country.id, country]))

  const eligibleIds = countryIds
    ? [...new Set(countryIds)].filter(id => countriesById.has(id))
    : [...countriesById.keys()]
  if (eligibleIds.length === 0) return null

  const randomizedIds = shufflePracticeItems(eligibleIds, random)
  const selectedIds = countryIds
    ? randomizedIds
    : randomizedIds.slice(0, questionCount === 'all' ? randomizedIds.length : Math.min(questionCount, randomizedIds.length))
  const countries = selectedIds.map(id => countriesById.get(id)).filter((country): country is Country => country !== undefined)
  if (countries.length === 0) return null

  const session = createRecallSession({
    countryIds: selectedIds,
    countryOrder: selectedIds,
    skills: [skill],
  })
  return {
    countries,
    countryIds: selectedIds,
    skill,
    questionCount: countryIds ? 'all' : questionCount,
    session,
  }
}

export function isPracticeRecallCorrect(outcome: PracticeRecallOutcome): boolean {
  return outcome === 'exact' || outcome === 'fuzzy'
}

export function getPracticeMissedCountryIds(
  run: Pick<PracticeQuizRun, 'countryIds'>,
  answers: readonly PracticeRecallAnswer[],
): CountryId[] {
  const missed = new Set(answers.filter(answer => !isPracticeRecallCorrect(answer.outcome)).map(answer => answer.countryId))
  return run.countryIds.filter(countryId => missed.has(countryId))
}

export function summarizePracticeAnswers(
  answers: readonly PracticeRecallAnswer[],
): RecallResultSummary {
  return summarizeRecallAnswers(answers.map(answer => ({
    countryId: answer.countryId,
    skill: answer.skill,
    correct: isPracticeRecallCorrect(answer.outcome),
  })))
}

export function summarizePracticeResultAnswers(
  answers: readonly PracticeResultAnswer[],
): RecallResultSummary {
  return summarizeRecallAnswers(answers)
}
