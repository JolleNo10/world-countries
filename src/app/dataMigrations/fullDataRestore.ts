import {
  clearPendingRestoreJournal,
  PendingRestoreError,
  readPendingRestoreJournal,
} from '@/core/persistence/restoreStore'
import { isAnswerMode } from '@/core/types'
import { ANSWER_MODE_STORAGE_KEY } from '@/core/ui/useAnswerMode'
import {
  deserializeSettings,
  serializeSettings,
  SETTINGS_STORAGE_KEY,
} from '@/app/settings/settings'
import {
  commitWorldCountriesRestore,
  parseWorldCountriesFeatureStorage,
  type ParsedWorldCountriesData,
} from '@/features/world-countries'
import { readDataModelVersion } from './dataModelVersion'
import { CURRENT_DATA_MODEL_VERSION } from './migrationRegistry'

/** The replacement is committed, or an earlier committed restore needs recovery. */
export class IncompleteFullDataRestoreError extends Error {}

function pendingStorageWrites(journal: unknown): Record<string, string | null> {
  if (!journal || typeof journal !== 'object' || !('writes' in journal)
    || Object.keys(journal).length !== 2) {
    throw new Error('Invalid restore journal.')
  }
  const writes = journal.writes
  if (!writes || typeof writes !== 'object' || Array.isArray(writes)) {
    throw new Error('Invalid restore journal storage writes.')
  }
  const {
    [SETTINGS_STORAGE_KEY]: settings,
    [ANSWER_MODE_STORAGE_KEY]: answerMode,
    ...featureStorage
  } = writes as Record<string, unknown>

  if (typeof settings !== 'string' || settings !== serializeSettings(deserializeSettings(settings))
    || !isAnswerMode(answerMode)) {
    throw new Error('Invalid application settings in the restore journal.')
  }

  return {
    ...parseWorldCountriesFeatureStorage(featureStorage),
    [SETTINGS_STORAGE_KEY]: settings,
    [ANSWER_MODE_STORAGE_KEY]: answerMode,
  }
}

/** Resume only localStorage writes. The evidence and mnemonics already committed. */
export async function resumeFullDataRestore(): Promise<void> {
  const journal = await readPendingRestoreJournal()
  if (journal === null) return

  const writes = Object.entries(pendingStorageWrites(journal))
  // Free space before setting replacement values.
  for (const [key, value] of writes) {
    if (value === null) localStorage.removeItem(key)
  }
  const growingWrites: Array<[string, string]> = []
  for (const [key, value] of writes) {
    if (value === null) continue
    const previous = localStorage.getItem(key)
    if (previous !== null && value.length <= previous.length) localStorage.setItem(key, value)
    else growingWrites.push([key, value])
  }
  for (const [key, value] of growingWrites) localStorage.setItem(key, value)
  await clearPendingRestoreJournal()
}

/** Restore a validated backup after the app's startup compatibility gate. */
export async function restoreFullData(data: ParsedWorldCountriesData): Promise<void> {
  if (readDataModelVersion() !== CURRENT_DATA_MODEL_VERSION) {
    throw new Error('Complete the World Countries data update before restoring a backup.')
  }
  const { answerMode, ...transferred } = data.settings
  const destinationSettings = deserializeSettings(localStorage.getItem(SETTINGS_STORAGE_KEY))
  const appStorage = {
    [SETTINGS_STORAGE_KEY]: serializeSettings({
      ...destinationSettings,
      ...transferred,
    }),
    [ANSWER_MODE_STORAGE_KEY]: answerMode,
  }

  try {
    await commitWorldCountriesRestore(data, appStorage)
  } catch (error) {
    if (error instanceof PendingRestoreError) {
      throw new IncompleteFullDataRestoreError(error.message)
    }
    throw error
  }

  try {
    await resumeFullDataRestore()
  } catch (error) {
    throw new IncompleteFullDataRestoreError(
      error instanceof Error ? error.message : 'Storage recovery failed.',
    )
  }
}
