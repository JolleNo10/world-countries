import rawCountryFacts from './countryFacts.json'
import type { CountryId } from './countries'

export type CountryFactCategory = 'country' | 'capital' | 'flag'

export interface CountryFactSource {
  title: string
  url: string
}

export interface CountryFact {
  text: string
  source: CountryFactSource
}

export interface CountryFactsByCategory {
  country: readonly CountryFact[]
  capital: readonly CountryFact[]
  flag: readonly CountryFact[]
}

const factsByCountry = rawCountryFacts.countries as Partial<Record<CountryId, CountryFactsByCategory>>

/** Read the bundled facts for one canonical Country identity and category. */
export function getCountryFacts(
  countryId: CountryId,
  category: CountryFactCategory,
): readonly CountryFact[] {
  return factsByCountry[countryId]?.[category] ?? []
}