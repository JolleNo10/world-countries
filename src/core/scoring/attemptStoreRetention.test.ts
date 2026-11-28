// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAllAttemptsOrThrow, recordAttemptOrThrow, type Attempt } from '@/core/learning'
import { getMnemonic, putMnemonic } from '@/core/mnemonics'
import { addAttemptRaw, addAttemptRawOrThrow, getAttemptsForKey, getDb, reqToPromise, rewriteAttemptsForKey, txDone } from './attemptStore'

let testKey = 0

function uniqueKey(prefix: string): string {
  testKey += 1
  return `${prefix}:${testKey}`
}

describe('standalone attempt and mnemonic storage', () => {
  it('upgrades a populated version 1 database in place', async () => {
    vi.stubGlobal('indexedDB', new IDBFactory())
    vi.resetModules()
    try {
      const attempt = { key: 'world-countries:shape-to-country:FO', at: 42, ok: true, ms: 101 }
      const mnemonic = { targetId: 'geo:country-capital:FO', text: 'Written in v1', image: null, updatedAt: 41 }
      const request = indexedDB.open('world-countries', 1)
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true })
        store.createIndex('by_key', 'key')
        store.createIndex('by_at', 'at')
        store.createIndex('by_key_at', ['key', 'at'])
        store.add(attempt)
        request.result.createObjectStore('mnemonics', { keyPath: 'targetId' }).add(mnemonic)
      }
      const original = await reqToPromise(request)
      original.close()

      const upgraded = await import('./attemptStore')
      const database = await upgraded.getDb()
      try {
        expect(database.version).toBe(2)
        const tx = database.transaction(['attempts', 'mnemonics', 'restoreJournal'])
        expect(tx.objectStore('restoreJournal').keyPath).toBe('id')
        expect(Array.from(tx.objectStore('attempts').indexNames)).toEqual(['by_at', 'by_key', 'by_key_at'])
        await expect(Promise.all([
          reqToPromise(tx.objectStore('attempts').get(1)),
          reqToPromise(tx.objectStore('mnemonics').get(mnemonic.targetId)),
          reqToPromise(tx.objectStore('restoreJournal').count()),
        ])).resolves.toEqual([{ ...attempt, id: 1 }, mnemonic, 0])
      } finally {
        database.close()
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })

  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('initializes only the standalone database and round-trips evidence and mnemonics', async () => {
    const itemId = 'world-countries:location-to-country:NO'
    const memoAttempt = { id: 1, key: itemId, at: 1, ok: true, ms: 20 }
    const memoMnemonic = {
      targetId: 'geo:country-capital:NO', text: 'Memo mnemonic', image: null, updatedAt: 1,
    }
    const memoRequest = indexedDB.open('major-system', 4)
    memoRequest.onupgradeneeded = () => {
      const db = memoRequest.result
      const attempts = db.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true })
      attempts.createIndex('by_key', 'key')
      attempts.createIndex('by_at', 'at')
      attempts.createIndex('by_key_at', ['key', 'at'])
      attempts.put(memoAttempt)
      db.createObjectStore('mnemonics', { keyPath: 'targetId' }).put(memoMnemonic)
      db.createObjectStore('pi_stories', { keyPath: 'seg' }).put({ seg: 0, text: 'Memo story' })
    }
    const memo = await reqToPromise(memoRequest)

    try {
      const legacyItems = '{"enc:42":{"attempts":[{"at":1,"ok":true,"ms":20}]}}'
      localStorage.setItem('major-item-data', legacyItems)
      const open = vi.spyOn(indexedDB, 'open')
      const deleteDatabase = vi.spyOn(indexedDB, 'deleteDatabase')
      const getItem = vi.spyOn(Storage.prototype, 'getItem')
      const setItem = vi.spyOn(Storage.prototype, 'setItem')
      const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
      const clear = vi.spyOn(Storage.prototype, 'clear')

      const connection = getDb()
      expect(getDb()).toBe(connection)
      const db = await connection
      expect(open.mock.calls).toEqual([['world-countries', 2]])
      expect(db.name).toBe('world-countries')
      expect(db.version).toBe(2)
      expect(Array.from(db.objectStoreNames)).toEqual(['attempts', 'mnemonics', 'restoreJournal'])
      const schema = db.transaction(['attempts', 'mnemonics'])
      const attempts = schema.objectStore('attempts')
      expect(attempts.keyPath).toBe('id')
      expect(attempts.autoIncrement).toBe(true)
      expect(Array.from(attempts.indexNames, name => [name, attempts.index(name).keyPath])).toEqual([
        ['by_at', 'at'],
        ['by_key', 'key'],
        ['by_key_at', ['key', 'at']],
      ])
      const mnemonics = schema.objectStore('mnemonics')
      expect(mnemonics.keyPath).toBe('targetId')
      expect(mnemonics.autoIncrement).toBe(false)
      expect(Array.from(mnemonics.indexNames)).toEqual([])
      await txDone(schema)

      await expect(getAllAttemptsOrThrow()).resolves.toEqual([])
      await expect(getMnemonic(memoMnemonic.targetId)).resolves.toBeNull()

      const first: Attempt = {
        at: 42, ok: true, ms: Infinity, evidenceKind: 'recall',
        localDate: '2026-11-28', attemptType: 'learning',
      }
      const second: Attempt = { at: 12, ok: false, ms: NaN, evidenceKind: 'recognition' }
      for (const attempt of [first, second, first]) {
        await recordAttemptOrThrow(itemId, attempt)
      }
      await expect(getAllAttemptsOrThrow()).resolves.toEqual(
        [first, second, first].map(attempt => ({ itemId, ...attempt })),
      )

      const mnemonic = { ...memoMnemonic, text: 'World Countries mnemonic', updatedAt: 41, countryIds: ['NO'] }
      await putMnemonic(mnemonic)
      await expect(getMnemonic(mnemonic.targetId)).resolves.toEqual(mnemonic)

      expect(open.mock.calls).toEqual([['world-countries', 2]])
      expect(deleteDatabase).not.toHaveBeenCalled()
      expect(getItem).not.toHaveBeenCalled()
      expect(setItem).not.toHaveBeenCalled()
      expect(removeItem).not.toHaveBeenCalled()
      expect(clear).not.toHaveBeenCalled()
      expect(localStorage.getItem('major-item-data')).toBe(legacyItems)
      expect(localStorage.getItem('major-attempts-migrated')).toBeNull()

      expect(memo.version).toBe(4)
      expect(Array.from(memo.objectStoreNames)).toEqual(['attempts', 'mnemonics', 'pi_stories'])
      const original = memo.transaction(['attempts', 'mnemonics', 'pi_stories'])
      const rows = await Promise.all(['attempts', 'mnemonics', 'pi_stories'].map(
        store => reqToPromise(original.objectStore(store).getAll()),
      ))
      expect(rows).toEqual([[memoAttempt], [memoMnemonic], [{ seg: 0, text: 'Memo story' }]])
    } finally {
      memo.close()
    }
  })
})

describe('attempt history retention', () => {
  it.each([
    ['best-effort', addAttemptRaw],
    ['strict', addAttemptRawOrThrow],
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

    const attempts = await getAttemptsForKey(key)
    expect(attempts).toHaveLength(203)
    expect(attempts.slice(0, 2)).toEqual([oldFailure, oldSuccess])
    expect(attempts[attempts.length - 1]).toEqual({ at: currentAt + 200, ok: true, ms: 100 })
    await expect(getAttemptsForKey(otherKey)).resolves.toEqual([otherAttempt])
  })

  it('strictly appends a record while preserving opaque metadata', async () => {
    const key = uniqueKey('strict-append')
    await addAttemptRawOrThrow(key, {
      at: 10,
      ok: true,
      ms: 100,
      attemptType: 'learning',
      custom: { source: 'migration' },
    } as Parameters<typeof addAttemptRawOrThrow>[1] & Record<string, unknown>)

    await expect(getAttemptsForKey(key)).resolves.toEqual([expect.objectContaining({
      at: 10,
      ok: true,
      ms: 100,
      attemptType: 'learning',
      custom: { source: 'migration' },
    })])
  })

  it('propagates a write failure only through the strict append API', async () => {
    const key = uniqueKey('write-failure')
    const existing = { at: 1, ok: false, ms: 50 }
    const uncloneable = { at: 2, ok: true, ms: 100, custom: () => undefined }

    await addAttemptRawOrThrow(key, existing)
    await expect(addAttemptRawOrThrow(key, uncloneable))
      .rejects.toMatchObject({ name: 'DataCloneError' })
    await expect(addAttemptRaw(key, uncloneable)).resolves.toBeUndefined()
    await expect(getAttemptsForKey(key)).resolves.toEqual([existing])
  })

  it('rewrites only one key while preserving IDs, order, and arbitrary metadata', async () => {
    const selectedKey = uniqueKey('rewrite-selected')
    const otherKey = uniqueKey('rewrite-other')
    await addAttemptRaw(selectedKey, { at: 1, ok: true, ms: 100, custom: { source: 'keep' } } as Parameters<typeof addAttemptRaw>[1] & Record<string, unknown>)
    await addAttemptRaw(selectedKey, { at: 2, ok: false, ms: 200, evidenceKind: 'recognition' } as Parameters<typeof addAttemptRaw>[1] & Record<string, unknown>)
    await addAttemptRaw(otherKey, { at: 3, ok: true, ms: 300, custom: 'untouched' } as Parameters<typeof addAttemptRaw>[1] & Record<string, unknown>)

    const before = await reqToPromise(await getDb().then(db => db.transaction('attempts', 'readonly').objectStore('attempts').getAll()))
    const selectedBefore = before.filter(record => record.key === selectedKey)
    const otherBefore = before.filter(record => record.key === otherKey)

    await rewriteAttemptsForKey(selectedKey, (attempt, index) => ({
      attemptType: index === 0 ? 'learning' : 'legacy',
      customRewrite: true,
    }))

    const after = await reqToPromise(await getDb().then(db => db.transaction('attempts', 'readonly').objectStore('attempts').getAll()))
    const selectedAfter = after.filter(record => record.key === selectedKey)
    const otherAfter = after.filter(record => record.key === otherKey)

    expect(selectedAfter).toHaveLength(2)
    expect(selectedAfter.map(record => record.id)).toEqual(selectedBefore.map(record => record.id))
    expect(selectedAfter.map(record => record.at)).toEqual([1, 2])
    expect(selectedAfter[0]).toMatchObject({ attemptType: 'learning', custom: { source: 'keep' }, customRewrite: true })
    expect(selectedAfter[1]).toMatchObject({ attemptType: 'legacy', evidenceKind: 'recognition', customRewrite: true })
    expect(otherAfter).toEqual(otherBefore)
  })
})
