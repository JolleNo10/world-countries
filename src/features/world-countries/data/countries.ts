export type Continent =
  | "Africa"
  | "Asia"
  | "Europe"
  | "North America"
  | "South America"
  | "Oceania";

import { getSubregionDefinition, type SubregionId } from './subregions'

export type { SubregionId } from './subregions'

export type CountryId = string

/** The bundled map reference associated with each geography Continent. */
export const CONTINENT_MAP_IDS: Readonly<Record<Continent, string>> = {
  Africa: 'africa',
  Asia: 'asia',
  Europe: 'europe',
  'North America': 'america',
  'South America': 'america',
  Oceania: 'oceania',
}

export interface Country {
  /** Stable ISO-like code used by persisted learning and mnemonic records. */
  id: CountryId;
  country: string;
  capital: string;
  continent: Continent;
  /** Stable canonical Subregion identity. */
  subregionId: SubregionId;
  /** Display label for the canonical Subregion. */
  subregion: string;
  /** UN M49 subregion retained when the app's learning geography differs. */
  unM49Subregion?: string;
  countryAliases?: readonly string[];
  capitalAliases?: readonly string[];
}

type CountryRecordInput = Omit<Country, 'continent' | 'subregion'>

export const COUNTRY_RECORDS: CountryRecordInput[] = [
  { id: 'IS', country: "Iceland", capital: "Reykjavík", subregionId: 'northern-europe' },
  { id: 'NO', country: "Norway", capital: "Oslo", subregionId: 'northern-europe' },
  { id: 'SE', country: "Sweden", capital: "Stockholm", subregionId: 'northern-europe' },
  { id: 'FI', country: "Finland", capital: "Helsinki", subregionId: 'northern-europe' },
  { id: 'EE', country: "Estonia", capital: "Tallinn", subregionId: 'northern-europe' },
  { id: 'LV', country: "Latvia", capital: "Riga", subregionId: 'northern-europe' },
  { id: 'LT', country: "Lithuania", capital: "Vilnius", subregionId: 'northern-europe' },
  { id: 'DK', country: "Denmark", capital: "Copenhagen", subregionId: 'northern-europe' },
  { id: 'GB', country: "United Kingdom", capital: "London", subregionId: 'northern-europe', countryAliases: ["UK", "Britain", "Great Britain"] },
  { id: 'IE', country: "Ireland", capital: "Dublin", subregionId: 'northern-europe' },
  { id: 'RU', country: "Russia", capital: "Moscow", subregionId: 'eastern-europe' },
  { id: 'BY', country: "Belarus", capital: "Minsk", subregionId: 'eastern-europe' },
  { id: 'UA', country: "Ukraine", capital: "Kyiv", subregionId: 'eastern-europe', capitalAliases: ["Kiev"] },
  { id: 'MD', country: "Moldova", capital: "Chișinău", subregionId: 'eastern-europe' },
  { id: 'RO', country: "Romania", capital: "Bucharest", subregionId: 'eastern-europe' },
  { id: 'HR', country: "Croatia", capital: "Zagreb", subregionId: 'balkans' },
  { id: 'BA', country: "Bosnia and Herzegovina", capital: "Sarajevo", subregionId: 'balkans', countryAliases: ["Bosnia"] },
  { id: 'RS', country: "Serbia", capital: "Belgrade", subregionId: 'balkans' },
  { id: 'ME', country: "Montenegro", capital: "Podgorica", subregionId: 'balkans' },
  { id: 'AL', country: "Albania", capital: "Tirana", subregionId: 'balkans' },
  { id: 'XK', country: "Kosovo", capital: "Pristina", subregionId: 'balkans', capitalAliases: ["Prishtina"] },
  { id: 'MK', country: "North Macedonia", capital: "Skopje", subregionId: 'balkans', countryAliases: ["Macedonia"] },
  { id: 'BG', country: "Bulgaria", capital: "Sofia", subregionId: 'balkans' },
  { id: 'DE', country: "Germany", capital: "Berlin", subregionId: 'central-europe' },
  { id: 'PL', country: "Poland", capital: "Warsaw", subregionId: 'central-europe' },
  { id: 'CZ', country: "Czechia", capital: "Prague", subregionId: 'central-europe', countryAliases: ["Czech Republic"] },
  { id: 'SK', country: "Slovakia", capital: "Bratislava", subregionId: 'central-europe' },
  { id: 'HU', country: "Hungary", capital: "Budapest", subregionId: 'central-europe' },
  { id: 'SI', country: "Slovenia", capital: "Ljubljana", subregionId: 'central-europe' },
  { id: 'AT', country: "Austria", capital: "Vienna", subregionId: 'central-europe' },
  { id: 'LI', country: "Liechtenstein", capital: "Vaduz", subregionId: 'central-europe' },
  { id: 'CH', country: "Switzerland", capital: "Bern", subregionId: 'central-europe' },
  { id: 'NL', country: "Netherlands", capital: "Amsterdam", subregionId: 'western-europe' },
  { id: 'BE', country: "Belgium", capital: "Brussels", subregionId: 'western-europe' },
  { id: 'LU', country: "Luxembourg", capital: "Luxembourg", subregionId: 'western-europe' },
  { id: 'FR', country: "France", capital: "Paris", subregionId: 'western-europe' },
  { id: 'MC', country: "Monaco", capital: "Monaco", subregionId: 'western-europe' },
  { id: 'PT', country: "Portugal", capital: "Lisbon", subregionId: 'southern-europe' },
  { id: 'ES', country: "Spain", capital: "Madrid", subregionId: 'southern-europe' },
  { id: 'AD', country: "Andorra", capital: "Andorra la Vella", subregionId: 'southern-europe' },
  { id: 'IT', country: "Italy", capital: "Rome", subregionId: 'southern-europe' },
  { id: 'SM', country: "San Marino", capital: "San Marino", subregionId: 'southern-europe' },
  { id: 'VA', country: "Vatican City", capital: "Vatican City", subregionId: 'southern-europe', countryAliases: ["Vatican"] },
  { id: 'MT', country: "Malta", capital: "Valletta", subregionId: 'southern-europe' },
  { id: 'GR', country: "Greece", capital: "Athens", subregionId: 'southern-europe' },
  { id: 'CY', country: "Cyprus", capital: "Nicosia", subregionId: 'southern-europe', unM49Subregion: "Western Asia" },
  { id: 'TR', country: "Türkiye", capital: "Ankara", subregionId: 'west-asia', countryAliases: ["Turkey"] },
  { id: 'SY', country: "Syria", capital: "Damascus", subregionId: 'west-asia' },
  { id: 'LB', country: "Lebanon", capital: "Beirut", subregionId: 'west-asia' },
  { id: 'IL', country: "Israel", capital: "Jerusalem", subregionId: 'west-asia' },
  { id: 'PS', country: "Palestine", capital: "Jerusalem", subregionId: 'west-asia', countryAliases: ["State of Palestine"] },
  { id: 'JO', country: "Jordan", capital: "Amman", subregionId: 'west-asia' },
  { id: 'SA', country: "Saudi Arabia", capital: "Riyadh", subregionId: 'west-asia' },
  { id: 'YE', country: "Yemen", capital: "Sana'a", subregionId: 'west-asia' },
  { id: 'OM', country: "Oman", capital: "Muscat", subregionId: 'west-asia' },
  { id: 'AE', country: "United Arab Emirates", capital: "Abu Dhabi", subregionId: 'west-asia', countryAliases: ["UAE"] },
  { id: 'QA', country: "Qatar", capital: "Doha", subregionId: 'west-asia' },
  { id: 'BH', country: "Bahrain", capital: "Manama", subregionId: 'west-asia' },
  { id: 'KW', country: "Kuwait", capital: "Kuwait City", subregionId: 'west-asia' },
  { id: 'IQ', country: "Iraq", capital: "Baghdad", subregionId: 'west-asia' },
  { id: 'IR', country: "Iran", capital: "Tehran", subregionId: 'west-asia' },
  { id: 'GE', country: "Georgia", capital: "Tbilisi", subregionId: 'caucasus' },
  { id: 'AM', country: "Armenia", capital: "Yerevan", subregionId: 'caucasus', capitalAliases: ["Erevan"] },
  { id: 'AZ', country: "Azerbaijan", capital: "Baku", subregionId: 'caucasus' },
  { id: 'KZ', country: "Kazakhstan", capital: "Astana", subregionId: 'central-asia' },
  { id: 'TM', country: "Turkmenistan", capital: "Ashgabat", subregionId: 'central-asia' },
  { id: 'UZ', country: "Uzbekistan", capital: "Tashkent", subregionId: 'central-asia' },
  { id: 'KG', country: "Kyrgyzstan", capital: "Bishkek", subregionId: 'central-asia' },
  { id: 'TJ', country: "Tajikistan", capital: "Dushanbe", subregionId: 'central-asia' },
  { id: 'MN', country: "Mongolia", capital: "Ulaanbaatar", subregionId: 'east-asia', capitalAliases: ["Ulan Bator", "Ulan Baatar"] },
  { id: 'CN', country: "China", capital: "Beijing", subregionId: 'east-asia' },
  { id: 'KP', country: "North Korea", capital: "Pyongyang", subregionId: 'east-asia', countryAliases: ["DPRK", "Democratic People's Republic of Korea"] },
  { id: 'KR', country: "South Korea", capital: "Seoul", subregionId: 'east-asia', countryAliases: ["ROK", "Republic of Korea"] },
  { id: 'JP', country: "Japan", capital: "Tokyo", subregionId: 'east-asia' },
  { id: 'TW', country: "Taiwan", capital: "Taipei", subregionId: 'east-asia' },
  { id: 'AF', country: "Afghanistan", capital: "Kabul", subregionId: 'south-asia' },
  { id: 'PK', country: "Pakistan", capital: "Islamabad", subregionId: 'south-asia' },
  { id: 'IN', country: "India", capital: "New Delhi", subregionId: 'south-asia' },
  { id: 'NP', country: "Nepal", capital: "Kathmandu", subregionId: 'south-asia' },
  { id: 'BT', country: "Bhutan", capital: "Thimphu", subregionId: 'south-asia' },
  { id: 'BD', country: "Bangladesh", capital: "Dhaka", subregionId: 'south-asia' },
  { id: 'LK', country: "Sri Lanka", capital: "Sri Jayawardenepura Kotte", subregionId: 'south-asia', capitalAliases: ["Kotte", "Jayawardenepura Kotte", "Sri Jayawardenepura"] },
  { id: 'MV', country: "Maldives", capital: "Malé", subregionId: 'south-asia' },
  { id: 'MM', country: "Myanmar", capital: "Naypyidaw", subregionId: 'southeast-asia', countryAliases: ["Burma"], capitalAliases: ["Nay Pyi Taw", "Naypyitaw"] },
  { id: 'LA', country: "Laos", capital: "Vientiane", subregionId: 'southeast-asia', countryAliases: ["Lao PDR", "Lao People's Democratic Republic"] },
  { id: 'VN', country: "Vietnam", capital: "Hanoi", subregionId: 'southeast-asia' },
  { id: 'KH', country: "Cambodia", capital: "Phnom Penh", subregionId: 'southeast-asia' },
  { id: 'TH', country: "Thailand", capital: "Bangkok", subregionId: 'southeast-asia' },
  { id: 'MY', country: "Malaysia", capital: "Kuala Lumpur", subregionId: 'southeast-asia' },
  { id: 'SG', country: "Singapore", capital: "Singapore", subregionId: 'southeast-asia' },
  { id: 'BN', country: "Brunei", capital: "Bandar Seri Begawan", subregionId: 'southeast-asia', countryAliases: ["Brunei Darussalam"], capitalAliases: ["BSB"] },
  { id: 'PH', country: "Philippines", capital: "Manila", subregionId: 'southeast-asia' },
  { id: 'ID', country: "Indonesia", capital: "Jakarta", subregionId: 'southeast-asia' },
  { id: 'TL', country: "Timor-Leste", capital: "Dili", subregionId: 'southeast-asia', countryAliases: ["East Timor"] },
  { id: 'AU', country: "Australia", capital: "Canberra", subregionId: 'australia-new-zealand' },
  { id: 'NZ', country: "New Zealand", capital: "Wellington", subregionId: 'australia-new-zealand' },
  { id: 'PW', country: "Palau", capital: "Ngerulmud", subregionId: 'micronesia' },
  { id: 'FM', country: "Micronesia", capital: "Palikir", subregionId: 'micronesia', countryAliases: ["FSM", "Federated States of Micronesia"] },
  { id: 'NR', country: "Nauru", capital: "Yaren", subregionId: 'micronesia' },
  { id: 'MH', country: "Marshall Islands", capital: "Majuro", subregionId: 'micronesia' },
  { id: 'KI', country: "Kiribati", capital: "South Tarawa", subregionId: 'micronesia', capitalAliases: ["Tarawa"] },
  { id: 'PG', country: "Papua New Guinea", capital: "Port Moresby", subregionId: 'melanesia', countryAliases: ["PNG"] },
  { id: 'SB', country: "Solomon Islands", capital: "Honiara", subregionId: 'melanesia' },
  { id: 'VU', country: "Vanuatu", capital: "Port Vila", subregionId: 'melanesia' },
  { id: 'FJ', country: "Fiji", capital: "Suva", subregionId: 'melanesia' },
  { id: 'CK', country: "Cook Islands", capital: "Avarua", subregionId: 'polynesia', unM49Subregion: "Polynesia" },
  { id: 'NU', country: "Niue", capital: "Alofi", subregionId: 'polynesia', unM49Subregion: "Polynesia" },
  { id: 'TV', country: "Tuvalu", capital: "Funafuti", subregionId: 'polynesia' },
  { id: 'WS', country: "Samoa", capital: "Apia", subregionId: 'polynesia' },
  { id: 'TO', country: "Tonga", capital: "Nuku'alofa", subregionId: 'polynesia' },
  { id: 'MA', country: "Morocco", capital: "Rabat", subregionId: 'north-africa' },
  { id: 'DZ', country: "Algeria", capital: "Algiers", subregionId: 'north-africa' },
  { id: 'TN', country: "Tunisia", capital: "Tunis", subregionId: 'north-africa' },
  { id: 'LY', country: "Libya", capital: "Tripoli", subregionId: 'north-africa' },
  { id: 'EG', country: "Egypt", capital: "Cairo", subregionId: 'north-africa' },
  { id: 'SD', country: "Sudan", capital: "Khartoum", subregionId: 'north-africa' },
  { id: 'MR', country: "Mauritania", capital: "Nouakchott", subregionId: 'west-africa' },
  { id: 'ML', country: "Mali", capital: "Bamako", subregionId: 'west-africa' },
  { id: 'BF', country: "Burkina Faso", capital: "Ouagadougou", subregionId: 'west-africa' },
  { id: 'NE', country: "Niger", capital: "Niamey", subregionId: 'west-africa' },
  { id: 'NG', country: "Nigeria", capital: "Abuja", subregionId: 'west-africa' },
  { id: 'BJ', country: "Benin", capital: "Porto-Novo", subregionId: 'west-africa' },
  { id: 'TG', country: "Togo", capital: "Lomé", subregionId: 'west-africa' },
  { id: 'GH', country: "Ghana", capital: "Accra", subregionId: 'west-africa' },
  { id: 'CI', country: "Côte d'Ivoire", capital: "Yamoussoukro", subregionId: 'west-africa', countryAliases: ["Ivory Coast"] },
  { id: 'LR', country: "Liberia", capital: "Monrovia", subregionId: 'west-africa' },
  { id: 'SL', country: "Sierra Leone", capital: "Freetown", subregionId: 'west-africa' },
  { id: 'GN', country: "Guinea", capital: "Conakry", subregionId: 'west-africa' },
  { id: 'GW', country: "Guinea-Bissau", capital: "Bissau", subregionId: 'west-africa' },
  { id: 'SN', country: "Senegal", capital: "Dakar", subregionId: 'west-africa' },
  { id: 'GM', country: "Gambia", capital: "Banjul", subregionId: 'west-africa', countryAliases: ["The Gambia"] },
  { id: 'CV', country: "Cabo Verde", capital: "Praia", subregionId: 'west-africa', countryAliases: ["Cape Verde"] },
  { id: 'TD', country: "Chad", capital: "N'Djamena", subregionId: 'central-africa' },
  { id: 'CF', country: "Central African Republic", capital: "Bangui", subregionId: 'central-africa', countryAliases: ["CAR"] },
  { id: 'CD', country: "Democratic Republic of the Congo", capital: "Kinshasa", subregionId: 'central-africa', countryAliases: ["DRC", "DR Congo", "Congo-Kinshasa"] },
  { id: 'CG', country: "Republic of the Congo", capital: "Brazzaville", subregionId: 'central-africa', countryAliases: ["Congo Republic", "Congo-Brazzaville", "roc"] },
  { id: 'GA', country: "Gabon", capital: "Libreville", subregionId: 'central-africa' },
  { id: 'GQ', country: "Equatorial Guinea", capital: "Ciudad de la Paz", subregionId: 'central-africa' },
  { id: 'CM', country: "Cameroon", capital: "Yaoundé", subregionId: 'central-africa' },
  { id: 'ST', country: "São Tomé and Príncipe", capital: "São Tomé", subregionId: 'central-africa', countryAliases: ["Sao Tome"] },
  { id: 'ER', country: "Eritrea", capital: "Asmara", subregionId: 'east-africa' },
  { id: 'DJ', country: "Djibouti", capital: "Djibouti", subregionId: 'east-africa' },
  { id: 'SO', country: "Somalia", capital: "Mogadishu", subregionId: 'east-africa' },
  { id: 'KE', country: "Kenya", capital: "Nairobi", subregionId: 'east-africa' },
  { id: 'ET', country: "Ethiopia", capital: "Addis Ababa", subregionId: 'east-africa' },
  { id: 'SS', country: "South Sudan", capital: "Juba", subregionId: 'east-africa' },
  { id: 'UG', country: "Uganda", capital: "Kampala", subregionId: 'east-africa' },
  { id: 'RW', country: "Rwanda", capital: "Kigali", subregionId: 'east-africa' },
  { id: 'BI', country: "Burundi", capital: "Gitega", subregionId: 'east-africa' },
  { id: 'TZ', country: "Tanzania", capital: "Dodoma", subregionId: 'east-africa' },
  { id: 'AO', country: "Angola", capital: "Luanda", subregionId: 'southern-africa' },
  { id: 'ZM', country: "Zambia", capital: "Lusaka", subregionId: 'southern-africa' },
  { id: 'MW', country: "Malawi", capital: "Lilongwe", subregionId: 'southern-africa' },
  { id: 'MZ', country: "Mozambique", capital: "Maputo", subregionId: 'southern-africa' },
  { id: 'ZW', country: "Zimbabwe", capital: "Harare", subregionId: 'southern-africa' },
  { id: 'BW', country: "Botswana", capital: "Gaborone", subregionId: 'southern-africa' },
  { id: 'NA', country: "Namibia", capital: "Windhoek", subregionId: 'southern-africa' },
  { id: 'ZA', country: "South Africa", capital: "Pretoria", subregionId: 'southern-africa' },
  { id: 'LS', country: "Lesotho", capital: "Maseru", subregionId: 'southern-africa' },
  { id: 'SZ', country: "Eswatini", capital: "Mbabane", subregionId: 'southern-africa', countryAliases: ["Swaziland"] },
  { id: 'KM', country: "Comoros", capital: "Moroni", subregionId: 'indian-ocean' },
  { id: 'MG', country: "Madagascar", capital: "Antananarivo", subregionId: 'indian-ocean' },
  { id: 'SC', country: "Seychelles", capital: "Victoria", subregionId: 'indian-ocean' },
  { id: 'MU', country: "Mauritius", capital: "Port Louis", subregionId: 'indian-ocean' },
  { id: 'CA', country: "Canada", capital: "Ottawa", subregionId: 'northern-america' },
  { id: 'GL', country: "Greenland", capital: "Nuuk", subregionId: 'northern-america', unM49Subregion: "Northern America" },
  { id: 'US', country: "United States", capital: "Washington, D.C.", subregionId: 'northern-america', countryAliases: ["USA", "US", "America", "United States of America"], capitalAliases: ["Washington", "DC"] },
  { id: 'MX', country: "Mexico", capital: "Mexico City", subregionId: 'northern-america' },
  { id: 'BZ', country: "Belize", capital: "Belmopan", subregionId: 'central-america' },
  { id: 'GT', country: "Guatemala", capital: "Guatemala City", subregionId: 'central-america' },
  { id: 'SV', country: "El Salvador", capital: "San Salvador", subregionId: 'central-america' },
  { id: 'HN', country: "Honduras", capital: "Tegucigalpa", subregionId: 'central-america' },
  { id: 'NI', country: "Nicaragua", capital: "Managua", subregionId: 'central-america' },
  { id: 'CR', country: "Costa Rica", capital: "San José", subregionId: 'central-america' },
  { id: 'PA', country: "Panama", capital: "Panama City", subregionId: 'central-america' },
  { id: 'BS', country: "Bahamas", capital: "Nassau", subregionId: 'caribbean', countryAliases: ["The Bahamas"] },
  { id: 'CU', country: "Cuba", capital: "Havana", subregionId: 'caribbean' },
  { id: 'JM', country: "Jamaica", capital: "Kingston", subregionId: 'caribbean' },
  { id: 'HT', country: "Haiti", capital: "Port-au-Prince", subregionId: 'caribbean' },
  { id: 'DO', country: "Dominican Republic", capital: "Santo Domingo", subregionId: 'caribbean' },
  { id: 'KN', country: "Saint Kitts and Nevis", capital: "Basseterre", subregionId: 'caribbean', countryAliases: ["St Kitts and Nevis", "St Kitts"] },
  { id: 'AG', country: "Antigua and Barbuda", capital: "Saint John's", subregionId: 'caribbean', capitalAliases: ["St Johns", "St John's"] },
  { id: 'DM', country: "Dominica", capital: "Roseau", subregionId: 'caribbean' },
  { id: 'LC', country: "Saint Lucia", capital: "Castries", subregionId: 'caribbean' },
  { id: 'BB', country: "Barbados", capital: "Bridgetown", subregionId: 'caribbean' },
  { id: 'VC', country: "Saint Vincent and the Grenadines", capital: "Kingstown", subregionId: 'caribbean', countryAliases: ["St Vincent and the Grenadines", "St Vincent"] },
  { id: 'GD', country: "Grenada", capital: "Saint George's", subregionId: 'caribbean', capitalAliases: ["St Georges", "St George's"] },
  { id: 'TT', country: "Trinidad and Tobago", capital: "Port of Spain", subregionId: 'caribbean' },
  { id: 'CO', country: "Colombia", capital: "Bogotá", subregionId: 'northern-south-america' },
  { id: 'VE', country: "Venezuela", capital: "Caracas", subregionId: 'northern-south-america' },
  { id: 'GY', country: "Guyana", capital: "Georgetown", subregionId: 'northern-south-america' },
  { id: 'SR', country: "Suriname", capital: "Paramaribo", subregionId: 'northern-south-america' },
  { id: 'EC', country: "Ecuador", capital: "Quito", subregionId: 'andean-countries' },
  { id: 'PE', country: "Peru", capital: "Lima", subregionId: 'andean-countries' },
  { id: 'BO', country: "Bolivia", capital: "Sucre", subregionId: 'andean-countries' },
  { id: 'BR', country: "Brazil", capital: "Brasília", subregionId: 'eastern-south-america' },
  { id: 'CL', country: "Chile", capital: "Santiago", subregionId: 'southern-cone' },
  { id: 'AR', country: "Argentina", capital: "Buenos Aires", subregionId: 'southern-cone' },
  { id: 'PY', country: "Paraguay", capital: "Asunción", subregionId: 'southern-cone' },
  { id: 'UY', country: "Uruguay", capital: "Montevideo", subregionId: 'southern-cone' },
];

export const countries: Country[] = COUNTRY_RECORDS.map(entry => {
  const definition = getSubregionDefinition(entry.subregionId)
  return {
    ...entry,
    continent: definition.continent,
    subregion: definition.label,
  }
})

/** Return canonical Country membership without applying user-authored order. */
export function getCanonicalCountryIdsForSubregion(subregionId: SubregionId): CountryId[] {
  return countries
    .filter(country => country.subregionId === subregionId)
    .map(country => country.id)
}

export default countries;
