import { describe, expect, it } from 'vitest'
import {
  createFreeRecallSession,
  beginFreeRecallCapital,
  finishFreeRecall,
  getFreeRecallMissingCapitalIds,
  getFreeRecallMissingCountryIds,
  getFreeRecallRecalledCapitalIds,
  submitFreeRecallCapital,
  submitFreeRecallCountry,
  type FreeRecallSessionCountry,
} from './freeRecallSession'

const countries: readonly FreeRecallSessionCountry[] = [
  { id: 'NO', country: 'Norway', capital: 'Oslo' },
  { id: 'SE', country: 'Sweden', capital: 'Stockholm' },
  { id: 'FI', country: 'Finland', capital: 'Helsinki' },
]

describe('World Countries Free Recall session', () => {
  it('accepts Countries in arbitrary order exactly once', () => {
    let session = createFreeRecallSession('countries', countries)
    expect(submitFreeRecallCountry(session, 'SE').outcome).toBe('accepted')
    session = submitFreeRecallCountry(session, 'SE').state
    expect(submitFreeRecallCountry(session, 'SE').outcome).toBe('duplicate')
    session = submitFreeRecallCountry(session, 'NO').state
    expect(session.recalledCountryIds).toEqual(['SE', 'NO'])
    expect(getFreeRecallMissingCountryIds(session)).toEqual(['FI'])
  })

  it('rejects a Country outside the committed scope without changing membership', () => {
    const session = createFreeRecallSession('countries', countries.slice(0, 2))
    const result = submitFreeRecallCountry(session, 'FI')
    expect(result.outcome).toBe('outside-scope')
    expect(result.state).toBe(session)
  })

  it('completes Countries mode when every Country is recalled', () => {
    let session = createFreeRecallSession('countries', countries.slice(0, 2))
    session = submitFreeRecallCountry(session, 'SE').state
    session = submitFreeRecallCountry(session, 'NO').state
    expect(session.phase).toBe('complete')
    expect(session.recalledCountryIds).toEqual(['SE', 'NO'])
    expect(getFreeRecallMissingCountryIds(session)).toEqual([])
  })

  it('enters the Capital phase for an accepted Country and resumes Country recall after success', () => {
    let session = createFreeRecallSession('countries-capitals', countries)
    session = submitFreeRecallCountry(session, 'NO').state
    expect(session.phase).toBe('countries')
    session = beginFreeRecallCapital(session)
    expect(session.phase).toBe('capital')
    expect(session.pendingCapitalCountryId).toBe('NO')
    session = submitFreeRecallCapital(session, 'recalled').state
    expect(session.phase).toBe('countries')
    expect(session.pendingCapitalCountryId).toBeNull()
    expect(getFreeRecallRecalledCapitalIds(session)).toEqual(['NO'])
  })

  it('allows a skipped Capital without crediting it or blocking more Countries', () => {
    let session = createFreeRecallSession('countries-capitals', countries.slice(0, 2))
    session = submitFreeRecallCountry(session, 'NO').state
    session = beginFreeRecallCapital(session)
    session = submitFreeRecallCapital(session, 'skipped').state
    expect(session.phase).toBe('countries')
    expect(session.capitalOutcomes.NO).toBe('skipped')
    expect(getFreeRecallRecalledCapitalIds(session)).toEqual([])
    expect(getFreeRecallMissingCapitalIds(session)).toEqual(['NO', 'SE'])
    session = submitFreeRecallCountry(session, 'SE').state
    session = beginFreeRecallCapital(session)
    expect(session.phase).toBe('capital')
  })

  it('finishes early without crediting a pending Capital or unrecalled Countries', () => {
    let session = createFreeRecallSession('countries-capitals', countries)
    session = submitFreeRecallCountry(session, 'NO').state
    session = finishFreeRecall(session)
    expect(session.phase).toBe('complete')
    expect(session.pendingCapitalCountryId).toBeNull()
    expect(getFreeRecallMissingCountryIds(session)).toEqual(['SE', 'FI'])
    expect(getFreeRecallMissingCapitalIds(session)).toEqual(['NO', 'SE', 'FI'])
  })

  it('holds a pending Capital, resolves it once, and rejects completed transitions', () => {
    let session = createFreeRecallSession('countries-capitals', countries.slice(0, 2))
    session = submitFreeRecallCountry(session, 'NO').state
    const pending = session
    expect(submitFreeRecallCountry(session, 'SE')).toMatchObject({ outcome: 'ignored', state: pending })

    const capital = beginFreeRecallCapital(session)
    expect(beginFreeRecallCapital(capital)).toBe(capital)
    const skipped = submitFreeRecallCapital(capital, 'skipped')
    expect(skipped.outcome).toBe('skipped')
    expect(submitFreeRecallCapital(skipped.state, 'recalled').outcome).toBe('ignored')
    expect(skipped.state.capitalOutcomes).toEqual({ NO: 'skipped' })

    const complete = finishFreeRecall(skipped.state)
    expect(submitFreeRecallCountry(complete, 'SE').outcome).toBe('ignored')
    expect(beginFreeRecallCapital(complete)).toBe(complete)
    expect(submitFreeRecallCapital(complete, 'recalled').outcome).toBe('ignored')
  })

  it('handles empty scopes as completed runs and snapshots input records', () => {
    const supplied = [{ ...countries[0]! }]
    const session = createFreeRecallSession('countries', supplied)
    supplied[0]!.country = 'Changed'
    expect(session.countries[0]?.country).toBe('Norway')
    expect(createFreeRecallSession('countries', []).phase).toBe('complete')
  })
})
