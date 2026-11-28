import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { getAttemptsForKey } from '@/core/scoring/attemptStore'
import { recordWorldCountriesAttempt } from './recallProgress'

describe('World Countries recall evidence retention', () => {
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

    const attempts = await getAttemptsForKey(key)
    expect(attempts).toHaveLength(202)
    expect(attempts[0]?.at).toBe(oldAt)
  })
})
