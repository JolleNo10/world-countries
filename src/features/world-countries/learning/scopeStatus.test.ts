import { describe, expect, it } from 'vitest'
import type { CountryId } from '@/features/world-countries/data/countries'
import { deriveCountryProgress, deriveRecallProgress } from './recallProgress'
import { CORE_RECALL_SKILLS, recallTargetIdFor, type RecallSkill } from './recallTargets'
import type { WorldCountriesLearningReadiness } from './learningReadiness'
import {
  WORLD_COUNTRIES_STATUSES,
  deriveWorldCountriesScopeStatus,
  deriveWorldCountriesScopeStatusFromCounts,
  countWorldCountriesStatuses,
  type WorldCountriesStatus,
} from './scopeStatus'

function counts(
  partial: Partial<Record<WorldCountriesStatus, number>>,
): Record<WorldCountriesStatus, number> {
  return {
    ...Object.fromEntries(WORLD_COUNTRIES_STATUSES.map(tier => [tier, 0])),
    ...partial,
  } as Record<WorldCountriesStatus, number>
}

describe('deriveWorldCountriesScopeStatus', () => {
  it('reports the highest rung the scope has reached, not its mastery share', () => {
    // One mastered Country outranks the 53 that are further back, which is
    // the whole point: the headline used to read "Mastery 0%" here.
    const status = deriveWorldCountriesScopeStatusFromCounts(
      counts({ complete: 1, strong: 3, NOT_LEARNED: 50 }),
      54,
    )
    expect(status.label).toBe('Mastered')
    expect(status.percent).toBe(2)
    expect(status.countLabel).toBe('1 / 54 Countries fully mastered')
  })

  it('reports a mid-ladder rung when nothing above it has been reached', () => {
    const status = deriveWorldCountriesScopeStatusFromCounts(
      counts({ strong: 2, developing: 8, NOT_LEARNED: 40 }),
      50,
    )
    expect(status.label).toBe('Strong')
    expect(status.percent).toBe(4)
    expect(status.countLabel).toBe('2 / 50 Countries strong')
  })

  it('promotes a full recall rung to the next rung at zero', () => {
    const status = deriveWorldCountriesScopeStatusFromCounts(counts({ strong: 54 }), 54)
    expect(status.label).toBe('Mastered')
    expect(status.percent).toBe(0)
    expect(status.countLabel).toBe('0 / 54 Countries fully mastered')
  })

  it('keeps the top rung at 100% rather than promoting past it', () => {
    const status = deriveWorldCountriesScopeStatusFromCounts(counts({ complete: 54 }), 54)
    expect(status.label).toBe('Mastered')
    expect(status.percent).toBe(100)
    expect(status.countLabel).toBe('54 / 54 Countries fully mastered')
  })

  it('reports an untouched scope as Not learned with no percentage', () => {
    const status = deriveWorldCountriesScopeStatusFromCounts(counts({ NOT_LEARNED: 14 }), 14)
    expect(status.label).toBe('Not learned')
    expect(status.percent).toBeNull()
    expect(status.countLabel).toBe('0 / 14 Countries learned')
  })

  it('reports the Countries learned status with no percentage, full or partial', () => {
    const partial = deriveWorldCountriesScopeStatusFromCounts(
      counts({ COUNTRIES_LEARNED: 12, NOT_LEARNED: 36 }),
      48,
    )
    expect(partial.label).toBe('Countries learned')
    expect(partial.percent).toBeNull()
    expect(partial.countLabel).toBe('12 / 48 Countries learned')

    const full = deriveWorldCountriesScopeStatusFromCounts(counts({ COUNTRIES_LEARNED: 48 }), 48)
    expect(full.label).toBe('Countries learned')
    expect(full.percent).toBeNull()
    expect(full.countLabel).toBe('48 / 48 Countries learned')
  })

  it('reports the Learned status with no percentage and never promotes it to Weak', () => {
    // Learning statuses are milestones rather than a health share. Weak is
    // reached only by failing a recall, so a fully learned scope that has
    // never been reviewed reads "Learned", not "Weak 0%".
    const partial = deriveWorldCountriesScopeStatusFromCounts(
      counts({ learned: 20, COUNTRIES_LEARNED: 10, NOT_LEARNED: 20 }),
      50,
    )
    expect(partial.label).toBe('Learned')
    expect(partial.percent).toBeNull()
    expect(partial.countLabel).toBe('30 / 50 Countries learned')

    const full = deriveWorldCountriesScopeStatusFromCounts(counts({ learned: 50 }), 50)
    expect(full.label).toBe('Learned')
    expect(full.percent).toBeNull()
  })

  it('reports Weak only once a Country has actually failed a recall', () => {
    const status = deriveWorldCountriesScopeStatusFromCounts(
      counts({ weak: 5, learned: 10, NOT_LEARNED: 35 }),
      50,
    )
    expect(status.label).toBe('Weak')
    expect(status.percent).toBe(10)
    expect(status.countLabel).toBe('5 / 50 Countries weak')
  })

  it('never renders a reached rung as 0%', () => {
    // Rounding 1 of 400 down to 0% would be indistinguishable from the empty
    // next rung the promotion rule reports.
    const status = deriveWorldCountriesScopeStatusFromCounts(
      counts({ complete: 1, NOT_LEARNED: 399 }),
      400,
    )
    expect(status.percent).toBe(1)
  })

  it('reports an empty scope as Not learned without dividing by zero', () => {
    const status = deriveWorldCountriesScopeStatusFromCounts(counts({}), 0)
    expect(status.label).toBe('Not learned')
    expect(status.percent).toBeNull()
    expect(status.countLabel).toBe('0 / 0 Countries learned')
  })
})

describe('deriveWorldCountriesScopeStatus over Country evidence', () => {
  function masteredAttempts(countryId: CountryId, skills: readonly RecallSkill[] = CORE_RECALL_SKILLS) {
    return skills.flatMap((skill, skillIndex) =>
      [0, 1, 2, 3].map(day => ({
        itemId: recallTargetIdFor(countryId, skill),
        at: skillIndex * 100 + day + 1,
        ok: true,
        ms: 500,
        evidenceKind: 'recall' as const,
        attemptType: 'review' as const,
        localDate: `2026-08-1${day}`,
      })))
  }

  it('holds a Country on its Learning rung no matter how strong its recall evidence is', () => {
    // Recall health is gated behind the durable Learning ladder, so evidence
    // alone must not promote a Country that has not been learned.
    const recallProgress = deriveRecallProgress(
      { countryIds: ['NO'], skills: CORE_RECALL_SKILLS },
      masteredAttempts('NO'),
    )
    const progressByCountry = new Map([['NO' as CountryId, deriveCountryProgress('NO', recallProgress)]])
    const readiness = new Map<CountryId, WorldCountriesLearningReadiness>([['NO', 'NOT_LEARNED']])

    const status = deriveWorldCountriesScopeStatus(['NO'], readiness, progressByCountry)

    expect(status.label).toBe('Not learned')
    expect(status.percent).toBeNull()
  })

  it('reads recall health once the Country has learned both tracks', () => {
    const recallProgress = deriveRecallProgress(
      { countryIds: ['NO'], skills: CORE_RECALL_SKILLS },
      masteredAttempts('NO'),
    )
    const progressByCountry = new Map([['NO' as CountryId, deriveCountryProgress('NO', recallProgress)]])
    const readiness = new Map<CountryId, WorldCountriesLearningReadiness>([['NO', 'COUNTRIES_AND_CAPITALS_LEARNED']])

    const status = deriveWorldCountriesScopeStatus(['NO'], readiness, progressByCountry)

    expect(status.status).not.toBe('NOT_LEARNED')
    expect(status.percent).not.toBeNull()
  })

  it('treats a Country with no derived progress as its Learning rung', () => {
    const readiness = new Map<CountryId, WorldCountriesLearningReadiness>([
      ['NO', 'COUNTRIES_LEARNED'],
      ['SE', 'NOT_LEARNED'],
    ])

    const status = deriveWorldCountriesScopeStatus(['NO', 'SE'], readiness, new Map())

    expect(status.label).toBe('Countries learned')
    expect(status.countLabel).toBe('1 / 2 Countries learned')
  })

  it('counts each Country once when a scope repeats an id', () => {
    const readiness = new Map<CountryId, WorldCountriesLearningReadiness>([['NO', 'COUNTRIES_LEARNED']])

    const status = deriveWorldCountriesScopeStatus(['NO', 'NO'], readiness, new Map())

    expect(status.totalCountries).toBe(1)
    expect(status.countLabel).toBe('1 / 1 Countries learned')
  })

  it('keeps Flags out of the headline until every active Country is primary mastered', () => {
    const ids = ['NO', 'SE'] as CountryId[]
    const attempts = [
      ...masteredAttempts('NO'),
      ...ids.flatMap(id => masteredAttempts(id, ['flag-to-country'])),
    ]
    const progress = deriveRecallProgress({ countryIds: ids, skills: [...CORE_RECALL_SKILLS, 'flag-to-country'] }, attempts)
    const byCountry = new Map(ids.map(id => [id, deriveCountryProgress(id, progress)]))
    const readiness = new Map<CountryId, WorldCountriesLearningReadiness>(ids.map(id => [id, 'COUNTRIES_AND_CAPITALS_LEARNED']))
    const status = deriveWorldCountriesScopeStatus(ids, readiness, byCountry)

    expect(countWorldCountriesStatuses(ids, readiness, byCountry).complete).toBe(1)
    expect(status).toMatchObject({ status: 'complete', label: 'Mastered', percent: 50, countLabel: '1 / 2 Countries fully mastered' })
  })

  it('promotes exact full primary mastery to Mastered+ and counts current Flag mastery', () => {
    const ids = ['NO', 'SE', 'DK', 'FI'] as CountryId[]
    const attempts = [
      ...ids.flatMap(id => masteredAttempts(id)),
      ...ids.slice(0, 1).flatMap(id => masteredAttempts(id, ['flag-to-country'])),
    ]
    const progress = deriveRecallProgress({ countryIds: ids, skills: [...CORE_RECALL_SKILLS, 'flag-to-country'] }, attempts)
    const byCountry = new Map(ids.map(id => [id, deriveCountryProgress(id, progress)]))
    const readiness = new Map<CountryId, WorldCountriesLearningReadiness>(ids.map(id => [id, 'COUNTRIES_AND_CAPITALS_LEARNED']))
    const status = deriveWorldCountriesScopeStatus(ids, readiness, byCountry)

    expect(countWorldCountriesStatuses(ids, readiness, byCountry).complete).toBe(4)
    expect(status).toMatchObject({ status: 'mastered_plus', label: 'Mastered+', percent: 25, countAtStatus: 1, countLabel: '1 / 4 Countries Mastered+' })
  })

  it('shows Mastered+ at zero after primary completion even when Flags are missing', () => {
    const ids = ['NO', 'SE'] as CountryId[]
    const progress = deriveRecallProgress({ countryIds: ids, skills: CORE_RECALL_SKILLS }, ids.flatMap(id => masteredAttempts(id)))
    const byCountry = new Map(ids.map(id => [id, deriveCountryProgress(id, progress)]))
    const readiness = new Map<CountryId, WorldCountriesLearningReadiness>(ids.map(id => [id, 'COUNTRIES_AND_CAPITALS_LEARNED']))

    expect(deriveWorldCountriesScopeStatus(ids, readiness, byCountry)).toMatchObject({
      status: 'mastered_plus', label: 'Mastered+', percent: 0, countAtStatus: 0, countLabel: '0 / 2 Countries Mastered+',
    })
  })

  it('uses exact counts for promotion when the primary mastery share rounds to 100%', () => {
    const status = deriveWorldCountriesScopeStatusFromCounts(counts({ complete: 399, strong: 1 }), 400, 400)

    expect(status).toMatchObject({ status: 'complete', label: 'Mastered', percent: 100 })
  })

  it('returns a primary status after a primary lapse and restores Mastered+ after Flag recovery', () => {
    const ids = ['NO'] as CountryId[]
    const core = masteredAttempts('NO')
    const flag = masteredAttempts('NO', ['flag-to-country'])
    const readiness = new Map<CountryId, WorldCountriesLearningReadiness>([['NO', 'COUNTRIES_AND_CAPITALS_LEARNED']])
    const project = (attempts: ReturnType<typeof masteredAttempts>) => {
      const progress = deriveRecallProgress({ countryIds: ids, skills: [...CORE_RECALL_SKILLS, 'flag-to-country'] }, attempts)
      return deriveWorldCountriesScopeStatus(ids, readiness, new Map([['NO', deriveCountryProgress('NO', progress)]]))
    }
    const flagFailure = { ...flag[0], at: 20, ok: false, localDate: '2026-08-14' }
    const primaryFailure = { ...core[0], at: 21, ok: false, localDate: '2026-08-14' }
    const capitalFailure = { ...core[4], at: 105, ok: false, localDate: '2026-08-14' }

    expect(project([...core, ...flag])).toMatchObject({ status: 'mastered_plus', percent: 100 })
    expect(project([...core, ...flag, primaryFailure]).status).toBe('complete')
    expect(project([...core, ...flag, capitalFailure]).status).toBe('complete')
    expect(project([...core, ...flag, flagFailure])).toMatchObject({ status: 'mastered_plus', percent: 0 })
    expect(project([...core, ...flag, flagFailure, { ...flag[0], at: 22, localDate: '2026-08-15' }])).toMatchObject({ status: 'mastered_plus', percent: 100 })
  })
})
