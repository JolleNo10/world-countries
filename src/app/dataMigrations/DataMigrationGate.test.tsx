// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import { Blob as NodeBlob } from 'node:buffer'
import { act, createElement, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isOverlayOpen } from '@/core/ui/overlayGuard'
import { getAllAttemptsOrThrow } from '@/core/learning'
import { getMnemonicsOrThrow } from '@/core/mnemonics'
import { getDb, txDone } from '@/core/persistence/database'
import { readPendingRestoreJournal } from '@/core/persistence/restoreStore'
import { exportWorldCountriesData, parseWorldCountriesData } from '@/features/world-countries'
import {
  getAllRetainedSubregionLearningSnapshots,
  getSubregionLearningState,
  SUBREGION_LEARNING_MEMBERSHIP_KEY,
  SUBREGION_LEARNING_STORAGE_KEY,
} from '@/features/world-countries/learning/subregionLearningStore'
import { countries } from '@/features/world-countries/data/countries'
import memoTransfer from '@/features/world-countries/memoFullDataV1.fixture.json'
import { DEFAULT_SETTINGS, deserializeSettings, loadSettings, serializeSettings, SETTINGS_STORAGE_KEY } from '@/app/settings/settings'
import { isAnswerMode } from '@/core/types'
import { ANSWER_MODE_STORAGE_KEY } from '@/core/ui/useAnswerMode'
import { IncompleteFullDataRestoreError, restoreFullData, resumeFullDataRestore } from './fullDataRestore'
import { DATA_MODEL_VERSION_STORAGE_KEY } from './dataModelVersion'
import { DataMigrationGate } from './DataMigrationGate'
import { __resetPwaUpdateForTests, __setPwaReloadForTests } from '@/app/settings/usePwaUpdate'
import type { AppDataMigration } from './migrationRunner'

let root: Root | null = null
let mount: HTMLDivElement

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  localStorage.clear()
  vi.restoreAllMocks()
  __resetPwaUpdateForTests()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

async function renderGate(
  storedVersion: { value: number },
  migrate: () => Promise<void>,
  writeVersion: (version: number) => void | Promise<void> = version => { storedVersion.value = version },
): Promise<HTMLDivElement> {
  mount = document.createElement('div')
  document.body.append(mount)
  const migrations: AppDataMigration[] = [{
    fromVersion: 0,
    toVersion: 1,
    title: 'Test update',
    migrate,
  }]
  await act(async () => {
    root = createRoot(mount)
    root.render(createElement(DataMigrationGate, {
      migrations,
      resumeRestore: async () => undefined,
      readVersion: () => storedVersion.value,
      writeVersion,
      children: createElement('div', { 'data-testid': 'application-child' }, 'Application mounted'),
    }))
  })
  return mount
}

async function flushUpdate(button: HTMLButtonElement): Promise<void> {
  await act(async () => {
    button.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

describe('DataMigrationGate', () => {
  it('mounts children after the recovery check when the stored model is current', async () => {
    const stored = { value: 1 }
    const migrate = vi.fn(async () => undefined)
    const view = await renderGate(stored, migrate)

    expect(view.querySelector('[data-testid="application-child"]')).not.toBeNull()
    expect(view.querySelector('[role="dialog"]')).toBeNull()
    expect(migrate).not.toHaveBeenCalled()
  })

  it('does not initialize PWA recovery while a migration is pending or running', async () => {
    const serviceWorker = Object.assign(new EventTarget(), {
      controller: null,
      getRegistration: vi.fn(),
      register: vi.fn(),
    })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker })
    const stored = { value: 0 }
    let resolveMigration!: () => void
    const migrate = vi.fn(() => new Promise<void>(resolve => { resolveMigration = resolve }))
    const view = await renderGate(stored, migrate)
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()
    const update = [...view.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Update data')!
    act(() => update.click())
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()
    await act(async () => { resolveMigration(); await Promise.resolve() })
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()
  })

  it('waits for explicit confirmation, prevents duplicate runs, then mounts children', async () => {
    const stored = { value: 0 }
    let resolveMigration!: () => void
    const migrate = vi.fn(() => new Promise<void>(resolve => { resolveMigration = resolve }))
    const view = await renderGate(stored, migrate)

    expect(view.querySelector('[data-testid="application-child"]')).toBeNull()
    expect(view.querySelector('[role="dialog"]')?.textContent).toContain('Data update required')
    expect(view.textContent).toContain('This version of World Countries needs to update your saved learning data')
    expect(migrate).not.toHaveBeenCalled()

    const update = [...view.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Update data')!
    act(() => {
      update.click()
      update.click()
    })

    expect(migrate).toHaveBeenCalledTimes(1)
    expect(view.querySelector('[role="status"]')?.textContent).toContain('Updating')
    expect(update.disabled).toBe(true)
    await act(async () => { resolveMigration(); await Promise.resolve() })

    expect(stored.value).toBe(1)
    expect(view.querySelector('[data-testid="application-child"]')).not.toBeNull()
    expect(view.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps children gated after migration failure and does not initialize PWA recovery on retry', async () => {
    const serviceWorker = Object.assign(new EventTarget(), {
      controller: null,
      getRegistration: vi.fn(),
      register: vi.fn(),
    })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker })
    const stored = { value: 0 }
    const migrate = vi.fn()
      .mockRejectedValueOnce(new Error('converter failed'))
      .mockResolvedValue(undefined)
    const view = await renderGate(stored, migrate)

    await flushUpdate([...view.querySelectorAll('button')][0]!)
    expect(stored.value).toBe(0)
    expect(view.querySelector('[data-testid="application-child"]')).toBeNull()
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('converter failed')
    expect([...view.querySelectorAll('button')].some(button => button.textContent?.trim() === 'Retry')).toBe(true)

    await flushUpdate([...view.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Retry')!)
    expect(stored.value).toBe(1)
    expect(migrate).toHaveBeenCalledTimes(2)
    expect(view.querySelector('[data-testid="application-child"]')).not.toBeNull()
  })

  it('offers manual recovery on newer data without changing markers or unblocking on no update', async () => {
    const stored = { value: 4 }
    const migrate = vi.fn(async () => undefined)
    const registration = new EventTarget() as ServiceWorkerRegistration
    Object.assign(registration, {
      active: Object.assign(new EventTarget(), { state: 'activated' }),
      waiting: null,
      installing: null,
      update: vi.fn(async () => undefined),
    })
    const serviceWorker = Object.assign(new EventTarget(), {
      controller: null,
      getRegistration: vi.fn(async () => registration),
      register: vi.fn(async () => registration),
    })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker })
    const reload = vi.fn()
    __setPwaReloadForTests(reload)
    vi.stubGlobal('__BUILD_TIME__', '2026-01-01T00:00:00.000Z')
    vi.stubGlobal('__BUILD_COMMIT__', 'test')
    vi.stubGlobal('__APP_VERSION__', 'test')
    const view = await renderGate(stored, migrate)

    expect(view.querySelector('[data-testid="application-child"]')).toBeNull()
    expect(view.querySelector('h1')?.textContent).toBe('Update World Countries to continue')
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('newer version of World Countries')
    expect(serviceWorker.getRegistration).toHaveBeenCalledOnce()
    const check = [...view.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Check for updates')!
    expect(check).toBeTruthy()
    await act(async () => { check.click(); await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(registration.update).toHaveBeenCalledOnce()
    expect(view.querySelector('[role="status"]')?.textContent).toContain('Up to date')
    expect(view.querySelector('[data-testid="application-child"]')).toBeNull()
    expect(migrate).not.toHaveBeenCalled()
    expect(stored.value).toBe(4)
    expect(reload).not.toHaveBeenCalled()
  })

  it('treats a failed version-marker write as incomplete and retries without initializing PWA recovery', async () => {
    const serviceWorker = Object.assign(new EventTarget(), {
      controller: null,
      getRegistration: vi.fn(),
      register: vi.fn(),
    })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker })
    const stored = { value: 0 }
    let failWrite = true
    const migrate = vi.fn(async () => undefined)
    const writeVersion = vi.fn((version: number) => {
      if (failWrite) throw new Error('marker quota failure')
      stored.value = version
    })
    const view = await renderGate(stored, migrate, writeVersion)
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()

    await flushUpdate([...view.querySelectorAll('button')][0]!)
    expect(migrate).toHaveBeenCalledTimes(1)
    expect(stored.value).toBe(0)
    expect(view.querySelector('[data-testid="application-child"]')).toBeNull()
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('marker quota failure')
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()

    failWrite = false
    await flushUpdate([...view.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Retry')!)
    expect(migrate).toHaveBeenCalledTimes(2)
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()
    expect(stored.value).toBe(1)
    expect(view.querySelector('[data-testid="application-child"]')).not.toBeNull()
  })

  it('cannot be dismissed and keeps focus trapping and overlay registration', async () => {
    const stored = { value: 0 }
    const view = await renderGate(stored, vi.fn(async () => undefined))
    const dialog = view.querySelector<HTMLElement>('[role="dialog"]')!
    const update = view.querySelector<HTMLButtonElement>('button')!

    expect(isOverlayOpen()).toBe(true)
    expect(view.querySelector('[aria-label="Close"]')).toBeNull()
    expect(document.activeElement).toBe(update)

    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(view.querySelector('[role="dialog"]')).not.toBeNull()
    expect(document.activeElement).toBe(update)

    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    update.dispatchEvent(tab)
    expect(tab.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(update)
  })
})

describe('full-data restore recovery', () => {
  beforeEach(async () => {
    vi.stubGlobal('Blob', NodeBlob)
    localStorage.setItem(DATA_MODEL_VERSION_STORAGE_KEY, '1')
    const db = await getDb()
    const tx = db.transaction(['attempts', 'mnemonics', 'restoreJournal'], 'readwrite')
    for (const store of tx.objectStoreNames) tx.objectStore(store).clear()
    await txDone(tx)
  })

  it('round-trips canonical application settings and transferred state on a current origin', async () => {
    // Match browser FileReader behavior for the Node Blobs used by fake IndexedDB.
    vi.stubGlobal('FileReader', class {
      result = ''
      onload?: () => void

      async readAsDataURL(blob: NodeBlob) {
        this.result = 'data:' + blob.type + ';base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64')
        this.onload?.()
      }
    })
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({
      masteryLatencyFactor: 2.2,
      sessionUnmasteredShare: 0.7,
      worldCountriesFuzzyAnswerMatching: true,
      ignored: 'not a settings field',
    }))
    localStorage.setItem(ANSWER_MODE_STORAGE_KEY, 'multiple-choice')
    localStorage.setItem('world-countries-world-metadata', 'destination order')
    localStorage.setItem('world-countries-typing-speed', 'destination calibration')
    localStorage.setItem('world-countries-hide-options', 'destination preference')
    localStorage.setItem('unrelated-key', 'keep')

    const backup = {
      ...memoTransfer,
      settings: { ...memoTransfer.settings, worldCountriesIncludedEntityGroups: ['territories', 'unknown'], worldCountriesFlagColours: 'all' },
    }
    await restoreFullData(parseWorldCountriesData(JSON.stringify(backup)))

    expect(readFeatureStorage()).toEqual(memoTransfer.featureStorage)
    const { answerMode, ...appSettings } = backup.settings
    const settings = localStorage.getItem(SETTINGS_STORAGE_KEY)
    expect(JSON.parse(settings!)).toEqual({
      ...appSettings, masteryLatencyFactor: 2.2, sessionUnmasteredShare: 0.7,
    })
    expect(localStorage.getItem(ANSWER_MODE_STORAGE_KEY)).toBe(answerMode)
    expect(localStorage.getItem('world-countries-typing-speed')).toBe('destination calibration')
    expect(localStorage.getItem('world-countries-hide-options')).toBe('destination preference')
    expect(localStorage.getItem('unrelated-key')).toBe('keep')
    expect(localStorage.getItem(DATA_MODEL_VERSION_STORAGE_KEY)).toBe('1')
    expect(await readPendingRestoreJournal()).toBeNull()

    const storedMode = localStorage.getItem(ANSWER_MODE_STORAGE_KEY)
    if (!isAnswerMode(storedMode)) throw new Error('Expected a stored answer mode')
    const exported = await exportWorldCountriesData(1, { ...loadSettings(), answerMode: storedMode })
    const { exportedAt: _newDate, ...actual } = JSON.parse(await exported.text())
    const { exportedAt: _oldDate, ...expected } = backup
    expect(actual).toEqual(expected)
  })

  it('round-trips Flag milestones, membership history and acquisition evidence through a version-1 restore', async () => {
    const subregionId = 'northern-europe'
    const current = { subregionId, flagsLearnedAt: 11 }
    const historical = { countriesLearnedAt: 12, flagsLearnedAt: 13 }
    const flagAnswer = {
      itemId: 'world-countries:flag-to-country:IS', at: 11, ok: true, ms: 175,
      attemptType: 'learning', evidenceKind: 'recall', localDate: '1970-01-01',
    }
    const incoming = parseWorldCountriesData(JSON.stringify({
      ...memoTransfer,
      mnemonics: [],
      attempts: [flagAnswer],
      featureStorage: {
        ...memoTransfer.featureStorage,
        [SUBREGION_LEARNING_STORAGE_KEY]: JSON.stringify([current]),
        [SUBREGION_LEARNING_MEMBERSHIP_KEY]: JSON.stringify({
          [subregionId]: { current: 'IS', history: { 'IS|NO': historical } },
        }),
      },
    }))
    const unrelated = { itemId: 'pi:chunk:2', at: 2, ok: true, ms: 33 }
    const db = await getDb()
    const tx = db.transaction('attempts', 'readwrite')
    const { itemId, ...attempt } = unrelated
    tx.objectStore('attempts').add({ ...attempt, key: itemId })
    await txDone(tx)
    localStorage.setItem('unrelated-key', 'preserve')

    await restoreFullData(incoming)
    const exported = await exportWorldCountriesData(1, incoming.settings)
    const roundTrip = parseWorldCountriesData(await exported.text())
    expect(roundTrip.featureStorage).toEqual(incoming.featureStorage)
    expect(roundTrip.attempts).toEqual([flagAnswer])
    expect(getAllRetainedSubregionLearningSnapshots()).toEqual([
      { ...current, countryIds: ['IS'] },
      { ...historical, subregionId, countryIds: ['IS', 'NO'] },
    ])
    const reduced = countries.filter(country => country.id === 'IS')
    const expanded = countries.filter(country => country.id === 'IS' || country.id === 'NO')
    expect(getSubregionLearningState(subregionId, expanded)).toEqual({ subregionId, ...historical })
    expect(getSubregionLearningState(subregionId, reduced)).toEqual(current)

    await restoreFullData(parseWorldCountriesData(JSON.stringify({ ...memoTransfer, mnemonics: [] })))
    expect(getSubregionLearningState(subregionId, reduced)).toBeNull()
    expect(await getAllAttemptsOrThrow()).toEqual(expect.arrayContaining([unrelated]))
    expect((await getAllAttemptsOrThrow()).some(answer => answer.itemId === flagAnswer.itemId)).toBe(false)
    expect(localStorage.getItem('unrelated-key')).toBe('preserve')
  })

  it('requires the destination to complete its logical migration before replacement', async () => {
    localStorage.removeItem(DATA_MODEL_VERSION_STORAGE_KEY)
    await expect(restoreFullData(parseWorldCountriesData(JSON.stringify(memoTransfer))))
      .rejects.toThrow('Complete the World Countries data update')
    expect(await getAllAttemptsOrThrow()).toEqual([])
    expect(await readPendingRestoreJournal()).toBeNull()
  })

  it('removes absent keys before writing larger replacement values', async () => {
    const removeKey = 'world-countries-world-metadata'
    localStorage.setItem(removeKey, 'old world order')
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (this.getItem(removeKey) !== null) throw new Error('storage quota exceeded')
      setItem.call(this, key, value)
    })
    const { [removeKey]: missingValue, ...otherKeys } = memoTransfer.featureStorage
    const backup = { ...memoTransfer, featureStorage: { ...otherKeys, [removeKey]: missingValue } }

    await restoreFullData(parseWorldCountriesData(JSON.stringify(backup)))

    expect(readFeatureStorage()).toEqual(memoTransfer.featureStorage)
    expect(await readPendingRestoreJournal()).toBeNull()
  })

  it('applies shrinking replacements before writes that need the freed space', async () => {
    const shrinkingKey = 'world-countries-journey-preference'
    localStorage.setItem(shrinkingKey, 'europe')
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key !== shrinkingKey && this.getItem(shrinkingKey) === 'europe') throw new Error('storage quota exceeded')
      setItem.call(this, key, value)
    })

    await restoreFullData(parseWorldCountriesData(JSON.stringify(memoTransfer)))

    expect(readFeatureStorage()).toEqual(memoTransfer.featureStorage)
    expect(await readPendingRestoreJournal()).toBeNull()
  })

  it('recovers a pre-change canonical settings journal without rewriting its settings string', async () => {
    const legacySettings = '{"masteryLatencyFactor":2.25,"offlineMode":true,"sessionUnmasteredShare":0.7,"worldCountriesFuzzyAnswerMatching":false,"worldCountriesNewItemsPerSet":5,"worldCountriesIncludedEntityGroups":["legacy-entity-group"]}'
    const db = await getDb()
    const tx = db.transaction('restoreJournal', 'readwrite')
    const done = txDone(tx)
    tx.objectStore('restoreJournal').add({
      id: 'pending',
      writes: {
        ...memoTransfer.featureStorage,
        [SETTINGS_STORAGE_KEY]: legacySettings,
        [ANSWER_MODE_STORAGE_KEY]: 'typing',
      },
    })
    await done

    const setItem = Storage.prototype.setItem
    const failSettingsWrite = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === SETTINGS_STORAGE_KEY) throw new Error('settings write unavailable')
      setItem.call(this, key, value)
    })
    await expect(resumeFullDataRestore()).rejects.toThrow('settings write unavailable')
    expect(await readPendingRestoreJournal()).toMatchObject({
      writes: { [SETTINGS_STORAGE_KEY]: legacySettings },
    })

    failSettingsWrite.mockRestore()
    await resumeFullDataRestore()

    expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).toBe(legacySettings)
    expect(await readPendingRestoreJournal()).toBeNull()
  })

  it('recovers partial localStorage writes without replaying evidence', async () => {
    localStorage.setItem('world-countries-world-metadata', 'old world order')
    localStorage.setItem('world-countries-continent-metadata', 'old continent order')
    const setItem = Storage.prototype.setItem
    const failWrite = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'world-countries-continent-metadata') throw new Error('storage quota exceeded')
      setItem.call(this, key, value)
    })
    const data = parseWorldCountriesData(JSON.stringify(memoTransfer))

    await expect(restoreFullData(data)).rejects.toBeInstanceOf(IncompleteFullDataRestoreError)
    expect(localStorage.getItem('world-countries-world-metadata')).toBeNull()
    expect(localStorage.getItem('world-countries-continent-metadata')).toBe('old continent order')
    expect(await getAllAttemptsOrThrow()).toEqual(data.attempts)
    expect(await getMnemonicsOrThrow()).toEqual(data.mnemonics)
    expect(await readPendingRestoreJournal()).not.toBeNull()

    failWrite.mockRestore()
    const db = await getDb()
    const transaction = vi.spyOn(db, 'transaction')
    await resumeFullDataRestore()
    await resumeFullDataRestore()

    expect(transaction.mock.calls.filter(([, mode]) => mode === 'readwrite')).toEqual([['restoreJournal', 'readwrite']])
    expect(await getAllAttemptsOrThrow()).toEqual(data.attempts)
    expect(readFeatureStorage()).toEqual(memoTransfer.featureStorage)
    expect(deserializeSettings(localStorage.getItem(SETTINGS_STORAGE_KEY))).toMatchObject({
      masteryLatencyFactor: 1.4, sessionUnmasteredShare: 0.5,
    })
    expect(await readPendingRestoreJournal()).toBeNull()
  })

  it('reports an incomplete restore if the final journal deletion fails', async () => {
    const deleteRecord = IDBObjectStore.prototype.delete
    const failDelete = vi.spyOn(IDBObjectStore.prototype, 'delete')
      .mockImplementation(function (this: IDBObjectStore, key) {
        if (this.name === 'restoreJournal') throw new Error('journal deletion failed')
        return deleteRecord.call(this, key)
      })

    await expect(restoreFullData(parseWorldCountriesData(JSON.stringify(memoTransfer))))
      .rejects.toThrow('journal deletion failed')
    expect(readFeatureStorage()).toEqual(memoTransfer.featureStorage)
    expect(await readPendingRestoreJournal()).not.toBeNull()

    failDelete.mockRestore()
    await resumeFullDataRestore()
    expect(await readPendingRestoreJournal()).toBeNull()
  })

  it('runs startup recovery before mounting the application and retries a failed write', async () => {
    const serviceWorker = Object.assign(new EventTarget(), {
      controller: null,
      getRegistration: vi.fn(),
      register: vi.fn(),
    })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker })
    const removeItem = Storage.prototype.removeItem
    const failRemove = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key) {
      if (key === 'world-countries-world-metadata') throw new Error('storage unavailable')
      removeItem.call(this, key)
    })
    const data = parseWorldCountriesData(JSON.stringify(memoTransfer))
    await expect(restoreFullData(data)).rejects.toThrow('storage unavailable')

    const mountProvider = vi.fn(() => createElement('div', null, 'Providers mounted'))
    const readVersion = vi.fn(() => Number(localStorage.getItem(DATA_MODEL_VERSION_STORAGE_KEY)))
    const migrate = vi.fn(async () => undefined)
    mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(StrictMode, null,
        createElement(DataMigrationGate, {
          readVersion,
          migrations: [{ fromVersion: 0, toVersion: 1, title: 'Update learning data', migrate }],
          children: createElement(mountProvider),
        }),
      ))
    })

    expect(mount.querySelector('[role="status"]')?.textContent).toContain('unfinished restore')
    expect(mountProvider).not.toHaveBeenCalled()
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()
    await waitForGate(() => mount.querySelector('[role="alert"]') !== null)
    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('storage unavailable')
    expect(mount.querySelector('[aria-label="Close"]')).toBeNull()
    expect(readVersion).not.toHaveBeenCalled()
    expect(mountProvider).not.toHaveBeenCalled()
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()

    failRemove.mockRestore()
    act(() => mount.querySelector<HTMLButtonElement>('button')!.click())
    expect(mountProvider).not.toHaveBeenCalled()
    await waitForGate(() => mount.textContent === 'Providers mounted')

    expect(migrate).not.toHaveBeenCalled()
    expect(serviceWorker.getRegistration).not.toHaveBeenCalled()
    expect(await getAllAttemptsOrThrow()).toEqual(data.attempts)
    expect(readFeatureStorage()).toEqual(memoTransfer.featureStorage)
    expect(await readPendingRestoreJournal()).toBeNull()
  })

  it('rejects an unexpected journal key before applying any of its writes', async () => {
    const db = await getDb()
    const tx = db.transaction('restoreJournal', 'readwrite')
    const done = txDone(tx)
    tx.objectStore('restoreJournal').add({
      id: 'pending',
      writes: {
        ...memoTransfer.featureStorage,
        [SETTINGS_STORAGE_KEY]: serializeSettings(DEFAULT_SETTINGS),
        [ANSWER_MODE_STORAGE_KEY]: 'typing',
        [DATA_MODEL_VERSION_STORAGE_KEY]: '0',
      },
    })
    await done
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')

    await expect(resumeFullDataRestore()).rejects.toThrow('exactly the World Countries storage keys')
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(await readPendingRestoreJournal()).not.toBeNull()
  })
})

function readFeatureStorage(): Record<string, string | null> {
  return Object.fromEntries(Object.keys(memoTransfer.featureStorage).map(key => [key, localStorage.getItem(key)]))
}

async function waitForGate(isReady: () => boolean): Promise<void> {
  const deadline = performance.now() + 2_000
  while (!isReady()) {
    if (performance.now() >= deadline) throw new Error('Timed out waiting for startup recovery. ' + mount.textContent)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  }
}
