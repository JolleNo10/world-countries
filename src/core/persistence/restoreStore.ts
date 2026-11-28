import { toStoredAttempt } from '@/core/learning/attemptRecord'
import type { AttemptEntry } from '@/core/learning/types'
import type { MnemonicRecord } from '@/core/mnemonics/types'
import { ATTEMPT_STORE, getDb, MNEMONIC_STORE, reqToPromise, RESTORE_JOURNAL_STORE, txDone } from './database'

const RESTORE_JOURNAL_ID = 'pending'

interface RestoreReplacement {
  attempts: readonly AttemptEntry[]
  mnemonics: readonly MnemonicRecord[]
  ownsAttempt: (key: string) => boolean
  ownsMnemonic: (targetId: string) => boolean
  writes: Readonly<Record<string, string | null>>
}

export class PendingRestoreError extends Error {
  constructor() {
    super('A previous restore is still pending.')
  }
}

/** Replace only the caller's records and commit the recovery journal with them. */
export async function replaceRecordsForRestore({
  attempts, mnemonics, ownsAttempt, ownsMnemonic, writes,
}: RestoreReplacement): Promise<void> {
  const db = await getDb()
  const tx = db.transaction([ATTEMPT_STORE, MNEMONIC_STORE, RESTORE_JOURNAL_STORE], 'readwrite')
  const done = txDone(tx)
  let failure: unknown

  // Every callback runs inside an active IndexedDB request event. Request
  // errors abort by default; synchronous failures must explicitly abort.
  const guard = (work: () => void) => {
    try {
      work()
    } catch (error) {
      failure = error
      tx.abort()
    }
  }

  guard(() => {
    const attemptsStore = tx.objectStore(ATTEMPT_STORE)
    const mnemonicStore = tx.objectStore(MNEMONIC_STORE)
    const journal = tx.objectStore(RESTORE_JOURNAL_STORE)
    const pending = journal.count()

    pending.onsuccess = () => guard(() => {
      if (pending.result !== 0) throw new PendingRestoreError()
      const deleteAttempts = attemptsStore.openCursor()
      const deleteMnemonics = mnemonicStore.openCursor()
      let remainingScans = 2

      const insertReplacement = () => {
        if (--remainingScans !== 0) return
        for (const attempt of attempts) {
          attemptsStore.add(toStoredAttempt(attempt.itemId, attempt))
        }
        for (const mnemonic of mnemonics) mnemonicStore.add(mnemonic)
        journal.add({ id: RESTORE_JOURNAL_ID, writes })
      }

      deleteAttempts.onsuccess = () => guard(() => {
        const cursor = deleteAttempts.result
        if (!cursor) return insertReplacement()
        if (typeof cursor.value.key === 'string' && ownsAttempt(cursor.value.key)) cursor.delete()
        cursor.continue()
      })

      deleteMnemonics.onsuccess = () => guard(() => {
        const cursor = deleteMnemonics.result
        if (!cursor) return insertReplacement()
        if (typeof cursor.primaryKey === 'string' && ownsMnemonic(cursor.primaryKey)) cursor.delete()
        cursor.continue()
      })
    })
  })

  try {
    await done
  } catch (error) {
    throw failure ?? error
  }
}

/** Return pending recovery data for the application to validate before use. */
export async function readPendingRestoreJournal(): Promise<unknown> {
  const db = await getDb()
  const store = db.transaction(RESTORE_JOURNAL_STORE, 'readonly').objectStore(RESTORE_JOURNAL_STORE)
  const records = await reqToPromise(store.getAll())
  if (records.length === 0) return null
  if (records.length !== 1 || records[0]?.id !== RESTORE_JOURNAL_ID) {
    throw new Error('Invalid restore journal.')
  }
  return records[0]
}

/** Call only after every journaled storage operation has succeeded. */
export async function clearPendingRestoreJournal(): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(RESTORE_JOURNAL_STORE, 'readwrite')
  const done = txDone(tx)
  try {
    tx.objectStore(RESTORE_JOURNAL_STORE).delete(RESTORE_JOURNAL_ID)
  } catch (error) {
    tx.abort()
    await done.catch(() => undefined)
    throw error
  }
  await done
}
