import type { CountryId } from './countries'

// Keep the original artwork in individual Vite assets for the SVG precache.
const flagUrls = import.meta.glob<string>('./flags/flag-*.svg', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
})

export function getCountryFlagUrl(countryId: CountryId): string | undefined {
  // The collection uses the user-assigned XK code for Kosovo.
  const assetCode = countryId === 'XK' ? 'xk' : countryId.toLowerCase()
  return flagUrls[`./flags/flag-${assetCode}.svg`]
}
