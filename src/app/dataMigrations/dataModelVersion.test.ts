import { describe, expect, it, vi } from 'vitest'
import {
  DATA_MODEL_VERSION_STORAGE_KEY,
  readDataModelVersion,
  writeDataModelVersion,
  type DataModelVersionStorage,
} from './dataModelVersion'

function memoryStorage(initial: string | null = null): DataModelVersionStorage & { value: string | null } {
  const state = { value: initial }
  return {
    get value() { return state.value },
    set value(value: string | null) { state.value = value },
    getItem: vi.fn(() => state.value),
    setItem: vi.fn((_key: string, value: string) => { state.value = value }),
  } as DataModelVersionStorage & { value: string | null }
}

describe('app data-model version storage', () => {
  it('treats missing and malformed markers as the version-0 baseline', () => {
    for (const marker of [null, '', '-1', '1.5', ' 1', '01', 'not-a-version', '9007199254740992']) {
      expect(readDataModelVersion(memoryStorage(marker))).toBe(0)
    }
  })

  it('reads valid non-negative integer versions', () => {
    expect(readDataModelVersion(memoryStorage('0'))).toBe(0)
    expect(readDataModelVersion(memoryStorage('1'))).toBe(1)
    expect(readDataModelVersion(memoryStorage('24'))).toBe(24)
  })

  it('reads and writes only the standalone model marker', () => {
    const values = new Map([['major-data-model-version', '24']])
    const storage = {
      getItem: vi.fn((key: string) => values.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => { values.set(key, value) }),
    }

    expect(readDataModelVersion(storage)).toBe(0)
    writeDataModelVersion(1, storage)
    expect(storage.getItem.mock.calls).toEqual([['world-countries-data-model-version']])
    expect(storage.setItem.mock.calls).toEqual([['world-countries-data-model-version', '1']])
    expect(readDataModelVersion(storage)).toBe(1)
    expect(values.get('major-data-model-version')).toBe('24')
  })

  it('writes the dedicated marker strictly and propagates storage failures', () => {
    const storage = memoryStorage()
    writeDataModelVersion(1, storage)
    expect(storage.value).toBe('1')
    expect(storage.setItem).toHaveBeenCalledWith(DATA_MODEL_VERSION_STORAGE_KEY, '1')

    const failingStorage = {
      getItem: () => null,
      setItem: () => { throw new Error('quota') },
    }
    expect(() => writeDataModelVersion(2, failingStorage)).toThrow('quota')
    expect(() => writeDataModelVersion(-1, storage)).toThrow('non-negative safe integers')
  })
})
