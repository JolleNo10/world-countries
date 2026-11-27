// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import { Blob as NodeBlob } from 'node:buffer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getMnemonics, getMnemonicsOrThrow, putMnemonic } from '@/core/mnemonics'
import { getDb, txDone } from '@/core/scoring/attemptStore'
import { exportWorldCountriesData } from './dataTransfer'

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
  const tx = db.transaction(['attempts', 'mnemonics'], 'readwrite')
  tx.objectStore('attempts').clear()
  tx.objectStore('mnemonics').clear()
  await txDone(tx)
  vi.stubGlobal('Blob', NodeBlob)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('World Countries complete data transfer', () => {
  it('exports retained evidence and raw feature state without modifying persisted data', async () => {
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
