// @vitest-environment node

import { describe, expect, it } from 'vitest'
import {
  addAttemptRaw,
  addAttemptRawOrThrow,
  getAllAttempts,
  getAllAttemptsOrThrow,
  hasIdb,
  initAttempts,
} from './attemptStore'

describe('attempt store without IndexedDB', () => {
  it('skips eager initialization when IndexedDB is unavailable', () => {
    expect(hasIdb).toBe(false)
    expect(() => initAttempts()).not.toThrow()
  })

  it('rejects strict APIs while best-effort APIs fall back', async () => {
    const attempt = { at: 1, ok: true, ms: 100 }

    await expect(addAttemptRawOrThrow('strict-no-idb', attempt))
      .rejects.toThrow('IndexedDB is unavailable')
    await expect(getAllAttemptsOrThrow())
      .rejects.toThrow('IndexedDB is unavailable')
    await expect(addAttemptRaw('best-effort-no-idb', attempt)).resolves.toBeUndefined()
    await expect(getAllAttempts()).resolves.toEqual([])
  })
})
