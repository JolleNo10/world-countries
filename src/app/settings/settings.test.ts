// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { findRuntimeWorldCountriesImports } from '@/architecture/dependencyRules'
import { DEFAULT_SETTINGS, deserializeSettings, loadSettings, saveSettings, serializeSettings, SETTINGS_STORAGE_KEY } from './settings'

describe('default settings', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('enables fuzzy World Countries answer matching by default', () => {
    expect(DEFAULT_SETTINGS.worldCountriesFuzzyAnswerMatching).toBe(true)
  })

  it('defaults to three new World Countries items per Set', () => {
    expect(DEFAULT_SETTINGS.worldCountriesNewItemsPerSet).toBe(3)
  })

  it('normalizes malformed or legacy World Countries Set-size values', () => {
    localStorage.setItem('world-countries-settings', JSON.stringify({ worldCountriesNewItemsPerSet: 7 }))
    expect(loadSettings().worldCountriesNewItemsPerSet).toBe(3)
    localStorage.setItem('world-countries-settings', JSON.stringify({ worldCountriesNewItemsPerSet: 'all' }))
    expect(loadSettings().worldCountriesNewItemsPerSet).toBe('all')
  })

  it('uses canonical defaults and ignores the Memo settings and Pi bootstrap keys', () => {
    const memo = '{"offlineMode":true,"masteryLatencyFactor":2}'
    localStorage.setItem('major-settings', memo)
    localStorage.setItem('major-pi-answer-size', '10')
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    const defaults = {
      masteryLatencyFactor: 1.4,
      offlineMode: false,
      sessionUnmasteredShare: 0.5,
      worldCountriesFuzzyAnswerMatching: true,
      worldCountriesNewItemsPerSet: 3,
      worldCountriesIncludedEntityGroups: [],
      worldCountriesFlagColours: 'primary',
    }

    expect(loadSettings()).toEqual(defaults)
    expect(getItem.mock.calls).toEqual([['world-countries-settings']])
    saveSettings(loadSettings())
    expect(JSON.parse(localStorage.getItem('world-countries-settings')!)).toEqual({ masteryLatencyFactor: 1.4, offlineMode: false, sessionUnmasteredShare: 0.5, worldCountriesFuzzyAnswerMatching: true, worldCountriesNewItemsPerSet: 3, worldCountriesIncludedEntityGroups: [] })
    expect(localStorage.getItem('major-settings')).toBe(memo)
    expect(localStorage.getItem('major-pi-answer-size')).toBe('10')
  })

  it('round-trips active scheduler settings and drops obsolete and unknown fields', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      masteryLatencyFactor: 2,
      sessionUnmasteredShare: 0,
      offlineMode: true,
      worldCountriesFuzzyAnswerMatching: false,
    }
    localStorage.setItem('world-countries-settings', JSON.stringify({
      ...settings,
      maxPiDigits: 200,
      piPairsPerAnswer: 10,
      piMaintainBatchSegs: 5,
      worldCountriesLocationCleanTargetMinimum: 10,
      unknown: true,
    }))

    expect(loadSettings()).toEqual(settings)
    saveSettings(loadSettings())
    expect(loadSettings()).toEqual(settings)
  })

  it('round-trips the pre-change canonical settings representation exactly', () => {
    const legacySettings = '{"masteryLatencyFactor":2.25,"offlineMode":true,"sessionUnmasteredShare":0.7,"worldCountriesFuzzyAnswerMatching":false,"worldCountriesNewItemsPerSet":5,"worldCountriesIncludedEntityGroups":["legacy-entity-group"]}'
    localStorage.setItem(SETTINGS_STORAGE_KEY, legacySettings)

    const settings = loadSettings()
    expect(settings.masteryLatencyFactor).toBe(2.25)
    expect(settings.worldCountriesIncludedEntityGroups).toEqual(['legacy-entity-group'])
    expect(serializeSettings(deserializeSettings(legacySettings))).toBe(legacySettings)
    saveSettings(settings)
    expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).toBe(legacySettings)
  })

  it.each(['null', '{', '{"offlineMode":"false","worldCountriesFuzzyAnswerMatching":0,"masteryLatencyFactor":1e999,"sessionUnmasteredShare":null}'])(
    'uses defaults for malformed saved settings (%s)',
    raw => {
      localStorage.setItem('world-countries-settings', raw)
      expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
    },
  )

  it('defaults World Countries to the UN Member State set', () => {
    expect(DEFAULT_SETTINGS.worldCountriesIncludedEntityGroups).toEqual([])
  })

  it('normalizes persisted country-set structure without validating feature-owned IDs', () => {
    localStorage.setItem('world-countries-settings', JSON.stringify({
      worldCountriesIncludedEntityGroups: ['territories', 4, 'unknown', 'territories'],
    }))
    expect(loadSettings().worldCountriesIncludedEntityGroups).toEqual(['territories', 'unknown'])

    localStorage.setItem('world-countries-settings', JSON.stringify({
      worldCountriesIncludedEntityGroups: 'territories',
    }))
    expect(loadSettings().worldCountriesIncludedEntityGroups).toEqual([])
  })

  it('keeps low-level settings persistence independent of the World Countries runtime tree', () => {
    const sourcePath = 'src/app/settings/settings.ts'
    const source = readFileSync(resolve(process.cwd(), sourcePath), 'utf8')
    expect(findRuntimeWorldCountriesImports(sourcePath, source)).toEqual([])
  })

  it('rejects World Countries runtime imports regardless of alias or relative spelling', () => {
    const sourcePath = 'src/app/settings/settings.ts'

    expect(findRuntimeWorldCountriesImports(
      sourcePath,
      "import type { WorldCountriesEntityGroupId } from '@/features/world-countries'",
    )).toEqual([])
    expect(findRuntimeWorldCountriesImports(
      sourcePath,
      "import { normalizeWorldCountriesIncludedEntityGroups } from '@/features/world-countries'",
    )).toHaveLength(1)
    expect(findRuntimeWorldCountriesImports(
      sourcePath,
      "import { normalizeWorldCountriesIncludedEntityGroups } from '../../features/world-countries'",
    )).toHaveLength(1)
    expect(findRuntimeWorldCountriesImports(
      sourcePath,
      "import { normalizeWorldCountriesIncludedEntityGroups } from '@/features/world-countries/geography/countrySet'",
    )).toHaveLength(1)
    expect(findRuntimeWorldCountriesImports(
      sourcePath,
      "import { normalizeWorldCountriesIncludedEntityGroups } from '../../features/world-countries/geography/countrySet'",
    )).toHaveLength(1)
    expect(findRuntimeWorldCountriesImports(
      sourcePath,
      "import type { WorldCountriesEntityGroupId } from '../../features/world-countries/geography/countrySet'",
    )).toHaveLength(1)
  })
})
