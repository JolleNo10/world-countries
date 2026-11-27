import type { Direction } from '@/core/types'
import {
  type Attempt, itemKey,
  HISTORY_RETENTION_DAYS, HISTORY_MAX, DAY_MS,
} from '@/core/scoring/itemStore'

// Per-answer attempts log, stored in IndexedDB (not the localStorage item blob).
// Appends are cheap and time/item-indexed; the localStorage store keeps only the
// small hot metadata used for synchronous question selection.
//
// Record: { id (auto), key: "enc:42", at, ok, ms, ...opaque metadata }

const DB_NAME = 'world-countries'
const DB_VERSION = 1
const STORE = 'attempts'

interface AttemptRecord extends Attempt {
  id?: number
  key: string
  [metadata: string]: unknown
}

/** Persistence policy for append-heavy attempt history. */
export interface AttemptWriteOptions {
  pruneHistory?: boolean
}

export function shouldPruneAttemptHistory(options: AttemptWriteOptions = {}): boolean {
  return options.pruneHistory !== false
}

export const hasIdb = typeof indexedDB !== 'undefined'

export function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

let dbPromise: Promise<IDBDatabase> | null = null

// Sole owner of the world-countries IndexedDB connection and schema version.
export function getDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE)) {
          const os = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
          os.createIndex('by_key', 'key')
          os.createIndex('by_at', 'at')
          os.createIndex('by_key_at', ['key', 'at'])
        }
        if (!db.objectStoreNames.contains('mnemonics')) {
          db.createObjectStore('mnemonics', { keyPath: 'targetId' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}

// Append one attempt under a raw key and prune that key's history
// (time window + hard cap). Callers may disable pruning when their learning
// semantics require complete retained evidence.
async function appendAttemptRawOrThrow(
  key: string,
  attempt: Attempt,
  options: AttemptWriteOptions = {},
): Promise<void> {
  if (!hasIdb) throw new Error('IndexedDB is unavailable')
  const db = await getDb()
  const tx = db.transaction(STORE, 'readwrite')
  const os = tx.objectStore(STORE)
  os.add({ key, ...attempt } as AttemptRecord)

  if (!shouldPruneAttemptHistory(options)) {
    await txDone(tx)
    return
  }

  const idx = os.index('by_key_at')
  const cutoff = attempt.at - HISTORY_RETENTION_DAYS * DAY_MS

  // [key, []] is the standard prefix upper bound — [] sorts above any number,
  // so this matches every [key, at] entry regardless of the timestamp.
  const keyRange = IDBKeyRange.bound([key], [key, []])

  // Drop entries older than the retention window for this key (at < cutoff).
  const oldRange = IDBKeyRange.bound([key], [key, cutoff], false, true)
  idx.openCursor(oldRange).onsuccess = e => {
    const cur = (e.target as IDBRequest<IDBCursorWithValue>).result
    if (cur) { cur.delete(); cur.continue() }
  }

  // Enforce the hard cap: delete oldest surplus beyond HISTORY_MAX.
  const countReq = idx.count(keyRange)
  countReq.onsuccess = () => {
    let surplus = countReq.result - HISTORY_MAX
    if (surplus > 0) {
      idx.openCursor(keyRange).onsuccess = e => {
        const cur = (e.target as IDBRequest<IDBCursorWithValue>).result
        if (cur && surplus > 0) { cur.delete(); surplus--; cur.continue() }
      }
    }
  }

  await txDone(tx)
}

/** Append an attempt and propagate IndexedDB failures to a durable caller. */
export async function addAttemptRawOrThrow(
  key: string,
  attempt: Attempt,
  options: AttemptWriteOptions = {},
): Promise<void> {
  await appendAttemptRawOrThrow(key, attempt, options)
}

// Ordinary interactive attempt recording remains best-effort.
export async function addAttemptRaw(
  key: string,
  attempt: Attempt,
  options: AttemptWriteOptions = {},
): Promise<void> {
  try {
    await appendAttemptRawOrThrow(key, attempt, options)
  } catch {
    /* non-critical */
  }
}

/**
 * Rewrite metadata on attempts for one raw key without changing record IDs,
 * ordering, or any metadata the callback does not replace.
 */
export async function rewriteAttemptsForKey(
  key: string,
  rewrite: (
    attempt: AttemptRecord,
    index: number,
    history: readonly AttemptRecord[],
  ) => Partial<AttemptRecord> | void,
): Promise<void> {
  if (!hasIdb) return

  const db = await getDb()
  const tx = db.transaction(STORE, 'readwrite')
  const os = tx.objectStore(STORE)
  const idx = os.index('by_key_at')
  const keyRange = IDBKeyRange.bound([key], [key, []])
  const records = await reqToPromise(idx.getAll(keyRange)) as AttemptRecord[]
  const history = records.map(({ id: _id, key: _key, ...attempt }) => attempt as AttemptRecord)

  records.forEach((record, index) => {
    const update = rewrite(history[index]!, index, history)
    if (update === undefined) return
    os.put({ ...record, ...update, id: record.id, key } as AttemptRecord)
  })

  await txDone(tx)
}

// Item-keyed convenience wrapper (direction + number → "enc:07").
export function addAttempt(dir: Direction, num: string, attempt: Attempt): Promise<void> {
  return addAttemptRaw(itemKey(dir, num), attempt)
}

export async function getAttemptsForKey(key: string): Promise<Attempt[]> {
  if (!hasIdb) return []
  try {
    const db = await getDb()
    const idx = db.transaction(STORE, 'readonly').objectStore(STORE).index('by_key_at')
    const range = IDBKeyRange.bound([key], [key, []])
    const recs = await reqToPromise(idx.getAll(range))
    return recs.map(({ id: _id, key: _key, ...attempt }) => attempt)
  } catch {
    return []
  }
}

export function getAttempts(dir: Direction, num: string): Promise<Attempt[]> {
  return getAttemptsForKey(itemKey(dir, num))
}

export async function getAllAttemptsOrThrow(): Promise<Array<{ key: string } & Attempt>> {
  if (!hasIdb) throw new Error('IndexedDB is unavailable')
  const db = await getDb()
  const os = db.transaction(STORE, 'readonly').objectStore(STORE)
  const recs = await reqToPromise(os.getAll())
  return recs.map(({ id: _id, ...attempt }) => attempt)
}

export async function getAllAttempts(): Promise<Array<{ key: string } & Attempt>> {
  try {
    return await getAllAttemptsOrThrow()
  } catch {
    return []
  }
}

// Eagerly open the standalone database at startup.
export function initAttempts(): void {
  if (hasIdb) void getDb()
}
