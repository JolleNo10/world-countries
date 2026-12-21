import { getAllAttemptsOrThrow, type AttemptEntry } from '@/core/learning'
import {
  dataUrlToBlob, encodeMnemonicEntries, getMnemonicsOrThrow, parseMnemonicEntries, type MnemonicRecord,
} from '@/core/mnemonics'
import { replaceRecordsForRestore } from '@/core/persistence/restoreStore'
import { isAnswerMode, type AnswerMode } from '@/core/types'
import { DRILL_PREFERENCES_STORAGE_KEY } from './drill/drillPreferences'
import { CONTINENT_METADATA_STORAGE_KEY } from './geography/continentMetadataStore'
import { SUBREGION_METADATA_STORAGE_KEY } from './geography/subregionMetadataStore'
import { WORLD_METADATA_STORAGE_KEY } from './geography/worldMetadataStore'
import { parseRecallTargetId } from './learning/recallTargets'
import { isValidWorldCountriesLocalDate } from './learning/reviewSchedule'
import type { LearningSetMaximum } from './learning/stagedLearningPlan'
import {
  SUBREGION_LEARNING_MEMBERSHIP_KEY,
  SUBREGION_LEARNING_STORAGE_KEY,
} from './learning/subregionLearningStore'
import { isGeographyMnemonicTargetId } from './mnemonics/geographyMnemonicIds'
import { validateSubregionMnemonicEntry } from './mnemonics/geographyMnemonics'
import { RECITE_PROGRESS_STORAGE_KEY } from './freeRecall/legacyReciteProgress'
import { JOURNEY_PREFERENCE_STORAGE_KEY } from './today/journeyPreferenceStore'

const FEATURE_STORAGE_KEYS = [
  WORLD_METADATA_STORAGE_KEY,
  CONTINENT_METADATA_STORAGE_KEY,
  SUBREGION_METADATA_STORAGE_KEY,
  SUBREGION_LEARNING_STORAGE_KEY,
  SUBREGION_LEARNING_MEMBERSHIP_KEY,
  RECITE_PROGRESS_STORAGE_KEY,
  DRILL_PREFERENCES_STORAGE_KEY,
  JOURNEY_PREFERENCE_STORAGE_KEY,
] as const

interface TransferSettings {
  worldCountriesIncludedEntityGroups: readonly string[]
  worldCountriesFuzzyAnswerMatching: boolean
  worldCountriesNewItemsPerSet: LearningSetMaximum
  worldCountriesFlagColours?: 'primary' | 'all'
  offlineMode: boolean
  answerMode: AnswerMode
}

function ownsRecallTarget(itemId: string): boolean {
  return Boolean(parseRecallTargetId(itemId)?.countryId.trim())
}

/** Export retained feature state and the applicable settings supplied by the app. */
export async function exportWorldCountriesData(
  sourceDataModelVersion: number,
  {
    worldCountriesIncludedEntityGroups,
    worldCountriesFuzzyAnswerMatching,
    worldCountriesNewItemsPerSet,
    worldCountriesFlagColours,
    offlineMode,
    answerMode,
  }: TransferSettings,
  exportedAt = new Date(),
): Promise<Blob> {
  const settings = {
    worldCountriesIncludedEntityGroups: [...worldCountriesIncludedEntityGroups],
    worldCountriesFuzzyAnswerMatching,
    worldCountriesNewItemsPerSet,
    worldCountriesFlagColours,
    offlineMode,
    answerMode,
  }
  const featureStorage = Object.fromEntries(
    FEATURE_STORAGE_KEYS.map(key => [key, localStorage.getItem(key)]),
  )

  const [storedAttempts, storedMnemonics] = await Promise.all([
    getAllAttemptsOrThrow(),
    getMnemonicsOrThrow(),
  ])

  const attempts = storedAttempts
    .filter(attempt => ownsRecallTarget(attempt.itemId))
    .map(attempt => ({
      ...attempt,
      ms: Number.isFinite(attempt.ms) ? attempt.ms : String(attempt.ms),
    }))
  const geographyMnemonics = storedMnemonics.filter(row => isGeographyMnemonicTargetId(row.targetId))
  const encodedMnemonics = await encodeMnemonicEntries(geographyMnemonics)
  const mnemonics = geographyMnemonics.map((row, index) => ({
    ...encodedMnemonics[index],
    updatedAt: row.updatedAt,
    imageMimeType: row.image?.type ?? null,
  }))

  const payload = {
    feature: 'world-countries',
    format: 'full-data-transfer',
    version: 1,
    sourceDataModelVersion,
    exportedAt: exportedAt.toISOString(),
    attempts,
    mnemonics,
    featureStorage,
    settings,
  }
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
}

/** Validated portable records, with image blobs and original evidence latency decoded. */
export interface ParsedWorldCountriesData {
  exportedAt: string
  sourceDataModelVersion: 1
  attempts: AttemptEntry[]
  mnemonics: MnemonicRecord[]
  featureStorage: Record<typeof FEATURE_STORAGE_KEYS[number], string | null>
  settings: TransferSettings
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isJsonValue(value: unknown): boolean {
  if (value == null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(isJsonValue)
  return isObject(value) && Object.values(value).every(isJsonValue)
}

export function parseWorldCountriesFeatureStorage(value: unknown): ParsedWorldCountriesData['featureStorage'] {
  if (!isObject(value) || Object.keys(value).length !== FEATURE_STORAGE_KEYS.length
    || !FEATURE_STORAGE_KEYS.every(key => Object.prototype.hasOwnProperty.call(value, key) &&
      (typeof value[key] === 'string' || value[key] === null))) {
    throw new Error('The backup must contain exactly the World Countries storage keys with string or null values.')
  }
  return value as ParsedWorldCountriesData['featureStorage']
}

function parseLatency(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (value === 'Infinity') return Infinity
  if (value === '-Infinity') return -Infinity
  if (value === 'NaN') return NaN
  throw new Error('Invalid attempt latency.')
}

function parseAttempt(value: unknown, index: number): AttemptEntry {
  if (!isObject(value)) throw new Error('Invalid attempt record.')
  const { itemId, at, ok, ms, evidenceKind, attemptType, localDate, id, key, ...metadata } = value
  if (typeof itemId !== 'string' || !ownsRecallTarget(itemId)) {
    throw new Error('Invalid World Countries recall target in attempt ' + (index + 1) + '.')
  }
  if (typeof at !== 'number' || !Number.isFinite(new Date(at).getTime()) || typeof ok !== 'boolean'
    || (evidenceKind !== undefined && evidenceKind !== 'recall' && evidenceKind !== 'recognition')
    || (attemptType !== undefined && typeof attemptType !== 'string')
    || (localDate !== undefined && !isValidWorldCountriesLocalDate(localDate))
    || id !== undefined || key !== undefined || !isJsonValue(metadata)) {
    throw new Error('Invalid evidence fields in attempt ' + (index + 1) + '.')
  }
  // Preserve both optional field absence and opaque metadata from the JSON.
  return { ...value, itemId, at, ok, ms: parseLatency(ms) }
}

function parseMnemonics(value: unknown): MnemonicRecord[] {
  const seen = new Set<string>()
  return parseMnemonicEntries(value).map(row => {
    const { targetId, text, imageDataUrl, imageMimeType, updatedAt, image: storedImage, ...metadata } = row
    if (!isGeographyMnemonicTargetId(targetId)) throw new Error('Invalid Geography mnemonic target.')
    if (seen.has(targetId)) throw new Error('Duplicate mnemonic target: ' + targetId)
    seen.add(targetId)
    validateSubregionMnemonicEntry(row, targetId)
    if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt) || !isJsonValue(metadata)
      || storedImage !== undefined) {
      throw new Error('Invalid mnemonic metadata for ' + targetId + '.')
    }
    const image = imageDataUrl === null ? null : dataUrlToBlob(imageDataUrl)
    if (imageDataUrl === null ? imageMimeType !== null
      : !/^data:image\/[a-z0-9!#$&^_.+-]+;base64,/i.test(imageDataUrl)
        || image?.type !== imageMimeType) {
      throw new Error('Invalid mnemonic image MIME type for ' + targetId + '.')
    }
    return { ...metadata, targetId, text, image, updatedAt }
  })
}

// Version 1 files retain these choices even if live settings change later.
function isVersionOneLearningSetMaximum(value: unknown): value is LearningSetMaximum {
  return value === 3 || value === 4 || value === 5 || value === 'all'
}

function parseSettings(value: unknown): TransferSettings {
  if (!isObject(value)) throw new Error('The backup is missing its settings.')
  const {
    worldCountriesIncludedEntityGroups: groups,
    worldCountriesFuzzyAnswerMatching,
    worldCountriesNewItemsPerSet,
    worldCountriesFlagColours,
    offlineMode,
    answerMode,
  } = value
  if (!Array.isArray(groups) || !groups.every(group => typeof group === 'string')
    || typeof worldCountriesFuzzyAnswerMatching !== 'boolean' || typeof offlineMode !== 'boolean'
    || !isVersionOneLearningSetMaximum(worldCountriesNewItemsPerSet) || (worldCountriesFlagColours !== undefined && worldCountriesFlagColours !== 'primary' && worldCountriesFlagColours !== 'all') || !isAnswerMode(answerMode)) {
    throw new Error('The backup contains invalid application settings.')
  }
  return {
    worldCountriesIncludedEntityGroups: groups,
    worldCountriesFuzzyAnswerMatching,
    worldCountriesNewItemsPerSet,
    ...(worldCountriesFlagColours === undefined ? {} : { worldCountriesFlagColours }),
    offlineMode,
    answerMode,
  }
}

function isTransferTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const date = /^((?:[+-]\d{6}|\d{4})-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.exec(value)?.[1]
  if (!date || !Number.isFinite(Date.parse(value))) return false

  // Date.parse can normalize an invalid calendar day to the next month.
  const midnight = date + 'T00:00:00.000Z'
  const calendarDate = new Date(midnight)
  return Number.isFinite(calendarDate.getTime()) && calendarDate.toISOString() === midnight
}

export function parseWorldCountriesData(json: string): ParsedWorldCountriesData {
  let value: unknown
  try {
    value = JSON.parse(json.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('Could not read the selected file as JSON.')
  }
  if (!isObject(value) || value.feature !== 'world-countries' || value.format !== 'full-data-transfer') {
    throw new Error('The selected file must be a complete World Countries data backup.')
  }
  if (value.version !== 1) throw new Error('Unsupported World Countries backup format version. Expected version 1.')
  if (value.sourceDataModelVersion !== 1) throw new Error('Unsupported source data-model version. Expected version 1.')
  const { exportedAt, attempts, mnemonics, featureStorage, settings } = value
  if (!isTransferTimestamp(exportedAt)) {
    throw new Error('The backup contains an invalid export timestamp.')
  }
  if (!Array.isArray(attempts)) throw new Error('The backup is missing its attempt records.')
  return {
    exportedAt,
    sourceDataModelVersion: 1,
    attempts: attempts.map(parseAttempt),
    mnemonics: parseMnemonics(mnemonics),
    featureStorage: parseWorldCountriesFeatureStorage(featureStorage),
    settings: parseSettings(settings),
  }
}

/** Commit validated feature records and journal the feature and app storage writes. */
export function commitWorldCountriesRestore(
  data: ParsedWorldCountriesData,
  appStorage: Readonly<Record<string, string>>,
): Promise<void> {
  return replaceRecordsForRestore({
    attempts: data.attempts,
    mnemonics: data.mnemonics,
    ownsAttempt: ownsRecallTarget,
    ownsMnemonic: isGeographyMnemonicTargetId,
    writes: { ...appStorage, ...data.featureStorage },
  })
}
