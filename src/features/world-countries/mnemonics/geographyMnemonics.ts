import {
  decodeMnemonicEntry,
  encodeMnemonicEntries,
  parseMnemonicEntries,
} from '@/core/mnemonics/backup'
import type { MnemonicExportEntry } from '@/core/mnemonics/backup'
import { getMnemonics } from '@/core/mnemonics/mnemonicStore'
import type { Mnemonic, MnemonicRecord } from '@/core/mnemonics/types'
import { countries, type Country, type CountryId } from '@/features/world-countries/data/countries'
import {
  type SubregionId,
} from '@/features/world-countries/data/subregions'
import {
  getCountriesForSubregionInEffectiveOrder,
} from '@/features/world-countries/geography/queries'
import {
  getAllSubregionMetadata,
  getSubregionMetadata,
  importSubregionMetadata,
} from '@/features/world-countries/geography/subregionMetadataStore'
import {
  normalizeSubregionMetadata,
  type SubregionMetadata,
} from '@/features/world-countries/geography/subregionMetadata'
import {
  getAllContinentMetadata,
  importContinentMetadata,
} from '@/features/world-countries/geography/continentMetadataStore'
import {
  normalizeContinentMetadata,
  type ContinentMetadata,
} from '@/features/world-countries/geography/continentMetadata'
import {
  getWorldMetadata,
  importWorldMetadata,
} from '@/features/world-countries/geography/worldMetadataStore'
import {
  normalizeWorldMetadata,
  type WorldMetadata,
} from '@/features/world-countries/geography/worldMetadata'
import {
  isGeographyMnemonicTargetId,
  isSubregionMnemonicTargetId,
} from './geographyMnemonicIds'
import { putWorldCountriesMnemonic } from './mnemonicRefresh'

export interface SubregionMnemonic extends Mnemonic {
  countryIds: CountryId[]
}

export interface GeographyExportV3 {
  version: 3
  feature: 'world-countries'
  mnemonics: MnemonicExportEntry[]
  subregions: SubregionMetadata[]
  continents: ContinentMetadata[]
  world: WorldMetadata | null
}

export function getSubregionCountries(
  subregionId: SubregionId,
  entries: readonly Country[] = countries,
): Country[] {
  return getCountriesForSubregionInEffectiveOrder(
    subregionId,
    entries,
    getSubregionMetadata(subregionId),
  )
}

export function getSubregionCountryIds(
  subregionId: SubregionId,
  entries: readonly Country[] = countries,
): CountryId[] {
  return getSubregionCountries(subregionId, entries).map(country => country.id)
}

export function isSubregionMnemonicStale(
  mnemonic: Pick<SubregionMnemonic, 'countryIds'> | null,
  currentCountryIds: readonly CountryId[],
): boolean {
  if (!mnemonic) return false
  return mnemonic.countryIds.length !== currentCountryIds.length
    || mnemonic.countryIds.some((id, index) => id !== currentCountryIds[index])
}

export async function getGeographyMnemonics(): Promise<Mnemonic[]> {
  return (await getMnemonics()).filter(record => isGeographyMnemonicTargetId(record.targetId))
}

/** Export the complete user-authored Geography state in the feature envelope. */
export async function exportGeographyMnemonics(): Promise<Blob> {
  const [mnemonics, subregions, continents, world] = await Promise.all([
    getGeographyMnemonics(),
    Promise.resolve(getAllSubregionMetadata()),
    Promise.resolve(getAllContinentMetadata()),
    Promise.resolve(getWorldMetadata()),
  ])
  const payload: GeographyExportV3 = {
    version: 3,
    feature: 'world-countries',
    mnemonics: await encodeMnemonicEntries(mnemonics),
    subregions,
    continents,
    world,
  }
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
}

export function validateSubregionMnemonicEntry(row: Record<string, unknown>, targetId: string): void {
  if (!isSubregionMnemonicTargetId(targetId)) return
  if (!Array.isArray(row.countryIds) || !row.countryIds.every(id => typeof id === 'string' && id.trim())) {
    throw new Error('Subregion mnemonic is missing country IDs')
  }
}

function parseFeatureMnemonicRows(rows: unknown): MnemonicRecord[] {
  const normalizedRows = parseMnemonicEntries(rows)
  const decoded: MnemonicRecord[] = []
  for (const row of normalizedRows) {
    if (!isGeographyMnemonicTargetId(row.targetId)) {
      throw new Error('Invalid Geography mnemonic target')
    }
    validateSubregionMnemonicEntry(row, row.targetId)
    if (!row.text.trim() && !row.imageDataUrl) continue
    const entry = isSubregionMnemonicTargetId(row.targetId) && Array.isArray(row.countryIds)
      ? { ...row, countryIds: [...new Set(row.countryIds as string[])] }
      : row
    decoded.push(decodeMnemonicEntry(entry) as MnemonicRecord)
  }
  return decoded
}

function parseGeographyExport(json: string): {
  mnemonics: MnemonicRecord[]
  subregions: SubregionMetadata[]
  continents: ContinentMetadata[]
  world: WorldMetadata | null
} {
  const parsed: unknown = JSON.parse(json.replace(/^\uFEFF/, ''))
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid Geography export')
  const envelope = parsed as Record<string, unknown>
  if (envelope.version === 1) {
    return { mnemonics: parseFeatureMnemonicRows(envelope.mnemonics), subregions: [], continents: [], world: null }
  }
  if ((envelope.version !== 2 && envelope.version !== 3) || envelope.feature !== 'world-countries') {
    throw new Error('Expected a version 1, 2, or 3 Geography export')
  }
  if (!Array.isArray(envelope.mnemonics) || !Array.isArray(envelope.subregions)) {
    throw new Error('Invalid Geography export sections')
  }
  const subregions = envelope.subregions.map(normalizeSubregionMetadata)
  const continents = Array.isArray(envelope.continents)
    ? envelope.continents.map(normalizeContinentMetadata)
    : []
  const world = envelope.world === undefined || envelope.world === null
    ? null
    : normalizeWorldMetadata(envelope.world)
  return {
    mnemonics: parseFeatureMnemonicRows(envelope.mnemonics),
    subregions,
    continents,
    world,
  }
}

/** Import v1 mnemonic-only files and v2/v3 Geography envelopes without creating inferred order metadata. */
export async function importGeographyMnemonics(json: string): Promise<number> {
  const parsed = parseGeographyExport(json)
  // Parse and decode the entire payload before writing anything. This keeps a
  // malformed metadata row from partially importing mnemonic content.
  for (const mnemonic of parsed.mnemonics) await putWorldCountriesMnemonic(mnemonic)
  if (parsed.subregions.length) importSubregionMetadata(parsed.subregions)
  if (parsed.continents.length) importContinentMetadata(parsed.continents)
  if (parsed.world) importWorldMetadata(parsed.world)
  return parsed.mnemonics.length
}
