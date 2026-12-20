import type { CurriculumRecallSkill, RecallSkill } from '@/features/world-countries/learning/recallTargets'
import { getRecallSkillLabel } from '@/features/world-countries/learning/recallLabels'

export const DRILL_SKILLS = [
  { id: 'countries', label: 'Countries', description: 'Identify the highlighted Country on the map.', skill: 'location-to-country' },
  { id: 'capitals', label: 'Capitals', description: 'Recall each Country?s Capital.', skill: 'country-to-capital' },
  { id: 'flags', label: 'Flags', description: 'Identify each Country from its flag.', skill: 'flag-to-country' },
] as const satisfies readonly { id: string; label: string; description: string; skill: CurriculumRecallSkill }[]

type SkillId = typeof DRILL_SKILLS[number]['id']
export type WorldCountriesDrillMode = SkillId
  | 'countries-capitals'
  | 'countries-flags'
  | 'capitals-flags'
  | 'countries-capitals-flags'

export function isWorldCountriesDrillMode(value: string): value is WorldCountriesDrillMode {
  const ids = value.split('-')
  return value !== '' && DRILL_SKILLS.filter(option => ids.includes(option.id)).map(option => option.id).join('-') === value
}

export function getDrillModeDefinition(mode: WorldCountriesDrillMode) {
  const ids = mode.split('-')
  const selected = DRILL_SKILLS.filter(option => ids.includes(option.id))
  return {
    label: selected.map(option => option.label).join(' + '),
    skills: selected.map(option => option.skill),
  }
}

export function toggleDrillSkill(mode: WorldCountriesDrillMode, id: SkillId): WorldCountriesDrillMode {
  const selected = new Set(mode.split('-'))
  if (selected.has(id)) selected.delete(id)
  else selected.add(id)
  const next = DRILL_SKILLS.map(option => option.id).filter(key => selected.has(key)).join('-')
  return isWorldCountriesDrillMode(next) ? next : mode
}

export function getSkillsForDrillMode(mode: WorldCountriesDrillMode): readonly RecallSkill[] {
  return getDrillModeDefinition(mode).skills
}

export function getDrillSkillLabel(skill: RecallSkill): string {
  return getRecallSkillLabel(skill)
}
