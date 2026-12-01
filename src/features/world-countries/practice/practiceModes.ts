import type { RecallSkill } from '@/features/world-countries/learning/recallTargets'

export type WorldCountriesPracticeMode =
  | 'locate-countries'
  | 'countries-from-capitals'
  | 'countries-from-flags'
  | 'country-from-shape'

/** How the learner answers: typing / choosing, or clicking the map. */
export type WorldCountriesPracticeInteraction = 'recall' | 'location-click'

export interface WorldCountriesPracticeModeDefinition {
  id: WorldCountriesPracticeMode
  label: string
  description: string
  skill: RecallSkill
  /** The one answer interaction supported by this concrete mode. */
  interaction: WorldCountriesPracticeInteraction
  /** Short cue label when this mode appears in Map Challenge setup. */
  mapChallengeCueLabel?: string
}

/**
 * Non-recording Playground activities.
 *
 * Map Challenge groups the location-click modes at the product
 * level; their concrete mode IDs and recall skills remain distinct.
 */
export const WORLD_COUNTRIES_PRACTICE_MODES: readonly WorldCountriesPracticeModeDefinition[] = [
  {
    id: 'locate-countries',
    label: 'Locate Countries',
    description: 'Identify countries from their names on the map.',
    skill: 'location-to-country',
    interaction: 'location-click',
    mapChallengeCueLabel: 'Country name',
  },
  {
    id: 'countries-from-capitals',
    label: 'Countries from Capitals',
    description: 'Identify countries from their Capitals on the map.',
    skill: 'capital-to-country',
    interaction: 'location-click',
    mapChallengeCueLabel: 'Capital',
  },
  {
    id: 'countries-from-flags',
    label: 'Countries from Flags',
    description: 'Locate countries from their flags on the map.',
    skill: 'flag-to-country',
    interaction: 'location-click',
    mapChallengeCueLabel: 'Flag',
  },
  {
    id: 'country-from-shape',
    label: 'Country Shapes',
    description: 'Recognise countries by their geographic outlines.',
    skill: 'shape-to-country',
    interaction: 'recall',
  },
]

const modeById = new Map(WORLD_COUNTRIES_PRACTICE_MODES.map(mode => [mode.id, mode]))

export function isWorldCountriesPracticeMode(value: string): value is WorldCountriesPracticeMode {
  return modeById.has(value as WorldCountriesPracticeMode)
}

export function getPracticeModeDefinition(mode: WorldCountriesPracticeMode): WorldCountriesPracticeModeDefinition {
  const definition = modeById.get(mode)
  if (!definition) throw new Error(`Unknown World Countries Practice mode: ${mode}`)
  return definition
}

export function getPracticeModeSkill(mode: WorldCountriesPracticeMode): RecallSkill {
  return getPracticeModeDefinition(mode).skill
}

export function getPracticeModeInteraction(mode: WorldCountriesPracticeMode): WorldCountriesPracticeInteraction {
  return getPracticeModeDefinition(mode).interaction
}

export function getMapChallengePracticeModes(): readonly WorldCountriesPracticeModeDefinition[] {
  return WORLD_COUNTRIES_PRACTICE_MODES.filter(mode => mode.interaction === 'location-click')
}
