// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ATTEMPT_STORE, getDb, reqToPromise } from '@/core/persistence/database'
import {
  getAllAttempts,
  getAllAttemptsOrThrow,
  getAttempts,
  recordAttempt,
  recordAttemptOrThrow,
  rewriteAttemptsForItem,
} from './attempts'

afterEach(() => vi.restoreAllMocks())

let testKey = 0

function uniqueKey(prefix: string): string {
  testKey += 1
  return `${prefix}:${testKey}`
}

async function readStoredAttempts() {
  const db = await getDb()
  return reqToPromise(db.transaction(ATTEMPT_STORE).objectStore(ATTEMPT_STORE).getAll())
}

describe('attempt history retention', () => {
  it.each([
    ['best-effort', recordAttempt],
    ['strict', recordAttemptOrThrow],
  ] as const)('retains complete history on the %s write path', async (_path, append) => {
    const key = uniqueKey('retained')
    const otherKey = uniqueKey('unrelated')
    const currentAt = Date.UTC(2026, 10, 28)
    const oldFailure = { at: Date.UTC(2026, 0, 1), ok: false, ms: 800 }
    const oldSuccess = { at: Date.UTC(2026, 0, 2), ok: true, ms: 500 }
    const otherAttempt = { at: oldFailure.at, ok: true, ms: 300 }

    await append(otherKey, otherAttempt)
    await append(key, oldFailure)
    await append(key, oldSuccess)
    for (let index = 0; index < 201; index += 1) {
      await append(key, { at: currentAt + index, ok: true, ms: 100 })
    }

    const attempts = await getAttempts(key)
    expect(attempts).toHaveLength(203)
    expect(attempts.slice(0, 2)).toEqual([oldFailure, oldSuccess])
    expect(attempts[attempts.length - 1]).toEqual({ at: currentAt + 200, ok: true, ms: 100 })
    await expect(getAttempts(otherKey)).resolves.toEqual([otherAttempt])
  })

  it('keeps opaque provenance, absent metadata and repeated evidence while reserving identity', async () => {
    const itemId = uniqueKey('recorded')
    const unrelated = uniqueKey('unrelated')
    const historical = {
      at: 10, ok: true, ms: Infinity, attemptType: 'historical-source',
      custom: { source: 'retained' },
    }
    const untyped = { at: 1, ok: false, ms: NaN }
    const withConflictingIdentity = { ...historical, id: -2, key: unrelated, itemId: unrelated }

    await recordAttemptOrThrow(itemId, withConflictingIdentity)
    await recordAttempt(itemId, untyped)
    await recordAttemptOrThrow(itemId, withConflictingIdentity)

    const expected = [historical, untyped, historical].map(attempt => ({ ...attempt, itemId }))
    expect((await getAllAttemptsOrThrow()).filter(row => row.itemId === itemId)).toStrictEqual(expected)
    expect((await getAllAttempts()).filter(row => row.itemId === itemId)).toStrictEqual(expected)
    await expect(getAttempts(itemId)).resolves.toStrictEqual([untyped, historical, historical])
    await expect(getAttempts(unrelated)).resolves.toEqual([])

    const stored = (await readStoredAttempts()).filter(row => row.key === itemId)
    expect(stored).toHaveLength(3)
    expect(stored[0].id).toBeGreaterThan(0)
    expect(stored[2].id).toBeGreaterThan(stored[0].id)
  })

  it('derives itemId from the persisted key even if a historical row contains conflicting metadata', async () => {
    const key = uniqueKey('historical')
    const evidence = { at: 1, ok: true, ms: 100 }
    const db = await getDb()
    const store = db.transaction(ATTEMPT_STORE, 'readwrite').objectStore(ATTEMPT_STORE)
    await reqToPromise(store.add({ ...evidence, key, itemId: 'unrelated' }))

    expect((await getAllAttemptsOrThrow()).find(row => row.itemId === key)).toStrictEqual({ ...evidence, itemId: key })
    await expect(getAttempts(key)).resolves.toStrictEqual([evidence])
  })

  it('propagates a write failure only through the strict append API', async () => {
    const key = uniqueKey('write-failure')
    const existing = { at: 1, ok: false, ms: 50 }
    const uncloneable = { at: 2, ok: true, ms: 100, custom: () => undefined }

    await recordAttemptOrThrow(key, existing)
    await expect(recordAttemptOrThrow(key, uncloneable))
      .rejects.toMatchObject({ name: 'DataCloneError' })
    await expect(recordAttempt(key, uncloneable)).resolves.toBeUndefined()
    await expect(getAttempts(key)).resolves.toEqual([existing])
  })

  it('rewrites in chronological order with stable ties and preserves record IDs and other targets', async () => {
    const selected = uniqueKey('rewrite-selected')
    const unrelated = uniqueKey('rewrite-unrelated')
    const first = { at: 2, ok: true, ms: 100, custom: { source: 'keep' } }
    const earliest = { at: 1, ok: false, ms: 200, evidenceKind: 'recognition' as const }
    const tied = { at: 2, ok: false, ms: 300 }
    await recordAttemptOrThrow(selected, first)
    await recordAttemptOrThrow(selected, earliest)
    await recordAttemptOrThrow(selected, tied)
    await recordAttemptOrThrow(unrelated, { at: 1, ok: true, ms: 300 })

    const before = await readStoredAttempts()
    const rewrite = vi.fn((_attempt, index, _history) => ({
      attemptType: index === 0 ? 'learning' : 'legacy',
      customRewrite: true,
      id: -1,
      key: unrelated,
      itemId: unrelated,
    }))
    await rewriteAttemptsForItem(selected, rewrite)
    const chronological = [earliest, first, tied]
    expect(rewrite.mock.calls).toStrictEqual(chronological.map((attempt, index) => [attempt, index, chronological]))

    expect(await readStoredAttempts()).toEqual(before.map(record => record.key === selected
      ? { ...record, attemptType: record.at === 1 ? 'learning' : 'legacy', customRewrite: true }
      : record))
    await expect(getAttempts(selected)).resolves.toEqual([
      { ...earliest, attemptType: 'learning', customRewrite: true },
      { ...first, attemptType: 'legacy', customRewrite: true },
      { ...tied, attemptType: 'legacy', customRewrite: true },
    ])
  })

  it.each(['callback', 'put'])('rolls back earlier updates after a later %s failure', async failureAt => {
    const selected = uniqueKey('rollback-selected')
    const unrelated = uniqueKey('rollback-unrelated')
    await recordAttemptOrThrow(selected, { at: 2, ok: true, ms: 100 })
    await recordAttemptOrThrow(selected, { at: 2, ok: false, ms: 200, attemptType: 'historic' })
    await recordAttemptOrThrow(unrelated, { at: 1, ok: true, ms: 300 })
    const before = await readStoredAttempts()
    const failure = new Error('Could not rewrite evidence')
    const put = IDBObjectStore.prototype.put
    const puts = vi.spyOn(IDBObjectStore.prototype, 'put')
    if (failureAt === 'put') {
      puts.mockImplementationOnce(put).mockImplementationOnce(() => { throw failure })
    }

    await expect(rewriteAttemptsForItem(selected, (_attempt, index) => {
      if (failureAt === 'callback' && index === 1) throw failure
      return { attemptType: 'legacy' }
    })).rejects.toBe(failure)

    if (failureAt === 'put') expect(puts).toHaveBeenCalledTimes(2)
    expect(await readStoredAttempts()).toEqual(before)
  })

  it('rolls back an earlier update when a later request fails asynchronously', async () => {
    const itemId = uniqueKey('async-rollback')
    await recordAttemptOrThrow(itemId, { at: 1, ok: true, ms: 100 })
    await recordAttemptOrThrow(itemId, { at: 2, ok: false, ms: 200 })
    const before = await readStoredAttempts()
    const put = IDBObjectStore.prototype.put
    vi.spyOn(IDBObjectStore.prototype, 'put')
      .mockImplementationOnce(put)
      .mockImplementationOnce(function (this: IDBObjectStore, record) {
        return this.add(record) // The record's primary key already exists.
      })

    await expect(rewriteAttemptsForItem(itemId, () => ({ attemptType: 'legacy' })))
      .rejects.toMatchObject({ name: 'ConstraintError' })
    expect(await readStoredAttempts()).toEqual(before)
  })
})
