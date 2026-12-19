import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { getCountryFlagUrl } from '@/features/world-countries/data/countryFlags'
import { createRecallSession, type RecallSessionState } from '@/features/world-countries/learning/recallSession'
import { summarizeRecallAnswers, type RecallResultSummary } from '@/features/world-countries/learning/recallSummary'
import type { RecallSkill } from '@/features/world-countries/learning/recallTargets'
import { createFlagOptions, hasFlagDistractor } from '@/features/world-countries/learning/flagRecognition'
import { shuffleItems } from '@/core/shuffleItems'
import { snapshotPracticeCountries } from './practiceRunUtils'
import { getActiveSimilarFlagIds } from './similarFlagGroups'

export type PracticeRecallOutcome = 'exact' | 'fuzzy' | 'incorrect' | 'revealed'

type PracticeQuizRecallSkill = Extract<RecallSkill, 'country-to-capital' | 'capital-to-country' | 'flag-to-country'>

/** Flag selection is transient and has no durable recall skill. */
export type PracticeQuizDirection = PracticeQuizRecallSkill | 'country-to-flag'
export type PracticeFlagOptionMode = 'standard' | 'similar'

export type PracticeFlagSelectionAnswer = {
  countryId: CountryId
  skill: 'country-to-flag'
  submittedAnswer?: never
} & (
  | { outcome: 'exact' | 'incorrect'; selectedCountryId: CountryId }
  | { outcome: 'revealed'; selectedCountryId?: never }
)

export type PracticeRecallAnswer = PracticeFlagSelectionAnswer | {
  countryId: CountryId
  skill: PracticeQuizRecallSkill
  outcome: PracticeRecallOutcome
  submittedAnswer?: string
  selectedCountryId?: never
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
  skill: PracticeQuizDirection
  questionCount: PracticeQuestionCount
  scopeLabel: string
  fuzzyMatching: boolean
  session: RecallSessionState<PracticeQuizDirection>
  flagSelection: PracticeFlagSelection | null
}

interface PracticeFlagSelection {
  optionMode: PracticeFlagOptionMode
  scopeCountries: readonly Country[]
  activeCountriesById: ReadonlyMap<CountryId, Country>
  optionsByTarget: ReadonlyMap<CountryId, readonly CountryId[]>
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

export function getEligiblePracticeFlagTargets(
  scopeCountries: readonly Country[],
  activeCountries: readonly Country[],
  skill: 'flag-to-country' | 'country-to-flag',
  flagOptionMode: PracticeFlagOptionMode = 'standard',
): Country[] {
  const activeFlagIds = new Set(activeCountries.filter(country => getCountryFlagUrl(country.id)).map(country => country.id))
  const eligibleIds = [...activeFlagIds]
  return scopeCountries.filter(country => {
    if (!activeFlagIds.has(country.id)) return false
    if (skill === 'flag-to-country') return true
    const distractorIds = flagOptionMode === 'similar'
      ? getActiveSimilarFlagIds(country.id, activeFlagIds)
      : eligibleIds
    return hasFlagDistractor(country.id, distractorIds)
  })
}

/** Create a randomized, snapshot-based single-direction Practice Quiz run. */
export function createPracticeQuizRun({
  scopeCountries,
  activeCountries = scopeCountries,
  questionCount,
  skill,
  flagOptionMode = 'standard',
  countryIds,
  random = Math.random,
  scopeLabel,
  fuzzyMatching = false,
}: {
  scopeCountries: readonly Country[]
  activeCountries?: readonly Country[]
  questionCount: PracticeQuestionCount
  skill: PracticeQuizDirection
  flagOptionMode?: PracticeFlagOptionMode
  scopeLabel?: string
  fuzzyMatching?: boolean
  /** Supplied only by Retry missed; it bypasses the configured count. */
  countryIds?: readonly CountryId[]
  random?: () => number
}): PracticeQuizRun | null {
  const flagQuiz = skill === 'flag-to-country' || skill === 'country-to-flag'
  const eligibleCountries = flagQuiz ? getEligiblePracticeFlagTargets(scopeCountries, activeCountries, skill, flagOptionMode) : scopeCountries
  const scopeSnapshot = snapshotPracticeCountries(eligibleCountries)
  const countriesById = new Map(scopeSnapshot.map(country => [country.id, country]))

  const eligibleIds = countryIds
    ? [...new Set(countryIds)].filter(id => countriesById.has(id))
    : [...countriesById.keys()]
  if (eligibleIds.length === 0) return null

  const randomizedIds = shuffleItems(eligibleIds, random)
  const selectedIds = countryIds
    ? randomizedIds
    : randomizedIds.slice(0, questionCount === 'all' ? randomizedIds.length : Math.min(questionCount, randomizedIds.length))
  const countries = selectedIds.map(id => countriesById.get(id)!)
  let flagSelection: PracticeFlagSelection | null = null
  if (skill === 'country-to-flag') {
    const activeSnapshot = snapshotPracticeCountries(activeCountries.filter(country => getCountryFlagUrl(country.id)))
    const activeCountriesById = new Map(activeSnapshot.map(country => [country.id, country]))
    const activeFlagIds = new Set(activeCountriesById.keys())
    const scopeIds = [...countriesById.keys()]
    const fallbackIds = flagOptionMode === 'similar'
      ? []
      : activeSnapshot.filter(country => !countriesById.has(country.id)).map(country => country.id)
    const optionsByTarget = new Map<CountryId, readonly CountryId[]>()
    for (const id of selectedIds) {
      const preferredIds = flagOptionMode === 'similar' ? getActiveSimilarFlagIds(id, activeFlagIds) : scopeIds
      const options = createFlagOptions(id, preferredIds, fallbackIds, random)
      if (!options) return null
      optionsByTarget.set(id, options)
    }
    flagSelection = {
      optionMode: flagOptionMode,
      scopeCountries: scopeSnapshot,
      activeCountriesById,
      optionsByTarget,
    }
  }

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
    scopeLabel: scopeLabel ?? inferPracticeScopeLabel(scopeSnapshot),
    fuzzyMatching,
    session,
    flagSelection,
  }
}

export function createPracticeQuizRetryRun(
  run: PracticeQuizRun,
  countryIds: readonly CountryId[],
  random = Math.random,
): PracticeQuizRun | null {
  return createPracticeQuizRun({
    scopeCountries: run.flagSelection?.scopeCountries ?? run.countries,
    activeCountries: run.flagSelection ? [...run.flagSelection.activeCountriesById.values()] : undefined,
    skill: run.skill,
    flagOptionMode: run.flagSelection?.optionMode,
    questionCount: 'all',
    countryIds: countryIds.filter(id => run.countryIds.includes(id)),
    scopeLabel: run.scopeLabel,
    fuzzyMatching: run.fuzzyMatching,
    random,
  })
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
): RecallResultSummary<PracticeQuizDirection> {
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

function inferPracticeScopeLabel(countries: readonly Country[]): string {
  const continents = [...new Set(countries.map(country => country.continent))]
  return continents.length === 1 ? continents[0]! : 'World'
}
