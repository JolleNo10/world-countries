import type { RecallSkill } from './recallTargets'

export function getRecallSkillLabel(skill: RecallSkill): string {
  switch (skill) {
    case 'location-to-country': return 'Location → Country'
    case 'shape-to-country': return 'Shape → Country'
    case 'country-to-capital': return 'Country → Capital'
    case 'capital-to-country': return 'Capital → Country'
    case 'flag-to-country': return 'Flag → Country'
  }
}
