import type { Country, CountryId } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'

export const FREE_RECALL_MODES = ['countries', 'countries-capitals'] as const
export type FreeRecallMode = typeof FREE_RECALL_MODES[number]
export type FreeRecallPhase = 'countries' | 'capital' | 'complete'
export type FreeRecallCapitalOutcome = 'recalled' | 'skipped'

export interface FreeRecallSessionCountry {
  id: CountryId
  country: string
  capital: string
}

export interface FreeRecallSessionState {
  mode: FreeRecallMode
  countries: readonly FreeRecallSessionCountry[]
  recalledCountryIds: readonly CountryId[]
  capitalOutcomes: Readonly<Record<CountryId, FreeRecallCapitalOutcome>>
  pendingCapitalCountryId: CountryId | null
  phase: FreeRecallPhase
}

export interface FreeRecallRun {
  subregionIds: readonly SubregionId[]
  scopeLabel: string
  mode: FreeRecallMode
  fuzzyMatching: boolean
  population: readonly Country[]
  scopeCountries: readonly Country[]
  session: FreeRecallSessionState
}

export type FreeRecallCountrySubmissionOutcome = 'accepted' | 'duplicate' | 'outside-scope' | 'ignored'
export interface FreeRecallCountrySubmission {
  outcome: FreeRecallCountrySubmissionOutcome
  state: FreeRecallSessionState
}

export type FreeRecallCapitalSubmissionOutcome = 'recalled' | 'skipped' | 'ignored'
export interface FreeRecallCapitalSubmission {
  outcome: FreeRecallCapitalSubmissionOutcome
  state: FreeRecallSessionState
}

export function createFreeRecallSession(
  mode: FreeRecallMode,
  countries: readonly FreeRecallSessionCountry[],
): FreeRecallSessionState {
  const snapshot = countries.map(country => ({ ...country }))
  return {
    mode,
    countries: snapshot,
    recalledCountryIds: [],
    capitalOutcomes: {},
    pendingCapitalCountryId: null,
    phase: snapshot.length > 0 ? 'countries' : 'complete',
  }
}

export function beginFreeRecallCapital(state: FreeRecallSessionState): FreeRecallSessionState {
  const countryId = state.pendingCapitalCountryId
  if (state.phase !== 'countries' || state.mode !== 'countries-capitals' || !countryId || state.capitalOutcomes[countryId]) return state
  return { ...state, phase: 'capital' }
}

export function submitFreeRecallCountry(
  state: FreeRecallSessionState,
  countryId: CountryId,
): FreeRecallCountrySubmission {
  if (state.phase !== 'countries' || state.pendingCapitalCountryId) return { outcome: 'ignored', state }
  const country = state.countries.find(candidate => candidate.id === countryId)
  if (!country) return { outcome: 'outside-scope', state }
  if (state.recalledCountryIds.includes(countryId)) return { outcome: 'duplicate', state }

  const recalledCountryIds = [...state.recalledCountryIds, countryId]
  const allCountriesRecalled = recalledCountryIds.length === state.countries.length
  if (state.mode === 'countries') {
    return {
      outcome: 'accepted',
      state: { ...state, recalledCountryIds, phase: allCountriesRecalled ? 'complete' : 'countries' },
    }
  }

  return {
    outcome: 'accepted',
    state: {
      ...state,
      recalledCountryIds,
      pendingCapitalCountryId: countryId,
      phase: 'countries',
    },
  }
}

export function submitFreeRecallCapital(
  state: FreeRecallSessionState,
  outcome: Exclude<FreeRecallCapitalSubmissionOutcome, 'ignored'>,
): FreeRecallCapitalSubmission {
  const countryId = state.pendingCapitalCountryId
  if (state.phase !== 'capital' || state.mode !== 'countries-capitals' || !countryId || state.capitalOutcomes[countryId]) return { outcome: 'ignored', state }

  const capitalOutcomes = { ...state.capitalOutcomes, [countryId]: outcome }
  const allCountriesRecalled = state.recalledCountryIds.length === state.countries.length
  return {
    outcome,
    state: {
      ...state,
      capitalOutcomes,
      pendingCapitalCountryId: null,
      phase: allCountriesRecalled ? 'complete' : 'countries',
    },
  }
}

export function finishFreeRecall(state: FreeRecallSessionState): FreeRecallSessionState {
  if (state.phase === 'complete') return state
  return { ...state, pendingCapitalCountryId: null, phase: 'complete' }
}

export function getFreeRecallCountryIds(state: FreeRecallSessionState): readonly CountryId[] {
  return state.countries.map(country => country.id)
}

export function getFreeRecallRecalledCountryIds(state: FreeRecallSessionState): readonly CountryId[] {
  return [...state.recalledCountryIds]
}

export function getFreeRecallMissingCountryIds(state: FreeRecallSessionState): readonly CountryId[] {
  const recalled = new Set(state.recalledCountryIds)
  return state.countries.filter(country => !recalled.has(country.id)).map(country => country.id)
}

export function getFreeRecallRecalledCapitalIds(state: FreeRecallSessionState): readonly CountryId[] {
  return state.countries
    .filter(country => state.capitalOutcomes[country.id] === 'recalled')
    .map(country => country.id)
}

export function getFreeRecallMissingCapitalIds(state: FreeRecallSessionState): readonly CountryId[] {
  return state.countries
    .filter(country => state.capitalOutcomes[country.id] !== 'recalled')
    .map(country => country.id)
}
