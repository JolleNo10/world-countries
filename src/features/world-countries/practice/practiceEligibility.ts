import type { Country } from '@/features/world-countries/data/countries'
import { getCountryFlagUrl } from '@/features/world-countries/data/countryFlags'
import { areFlagsVisuallyDistinguishable } from '@/features/world-countries/learning/flagRecognition'
import { getPracticeModeSkill, type WorldCountriesPracticeMode } from './practiceModes'

export interface PracticeCountryEligibility {
  countries: readonly Country[]
  unavailableFlagCount: number
  ambiguousFlagCount: number
}

/** Apply transient, activity-specific launch eligibility after scope resolution. */
export function resolvePracticeCountryEligibility(
  mode: WorldCountriesPracticeMode,
  countries: readonly Country[],
): PracticeCountryEligibility {
  if (getPracticeModeSkill(mode) !== 'flag-to-country') {
    return { countries, unavailableFlagCount: 0, ambiguousFlagCount: 0 }
  }

  const withArtwork = countries.filter(country => Boolean(getCountryFlagUrl(country.id)))
  const unavailableFlagCount = countries.length - withArtwork.length
  const ambiguousIds = new Set<string>()
  for (let leftIndex = 0; leftIndex < withArtwork.length; leftIndex += 1) {
    const left = withArtwork[leftIndex]!
    for (let rightIndex = leftIndex + 1; rightIndex < withArtwork.length; rightIndex += 1) {
      const right = withArtwork[rightIndex]!
      if (left.continent === right.continent && !areFlagsVisuallyDistinguishable(left.id, right.id)) {
        ambiguousIds.add(left.id)
        ambiguousIds.add(right.id)
      }
    }
  }
  const countriesWithoutAmbiguities = withArtwork.filter(country => !ambiguousIds.has(country.id))
  return {
    countries: countriesWithoutAmbiguities,
    unavailableFlagCount,
    ambiguousFlagCount: withArtwork.length - countriesWithoutAmbiguities.length,
  }
}

export function describePracticeEligibilityExclusions(eligibility: PracticeCountryEligibility): string | undefined {
  const parts: string[] = []
  if (eligibility.ambiguousFlagCount > 0) {
    parts.push(eligibility.ambiguousFlagCount + ' Countries with indistinguishable flags excluded')
  }
  if (eligibility.unavailableFlagCount > 0) {
    parts.push(eligibility.unavailableFlagCount + ' Countries without bundled flag artwork excluded')
  }
  return parts.length > 0 ? parts.join('; ') + '.' : undefined
}
