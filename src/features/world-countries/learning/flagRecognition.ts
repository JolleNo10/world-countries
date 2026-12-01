import type { CountryId } from '@/features/world-countries/data/countries'
import { shuffleItems } from '@/core/shuffleItems'

// These pairs are difficult to distinguish reliably at option size.
const INDISTINGUISHABLE_FLAG_PAIRS: readonly (readonly CountryId[])[] = [
  ['TD', 'RO'],
  ['ID', 'MC'],
  ['NL', 'LU'],
]

export function areFlagsVisuallyDistinguishable(left: CountryId, right: CountryId): boolean {
  return left !== right && !INDISTINGUISHABLE_FLAG_PAIRS.some(pair => pair.includes(left) && pair.includes(right))
}

export function hasFlagDistractor(targetId: CountryId, candidateIds: readonly CountryId[]): boolean {
  return candidateIds.some(id => areFlagsVisuallyDistinguishable(targetId, id))
}

/** Use populations with artwork. A usable question requires at least one distractor. */
export function createFlagOptions(
  targetId: CountryId,
  preferredIds: readonly CountryId[],
  fallbackIds: readonly CountryId[],
  random = Math.random,
): CountryId[] | null {
  const options = [targetId]
  for (const id of [...shuffleItems(preferredIds, random), ...shuffleItems(fallbackIds, random)]) {
    if (options.length === 4) break
    if (options.every(option => areFlagsVisuallyDistinguishable(option, id))) options.push(id)
  }
  return options.length >= 2 ? shuffleItems(options, random) : null
}
