import type { CSSProperties } from 'react'
import type { Country, CountryId } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import { recallTargetIdFor, type CoreRecallSkill, type CurriculumRecallSkill } from './recallTargets'
import type { RecallProgress } from './recallProgress'
import type { SubregionLearningState } from './subregionLearningState'
import { isSubregionCountriesLearned, isSubregionCapitalsLearned, isSubregionFlagsLearned } from './subregionLearningState'
import type { ProgressMapLegendEntry } from './ProgressMapLegend'
import type { SvgMapCountryPattern } from '@/features/world-countries/maps/SvgMapController'

export const WORLD_COUNTRIES_LEARNING_READINESS_STATES = [
  'NOT_LEARNED',
  'COUNTRIES_LEARNED',
  'COUNTRIES_AND_CAPITALS_LEARNED',
] as const
const WORLD_COUNTRIES_VISIBLE_LEARNING_STATES = ['NOT_LEARNED', 'COUNTRIES_LEARNED'] as const

export type WorldCountriesLearningReadiness = typeof WORLD_COUNTRIES_LEARNING_READINESS_STATES[number]
export type WorldCountriesLearningStates = readonly SubregionLearningState[] | ReadonlyMap<SubregionId, SubregionLearningState>
export type WorldCountriesLearningPatternKind = 'diagonal'

export function getWorldCountriesLearningStateList(
  states: WorldCountriesLearningStates,
): readonly SubregionLearningState[] {
  return Array.isArray(states) ? states : [...states.values()]
}

export const WORLD_COUNTRIES_LEARNING_BASE = '#5A5E66'
/** Solid bar colour for the "Countries learned" state (stripe pattern on the map, solid in bars). */
export const WORLD_COUNTRIES_LEARNING_COUNTRIES_COLOR = '#726B63'
export const WORLD_COUNTRIES_LEARNING_PATTERN_BASE = WORLD_COUNTRIES_LEARNING_BASE
export const WORLD_COUNTRIES_LEARNING_PATTERN_LINE = '#3E3719'
export const WORLD_COUNTRIES_LEARNING_PATTERN_OPACITY = 0.46
export const WORLD_COUNTRIES_LEARNING_PATTERN_WIDTH = 1.8
export const WORLD_COUNTRIES_LEARNING_PATTERN_PITCH = 11

export function createWorldCountriesLearningPattern(kind: WorldCountriesLearningPatternKind): SvgMapCountryPattern {
  return {
    kind,
    baseColor: WORLD_COUNTRIES_LEARNING_PATTERN_BASE,
    lineColor: WORLD_COUNTRIES_LEARNING_PATTERN_LINE,
    lineOpacity: WORLD_COUNTRIES_LEARNING_PATTERN_OPACITY,
    lineWidth: WORLD_COUNTRIES_LEARNING_PATTERN_WIDTH,
    pitch: WORLD_COUNTRIES_LEARNING_PATTERN_PITCH,
  }
}

export function getWorldCountriesLearningPatternKind(
  readiness: WorldCountriesLearningReadiness,
): WorldCountriesLearningPatternKind | null {
  if (readiness === 'COUNTRIES_LEARNED') return 'diagonal'
  return null
}

/** Derive the CSS swatch from the same descriptor used by the SVG map. */
export function createWorldCountriesLearningPatternSwatchStyle(
  kind: WorldCountriesLearningPatternKind,
): CSSProperties {
  const pattern = createWorldCountriesLearningPattern(kind)
  const pitch = pattern.pitch ?? WORLD_COUNTRIES_LEARNING_PATTERN_PITCH
  const lineWidth = pattern.lineWidth ?? WORLD_COUNTRIES_LEARNING_PATTERN_WIDTH
  const lineStart = (pitch - lineWidth) / 2
  const lineEnd = lineStart + lineWidth
  const lineColor = pattern.lineOpacity === undefined
    ? pattern.lineColor
    : toCssColorWithOpacity(pattern.lineColor, pattern.lineOpacity)
  const gradient = (angle: number) => `repeating-linear-gradient(${angle}deg, transparent 0 ${lineStart}px, ${lineColor} ${lineStart}px ${lineEnd}px, transparent ${lineEnd}px ${pitch}px)`
  return {
    backgroundColor: pattern.baseColor,
    backgroundImage: gradient(135),
    backgroundSize: `${pitch}px ${pitch}px`,
  }
}

function toCssColorWithOpacity(color: string, opacity: number): string {
  const match = color.trim().match(/^#([\da-f]{6})$/i)
  if (!match) return `color-mix(in srgb, ${color} ${opacity * 100}%, transparent)`
  const value = match[1]
  const red = Number.parseInt(value.slice(0, 2), 16)
  const green = Number.parseInt(value.slice(2, 4), 16)
  const blue = Number.parseInt(value.slice(4, 6), 16)
  return `rgba(${red}, ${green}, ${blue}, ${opacity})`
}

const WORLD_COUNTRIES_LEARNING_READINESS_LABELS: Readonly<Record<WorldCountriesLearningReadiness, string>> = {
  NOT_LEARNED: 'Not learned',
  COUNTRIES_LEARNED: 'Countries learned',
  COUNTRIES_AND_CAPITALS_LEARNED: 'Countries + Capitals learned',
}

const WORLD_COUNTRIES_LEARNING_READINESS_DESCRIPTIONS: Readonly<Record<WorldCountriesLearningReadiness, string>> = {
  NOT_LEARNED: 'Countries learning is incomplete.',
  COUNTRIES_LEARNED: 'Countries learning is complete; Capital learning is incomplete.',
  COUNTRIES_AND_CAPITALS_LEARNED: 'Countries and Capital learning are complete.',
}

export const WORLD_COUNTRIES_LEARNING_READINESS_LEGEND_ENTRIES: readonly ProgressMapLegendEntry[] = [
  ...WORLD_COUNTRIES_VISIBLE_LEARNING_STATES.map(state => {
    const kind = getWorldCountriesLearningPatternKind(state)
    return {
      state,
      label: WORLD_COUNTRIES_LEARNING_READINESS_LABELS[state],
      color: WORLD_COUNTRIES_LEARNING_BASE,
      ...(kind ? { swatchStyle: createWorldCountriesLearningPatternSwatchStyle(kind) } : {}),
    }
  }),
]

/**
 * Whether one core skill's own Learning layer is established.
 *
 * Country locations come with the first layer; Capitals need the second. A
 * skill below its layer has no recall health to report yet.
 */
export function isWorldCountriesSkillLearned(
  skill: CoreRecallSkill,
  readiness: WorldCountriesLearningReadiness,
): boolean {
  return skill === 'location-to-country'
    ? readiness !== 'NOT_LEARNED'
    : readiness === 'COUNTRIES_AND_CAPITALS_LEARNED'
}

export function getWorldCountriesLearningReadinessLabel(readiness: WorldCountriesLearningReadiness): string {
  return WORLD_COUNTRIES_LEARNING_READINESS_LABELS[readiness]
}

export function getWorldCountriesLearningReadinessDescription(readiness: WorldCountriesLearningReadiness): string {
  return WORLD_COUNTRIES_LEARNING_READINESS_DESCRIPTIONS[readiness]
}

/** Derive Learning Readiness from the existing durable learning milestones. */
export function deriveWorldCountriesLearningReadiness(
  state: SubregionLearningState | null | undefined,
): WorldCountriesLearningReadiness {
  return deriveWorldCountriesLearningReadinessFromTracks(
    isSubregionCountriesLearned(state),
    isSubregionCapitalsLearned(state),
  )
}

export function deriveWorldCountriesLearningReadinessFromTracks(
  countriesLearned: boolean,
  capitalsLearned: boolean,
): WorldCountriesLearningReadiness {
  if (!countriesLearned) return 'NOT_LEARNED'
  return capitalsLearned ? 'COUNTRIES_AND_CAPITALS_LEARNED' : 'COUNTRIES_LEARNED'
}

export function getLearningReadinessBySubregion(
  states: WorldCountriesLearningStates,
): ReadonlyMap<SubregionId, WorldCountriesLearningReadiness> {
  return new Map(getWorldCountriesLearningStateList(states).map(state => [state.subregionId, deriveWorldCountriesLearningReadiness(state)]))
}

/**
 * A display/planning-only fallback for an already-known Country layer.
 *
 * This deliberately requires every location -> Country target to have
 * previously met the existing atomic mastery evidence rule. It does not
 * write or imply the durable countriesLearnedAt milestone.
 */
export function isWorldCountriesCountryRecallMastered(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  subregionId: SubregionId,
  recallProgress: RecallProgress,
): boolean {
  return isWorldCountriesRecallSkillMastered(entries, subregionId, recallProgress, 'location-to-country')
}

/** A display/planning-only fallback for an already-known Capital layer. */
export function isWorldCountriesCapitalRecallMastered(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  subregionId: SubregionId,
  recallProgress: RecallProgress,
): boolean {
  return isWorldCountriesRecallSkillMastered(entries, subregionId, recallProgress, 'country-to-capital')
}

function isWorldCountriesRecallSkillMastered(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  subregionId: SubregionId,
  recallProgress: RecallProgress,
  skill: CurriculumRecallSkill,
): boolean {
  const subregionEntries = entries.filter(entry => entry.subregionId === subregionId)
  return subregionEntries.length > 0 && subregionEntries.every(entry => (
    recallProgress.get(recallTargetIdFor(entry.id, skill))?.hasEverMastered === true
  ))
}

/**
 * Derive the non-persisted Country curriculum readiness used by guided Today
 * presentation. The durable milestone remains independently observable.
 */
export function isWorldCountriesCountryLayerEstablished(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  subregionId: SubregionId,
  state: SubregionLearningState | null | undefined,
  recallProgress: RecallProgress,
): boolean {
  return isSubregionCountriesLearned(state)
    || isWorldCountriesCountryRecallMastered(entries, subregionId, recallProgress)
}

/**
 * Derive the non-persisted Capital curriculum readiness used by guided Today
 * presentation. The durable milestone remains independently observable.
 */
export function isWorldCountriesCapitalLayerEstablished(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  subregionId: SubregionId,
  state: SubregionLearningState | null | undefined,
  recallProgress: RecallProgress,
): boolean {
  return isSubregionCapitalsLearned(state)
    || isWorldCountriesCapitalRecallMastered(entries, subregionId, recallProgress)
}

/** Independent Flag establishment for the applicable Subregion membership. */
export function isWorldCountriesFlagLayerEstablished(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  subregionId: SubregionId,
  state: SubregionLearningState | null | undefined,
  recallProgress: RecallProgress,
): boolean {
  return isSubregionFlagsLearned(state)
    || isWorldCountriesRecallSkillMastered(entries, subregionId, recallProgress, 'flag-to-country')
}

export interface WorldCountriesEstablishedCountryIds {
  readonly countries: ReadonlySet<CountryId>
  readonly capitals: ReadonlySet<CountryId>
  readonly flags: ReadonlySet<CountryId>
}

/** Project independent layer establishment over applicable Subregion membership. */
export function getWorldCountriesEstablishedCountryIds(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  states: WorldCountriesLearningStates,
  recallProgress: RecallProgress,
): WorldCountriesEstablishedCountryIds {
  const countries = new Set<CountryId>()
  const capitals = new Set<CountryId>()
  const flags = new Set<CountryId>()
  for (const subregionId of new Set(entries.map(entry => entry.subregionId))) {
    const members = entries.filter(entry => entry.subregionId === subregionId)
    const state = getLearningState(states, subregionId)
    const countriesEstablished = isWorldCountriesCountryLayerEstablished(members, subregionId, state, recallProgress)
    const capitalsEstablished = isWorldCountriesCapitalLayerEstablished(members, subregionId, state, recallProgress)
    const flagsEstablished = isWorldCountriesFlagLayerEstablished(members, subregionId, state, recallProgress)
    for (const { id } of members) {
      if (countriesEstablished) countries.add(id)
      if (capitalsEstablished) capitals.add(id)
      if (flagsEstablished) flags.add(id)
    }
  }
  return { countries, capitals, flags }
}

/** Derive primary combined readiness from the scope's independent layer projection. */
export function deriveWorldCountriesReadinessByCountryFromEstablishment(
  entries: readonly Pick<Country, 'id'>[],
  establishedCountryIds: WorldCountriesEstablishedCountryIds,
): ReadonlyMap<CountryId, WorldCountriesLearningReadiness> {
  return new Map(entries.map(({ id }) => [
    id,
    deriveWorldCountriesLearningReadinessFromTracks(establishedCountryIds.countries.has(id), establishedCountryIds.capitals.has(id)),
  ]))
}

/**
 * Derive the stable Learning signal for map presentation. Established-layer
 * fallback is intentionally the same historical evidence used by Today and
 * Drill planning; it never writes a synthetic durable milestone.
 */
export function deriveWorldCountriesEstablishedLearningReadiness(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  subregionId: SubregionId,
  state: SubregionLearningState | null | undefined,
  recallProgress: RecallProgress,
): WorldCountriesLearningReadiness {
  return deriveWorldCountriesLearningReadinessFromTracks(
    isWorldCountriesCountryLayerEstablished(entries, subregionId, state, recallProgress),
    isWorldCountriesCapitalLayerEstablished(entries, subregionId, state, recallProgress),
  )
}

function getLearningState(
  states: WorldCountriesLearningStates,
  subregionId: SubregionId,
): SubregionLearningState | undefined {
  if (Array.isArray(states)) return states.find(state => state.subregionId === subregionId)
  return (states as ReadonlyMap<SubregionId, SubregionLearningState>).get(subregionId)
}

export function createWorldCountriesEstablishedLearningReadinessByCountry(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  states: WorldCountriesLearningStates,
  recallProgress: RecallProgress,
): Map<CountryId, WorldCountriesLearningReadiness> {
  return new Map([...new Set(entries.map(entry => entry.subregionId))].flatMap(subregionId => {
    const readiness = deriveWorldCountriesEstablishedLearningReadiness(
      entries,
      subregionId,
      getLearningState(states, subregionId),
      recallProgress,
    )
    return entries
      .filter(entry => entry.subregionId === subregionId)
      .map(entry => [entry.id, readiness] as const)
  }))
}

export function getLearningReadinessForCountry(
  country: Pick<Country, 'subregionId'>,
  readinessBySubregion: ReadonlyMap<SubregionId, WorldCountriesLearningReadiness>,
): WorldCountriesLearningReadiness {
  return readinessBySubregion.get(country.subregionId) ?? 'NOT_LEARNED'
}

export function createWorldCountriesLearningReadinessByCountry(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  states: readonly SubregionLearningState[],
): Map<CountryId, WorldCountriesLearningReadiness> {
  const readinessBySubregion = getLearningReadinessBySubregion(states)
  return new Map(entries.map(country => [country.id, getLearningReadinessForCountry(country, readinessBySubregion)]))
}

/**
 * Whether every Country in a scope has finished both Learning layers.
 *
 * Surfaces use this to drop the Learning half of the status legend once it can
 * no longer say anything. It is shared so that two screens reading the same
 * evidence cannot disagree about whether Learning is done.
 */
export function isWorldCountriesLearningComplete(
  readinessByCountry: ReadonlyMap<CountryId, WorldCountriesLearningReadiness>,
  countryCount: number,
): boolean {
  return countryCount > 0
    && readinessByCountry.size === countryCount
    && [...readinessByCountry.values()].every(readiness => readiness === 'COUNTRIES_AND_CAPITALS_LEARNED')
}

export function createWorldCountriesLearningPatternsByCountry(
  entries: readonly Pick<Country, 'id' | 'subregionId'>[],
  readinessByCountry: ReadonlyMap<CountryId, WorldCountriesLearningReadiness>,
): Map<CountryId, SvgMapCountryPattern> {
  return new Map(entries.flatMap(country => {
    const kind = getWorldCountriesLearningPatternKind(readinessByCountry.get(country.id) ?? 'NOT_LEARNED')
    return kind ? [[country.id, createWorldCountriesLearningPattern(kind)] as const] : []
  }))
}
