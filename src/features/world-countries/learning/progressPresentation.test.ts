import { describe, expect, it } from 'vitest'
import { deriveCountryProgress, deriveRecallProgress } from './recallProgress'
import {
  deriveWorldCountriesPrimaryStatus,
  deriveWorldCountriesPrimaryStatusCounts,
  getCountryProgressColor,
  getCountryProgressState,
  getWorldCountriesProgressLegend,
} from './progressPresentation'
import { recallTargetIdFor, RECALL_SKILLS } from './recallTargets'

describe('World Countries progress presentation semantics', () => {
  it('uses core Country state by default and atomic state for a skill view', () => {
    const itemProgress = deriveRecallProgress({
      countryIds: ['NO'],
      skills: [...RECALL_SKILLS],
    }, [
      { itemId: recallTargetIdFor('NO', 'location-to-country'), at: 1, ok: true, ms: 500, evidenceKind: 'recall', attemptType: 'review', localDate: '2026-08-10' },
      { itemId: recallTargetIdFor('NO', 'location-to-country'), at: 2, ok: true, ms: 500, evidenceKind: 'recall', attemptType: 'review', localDate: '2026-08-11' },
      { itemId: recallTargetIdFor('NO', 'location-to-country'), at: 3, ok: true, ms: 500, evidenceKind: 'recall', attemptType: 'review', localDate: '2026-08-12' },
      { itemId: recallTargetIdFor('NO', 'country-to-capital'), at: 4, ok: true, ms: 500, evidenceKind: 'recall', attemptType: 'review', localDate: '2026-08-10' },
      { itemId: recallTargetIdFor('NO', 'country-to-capital'), at: 5, ok: true, ms: 500, evidenceKind: 'recall', attemptType: 'review', localDate: '2026-08-11' },
      { itemId: recallTargetIdFor('NO', 'country-to-capital'), at: 6, ok: true, ms: 500, evidenceKind: 'recall', attemptType: 'review', localDate: '2026-08-12' },
      { itemId: recallTargetIdFor('NO', 'capital-to-country'), at: 7, ok: false, ms: 500, evidenceKind: 'recognition', attemptType: 'review', localDate: '2026-08-13' },
    ])
    const progress = deriveCountryProgress('NO', itemProgress)

    expect(getCountryProgressState(progress, 'core')).toBe('complete')
    expect(getCountryProgressState(progress, 'capital-to-country')).toBe('weak')
    expect(getCountryProgressColor('learned')).toBe('#90796F')
    expect(getCountryProgressColor('weak')).toBe('#BC9C7B')
    expect(getCountryProgressColor('developing')).toBe('#B5A678')
    expect(getCountryProgressColor('strong')).toBe('#769A70')
    expect(getCountryProgressColor('complete')).toBe('#3A7F70')
    expect(getCountryProgressColor('mastered')).toBe('#3A7F70')
    expect(getWorldCountriesProgressLegend('core')).toBe('Learned · Weak · Developing · Strong · Mastered')
    expect(getWorldCountriesProgressLegend('skill')).toBe('Learned · Weak · Developing · Strong · Mastered')
  })

  it('routes a fully learned Country to the Learned recall floor', () => {
    const progress = deriveCountryProgress('NO', new Map())
    expect(deriveWorldCountriesPrimaryStatus('NOT_LEARNED', progress)).toEqual({ kind: 'learning', readiness: 'NOT_LEARNED' })
    expect(deriveWorldCountriesPrimaryStatus('COUNTRIES_LEARNED', progress)).toEqual({ kind: 'learning', readiness: 'COUNTRIES_LEARNED' })
    expect(deriveWorldCountriesPrimaryStatus('COUNTRIES_AND_CAPITALS_LEARNED', progress)).toEqual({ kind: 'recall', state: 'learned' })

    const counts = deriveWorldCountriesPrimaryStatusCounts([{ id: 'NO', subregionId: 'northern-europe' }], [], new Map())
    expect(counts.find(entry => entry.state === 'NOT_LEARNED')).toMatchObject({ label: 'Not learned', count: 1 })
    expect(counts.find(entry => entry.state === 'learned')).toMatchObject({ label: 'Learned', count: 0 })
  })
})
