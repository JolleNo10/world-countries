// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  recordAttempt,
  recordAttemptOrThrow,
  getAllAttempts,
  getAllAttemptsOrThrow,
  getAttempts,
  rewriteAttemptsForItem,
} from './attempts'

describe('learning persistence without IndexedDB', () => {
  it('rejects strict APIs while best-effort APIs fall back', async () => {
    const attempt = { at: 1, ok: true, ms: 100 }

    await expect(recordAttemptOrThrow('strict-no-idb', attempt))
      .rejects.toThrow('IndexedDB is unavailable')
    await expect(getAllAttemptsOrThrow())
      .rejects.toThrow('IndexedDB is unavailable')
    await expect(rewriteAttemptsForItem('strict-no-idb', () => undefined))
      .rejects.toThrow('IndexedDB is unavailable')
    await expect(recordAttempt('best-effort-no-idb', attempt)).resolves.toBeUndefined()
    await expect(getAllAttempts()).resolves.toEqual([])
    await expect(getAttempts('best-effort-no-idb')).resolves.toEqual([])
  })
})
