// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import { Blob as NodeBlob } from 'node:buffer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAllAttemptsOrThrow, recordAttemptOrThrow } from '@/core/learning'
import { getMnemonics, getMnemonicsOrThrow, putMnemonic } from '@/core/mnemonics'
import { getDb, txDone } from '@/core/persistence/database'
import { clearPendingRestoreJournal, readPendingRestoreJournal } from '@/core/persistence/restoreStore'
import { commitWorldCountriesRestore, exportWorldCountriesData, parseWorldCountriesData } from './dataTransfer'
import { getAllRetainedSubregionLearningSnapshots } from './learning/subregionLearningStore'
import memoTransfer from './memoFullDataV1.fixture.json'

const applicableSettings = {
  worldCountriesIncludedEntityGroups: [],
  worldCountriesFuzzyAnswerMatching: false,
  worldCountriesNewItemsPerSet: 'all',
  offlineMode: true,
  answerMode: 'typing',
} as const

const date = new Date('2026-11-27T12:00:00.000Z')

beforeEach(async () => {
  // Initialize the DB through its normal owner, as app startup does.
  const db = await getDb()
  const tx = db.transaction(['attempts', 'mnemonics', 'restoreJournal'], 'readwrite')
  tx.objectStore('attempts').clear()
  tx.objectStore('mnemonics').clear()
  tx.objectStore('restoreJournal').clear()
  await txDone(tx)
  vi.stubGlobal('Blob', NodeBlob)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function stubBlobReader(): void {
  // Fake IndexedDB uses Node structured cloning. Use Node Blobs and adapt the
  // FileReader boundary that normally receives browser Blobs.
  vi.stubGlobal('FileReader', class {
    result: string | null = null
    onload?: () => void

    async readAsDataURL(blob: NodeBlob) {
      const base64 = Buffer.from(await blob.arrayBuffer()).toString('base64')
      this.result = 'data:' + blob.type + ';base64,' + base64
      this.onload?.()
    }
  })
}

describe('World Countries complete data transfer', () => {
  it('parses a representative Memo version 1 export without writing to storage', () => {
    const transaction = vi.spyOn(IDBDatabase.prototype, 'transaction')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')

    const parsed = parseWorldCountriesData(JSON.stringify(memoTransfer))

    expect(parsed.exportedAt).toBe(memoTransfer.exportedAt)
    expect(parsed.attempts.map(({ ms }) => ms)).toEqual([Infinity, -Infinity, Infinity, NaN, 124])
    expect(parsed.attempts[0]).toEqual({ ...memoTransfer.attempts[0], ms: Infinity })
    expect(parsed.attempts[2]).toEqual(parsed.attempts[0])
    expect(parsed.mnemonics[1]).toMatchObject({ updatedAt: 0, countryIds: ['XK', 'AL'] })
    expect(parsed.mnemonics[1]?.image?.type).toBe('image/png')
    expect(parsed.featureStorage).toEqual(memoTransfer.featureStorage)
    expect(transaction).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
  })

  it.each(['2026-11-27T12:00:00Z', '2026-11-27T13:00:00+01:00'])(
    'accepts a valid export timestamp with an explicit time zone (%s)',
    exportedAt => {
      expect(parseWorldCountriesData(JSON.stringify({ ...memoTransfer, exportedAt })).exportedAt).toBe(exportedAt)
    },
  )

  it.each([
    ['wrong feature', { feature: 'memo' }, /complete World Countries/],
    ['wrong format', { format: 'geography' }, /complete World Countries/],
    ['format version', { version: 2 }, /backup format version/],
    ['older model', { sourceDataModelVersion: 0 }, /source data-model version/],
    ['newer model', { sourceDataModelVersion: 2 }, /source data-model version/],
    ['invalid export date', { exportedAt: '2026-02-30T12:00:00.000Z' }, /export timestamp/],
    ['missing attempts', { attempts: undefined }, /attempt records/],
    ['missing mnemonics', { mnemonics: undefined }, /mnemonic entries/],
    ['missing storage', { featureStorage: undefined }, /storage keys/],
    ['extra storage key', { featureStorage: { ...memoTransfer.featureStorage, other: null } }, /storage keys/],
    ['missing storage key', { featureStorage: { ...memoTransfer.featureStorage, 'world-countries-journey-preference': undefined } }, /storage keys/],
    ['invalid storage value', { featureStorage: { ...memoTransfer.featureStorage, 'world-countries-journey-preference': 1 } }, /storage keys/],
    ['missing settings', { settings: undefined }, /settings/],
    ['invalid entity groups', { settings: { ...memoTransfer.settings, worldCountriesIncludedEntityGroups: [1] } }, /invalid application settings/],
    ['invalid set size', { settings: { ...memoTransfer.settings, worldCountriesNewItemsPerSet: 6 } }, /invalid application settings/],
    ['invalid fuzzy matching', { settings: { ...memoTransfer.settings, worldCountriesFuzzyAnswerMatching: 1 } }, /invalid application settings/],
    ['invalid offline mode', { settings: { ...memoTransfer.settings, offlineMode: 'true' } }, /invalid application settings/],
    ['invalid answer mode', { settings: { ...memoTransfer.settings, answerMode: 'typed' } }, /invalid application settings/],
    ['duplicate targets', { mnemonics: [memoTransfer.mnemonics[0], memoTransfer.mnemonics[0]] }, /Duplicate mnemonic/],
  ])('rejects %s before any writes', (_label, patch, error) => {
    const transaction = vi.spyOn(IDBDatabase.prototype, 'transaction')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')

    expect(() => parseWorldCountriesData(JSON.stringify({ ...memoTransfer, ...patch }))).toThrow(error)
    expect(transaction).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
  })

  it.each([
    [{ itemId: 'pi:chunk:2' }, /recall target/],
    [{ itemId: 'world-countries:invalid:NO' }, /recall target/],
    [{ itemId: 'world-countries:country-to-flag:NO' }, /recall target/],
    [{ itemId: 'world-countries:location-to-country: ' }, /recall target/],
    [{ at: 'yesterday' }, /evidence fields/],
    [{ at: 1e100 }, /evidence fields/],
    [{ ok: 'true' }, /evidence fields/],
    [{ evidenceKind: 'hint' }, /evidence fields/],
    [{ attemptType: 42 }, /evidence fields/],
    [{ localDate: '2026-02-30' }, /evidence fields/],
    [{ id: 123 }, /evidence fields/],
    [{ key: 'pi:chunk:2' }, /evidence fields/],
    [{ ms: null }, /latency/],
    [{ ms: '124' }, /latency/],
  ])('rejects invalid attempt fields %o', (patch, error) => {
    const payload = { ...memoTransfer, attempts: [{ ...memoTransfer.attempts[0], ...patch }] }
    expect(() => parseWorldCountriesData(JSON.stringify(payload))).toThrow(error)
  })

  it.each([
    [{ targetId: 'pi:chunk:2' }, /mnemonic target/],
    [{ text: 9 }, /mnemonic text/],
    [{ updatedAt: null }, /mnemonic metadata/],
    [{ countryIds: undefined }, /missing country IDs/],
    [{ countryIds: ['NO', ''] }, /missing country IDs/],
    [{ imageDataUrl: 'data:image/webp;base64,@!?' }, /base64 image/],
    [{ imageDataUrl: 'data:image/webp,AQID' }, /image MIME type/],
    [{ imageMimeType: 'image/webp' }, /image MIME type/],
    [{ imageDataUrl: null }, /image MIME type/],
  ])('rejects invalid mnemonic fields %o', (patch, error) => {
    const payload = { ...memoTransfer, mnemonics: [{ ...memoTransfer.mnemonics[1], ...patch }] }
    expect(() => parseWorldCountriesData(JSON.stringify(payload))).toThrow(error)
  })

  it('rejects non-JSON-compatible numbers in opaque metadata', () => {
    const json = JSON.stringify(memoTransfer).replace('"origin":"Memo"', '"unbounded":1e400')
    expect(() => parseWorldCountriesData(json)).toThrow('Invalid evidence fields')
  })

  it('keeps opaque group IDs and attempt provenance for their owners to interpret', () => {
    const payload = {
      ...memoTransfer,
      settings: { ...memoTransfer.settings, worldCountriesIncludedEntityGroups: ['territories', 'unknown'] },
      attempts: [{ ...memoTransfer.attempts[0], attemptType: 'historical-source' }],
    }
    const parsed = parseWorldCountriesData(JSON.stringify(payload))
    expect(parsed.settings.worldCountriesIncludedEntityGroups).toEqual(['territories', 'unknown'])
    expect(parsed.attempts[0]?.attemptType).toBe('historical-source')
  })


  it('round-trips Flag recall through version 1 and isolates records outside the recall namespace', async () => {
    const flag = 'world-countries:flag-to-country:XK'
    const other = 'world-countries:country-to-flag:XK'
    const evidence = { at: date.getTime(), ok: true, ms: 150, attemptType: 'review', evidenceKind: 'recall', localDate: '2026-11-27' } as const
    await recordAttemptOrThrow(flag, evidence)
    await recordAttemptOrThrow(other, evidence)

    const backup = parseWorldCountriesData(await (await exportWorldCountriesData(1, applicableSettings, date)).text())
    expect(backup.attempts).toEqual([{ itemId: flag, ...evidence }])

    await recordAttemptOrThrow(flag, { ...evidence, ok: false })
    await commitWorldCountriesRestore(backup, {})
    expect(await getAllAttemptsOrThrow()).toEqual([
      { itemId: other, ...evidence },
      { itemId: flag, ...evidence },
    ])
  })

  it('round-trips a Memo backup and replaces only feature records on repeated restores', async () => {
    stubBlobReader()
    const db = await getDb()
    const unrelatedId = 'pi:chunk:2'
    const replacedId = 'world-countries:location-to-country:IS'
    const tx = db.transaction('attempts', 'readwrite')
    tx.objectStore('attempts').add({ key: unrelatedId, at: 1, ok: true, ms: 33 })
    tx.objectStore('attempts').add({ key: replacedId, at: 1, ok: true, ms: 33 })
    await txDone(tx)
    const unrelatedMnemonic = { targetId: 'pi:chunk:2', text: 'keep', image: null, updatedAt: 10 }
    await putMnemonic(unrelatedMnemonic)
    await putMnemonic({ targetId: 'geo:country-capital:IS', text: 'replace', image: null, updatedAt: 10 })
    const data = parseWorldCountriesData(JSON.stringify(memoTransfer))

    for (let repeat = 0; repeat < 2; repeat++) {
      await commitWorldCountriesRestore(data, {})
      expect(await readPendingRestoreJournal()).toEqual({ id: 'pending', writes: memoTransfer.featureStorage })
      const attempts = await getAllAttemptsOrThrow()
      expect(attempts).toEqual([{ itemId: unrelatedId, at: 1, ok: true, ms: 33 }, ...data.attempts])
      const mnemonics = await getMnemonicsOrThrow()
      expect(mnemonics).toEqual([...data.mnemonics, unrelatedMnemonic])
      const image = mnemonics[1].image!
      expect(Buffer.from(await image.arrayBuffer()).toString('base64'))
        .toBe(memoTransfer.mnemonics[1].imageDataUrl?.split(',')[1])

      // Set raw keys to exercise the inverse exporter at the feature boundary.
      for (const [key, value] of Object.entries(data.featureStorage)) {
        if (value === null) localStorage.removeItem(key)
        else localStorage.setItem(key, value)
      }
      expect(getAllRetainedSubregionLearningSnapshots()).toEqual([
        { subregionId: 'balkans', countryIds: ['AL', 'BA', 'BG', 'HR', 'ME', 'MK', 'RS'], countriesLearnedAt: 23 },
        { subregionId: 'balkans', countryIds: ['AL', 'BA', 'BG', 'HR', 'ME', 'MK', 'RS', 'XK'], capitalsLearnedAt: 10 },
      ])
      await clearPendingRestoreJournal()
      const exported = await exportWorldCountriesData(1, data.settings, date)
      expect(JSON.parse(await exported.text())).toEqual(memoTransfer)
    }
  })

  it('round-trips opaque metadata from recording through a version 1 backup', async () => {
    const itemId = 'world-countries:shape-to-country:IS'
    const evidence = { at: 2, ok: true, ms: NaN, attemptType: 'historical-source', detail: { imported: [true, null] } }
    await recordAttemptOrThrow(itemId, evidence)

    const blob = await exportWorldCountriesData(1, applicableSettings, date)
    const data = parseWorldCountriesData(await blob.text())
    expect(data.attempts).toStrictEqual([{ ...evidence, itemId }])

    await commitWorldCountriesRestore(data, {})
    expect(await getAllAttemptsOrThrow()).toStrictEqual(data.attempts)
    expect(await readPendingRestoreJournal()).toEqual({ id: 'pending', writes: data.featureStorage })
  })

  it('restores complete evidence across hundreds of days for one target', async () => {
    const first = memoTransfer.attempts[0]
    const attempts = Array.from({ length: 203 }, (_, index) => ({
      ...first,
      at: first.at - index * 86_400_000,
    }))
    await commitWorldCountriesRestore(parseWorldCountriesData(JSON.stringify({ ...memoTransfer, attempts })), {})
    expect((await getAllAttemptsOrThrow()).map(row => row.at)).toEqual(attempts.map(row => row.at))
  })

  it('does not allow a second replacement while the committed journal is pending', async () => {
    const data = parseWorldCountriesData(JSON.stringify(memoTransfer))
    await commitWorldCountriesRestore(data, {})
    await expect(commitWorldCountriesRestore({ ...data, attempts: [], mnemonics: [] }, {}))
      .rejects.toThrow('previous restore is still pending')
    expect(await getAllAttemptsOrThrow()).toEqual(data.attempts)
    expect(await getMnemonicsOrThrow()).toEqual(data.mnemonics)
    expect(await readPendingRestoreJournal()).toEqual({ id: 'pending', writes: memoTransfer.featureStorage })
  })

  it.each(['synchronous', 'asynchronous'])('rolls back data and journal after a %s mutation failure', async kind => {
    const oldAttempt = { key: 'world-countries:shape-to-country:IS', at: 1, ok: false, ms: 0 }
    const oldMnemonic = { targetId: 'geo:country-capital:IS', text: 'old', image: null, updatedAt: 10 }
    const db = await getDb()
    const tx = db.transaction('attempts', 'readwrite')
    tx.objectStore('attempts').add(oldAttempt)
    await txDone(tx)
    await putMnemonic(oldMnemonic)
    const data = parseWorldCountriesData(JSON.stringify(memoTransfer))
    const add = IDBObjectStore.prototype.add
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, row) {
      if (this.name === 'restoreJournal') {
        if (kind === 'synchronous') throw new Error('Could not write journal')
        add.call(this, row)
        // A duplicate primary key fails asynchronously and must abort all writes.
      }
      return add.call(this, row)
    })

    await expect(commitWorldCountriesRestore(data, {})).rejects.toThrow()
    const { key, ...fields } = oldAttempt
    expect(await getAllAttemptsOrThrow()).toEqual([{ ...fields, itemId: key }])
    expect(await getMnemonicsOrThrow()).toEqual([oldMnemonic])
    expect(await readPendingRestoreJournal()).toBeNull()
  })

  it('exports retained evidence and raw feature state without modifying persisted data', async () => {
    stubBlobReader()

    const location = {
      key: 'world-countries:location-to-country:FO',
      at: 30, ok: true, ms: Infinity, evidenceKind: 'recall',
      attemptType: 'learning', localDate: '2026-11-26',
    }
    const shape = {
      key: 'world-countries:shape-to-country:FO',
      at: 10, ok: false, ms: -Infinity, evidenceKind: 'recognition', attemptType: 'drill',
    }
    const countryToCapital = { key: 'world-countries:country-to-capital:NO', at: 20, ok: false, ms: NaN }
    const capitalToCountry = { key: 'world-countries:capital-to-country:NO', at: 15, ok: true, ms: 124 }
    const db = await getDb()
    const tx = db.transaction('attempts', 'readwrite')
    const attempts = tx.objectStore('attempts')
    attempts.add(location)
    for (const key of ['pi:pair:2', 'enc:42', 'cards:AS', 'world-countries:invalid:NO']) {
      attempts.add({ key, at: 20, ok: true, ms: 5 })
    }
    attempts.add(shape)
    attempts.add(location)
    attempts.add(countryToCapital)
    attempts.add(capitalToCountry)
    await txDone(tx)

    await putMnemonic({
      targetId: 'geo:subregion:europe:northern-europe',
      text: 'Subregion image',
      image: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' }),
      updatedAt: 42,
      countryIds: ['FO', 'NO'],
      featureNote: { label: 'retained' },
    })
    await putMnemonic({ targetId: 'geo:country-capital:FO', text: 'Torshavn', image: null, updatedAt: 1 })
    await putMnemonic({ targetId: 'pi:segment:2', text: 'Pi story', image: null, updatedAt: 2 })

    const featureStorage = {
      'world-countries-world-metadata': '{"continentOrder":["europe"],"updatedAt":3}',
      'world-countries-continent-metadata': '[{"continentId":"europe","subregionOrder":["northern-europe"],"updatedAt":2}]',
      'world-countries-subregion-metadata': ' [{"subregionId":"northern-europe","countryOrder":["FO","NO"],"updatedAt":1}] ',
      'world-countries-subregion-learning': '[{"subregionId":"northern-europe","countriesLearnedAt":23}]',
      'world-countries-subregion-learning-membership': '{"northern-europe":{"current":"NO","history":{"FO,NO":{"capitalsLearnedAt":10}}}}',
      'world-countries-recite-progress': '{"version":1,"modes":{}}',
      'world-countries-drill-preferences': '{"subregionIds":["northern-europe"],"mode":"countries","order":"ordered"}',
      'world-countries-journey-preference': 'europe',
    }
    for (const [key, value] of Object.entries(featureStorage)) localStorage.setItem(key, value)
    localStorage.setItem('world-countries-settings', JSON.stringify({ masteryLatencyFactor: 2, sessionUnmasteredShare: 0.7 }))
    localStorage.setItem('major-settings', '{"masteryLatencyFactor":2}')
    localStorage.setItem('major-pi-session', 'pi data')
    localStorage.setItem('world-countries-other-key', 'outside the allowlist')
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
    const transaction = vi.spyOn(db, 'transaction')

    const settingsWithExtra = { ...applicableSettings, masteryLatencyFactor: 2, sessionUnmasteredShare: 0.7, unrelated: true }
    const blob = await exportWorldCountriesData(7, settingsWithExtra, date)
    const portableAttempts = [
      [location, 'Infinity'],
      [shape, '-Infinity'],
      [location, 'Infinity'],
      [countryToCapital, 'NaN'],
      [capitalToCountry, 124],
    ] as const
    expect(JSON.parse(await blob.text())).toEqual({
      feature: 'world-countries',
      format: 'full-data-transfer',
      version: 1,
      sourceDataModelVersion: 7,
      exportedAt: date.toISOString(),
      attempts: portableAttempts.map(([{ key, ...attempt }, ms]) => ({ ...attempt, itemId: key, ms })),
      mnemonics: [
        { targetId: 'geo:country-capital:FO', text: 'Torshavn', imageDataUrl: null, imageMimeType: null, updatedAt: 1 },
        {
          targetId: 'geo:subregion:europe:northern-europe',
          text: 'Subregion image',
          imageDataUrl: 'data:image/webp;base64,AQID',
          imageMimeType: 'image/webp',
          updatedAt: 42,
          countryIds: ['FO', 'NO'],
          featureNote: { label: 'retained' },
        },
      ],
      featureStorage,
      settings: applicableSettings,
    })
    expect(getItem.mock.calls.map(([key]) => key).sort()).toEqual(Object.keys(featureStorage).sort())
    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
    expect(transaction.mock.calls).toEqual([['attempts', 'readonly'], ['mnemonics', 'readonly']])
  })

  it('distinguishes an absent key from a stored empty string', async () => {
    localStorage.setItem('world-countries-journey-preference', '')
    const blob = await exportWorldCountriesData(1, applicableSettings)
    const { featureStorage } = JSON.parse(await blob.text())
    expect(featureStorage['world-countries-journey-preference']).toBe('')
    expect(featureStorage['world-countries-world-metadata']).toBeNull()
    expect(Object.values(featureStorage).filter(value => value === null)).toHaveLength(7)
  })

  it.each(['attempts', 'mnemonics'])('rejects if the %s IndexedDB read fails', async failedStore => {
    const getAll = IDBObjectStore.prototype.getAll
    vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(function (this: IDBObjectStore) {
      if (this.name === failedStore) throw new Error('IndexedDB read failed')
      return getAll.call(this)
    })
    await expect(exportWorldCountriesData(1, applicableSettings)).rejects.toThrow('IndexedDB read failed')
    if (failedStore === 'mnemonics') {
      await expect(getMnemonicsOrThrow()).rejects.toThrow('IndexedDB read failed')
      await expect(getMnemonics()).resolves.toEqual([])
    }
  })

  it('rejects if localStorage cannot be read', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('localStorage read failed')
    })
    await expect(exportWorldCountriesData(1, applicableSettings)).rejects.toThrow('localStorage read failed')
  })
})
