import { shuffleItems } from '@/core/shuffleItems'
import { getCountryFlagUrl } from '@/features/world-countries/data/countryFlags'
import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { getFlagConstructionDefinition, type FlagConstructionDefinition } from './flagConstructionCatalog'
import type { PracticeQuestionCount } from './practiceRun'

export interface FlagConstructionTarget {
  id: CountryId
  name: string
  url: string
  definition: FlagConstructionDefinition
}

export interface FlagConstructionRun {
  scopeLabel: string
  targets: readonly FlagConstructionTarget[]
  colourMode: 'primary' | 'all'
}

export function getFlagConstructionTargets(countries: readonly Country[]): FlagConstructionTarget[] {
  const seen = new Set<CountryId>()
  return countries.flatMap(country => {
    const url = getCountryFlagUrl(country.id)
    const definition = getFlagConstructionDefinition(country.id)
    if (!url || !definition || seen.has(country.id)) return []
    seen.add(country.id)
    return [{ id: country.id, name: country.country, url, definition }]
  })
}

export function createFlagConstructionRun(
  targets: readonly FlagConstructionTarget[],
  scopeLabel: string,
  count: PracticeQuestionCount,
  colourMode: 'primary' | 'all' = 'primary',
): FlagConstructionRun {
  return {
    scopeLabel,
    colourMode,
    targets: shuffleItems(targets).slice(0, count === 'all' ? targets.length : count),
  }
}
