import type { Country, CountryId } from '@/features/world-countries/data/countries'

/** Snapshot unique Country records while keeping their answer aliases isolated. */
export function snapshotPracticeCountries(entries: readonly Country[]): Country[] {
  const seen = new Set<CountryId>()
  return entries.flatMap(country => {
    if (seen.has(country.id)) return []
    seen.add(country.id)
    return [{
      ...country,
      ...(country.countryAliases ? { countryAliases: [...country.countryAliases] } : {}),
      ...(country.capitalAliases ? { capitalAliases: [...country.capitalAliases] } : {}),
    }]
  })
}
