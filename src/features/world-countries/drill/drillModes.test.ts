import { describe, expect, it } from 'vitest'
import {
  getSkillsForDrillMode,
  isWorldCountriesDrillMode,
  WORLD_COUNTRIES_DRILL_MODES,
  WORLD_COUNTRIES_MAIN_DRILL_MODE,
  WORLD_COUNTRIES_SUB_DRILL_MODES,
} from './drillModes'

describe('World Countries Drill modes', () => {
  it('keeps Countries + Capitals primary and adds Flags as one curriculum skill', () => {
    expect(WORLD_COUNTRIES_DRILL_MODES.map(mode => mode.label)).toEqual([
      'Countries + Capitals',
      'Countries',
      'Capitals',
      'Flags',
    ])
    expect(WORLD_COUNTRIES_MAIN_DRILL_MODE.id).toBe('countries-capitals')
    expect(WORLD_COUNTRIES_SUB_DRILL_MODES.map(mode => mode.id)).toEqual(['countries', 'capitals', 'flags'])
    expect(getSkillsForDrillMode('countries-capitals')).toEqual(['location-to-country', 'country-to-capital'])
    expect(getSkillsForDrillMode('flags')).toEqual(['flag-to-country'])
    expect(WORLD_COUNTRIES_DRILL_MODES.find(mode => mode.id === 'flags')).toMatchObject({ tier: 'sub', skills: ['flag-to-country'] })
    expect(getSkillsForDrillMode('countries')).toEqual(['location-to-country'])
    expect(getSkillsForDrillMode('capitals')).toEqual(['country-to-capital'])
  })

  it('no longer recognises the Drill modes that moved to Playground Practice', () => {
    expect(isWorldCountriesDrillMode('countries-from-shape')).toBe(false)
    expect(isWorldCountriesDrillMode('countries-from-capitals')).toBe(false)
  })
})
