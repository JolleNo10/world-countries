import type { Attempt, AttemptEntry, AttemptEvidenceKind } from '@/core/learning'
import { recordAttempt, recordAttemptOrThrow } from '@/core/learning'
import type { CountryId } from '@/features/world-countries/data/countries'
import {
  ADDITIONAL_RECALL_SKILLS,
  CORE_RECALL_SKILLS,
  RECALL_SKILLS,
  isCurriculumRecallSkill,
  recallTargetIdFor,
  type AdditionalRecallSkill,
  type CoreRecallSkill,
  type RecallSkill,
} from './recallTargets'
import type { WorldCountriesAttemptType } from './attemptTypes'
import {
  deriveRecallHistory,
  type RecallHistoryConfig,
  type RecallHistory,
  loadRecallHistory,
} from './recallHistory'
import {
  deriveAtomicRecallProgress,
  type AtomicRecallProgress,
  type RecallProficiency,
} from './recallMastery'

export type RecallProgress = ReadonlyMap<string, AtomicRecallProgress>

export type RecallProgressConfig = RecallHistoryConfig

export interface RecallSnapshot {
  readonly history: RecallHistory
  readonly progress: RecallProgress
}

/** Derive requested World Countries progress from raw atomic attempts. */
export function deriveRecallProgress(
  config: RecallProgressConfig,
  attempts: readonly AttemptEntry[],
): Map<string, AtomicRecallProgress> {
  return deriveRecallProgressFromHistory(config, deriveRecallHistory(config, attempts))
}

/** Derive atomic progress for each requested recall target. */
export function deriveRecallProgressFromHistory(
  config: RecallProgressConfig,
  history: RecallHistory,
): Map<string, AtomicRecallProgress> {
  const result = new Map<string, AtomicRecallProgress>()
  const skills = [...new Set(config.skills)]
  for (const countryId of [...new Set(config.countryIds)]) {
    for (const skill of skills) {
      const itemId = recallTargetIdFor(countryId, skill)
      result.set(itemId, deriveAtomicRecallProgress(itemId, history.get(itemId) ?? []))
    }
  }
  return result
}

export function deriveRecallSnapshot(
  config: RecallProgressConfig,
  history: RecallHistory,
): RecallSnapshot {
  return { history, progress: deriveRecallProgressFromHistory(config, history) }
}

/** Load the retained shared evidence needed for a World Countries view. */
export async function loadRecallProgress(
  config: RecallProgressConfig,
): Promise<Map<string, AtomicRecallProgress>> {
  const history = await loadRecallHistory(config)
  return deriveRecallProgressFromHistory(config, history)
}

function localDateForTimestamp(at: number): string {
  const date = new Date(at)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export interface RecordCountryRecallAttempt extends Attempt {
  /** New World Countries callers must identify their activity. */
  attemptType: WorldCountriesAttemptType
  /** New callers should provide this; omitted values remain legacy/unknown. */
  evidenceKind?: AttemptEvidenceKind
  /** Filled from `at` when omitted, using the current local timezone. */
  localDate?: string
}

function buildCountryRecallAttempt(attempt: RecordCountryRecallAttempt): Attempt {
  const { evidenceKind, attemptType, ...attemptWithoutMetadata } = attempt
  return {
    ...attemptWithoutMetadata,
    ...(evidenceKind === undefined ? {} : { evidenceKind }),
    attemptType,
    localDate: attempt.localDate ?? localDateForTimestamp(attempt.at),
  }
}

/**
 * Record one atomic Country + skill attempt. Metadata is captured before the
 * shared adapter is called so later timezone changes cannot reclassify it.
 */
export function recordCountryRecallAttempt(
  countryId: CountryId,
  skill: RecallSkill,
  attempt: RecordCountryRecallAttempt,
): Promise<void> {
  const recordedAttempt = buildCountryRecallAttempt(attempt)
  return recordAttempt(
    recallTargetIdFor(countryId, skill),
    recordedAttempt,
  )
}

/** Record migration-owned durable evidence while propagating storage failures. */
export function recordCountryRecallAttemptOrThrow(
  countryId: CountryId,
  skill: RecallSkill,
  attempt: RecordCountryRecallAttempt,
): Promise<void> {
  return recordAttemptOrThrow(
    recallTargetIdFor(countryId, skill),
    buildCountryRecallAttempt(attempt),
  )
}

export type CountryCoreState =
  | 'learned'
  | 'weak'
  | 'developing'
  | 'strong'
  | 'complete'

export interface CountryProgress {
  countryId: CountryId
  skills: ReadonlyMap<RecallSkill, AtomicRecallProgress>
  coreSkills: ReadonlyMap<CoreRecallSkill, AtomicRecallProgress>
  additionalSkills: ReadonlyMap<AdditionalRecallSkill, AtomicRecallProgress>

  attempts: number
  coreMasteredSkills: number
  coreSkillCount: number
  coreMasteryRatio: number
  coreState: CountryCoreState
  complete: boolean

  additionalMasteredSkills: number
  additionalSkillCount: number
  additionalMasteryRatio: number
  additionalMastered: boolean
}

function uniqueSkills(skills: readonly RecallSkill[]): RecallSkill[] {
  return [...new Set(skills)]
}

function progressFor(
  countryId: CountryId,
  skill: RecallSkill,
  progress: RecallProgress,
): AtomicRecallProgress {
  const itemId = recallTargetIdFor(countryId, skill)
  return progress.get(itemId) ?? deriveAtomicRecallProgress(itemId, [])
}

function deriveCoreState(
  coreSkills: readonly AtomicRecallProgress[],
): CountryCoreState {
  if (coreSkills.length === 0 || coreSkills.every(skill => skill.proficiency === 'learned')) {
    return 'learned'
  }
  if (coreSkills.some(skill => skill.proficiency === 'weak')) return 'weak'
  if (coreSkills.every(skill => skill.proficiency === 'mastered')) return 'complete'
  if (coreSkills.every(skill => skill.proficiency === 'strong' || skill.proficiency === 'mastered')) {
    return 'strong'
  }
  return 'developing'
}

/**
 * Aggregate one Country. Core completeness always evaluates the canonical
 * core skill set; additional skills are reported independently.
 */
export function deriveCountryRecallProgress(
  countryId: CountryId,
  skills: readonly RecallSkill[],
  progress: RecallProgress,
): CountryProgress {
  const requestedSkills = uniqueSkills([
    ...CORE_RECALL_SKILLS,
    ...skills,
  ])
  const skillProgress = new Map<RecallSkill, AtomicRecallProgress>(
    requestedSkills.map(skill => [skill, progressFor(countryId, skill, progress)]),
  )
  const coreSkills = new Map<CoreRecallSkill, AtomicRecallProgress>(
    CORE_RECALL_SKILLS.map(skill => [skill, skillProgress.get(skill)!]),
  )
  const additionalSkills = new Map<AdditionalRecallSkill, AtomicRecallProgress>(
    ADDITIONAL_RECALL_SKILLS
      // Curriculum skills have separate atomic progress outside this supplementary rollup.
      .filter(skill => !isCurriculumRecallSkill(skill) && skills.includes(skill))
      .map(skill => [skill, skillProgress.get(skill)!]),
  )
  const coreValues = [...coreSkills.values()]
  const additionalValues = [...additionalSkills.values()]
  const coreMasteredSkills = coreValues.filter(skill => skill.mastered).length
  const additionalMasteredSkills = additionalValues.filter(skill => skill.mastered).length
  const coreState = deriveCoreState(coreValues)
  const complete = coreState === 'complete'

  return {
    countryId,
    skills: skillProgress,
    coreSkills,
    additionalSkills,
    attempts: [...skillProgress.values()].reduce((total, skill) => total + skill.attempts, 0),
    coreMasteredSkills,
    coreSkillCount: coreValues.length,
    coreMasteryRatio: coreValues.length ? coreMasteredSkills / coreValues.length : 0,
    coreState,
    complete,
    additionalMasteredSkills,
    additionalSkillCount: additionalValues.length,
    additionalMasteryRatio: additionalValues.length ? additionalMasteredSkills / additionalValues.length : 0,
    additionalMastered: additionalValues.length > 0 && additionalMasteredSkills === additionalValues.length,
  }
}

/** Aggregate all currently defined atomic skills for one Country. */
export function deriveCountryProgress(
  countryId: CountryId,
  progress: RecallProgress,
): CountryProgress {
  return deriveCountryRecallProgress(countryId, RECALL_SKILLS, progress)
}

export type { AtomicRecallProgress, RecallProficiency }
