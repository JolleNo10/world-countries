import { describe, expect, it, vi } from 'vitest'
import { countries } from '@/features/world-countries/data/countries'
import {
  createPracticeQuizRun,
  createPracticeQuizRetryRun,
  getDefaultPracticeQuestionCount,
  getPracticeMissedCountryIds,
  normalizePracticeQuestionCount,
  summarizePracticeAnswers,
} from './practiceRun'

const countriesWithIds = (...ids: string[]) => ids.map(id => countries.find(country => country.id === id)!)

describe('World Countries Practice runs', () => {
  it('uses the default count rule and normalizes invalid choices', () => {
    expect(getDefaultPracticeQuestionCount(20)).toBe(20)
    expect(getDefaultPracticeQuestionCount(10)).toBe(10)
    expect(getDefaultPracticeQuestionCount(9)).toBe('all')
    expect(normalizePracticeQuestionCount(50, 12)).toBe(10)
    expect(normalizePracticeQuestionCount(20, 7)).toBe('all')
  })

  it('creates a unique randomized subset and snapshots answer records', () => {
    const scope = countries.slice(0, 12)
    const run = createPracticeQuizRun({ scopeCountries: scope, questionCount: 10, skill: 'country-to-capital', random: () => 0 })

    expect(run?.countryIds).toHaveLength(10)
    expect(new Set(run?.countryIds).size).toBe(10)
    expect(run?.session.skills).toEqual(['country-to-capital'])
    expect(run?.countries[0]).not.toBe(scope[0])
  })

  it('retries exactly the unique missed Countries in original run order', () => {
    const run = createPracticeQuizRun({ scopeCountries: countries.slice(0, 3), questionCount: 'all', skill: 'country-to-capital', random: () => 0 })!
    const answers = [
      { countryId: run.countryIds[2]!, skill: 'country-to-capital' as const, outcome: 'incorrect' as const, submittedAnswer: 'Wrong' },
      { countryId: run.countryIds[0]!, skill: 'country-to-capital' as const, outcome: 'revealed' as const },
      { countryId: run.countryIds[2]!, skill: 'country-to-capital' as const, outcome: 'incorrect' as const, submittedAnswer: 'Again' },
    ]

    expect(getPracticeMissedCountryIds(run, answers)).toEqual([run.countryIds[0], run.countryIds[2]])
    expect(summarizePracticeAnswers(answers).correct).toBe(0)
  })

  it('creates and retries a Capital → Country run without losing its direction', () => {
    const run = createPracticeQuizRun({ scopeCountries: countries.slice(0, 3), questionCount: 'all', skill: 'capital-to-country', random: () => 0 })!
    const answers = [{ countryId: run.countryIds[0]!, skill: 'capital-to-country' as const, outcome: 'incorrect' as const }]
    const missedCountryIds = getPracticeMissedCountryIds(run, answers)
    const retry = createPracticeQuizRun({ scopeCountries: run.countries, countryIds: missedCountryIds, questionCount: 'all', skill: run.skill, random: () => 0 })!

    expect(run.skill).toBe('capital-to-country')
    expect(run.session.skills).toEqual(['capital-to-country'])
    expect(retry.skill).toBe('capital-to-country')
    expect(retry.session.skills).toEqual(['capital-to-country'])
    expect(retry.countryIds).toEqual(missedCountryIds)
  })

  it('constructs unique Flag recall targets from the active scope with existing question counts', () => {
    const activeCountries = countries.slice(0, 60)
    const scopeCountries = [...activeCountries, activeCountries[0]!, countries[60]!]
    for (const count of [10, 20, 50, 'all'] as const) {
      const run = createPracticeQuizRun({ scopeCountries, activeCountries, questionCount: count, skill: 'flag-to-country', random: () => 0 })!
      expect(run.session.skills).toEqual(['flag-to-country'])
      expect(run.countryIds).toHaveLength(count === 'all' ? activeCountries.length : count)
      expect(new Set(run.countryIds).size).toBe(run.countryIds.length)
      expect(run.countryIds.every(id => activeCountries.some(country => country.id === id))).toBe(true)
      expect(run.flagSelection).toBeNull()
    }
  })

  it('draws selection options from the complete launch scope before using active fallback Countries', () => {
    const scopeCountries = countries.slice(0, 12)
    const activeCountries = countries.slice(0, 16)
    const run = createPracticeQuizRun({ scopeCountries, activeCountries, questionCount: 10, skill: 'country-to-flag', random: () => 0.999 })!
    const flagSelection = run.flagSelection!
    expect(run.session.skills).toEqual(['country-to-flag'])
    expect(run.countryIds).toHaveLength(10)
    expect(flagSelection.activeCountriesById.size).toBe(16)
    for (const [target, options] of flagSelection.optionsByTarget) {
      expect(options).toHaveLength(4)
      expect(options.filter(id => id === target)).toHaveLength(1)
      expect(new Set(options).size).toBe(4)
      expect(options.every(id => scopeCountries.some(country => country.id === id))).toBe(true)
    }

    const target = run.countryIds[0]!
    const retryRandom = vi.fn(() => 0.999).mockReturnValueOnce(0)
    const retry = createPracticeQuizRetryRun(run, [target], retryRandom)!
    const retryOptions = retry.flagSelection!.optionsByTarget.get(target)!
    expect(retry.skill).toBe(run.skill)
    expect(retry.countryIds).toEqual([target])
    expect(retryOptions).toHaveLength(4)
    expect(retryOptions).not.toEqual(flagSelection.optionsByTarget.get(target))
    expect(retryOptions.some(id => !run.countryIds.includes(id))).toBe(true)
    expect(retry.flagSelection!.activeCountriesById).toEqual(flagSelection.activeCountriesById)
  })

  it('fills small scopes with active flags and excludes indistinguishable pairs from the entire grid', () => {
    const scopeCountries = countriesWithIds('NO', 'RO', 'TD', 'SE')
    const activeCountries = countriesWithIds('NO', 'RO', 'TD', 'IS')
    const run = createPracticeQuizRun({ scopeCountries, activeCountries, questionCount: 'all', skill: 'country-to-flag', random: () => 0 })!

    expect(run.countryIds).toHaveLength(3)
    expect(run.countryIds).not.toContain('SE')
    for (const [target, options] of run.flagSelection!.optionsByTarget) {
      expect(options).toHaveLength(3)
      expect(options).toEqual(expect.arrayContaining([target, 'IS']))
      expect(options.includes('RO') && options.includes('TD')).toBe(false)
      expect(options).not.toContain('SE')
    }
    const onlyIndistinguishable = countriesWithIds('RO', 'TD')
    expect(createPracticeQuizRun({ scopeCountries: onlyIndistinguishable, questionCount: 'all', skill: 'country-to-flag' })).toBeNull()
    expect(createPracticeQuizRun({ scopeCountries: countriesWithIds('NO'), questionCount: 'all', skill: 'country-to-flag' })).toBeNull()
  })

  it('commits the fuzzy-matching setting and scope label for replay', () => {
    const run = createPracticeQuizRun({ scopeCountries: countries.slice(0, 2), questionCount: 'all', skill: 'country-to-capital', scopeLabel: 'Europe', fuzzyMatching: true })!
    const retry = createPracticeQuizRetryRun(run, [run.countryIds[0]!], () => 0)!

    expect(run.scopeLabel).toBe('Europe')
    expect(run.fuzzyMatching).toBe(true)
    expect(retry.scopeLabel).toBe('Europe')
    expect(retry.fuzzyMatching).toBe(true)
  })

  it('scores exact and fuzzy answers while keeping incorrect and revealed answers missed', () => {
    const summary = summarizePracticeAnswers([
      { countryId: 'NO', skill: 'country-to-capital', outcome: 'exact' },
      { countryId: 'SE', skill: 'country-to-capital', outcome: 'fuzzy' },
      { countryId: 'FI', skill: 'country-to-capital', outcome: 'incorrect' },
      { countryId: 'DK', skill: 'country-to-capital', outcome: 'revealed' },
    ])

    expect(summary.correct).toBe(2)
    expect(summary.accuracy).toBe(50)
    expect(summary.bySkill.get('country-to-capital')).toMatchObject({ attempts: 4, correct: 2, incorrect: 2, accuracy: 50 })
  })
})
