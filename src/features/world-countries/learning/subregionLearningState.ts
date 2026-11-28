import type { SubregionId } from '@/features/world-countries/data/subregions'

export const SUBREGION_LEARNING_FIELDS = ['countriesLearnedAt', 'capitalsLearnedAt', 'flagsLearnedAt'] as const
export type SubregionLearningField = typeof SUBREGION_LEARNING_FIELDS[number]

export interface SubregionLearningState extends Partial<Record<SubregionLearningField, number>> {
  subregionId: SubregionId
}

export function isSubregionFieldLearned(
  state: SubregionLearningState | null | undefined,
  field: SubregionLearningField,
): boolean {
  const learnedAt = state?.[field]
  return typeof learnedAt === 'number' && Number.isFinite(learnedAt)
}

export function isSubregionCountriesLearned(
  state: SubregionLearningState | null | undefined,
): boolean {
  return isSubregionFieldLearned(state, 'countriesLearnedAt')
}

export function isSubregionCapitalsLearned(
  state: SubregionLearningState | null | undefined,
): boolean {
  return isSubregionFieldLearned(state, 'capitalsLearnedAt')
}

export function isSubregionFlagsLearned(
  state: SubregionLearningState | null | undefined,
): boolean {
  return isSubregionFieldLearned(state, 'flagsLearnedAt')
}
