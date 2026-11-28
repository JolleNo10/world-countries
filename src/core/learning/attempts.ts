import { ATTEMPT_STORE, getDb, reqToPromise, txDone } from '@/core/persistence/database'
import { toStoredAttempt } from './attemptRecord'
import type { Attempt, AttemptEntry, RecallItemId } from './types'

interface StoredAttempt extends Attempt {
  id: number
  key: RecallItemId
  itemId?: unknown
}

function evidenceFromRecord({ id: _id, key: _key, itemId: _itemId, ...evidence }: StoredAttempt): Attempt {
  return evidence
}

function entryFromRecord(record: StoredAttempt): AttemptEntry {
  // The evidence conversion removes all reserved identity fields.
  return { itemId: record.key, ...evidenceFromRecord(record) }
}

function attemptsForItem(store: IDBObjectStore, itemId: RecallItemId): IDBRequest<StoredAttempt[]> {
  const range = IDBKeyRange.bound([itemId], [itemId, []])
  return store.index('by_key_at').getAll(range)
}

/** Record interactive evidence and tolerate storage failures. */
export async function recordAttempt(itemId: RecallItemId, attempt: Attempt): Promise<void> {
  try {
    await recordAttemptOrThrow(itemId, attempt)
  } catch {
    /* non-critical */
  }
}

/** Append durable evidence and propagate storage failures. */
export async function recordAttemptOrThrow(itemId: RecallItemId, attempt: Attempt): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(ATTEMPT_STORE, 'readwrite')
  const done = txDone(tx)
  try {
    tx.objectStore(ATTEMPT_STORE).add(toStoredAttempt(itemId, attempt))
  } catch (error) {
    try {
      tx.abort()
    } catch {
      // The transaction may already have finished.
    }
    await done.catch(() => undefined)
    throw error
  }
  await done
}

export async function getAttempts(itemId: RecallItemId): Promise<Attempt[]> {
  try {
    const db = await getDb()
    const store = db.transaction(ATTEMPT_STORE, 'readonly').objectStore(ATTEMPT_STORE)
    const records = await reqToPromise(attemptsForItem(store, itemId))
    return records.map(evidenceFromRecord)
  } catch {
    return []
  }
}

export async function getAllAttempts(): Promise<AttemptEntry[]> {
  try {
    return await getAllAttemptsOrThrow()
  } catch {
    return []
  }
}

export async function getAllAttemptsOrThrow(): Promise<AttemptEntry[]> {
  const db = await getDb()
  const store = db.transaction(ATTEMPT_STORE, 'readonly').objectStore(ATTEMPT_STORE)
  const records: StoredAttempt[] = await reqToPromise(store.getAll())
  return records.map(entryFromRecord)
}

/** Rewrite one item's history atomically, keeping its existing record IDs. */
export async function rewriteAttemptsForItem(
  itemId: RecallItemId,
  rewrite: (attempt: Attempt, index: number, history: readonly Attempt[]) => Partial<Attempt> | void,
): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(ATTEMPT_STORE, 'readwrite')
  const done = txDone(tx)
  let failure: { error: unknown } | undefined
  const abort = (error: unknown) => {
    failure = { error }
    tx.abort()
  }

  try {
    const store = tx.objectStore(ATTEMPT_STORE)
    const request = attemptsForItem(store, itemId)
    // The request event keeps the transaction active while mutations are queued.
    request.onsuccess = () => {
      try {
        const records = request.result
        const history = records.map(evidenceFromRecord)
        const updates = records.flatMap((record, index) => {
          const update = rewrite(history[index]!, index, history)
          if (update === undefined) return []
          return [{ ...toStoredAttempt(itemId, { ...record, ...update }), id: record.id }]
        })
        for (const update of updates) store.put(update)
      } catch (error) {
        abort(error)
      }
    }
  } catch (error) {
    abort(error)
  }

  try {
    // Asynchronous request failures abort the transaction by default.
    await done
  } catch (error) {
    throw failure ? failure.error : error
  }
}
