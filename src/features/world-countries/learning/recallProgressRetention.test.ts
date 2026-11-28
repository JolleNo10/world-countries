import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { getAttempts, recordAttemptOrThrow } from '@/core/learning'
import { loadWorldCountriesRecallHistory } from './recallHistory'
import { recordWorldCountriesAttempt } from './recallProgress'

describe('World Countries recall evidence retention', () => {
  it('loads unknown and absent provenance unchanged through the geography history adapter', async () => {
    const itemId = 'world-countries:country-to-capital:IS'
    const historical = { at: 1, ok: true, ms: 100, attemptType: 'historical-source', context: { source: 'old' } }
    const untyped = { at: 2, ok: false, ms: 200 }
    await recordAttemptOrThrow(itemId, historical)
    await recordAttemptOrThrow(itemId, untyped)

    const history = await loadWorldCountriesRecallHistory({ countryIds: ['IS'], skills: ['country-to-capital'] })
    expect(history.get(itemId)).toStrictEqual([
      { ...historical, itemId },
      { ...untyped, itemId },
    ])
  })

  it('retains historical evidence and more than 200 attempts for one target', async () => {
    const key = 'world-countries:location-to-country:NO'
    const now = Date.UTC(2026, 10, 28)
    const oldAt = Date.UTC(2026, 0, 1)

    await recordWorldCountriesAttempt('NO', 'location-to-country', {
      at: oldAt,
      ok: true,
      ms: 100,
      attemptType: 'review',
      evidenceKind: 'recall',
    })
    for (let index = 0; index < 201; index += 1) {
      await recordWorldCountriesAttempt('NO', 'location-to-country', {
        at: now + index,
        ok: true,
        ms: 100,
        attemptType: 'review',
        evidenceKind: 'recall',
      })
    }

    const attempts = await getAttempts(key)
    expect(attempts).toHaveLength(202)
    expect(attempts[0]?.at).toBe(oldAt)
  })
})
