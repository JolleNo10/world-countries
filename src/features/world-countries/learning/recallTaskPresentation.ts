import type { Country } from '@/features/world-countries/data/countries'
import { getRecallSkillLabel } from './recallLabels'
import type { RecallSkill } from './recallTargets'
import { getWorldCountriesAnswerKind, type WorldCountriesAnswerKind } from '@/features/world-countries/ui/WorldCountriesAnswerSemantics'

export interface WorldCountriesRecallTaskPresentation {
  direction: string
  cue: string
  answerKind: WorldCountriesAnswerKind
}

/** Derive neutral copy for an active Country recall task. */
export function deriveRecallTaskPresentation(
  skill: RecallSkill,
  country: Country,
): WorldCountriesRecallTaskPresentation {
  const presentation = {
    direction: getRecallSkillLabel(skill),
    answerKind: getWorldCountriesAnswerKind(skill),
  }
  switch (skill) {
    case 'location-to-country': return { ...presentation, cue: 'Name the highlighted country' }
    case 'country-to-capital': return { ...presentation, cue: country.country }
    case 'capital-to-country': return { ...presentation, cue: country.capital }
    case 'flag-to-country': return { ...presentation, cue: 'Which country does this flag belong to?' }
    case 'shape-to-country': return { ...presentation, cue: 'Name this country' }
  }
}
