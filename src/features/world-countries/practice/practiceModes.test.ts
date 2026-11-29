import { describe, expect, it } from 'vitest'
import { getPracticeModeInteraction, getPracticeModeSkill, WORLD_COUNTRIES_PRACTICE_MODES } from './practiceModes'

describe('World Countries Practice modes', () => {
  it('keeps the consolidated Playground mode identities and fixed interactions', () => {
    expect(WORLD_COUNTRIES_PRACTICE_MODES.map(mode => mode.id)).toEqual([
      'locate-countries',
      'countries-from-capitals',
      'country-from-shape',
    ])
    expect(WORLD_COUNTRIES_PRACTICE_MODES.map(mode => mode.interaction)).toEqual(['location-click', 'location-click', 'recall'])
    expect(getPracticeModeSkill('locate-countries')).toBe('location-to-country')
    expect(getPracticeModeSkill('countries-from-capitals')).toBe('capital-to-country')
    expect(getPracticeModeInteraction('country-from-shape')).toBe('recall')
  })
})