import { describe, expect, it } from 'vitest'
import { countries } from '@/features/world-countries/data/countries'
import {
  deriveCountryProgress,
  deriveRecallProgress,
} from './recallProgress'
import {
  deriveWorldCountriesScopeProgress,
  deriveWorldCountriesScopeProgressForCountries,
  deriveWorldCountriesScopeProgressFromEvidence,
  getWorldCountriesScopeDisplayedMasteryRatio,
  deriveWorldCountriesSubregionProgress,
} from './scopeProgress'
import { getWorldCountriesEstablishedCountryIds } from './learningReadiness'
import { recallTargetIdFor, RECALL_SKILLS } from './recallTargets'

function attempt(
  countryId: string,
  skill: (typeof RECALL_SKILLS)[number],
  at: number,
  ok: boolean,
  localDate: string,
) {
  return {
    itemId: recallTargetIdFor(countryId, skill),
    at,
    ok,
    ms: 500,
    evidenceKind: 'recall' as const,
    attemptType: 'review' as const,
    localDate,
  }
}

describe('World Countries scope progress', () => {
  it('keeps Flag mastery atomic without changing World mastery or complete-Country status', () => {
    const countryIds = ['NO', 'SE']
    const config = { countryIds, skills: RECALL_SKILLS }
    const dates = ['2026-08-10', '2026-08-11', '2026-08-12']
    const primary = dates.flatMap((date, index) => [
      attempt('NO', 'location-to-country', index, true, date),
      attempt('NO', 'country-to-capital', index, true, date),
    ])
    const flags = dates.map((date, index) => attempt('SE', 'flag-to-country', index, true, date))
    const previous = deriveRecallProgress(config, primary)
    const updated = deriveRecallProgress(config, [...primary, ...flags])
    expect(deriveCountryProgress('SE', updated).skills.get('flag-to-country')?.mastered).toBe(true)
    const world = deriveWorldCountriesScopeProgressFromEvidence('world', countryIds, updated)
    expect(world).toMatchObject({
      flagToCountryEstablishedCountries: 0, flagToCountryMasteredCountries: 1, flagToCountryMasteryRatio: 0.5,
      flagToCountryStateCounts: { NOT_LEARNED: 1, mastered: 1 },
    })
    const before = deriveWorldCountriesScopeProgressFromEvidence('world', countryIds, previous)
    expect(world.supplementaryMasteryRatio).toBe(before.supplementaryMasteryRatio)
    expect(world.locationToCountryStateCounts).toEqual(before.locationToCountryStateCounts)
    expect(world.countryToCapitalStateCounts).toEqual(before.countryToCapitalStateCounts)
    expect(world).toMatchObject({ completeCountries: 1, coreSkillCount: 4, coreMasteredSkills: 2, coreMasteryRatio: 0.5 })
  })

  it('projects Flags across scopes and recomputes historical establishment after optional membership changes', () => {
    const entries = countries.filter(country => ['CA', 'GL', 'JP'].includes(country.id))
    const days = ['2026-08-10', '2026-08-11', '2026-08-12']
    const progress = deriveRecallProgress({ countryIds: entries.map(country => country.id), skills: ['flag-to-country'] }, [
      ...days.map((day, index) => attempt('CA', 'flag-to-country', index, true, day)),
      attempt('CA', 'flag-to-country', 4, false, '2026-08-13'),
    ])
    const states = [{ subregionId: 'east-asia' as const, flagsLearnedAt: 1 }]
    const reduced = entries.filter(country => country.id !== 'GL')
    const world = (population: typeof entries) => deriveWorldCountriesScopeProgressForCountries(
      'world', population, progress, undefined, getWorldCountriesEstablishedCountryIds(population, states, progress),
    )

    expect(world(entries)).toMatchObject({ totalCountries: 3, flagToCountryEstablishedCountries: 1, flagToCountryStateCounts: { strong: 1, learned: 1, NOT_LEARNED: 1 } })
    expect(world(reduced)).toMatchObject({ totalCountries: 2, flagToCountryEstablishedCountries: 2, flagToCountryMasteredCountries: 0 })
    const america = entries.filter(country => country.subregionId === 'northern-america')
    const established = getWorldCountriesEstablishedCountryIds(entries, states, progress)
    for (const scopeId of ['continent:North America', 'subregion:northern-america']) {
      expect(deriveWorldCountriesScopeProgressForCountries(scopeId, america, progress, undefined, established)).toMatchObject({
        totalCountries: 2, flagToCountryEstablishedCountries: 0, flagToCountryStateCounts: { strong: 1, NOT_LEARNED: 1 },
      })
    }
    expect(world([])).toMatchObject({ totalCountries: 0, flagToCountryEstablishedCountries: 0, flagToCountryMasteredCountries: 0, flagToCountryMasteryRatio: 0 })
  })

  it('counts current Countries directly instead of averaging child percentages', () => {
    const attempts = [
      ...(['NO', 'SE'].flatMap((countryId, countryIndex) => [
        attempt(countryId, 'location-to-country', countryIndex * 10 + 1, true, '2026-08-10'),
        attempt(countryId, 'location-to-country', countryIndex * 10 + 2, true, '2026-08-11'),
        attempt(countryId, 'location-to-country', countryIndex * 10 + 3, true, '2026-08-12'),
        attempt(countryId, 'country-to-capital', countryIndex * 10 + 4, true, '2026-08-10'),
        attempt(countryId, 'country-to-capital', countryIndex * 10 + 5, true, '2026-08-11'),
        attempt(countryId, 'country-to-capital', countryIndex * 10 + 6, true, '2026-08-12'),
      ])),
      attempt('DK', 'location-to-country', 30, true, '2026-08-10'),
      attempt('DK', 'country-to-capital', 31, false, '2026-08-10'),
      attempt('FI', 'location-to-country', 40, false, '2026-08-10'),
    ]
    const itemProgress = deriveRecallProgress({
      countryIds: ['NO', 'SE', 'DK', 'FI'],
      skills: [...RECALL_SKILLS],
    }, attempts)
    const countryProgress = new Map(
      ['NO', 'SE', 'DK', 'FI'].map(countryId => [
        countryId,
        deriveCountryProgress(countryId, itemProgress),
      ]),
    )

    const progress = deriveWorldCountriesScopeProgress(
      'continent:europe',
      ['NO', 'SE', 'DK', 'FI'],
      countryProgress,
    )

    expect(progress).toMatchObject({
      scopeId: 'continent:europe',
      totalCountries: 4,
      completeCountries: 2,
      completionRatio: 0.5,
      countryStateCounts: {
        learned: 0,
        weak: 2,
        developing: 0,
        strong: 0,
        complete: 2,
      },
    })
  })

  it('does not let supplementary skill weakness change core completion counts', () => {
    const attempts = [
      attempt('NO', 'location-to-country', 1, true, '2026-08-10'),
      attempt('NO', 'location-to-country', 2, true, '2026-08-11'),
      attempt('NO', 'location-to-country', 3, true, '2026-08-12'),
      attempt('NO', 'country-to-capital', 4, true, '2026-08-10'),
      attempt('NO', 'country-to-capital', 5, true, '2026-08-11'),
      attempt('NO', 'country-to-capital', 6, true, '2026-08-12'),
      attempt('NO', 'capital-to-country', 7, false, '2026-08-13'),
    ]
    const itemProgress = deriveRecallProgress({
      countryIds: ['NO'],
      skills: [...RECALL_SKILLS],
    }, attempts)
    const progress = deriveWorldCountriesScopeProgress('subregion:northern-europe', ['NO'], new Map([
      ['NO', deriveCountryProgress('NO', itemProgress)],
    ]))

    expect(progress.completeCountries).toBe(1)
    expect(progress.supplementaryMasteredSkills).toBe(0)
  })

  it('does not let mastered Capital → Country evidence complete a Country', () => {
    const itemProgress = deriveRecallProgress({
      countryIds: ['NO'],
      skills: [...RECALL_SKILLS],
    }, [
      attempt('NO', 'capital-to-country', 1, true, '2026-08-10'),
      attempt('NO', 'capital-to-country', 2, true, '2026-08-11'),
      attempt('NO', 'capital-to-country', 3, true, '2026-08-12'),
    ])

    const progress = deriveWorldCountriesScopeProgressForCountries('world', countries.filter(country => country.id === 'NO'), itemProgress)

    expect(progress.completeCountries).toBe(0)
    expect(progress.countryStateCounts.learned).toBe(1)
    expect(progress.countryStateCounts.complete).toBe(0)
  })

  it('uses canonical Subregion membership for the scope denominator', () => {
    const progress = deriveWorldCountriesSubregionProgress('northern-europe', new Map())

    expect(progress.scopeId).toBe('subregion:northern-europe')
    expect(progress.totalCountries).toBeGreaterThan(0)
    expect(progress.completeCountries).toBe(0)
    expect(progress.countryStateCounts.learned).toBe(progress.totalCountries)
  })

  it('uses the active World population for every mastery count', () => {
    const attempts = [
      attempt('NO', 'location-to-country', 1, true, '2026-08-10'),
      attempt('NO', 'location-to-country', 2, true, '2026-08-11'),
      attempt('NO', 'location-to-country', 3, true, '2026-08-12'),
      attempt('NO', 'country-to-capital', 4, true, '2026-08-10'),
      attempt('NO', 'country-to-capital', 5, true, '2026-08-11'),
      attempt('NO', 'country-to-capital', 6, true, '2026-08-12'),
      attempt('SE', 'location-to-country', 5, false, '2026-08-10'),
      attempt('DK', 'location-to-country', 7, true, '2026-08-10'),
      attempt('DK', 'location-to-country', 8, true, '2026-08-11'),
      attempt('DK', 'location-to-country', 9, true, '2026-08-12'),
      attempt('DK', 'country-to-capital', 10, true, '2026-08-10'),
      attempt('DK', 'country-to-capital', 11, true, '2026-08-11'),
      attempt('DK', 'country-to-capital', 12, true, '2026-08-12'),
    ]
    const itemProgress = deriveRecallProgress({
      countryIds: ['NO', 'SE', 'DK'],
      skills: [...RECALL_SKILLS],
    }, attempts)
    const activeEntries = countries.filter(country => country.id === 'NO' || country.id === 'SE')

    const progress = deriveWorldCountriesScopeProgressForCountries('world', activeEntries, itemProgress)

    expect(progress).toMatchObject({
      scopeId: 'world',
      totalCountries: 2,
      completeCountries: 1,
      completionRatio: 0.5,
      coreMasteredSkills: 2,
      coreSkillCount: 4,
      coreMasteryRatio: 0.5,
      complete: false,
      countryStateCounts: {
        learned: 0,
        weak: 1,
        developing: 0,
        strong: 0,
        complete: 1,
      },
    })
    expect(Object.values(progress.countryStateCounts).reduce((sum, count) => sum + count, 0)).toBe(2)
  })

  it('aggregates Country and Capital mastery and distributions independently', () => {
    const scopeCountries = ['NO', 'SE', 'DK', 'FI'].map(countryId => countries.find(country => country.id === countryId)!)
    const attempts = [
      ...scopeCountries.slice(0, 3).flatMap((country, index) => [1, 2, 3].map((day, offset) => attempt(country.id, 'location-to-country', index * 10 + offset + 1, true, `2026-08-${String(day).padStart(2, '0')}`))),
      ...scopeCountries.slice(1).flatMap((country, index) => [1, 2, 3].map((day, offset) => attempt(country.id, 'country-to-capital', index * 10 + offset + 101, true, `2026-08-${String(day).padStart(2, '0')}`))),
    ]
    const recallProgress = deriveRecallProgress({
      countryIds: scopeCountries.map(country => country.id),
      skills: [...RECALL_SKILLS],
    }, attempts)
    const countryProgress = new Map(scopeCountries.map(country => [
      country.id,
      deriveCountryProgress(country.id, recallProgress),
    ] as const))

    const progress = deriveWorldCountriesScopeProgress('world', scopeCountries.map(country => country.id), countryProgress)

    expect(progress.locationToCountryMasteredCountries).toBe(3)
    expect(progress.countryToCapitalMasteredCountries).toBe(3)
    expect(progress.locationToCountryMasteryRatio).toBe(0.75)
    expect(progress.countryToCapitalMasteryRatio).toBe(0.75)
    expect(progress.locationToCountryStateCounts).toEqual({ NOT_LEARNED: 0, learned: 1, weak: 0, developing: 0, strong: 0, mastered: 3 })
    expect(progress.countryToCapitalStateCounts).toEqual({ NOT_LEARNED: 0, learned: 1, weak: 0, developing: 0, strong: 0, mastered: 3 })
    expect(progress.completeCountries).toBe(2)
    expect(getWorldCountriesScopeDisplayedMasteryRatio(progress)).toBe(0.75)
  })

  it('defaults missing Country and Capital evidence to separate learned buckets', () => {
    const progress = deriveWorldCountriesScopeProgressForCountries('world', countries.filter(country => country.id === 'NO'), new Map())

    expect(progress.locationToCountryStateCounts).toEqual({ NOT_LEARNED: 0, learned: 1, weak: 0, developing: 0, strong: 0, mastered: 0 })
    expect(progress.countryToCapitalStateCounts).toEqual({ NOT_LEARNED: 0, learned: 1, weak: 0, developing: 0, strong: 0, mastered: 0 })
    expect(progress.locationToCountryMasteredCountries).toBe(0)
    expect(progress.countryToCapitalMasteredCountries).toBe(0)
  })

  it('uses the lower atomic track for displayed Mastery without changing strict overlap', () => {
    expect(getWorldCountriesScopeDisplayedMasteryRatio({
      locationToCountryMasteryRatio: 0.9,
      countryToCapitalMasteryRatio: 0.7,
    })).toBe(0.7)
  })

})
