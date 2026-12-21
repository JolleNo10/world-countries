import { describe, expect, it } from 'vitest'
import {
  createDrillSession,
  getCurrentDrillStep,
  isDrillSessionCompatible,
  submitDrillStep,
} from './drillSessionState'

describe('World Countries Drill session', () => {
  it('uses Country as the visible unit in Countries + Capitals', () => {
    let state = createDrillSession({ mode: 'countries-capitals', countryIds: ['NO', 'SE'] })
    expect(getCurrentDrillStep(state)).toEqual({ countryId: 'NO', skill: 'location-to-country' })

    const wrongCountry = submitDrillStep(state, false)
    state = wrongCountry.state
    expect(getCurrentDrillStep(state)).toEqual({ countryId: 'NO', skill: 'country-to-capital' })
    expect(wrongCountry.step).toEqual({ countryId: 'NO', skill: 'location-to-country' })

    state = submitDrillStep(state, true).state
    expect(getCurrentDrillStep(state)).toEqual({ countryId: 'SE', skill: 'location-to-country' })
  })

  it('retries every skill for a Country failed on one skill', () => {
    const state = createDrillSession({ mode: 'countries-capitals', countryIds: ['NO'] })

    expect(state.countryIds).toEqual(['NO'])
    expect(getCurrentDrillStep(state)).toEqual({ countryId: 'NO', skill: 'location-to-country' })
    expect(getCurrentDrillStep(submitDrillStep(state, false).state)).toEqual({ countryId: 'NO', skill: 'country-to-capital' })
  })

  it('randomizes every selected Country and skill as an independent step', () => {
    let state = createDrillSession({ mode: 'countries-capitals-flags', countryIds: ['NO', 'SE', 'DK'], randomizeSteps: true })
    const seen: string[] = []
    while (state.phase === 'active') {
      const step = getCurrentDrillStep(state)
      expect(step).not.toBeNull()
      seen.push(step!.countryId + ':' + step!.skill)
      state = submitDrillStep(state, true).state
    }
    expect(seen).toHaveLength(9)
    expect(new Set(seen).size).toBe(9)
    expect(seen).toContain('NO:location-to-country')
    expect(seen).toContain('SE:country-to-capital')
    expect(seen).toContain('DK:flag-to-country')
  })

  it('completes a single-skill Country run after one atomic attempt per Country', () => {
    let state = createDrillSession({ mode: 'countries', countryIds: ['NO'] })
    const result = submitDrillStep(state, false)
    state = result.state
    expect(result.completedNow).toBe(true)
    expect(state.phase).toBe('complete')
    expect(getCurrentDrillStep(state)).toBeNull()
  })

  it('keeps Country → Capital evidence tied to the canonical Country', () => {
    const state = createDrillSession({ mode: 'countries-capitals', countryIds: ['NO'] })
    const location = submitDrillStep(state, false)
    expect(location.step?.countryId).toBe('NO')
    expect(location.state.countryOrder).toEqual(['NO'])
    expect(getCurrentDrillStep(location.state)?.countryId).toBe('NO')
  })

  it('detects when a live population change invalidates a session', () => {
    const state = createDrillSession({ mode: 'countries', countryIds: ['NO', 'SE'] })
    expect(isDrillSessionCompatible(state, [{ id: 'NO' }, { id: 'SE' }])).toBe(true)
    expect(isDrillSessionCompatible(state, [{ id: 'NO' }])).toBe(false)
  })
})
