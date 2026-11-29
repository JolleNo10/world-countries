import type { Attempt } from '@/core/learning'
import type { Country } from '@/features/world-countries/data/countries'
import type { SubregionLearningState } from './subregionLearningState'
import {
  recallTargetIdFor,
  CURRICULUM_RECALL_SKILLS,
  isCurriculumRecallSkill,
  type CurriculumRecallSkill,
  type RecallTarget,
} from './recallTargets'

export type WorldCountriesIntroductionSource = 'attempt' | 'milestone' | 'none'

export interface WorldCountriesTargetIntroduction {
  target: RecallTarget
  introduced: boolean
  source: WorldCountriesIntroductionSource
  milestoneAt: number | null
}

const milestoneFieldForSkill = {
  'location-to-country': 'countriesLearnedAt',
  'country-to-capital': 'capitalsLearnedAt',
  'flag-to-country': 'flagsLearnedAt',
} as const satisfies Record<CurriculumRecallSkill, keyof SubregionLearningState>

function validMilestoneAt(
  state: SubregionLearningState | undefined,
  skill: CurriculumRecallSkill,
): number | null {
  const value = state?.[milestoneFieldForSkill[skill]]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Derive planner-only introduction for one recall target. */
export function deriveWorldCountriesTargetIntroduction(
  target: RecallTarget,
  history: readonly Attempt[],
  learningState?: SubregionLearningState,
): WorldCountriesTargetIntroduction {
  const successfulAttempt = history.some(attempt => attempt.ok === true)
  const milestoneAt = isCurriculumRecallSkill(target.skill)
    ? validMilestoneAt(learningState, target.skill)
    : null

  return {
    target,
    introduced: successfulAttempt || milestoneAt !== null,
    source: successfulAttempt ? 'attempt' : milestoneAt !== null ? 'milestone' : 'none',
    milestoneAt,
  }
}

/** Derive introduction for every active curriculum target. */
export function deriveWorldCountriesIntroducedness(
  activeCountries: readonly Pick<Country, 'id' | 'subregionId'>[],
  history: ReadonlyMap<string, readonly Attempt[]>,
  learningStates: readonly SubregionLearningState[] = [],
): ReadonlyMap<string, WorldCountriesTargetIntroduction> {
  const states = new Map(learningStates.map(state => [state.subregionId, state]))
  const result = new Map<string, WorldCountriesTargetIntroduction>()

  for (const country of activeCountries) {
    for (const skill of CURRICULUM_RECALL_SKILLS) {
      const target = { countryId: country.id, skill }
      const itemId = recallTargetIdFor(country.id, skill)
      result.set(itemId, deriveWorldCountriesTargetIntroduction(
        target,
        history.get(itemId) ?? [],
        states.get(country.subregionId),
      ))
    }
  }

  return result
}
