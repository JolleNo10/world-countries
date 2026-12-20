import { describe, expect, it } from 'vitest'
import {
  getSkillsForDrillMode,
  isWorldCountriesDrillMode,
  toggleDrillSkill,
} from './drillModes'

describe('World Countries Drill modes', () => {
  it('keeps curriculum order across selection changes and saved preferences', () => {
    const pair = toggleDrillSkill('flags', 'capitals')
    expect(pair).toBe('capitals-flags')
    const all = toggleDrillSkill(pair, 'countries')
    expect(getSkillsForDrillMode(all)).toEqual(['location-to-country', 'country-to-capital', 'flag-to-country'])
    expect(toggleDrillSkill(all, 'flags')).toBe('countries-capitals')
    expect(toggleDrillSkill(all, 'capitals')).toBe('countries-flags')
    expect(toggleDrillSkill('flags', 'flags')).toBe('flags')
    expect(isWorldCountriesDrillMode('flags-flags')).toBe(false)
    expect(isWorldCountriesDrillMode('')).toBe(false)
  })

  it('no longer recognises the Drill modes that moved to Playground Practice', () => {
    expect(isWorldCountriesDrillMode('countries-from-shape')).toBe(false)
    expect(isWorldCountriesDrillMode('countries-from-capitals')).toBe(false)
  })
})
