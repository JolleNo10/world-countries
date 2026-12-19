import type { CountryId } from '@/features/world-countries/data/countries'

// Comparisons use the colours, layouts and emblems visible in the bundled artwork.
// Selection still applies the shared indistinguishable-pair rule within each grid.
export const SIMILAR_FLAG_GROUPS: readonly (readonly CountryId[])[] = [
  // Nordic crosses
  ['DK', 'NO', 'IS', 'SE', 'FI'],
  // Horizontal red, white and blue tricolours
  ['NL', 'LU', 'HR', 'PY'],
  ['RU', 'SK', 'SI', 'RS'],
  // Vertical blue, yellow and red tricolours
  ['RO', 'TD', 'MD', 'AD'],
  // Red and white bicolours and tricolours
  ['ID', 'MC', 'PL', 'SG'],
  ['AT', 'LV', 'LB'],
  ['CA', 'PE'],
  // Blue above red with different emblems
  ['LI', 'HT'],
  // Vertical tricolours with white between green and orange or red
  ['IE', 'CI', 'IT', 'MX'],
  // Crosses and disks on red and white
  ['CH', 'TO'],
  ['JP', 'BD', 'PW', 'GL'],
  // Red fields with a crescent and star
  ['TR', 'TN'],
  ['BH', 'QA'],
  // Arab Revolt colours and related flags
  ['PS', 'JO', 'KW', 'AE'],
  ['SD', 'SS'],
  ['YE', 'EG', 'IQ', 'SY'],
  // Pan-African tricolours
  ['ML', 'GN', 'SN', 'CM'],
  ['GH', 'GW', 'BO', 'BF'],
  // Blue fields with white stars
  ['SO', 'FM'],
  // Blue ensigns with a Union Jack corner
  // https://www.anbg.gov.au/oz/flag-similar.html
  ['AU', 'NZ', 'CK', 'FJ', 'TV'],
  // Stripes with a blue canton
  ['US', 'LR', 'MY'],
  // The Central American federation's blue and white palette
  // https://www.jica.go.jp/Resource/regions/america/plaza/jri5e90000007ff1-att/SICA_brochure_es.pdf#page=8
  ['SV', 'HN', 'NI', 'GT', 'CR'],
  // Tricolours descended from Gran Colombia
  ['CO', 'EC', 'VE'],
  // Blue and white bands with a Sun of May
  ['AR', 'UY'],
  // Blue, white and red with a triangle at the flagpole
  ['CZ', 'PH'],
  // Double-headed eagles on red fields
  ['AL', 'ME'],
  // Horizontal red and blue fields with a broad central band
  ['KH', 'TH'],
]

const groupByCountryId = new Map(SIMILAR_FLAG_GROUPS.flatMap(group => group.map(id => [id, group] as const)))

export function getActiveSimilarFlagIds(targetId: CountryId, activeFlagIds: ReadonlySet<CountryId>): CountryId[] {
  return (groupByCountryId.get(targetId) ?? []).filter(id => activeFlagIds.has(id))
}
