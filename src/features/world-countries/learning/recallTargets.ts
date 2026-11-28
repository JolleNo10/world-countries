import type { CountryId } from '@/features/world-countries/data/countries'

/** Atomic World Countries recall directions. */
export const RECALL_SKILLS = [
  'location-to-country',
  'shape-to-country',
  'country-to-capital',
  'capital-to-country',
  'flag-to-country',
] as const

export type RecallSkill = typeof RECALL_SKILLS[number]

/** Skills that define the primary World Countries learning goal. */
export const CORE_RECALL_SKILLS = [
  'location-to-country',
  'country-to-capital',
] as const satisfies readonly RecallSkill[]

/** Useful Country knowledge that does not move the primary finish line. */
export const ADDITIONAL_RECALL_SKILLS = [
  'shape-to-country',
  'capital-to-country',
  'flag-to-country',
] as const satisfies readonly RecallSkill[]

/** Skills with guided acquisition evidence semantics. */
export const CURRICULUM_RECALL_SKILLS = [
  'location-to-country',
  'country-to-capital',
  'flag-to-country',
] as const satisfies readonly RecallSkill[]

export type CoreRecallSkill = typeof CORE_RECALL_SKILLS[number]
export type AdditionalRecallSkill = typeof ADDITIONAL_RECALL_SKILLS[number]

export type CurriculumRecallSkill = typeof CURRICULUM_RECALL_SKILLS[number]

export function isCurriculumRecallSkill(skill: RecallSkill): skill is CurriculumRecallSkill {
  return (CURRICULUM_RECALL_SKILLS as readonly RecallSkill[]).includes(skill)
}

export type RecallSkillCategory = 'core' | 'additional'

export function getRecallSkillCategory(
  skill: RecallSkill,
): RecallSkillCategory {
  return (CORE_RECALL_SKILLS as readonly string[]).includes(skill)
    ? 'core'
    : 'additional'
}

export interface RecallTarget {
  countryId: CountryId
  skill: RecallSkill
}

const TARGET_PREFIX = 'world-countries:'

/** Construct the one durable learning identity for a Country and recall skill. */
export function recallTargetIdFor(
  countryId: CountryId,
  skill: RecallSkill,
): string {
  if (!countryId.trim()) throw new Error('Country ID must not be empty')
  return `${TARGET_PREFIX}${skill}:${countryId}`
}

/** Parse a feature-owned atomic target without inferring identity from labels. */
export function parseRecallTargetId(
  itemId: string,
): RecallTarget | null {
  if (!itemId.startsWith(TARGET_PREFIX)) return null
  const remainder = itemId.slice(TARGET_PREFIX.length)
  const separator = remainder.indexOf(':')
  if (separator <= 0) return null
  const skill = remainder.slice(0, separator)
  const countryId = remainder.slice(separator + 1)
  if (!(RECALL_SKILLS as readonly string[]).includes(skill) || !countryId) return null
  return { skill: skill as RecallSkill, countryId: countryId as CountryId }
}
