import type { Country, CountryId } from '@/features/world-countries/data/countries'
import {
  continentIdFor,
  getSubregionDefinition,
  isContinentId,
  isSubregionId,
  type SubregionId,
} from '@/features/world-countries/data/subregions'
import type { MnemonicTargetId } from '@/core/mnemonics'

export function countryCapitalMnemonicId(country: Country | CountryId): MnemonicTargetId {
  const countryId = typeof country === 'string' ? country : country.id
  return `geo:country-capital:${countryId}`
}

export function subregionMnemonicId(subregion: SubregionId): MnemonicTargetId {
  const definition = getSubregionDefinition(subregion)
  const continent = continentIdFor(definition.continent)
  if (!continent) throw new Error(`Unknown Continent: ${definition.continent}`)
  return `geo:subregion:${continent}:${definition.id}`
}

export function isGeographyMnemonicTargetId(targetId: string): boolean {
  return isCountryCapitalMnemonicTargetId(targetId) || isSubregionMnemonicTargetId(targetId)
}

function isCountryCapitalMnemonicTargetId(targetId: string): boolean {
  return /^geo:country-capital:[A-Za-z0-9_-]+$/.test(targetId)
}

export function isSubregionMnemonicTargetId(targetId: string): boolean {
  const match = /^geo:subregion:([A-Za-z0-9_-]+):([A-Za-z0-9_-]+)$/.exec(targetId)
  if (!match || !isContinentId(match[1]) || !isSubregionId(match[2])) return false
  return continentIdFor(getSubregionDefinition(match[2]).continent) === match[1]
}
