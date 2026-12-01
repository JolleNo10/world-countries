import { describe, expect, it, vi } from 'vitest'
import { recallTargetIdFor } from '@/features/world-countries/learning/recallTargets'
import { countries } from '@/features/world-countries/data/countries'
import { resolveDrillSessionLaunch } from './drillSessionLaunch'
import { createDrillSession, getCurrentDrillStep } from './drillSessionState'

const loadRecallProgressMock = vi.hoisted(() => vi.fn(async () => new Map()))
vi.mock('@/features/world-countries/learning/recallProgress', async importOriginal => ({ ...await importOriginal<typeof import('@/features/world-countries/learning/recallProgress')>(), loadRecallProgress: loadRecallProgressMock }))

const preferences = {
  subregionIds: ['northern-europe'] as const,
  mode: 'countries-capitals' as const,
  order: 'ordered' as const,
}

describe('World Countries Drill session launch resolution', () => {
  it('returns a normalized World-wide selection and a session country snapshot', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: preferences,
      activeCountries: countries,
      proficiencySelection: [],
    })

    if (!launch || launch instanceof Promise) throw new Error('Expected a synchronous launch')
    expect(launch?.selection).toEqual({ subregionIds: ['northern-europe'] })
    expect(launch?.countryIds).toEqual(launch?.entries.map(country => country.id))
    expect(launch?.countryOrder).toEqual(launch?.countryIds)
    expect(launch?.activity).toBe('drill')
    expect(launch?.interaction).toBe('recall')
  })

  it('keeps a retry subset transient and in the requested Country order', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: preferences,
      activeCountries: countries,
      proficiencySelection: [],
      countryIds: ['SE', 'NO', 'SE', 'not-a-country'],
    })

    if (!launch || launch instanceof Promise) throw new Error('Expected a synchronous launch')
    expect(launch.countryIds).toEqual(['SE', 'NO'])
    expect(launch.countryOrder).toEqual(['SE', 'NO'])
  })

  it('does not produce a launch for an empty geographic scope', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: { ...preferences, subregionIds: [] },
      activeCountries: countries,
      proficiencySelection: [],
    })

    expect(launch).toBeNull()
  })

  it('launches one session containing selected Subregions from Europe and Asia', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: { ...preferences, subregionIds: ['northern-europe', 'south-asia'] },
      activeCountries: countries,
      proficiencySelection: [],
    })

    if (!launch || launch instanceof Promise) throw new Error('Expected a synchronous launch')
    expect(launch.selection).toEqual({ subregionIds: ['northern-europe', 'south-asia'] })
    expect(new Set(launch.entries.map(country => country.continent))).toEqual(new Set(['Asia', 'Europe']))
    expect(launch.countryIds).toHaveLength(launch.entries.length)
  })

  it('keeps random mode membership identical to ordered mode', () => {
    const ordered = resolveDrillSessionLaunch({
      startPreferences: { ...preferences, subregionIds: ['northern-europe', 'south-asia'], order: 'ordered' },
      activeCountries: countries,
      proficiencySelection: [],
    })
    const random = resolveDrillSessionLaunch({
      startPreferences: { ...preferences, subregionIds: ['northern-europe', 'south-asia'], order: 'random' },
      activeCountries: countries,
      proficiencySelection: [],
    })

    if (!ordered || ordered instanceof Promise || !random || random instanceof Promise) throw new Error('Expected synchronous launches')
    expect(new Set(ordered.entries.map(country => country.id))).toEqual(new Set(random.entries.map(country => country.id)))
  })

  it('launches geographic Flags before Learning with one ordered recall step per Country', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: { ...preferences, mode: 'flags', order: 'ordered' },
      activeCountries: countries,
      proficiencySelection: [],
    })

    if (!launch || launch instanceof Promise) throw new Error('Expected a synchronous launch')
    expect(launch.countryIds.length).toBeGreaterThan(0)
    expect(launch.countryOrder).toEqual(launch.countryIds)
    const session = createDrillSession({ mode: 'flags', countryIds: launch.countryOrder })
    expect(session.skills).toEqual(['flag-to-country'])
    expect(session.countryOrder).toEqual(launch.countryOrder)
    expect(getCurrentDrillStep(session)?.skill).toBe('flag-to-country')
  })

  it('carries the explicit Practice mode through the launch snapshot', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: preferences,
      activeCountries: countries,
      proficiencySelection: [],
      activity: 'practice',
      practiceMode: 'countries-from-capitals',
      skills: ['country-to-capital'],
      interaction: 'recall',
    })

    if (!launch || launch instanceof Promise) throw new Error('Expected a synchronous launch')
    expect(launch.activity).toBe('practice')
    expect(launch.practiceMode).toBe('countries-from-capitals')
    expect(launch.skills).toEqual(['capital-to-country'])
    expect(launch.interaction).toBe('location-click')
  })

  it('launches Flag Map Challenge with its shared skill, location click and eligible membership', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: preferences, activeCountries: countries, proficiencySelection: [],
      activity: 'practice', practiceMode: 'countries-from-flags', countryIds: ['NL', 'LU', 'NO'],
    })
    if (!launch || launch instanceof Promise) throw new Error('Expected a synchronous launch')
    expect(launch.practiceMode).toBe('countries-from-flags')
    expect(launch.skills).toEqual(['flag-to-country'])
    expect(launch.interaction).toBe('location-click')
    expect(launch.countryIds).toEqual(['NO'])
    expect(launch.entries.map(country => country.id)).toEqual(launch.countryIds)
  })

  it('applies Flag eligibility after a resolved geographic scope', () => {
    const activeCountries = countries.filter(country => ['NL', 'LU', 'NO'].includes(country.id))
    const launch = resolveDrillSessionLaunch({
      startPreferences: { ...preferences, subregionIds: ['western-europe', 'northern-europe'] },
      activeCountries, proficiencySelection: [], activity: 'practice', practiceMode: 'countries-from-flags',
    })
    if (!launch || launch instanceof Promise) throw new Error('Expected a synchronous launch')
    expect(launch.countryIds).toEqual(['NO'])
  })

  it('applies Flag eligibility after a resolved proficiency scope', async () => {
    const flagProgress = new Map([
      [recallTargetIdFor('NL', 'flag-to-country'), { proficiency: 'weak' }],
      [recallTargetIdFor('LU', 'flag-to-country'), { proficiency: 'weak' }],
      [recallTargetIdFor('NO', 'flag-to-country'), { proficiency: 'weak' }],
    ])
    loadRecallProgressMock.mockResolvedValueOnce(flagProgress as never)
    const activeCountries = countries.filter(country => ['NL', 'LU', 'NO'].includes(country.id))
    const launch = await resolveDrillSessionLaunch({
      startPreferences: preferences, activeCountries, proficiencySelection: ['weak'],
      activity: 'practice', practiceMode: 'countries-from-flags', proficiencyContinent: 'Europe',
      learningStates: [
        { subregionId: 'western-europe', flagsLearnedAt: 1 },
        { subregionId: 'northern-europe', flagsLearnedAt: 1 },
      ],
    })
    if (!launch || launch instanceof Promise) throw new Error('Expected an eligible proficiency launch')
    expect(launch.countryIds).toEqual(['NO'])
  })
  it.each([['TD', 'RO'], ['ID', 'MC']] as const)('keeps %s / %s flags when the pair spans Continents', (leftId, rightId) => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: preferences, activeCountries: countries, proficiencySelection: [],
      activity: 'practice', practiceMode: 'countries-from-flags', countryIds: [leftId, rightId],
    })
    if (!launch || launch instanceof Promise) throw new Error('Expected a synchronous launch')
    expect(launch.countryIds).toEqual([leftId, rightId])
  })

  it('returns no launch when Flag Map Challenge has no eligible target', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: preferences, activeCountries: countries, proficiencySelection: [],
      activity: 'practice', practiceMode: 'countries-from-flags', countryIds: ['NL', 'LU'],
    })
    expect(launch).toBeNull()
  })
  it('rejects a Practice launch without an explicit Practice mode', () => {
    const launch = resolveDrillSessionLaunch({
      startPreferences: preferences,
      activeCountries: countries,
      proficiencySelection: [],
      activity: 'practice',
    })

    expect(launch).toBeNull()
  })
})
