const DB_NAME = 'world-countries'
const DB_VERSION = 2
export const ATTEMPT_STORE = 'attempts'
export const MNEMONIC_STORE = 'mnemonics'
export const RESTORE_JOURNAL_STORE = 'restoreJournal'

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
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

let dbPromise: Promise<IDBDatabase> | null = null

// Sole owner of the world-countries IndexedDB connection and schema version.
export function getDb(): Promise<IDBDatabase> {
  if (!hasIdb) return Promise.reject(new Error('IndexedDB is unavailable'))
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(ATTEMPT_STORE)) {
          const os = db.createObjectStore(ATTEMPT_STORE, { keyPath: 'id', autoIncrement: true })
          os.createIndex('by_key', 'key')
          os.createIndex('by_at', 'at')
          os.createIndex('by_key_at', ['key', 'at'])
        }
        if (!db.objectStoreNames.contains(MNEMONIC_STORE)) {
          db.createObjectStore(MNEMONIC_STORE, { keyPath: 'targetId' })
        }
        if (!db.objectStoreNames.contains(RESTORE_JOURNAL_STORE)) {
          db.createObjectStore(RESTORE_JOURNAL_STORE, { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    void dbPromise.catch(() => { dbPromise = null })
  }
  return dbPromise
}
