// User-adjustable settings (localStorage).

import { readString, safeSet } from '@/core/storage'
import type {
  LearningSetMaximum,
  WorldCountriesEntityGroupId,
} from '@/features/world-countries'

export interface Settings {
  // Multiplier on RECALL_FAST_MS for the mastery "fast enough" bar. 1 = strict
  // (must be green/fast); higher lets slower answers still count as mastered.
  masteryLatencyFactor: number
  // When true, the app makes no proactive update checks (runs from the SW cache)
  // to conserve free-tier hosting usage. Manual "Check for updates" still works.
  offlineMode: boolean
  // "Unmastered focus" (0..1): how much the round scheduler favours not-yet-mastered
  // items over mastered ones, in any drill with a "mastered this session" bar. 0.5 =
  // the tuned baseline need weights; 0 flattens them (even exposure); 1 sharpens the
  // focus on weak items. Feeds roundScheduler.makeRoundConfig.
  sessionUnmasteredShare: number
  // When enabled, World Countries typed answers may accept an unambiguous
  // small spelling error after basic normalization has failed.
  worldCountriesFuzzyAnswerMatching: boolean
  // Maximum number of new items introduced in each World Countries Learning Set.
  worldCountriesNewItemsPerSet: LearningSetMaximum
  // Optional canonical geopolitical groups added to the default UN Member State set.
  worldCountriesIncludedEntityGroups: WorldCountriesEntityGroupId[]
}

type SettingsForSerialization = Omit<Settings, 'worldCountriesIncludedEntityGroups'> & {
  worldCountriesIncludedEntityGroups: readonly string[]
}

export const SETTINGS_STORAGE_KEY = 'world-countries-settings'

export const DEFAULT_SETTINGS: Settings = {
  masteryLatencyFactor: 1.4, // ~1.7s recall — lenient enough that "not slow" counts
  offlineMode: false, // default: check for updates on launch
  sessionUnmasteredShare: 0.5, // even split between unmastered and mastered pools
  worldCountriesFuzzyAnswerMatching: true,
  worldCountriesNewItemsPerSet: 3,
  worldCountriesIncludedEntityGroups: [],
}

export const UNMASTERED_SHARE_MIN = 0
export const UNMASTERED_SHARE_MAX = 1
export const UNMASTERED_SHARE_STEP = 0.05

export const MASTERY_FACTOR_MIN = 1
export const MASTERY_FACTOR_MAX = 2.5
export const MASTERY_FACTOR_STEP = 0.1

export const WORLD_COUNTRIES_NEW_ITEMS_PER_SET_OPTIONS: LearningSetMaximum[] = [3, 4, 5, 'all']

function normalizeWorldCountriesNewItemsPerSet(value: unknown): LearningSetMaximum {
  return WORLD_COUNTRIES_NEW_ITEMS_PER_SET_OPTIONS.includes(value as LearningSetMaximum)
    ? value as LearningSetMaximum
    : DEFAULT_SETTINGS.worldCountriesNewItemsPerSet
}

// Keep persistence normalization structural; World Countries validates these IDs at its domain boundary.
function normalizePersistedEntityGroupIds(value: unknown): WorldCountriesEntityGroupId[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((candidate): candidate is WorldCountriesEntityGroupId => typeof candidate === 'string'))]
}

function canonicalSettings(stored: Partial<SettingsForSerialization> | null): Settings {
  const {
    masteryLatencyFactor,
    offlineMode,
    sessionUnmasteredShare,
    worldCountriesFuzzyAnswerMatching,
    worldCountriesNewItemsPerSet,
    worldCountriesIncludedEntityGroups,
  } = stored ?? {}

  return {
    masteryLatencyFactor: typeof masteryLatencyFactor === 'number' && Number.isFinite(masteryLatencyFactor)
      ? masteryLatencyFactor
      : DEFAULT_SETTINGS.masteryLatencyFactor,
    offlineMode: typeof offlineMode === 'boolean' ? offlineMode : DEFAULT_SETTINGS.offlineMode,
    sessionUnmasteredShare: typeof sessionUnmasteredShare === 'number' && Number.isFinite(sessionUnmasteredShare)
      ? sessionUnmasteredShare
      : DEFAULT_SETTINGS.sessionUnmasteredShare,
    worldCountriesFuzzyAnswerMatching: typeof worldCountriesFuzzyAnswerMatching === 'boolean'
      ? worldCountriesFuzzyAnswerMatching
      : DEFAULT_SETTINGS.worldCountriesFuzzyAnswerMatching,
    worldCountriesNewItemsPerSet: normalizeWorldCountriesNewItemsPerSet(worldCountriesNewItemsPerSet),
    worldCountriesIncludedEntityGroups: normalizePersistedEntityGroupIds(worldCountriesIncludedEntityGroups),
  }
}

export function deserializeSettings(raw: string | null): Settings {
  let stored: Partial<SettingsForSerialization> | null = null
  try {
    if (raw !== null) stored = JSON.parse(raw)
  } catch {
    // A malformed settings entry uses the normal defaults.
  }
  return canonicalSettings(stored)
}

export function loadSettings(): Settings {
  return deserializeSettings(readString(SETTINGS_STORAGE_KEY))
}

export function serializeSettings(settings: SettingsForSerialization): string {
  return JSON.stringify(canonicalSettings(settings))
}

export function saveSettings(settings: Settings): void {
  safeSet(SETTINGS_STORAGE_KEY, serializeSettings(settings))
}
