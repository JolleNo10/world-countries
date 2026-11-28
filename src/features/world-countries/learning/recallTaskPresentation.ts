import type { Country } from '@/features/world-countries/data/countries'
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
  const answerKind = getWorldCountriesAnswerKind(skill)
  switch (skill) {
    case 'location-to-country':
      return {
        direction: 'Location → Country',
        cue: 'Name the highlighted country',
        answerKind,
      }
    case 'country-to-capital':
      return {
        direction: 'Country → Capital',
        cue: country.country,
        answerKind,
      }
    case 'capital-to-country':
      return {
        direction: 'Capital → Country',
        cue: country.capital,
        answerKind,
      }
    case 'flag-to-country':
      return {
        direction: 'Flag → Country',
        cue: 'Which country does this flag belong to?',
        answerKind,
      }
    case 'shape-to-country':
      return {
        direction: 'Shape → Country',
        cue: 'Name this country',
        answerKind,
      }
  }
}
