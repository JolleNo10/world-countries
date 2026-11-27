// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { getAllAttemptsOrThrow } from '@/core/learning'
import { readDataModelVersion, writeDataModelVersion } from './dataModelVersion'
import { runDataMigrations } from './migrationRunner'
import { CURRENT_DATA_MODEL_VERSION, APP_DATA_MIGRATIONS } from './migrationRegistry'

describe('application data-migration registry', () => {
  it('derives current model version from the single initial registered migration', () => {
    expect(APP_DATA_MIGRATIONS.map(({ fromVersion, toVersion }) => [fromVersion, toVersion])).toEqual([[0, 1]])
    expect(CURRENT_DATA_MODEL_VERSION).toBe(1)
  })

  it('advances a fresh database to logical version 1 with no evidence to convert', async () => {
    expect(readDataModelVersion()).toBe(0)
    await expect(runDataMigrations(readDataModelVersion(), APP_DATA_MIGRATIONS, writeDataModelVersion))
      .resolves.toBe(1)
    expect(readDataModelVersion()).toBe(1)
    await expect(getAllAttemptsOrThrow()).resolves.toEqual([])
  })
})
