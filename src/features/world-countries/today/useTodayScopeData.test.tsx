import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { countries } from '@/features/world-countries/data/countries'
import { setWorldContinentOrder } from '@/features/world-countries/geography/worldMetadataStore'
import type { RecallHistory, RecallHistoryConfig } from '@/features/world-countries/learning/recallHistory'
import { markSubregionCountriesLearned } from '@/features/world-countries/learning/subregionLearningStore'
import { buildWorldCountriesTodayPlan } from './todayPlan'
import { useTodayScopeData } from './useTodayScopeData'

const loadHistory = vi.hoisted(() => vi.fn<(config: RecallHistoryConfig) => Promise<RecallHistory>>())
vi.mock('@/features/world-countries/learning/recallHistory', async importOriginal => ({
  ...await importOriginal<typeof import('@/features/world-countries/learning/recallHistory')>(),
  loadRecallHistory: loadHistory,
}))
vi.mock('./todayPlan', async importOriginal => {
  const actual = await importOriginal<typeof import('./todayPlan')>()
  return { ...actual, buildWorldCountriesTodayPlan: vi.fn(actual.buildWorldCountriesTodayPlan) }
})

const norway = countries.find(country => country.id === 'NO')!
const japan = countries.find(country => country.id === 'JP')!
const population = [norway, japan]
type Scope = Parameters<typeof useTodayScopeData>[0]

function deferredHistory() {
  let resolve!: (history: RecallHistory) => void
  const promise = new Promise<RecallHistory>(finish => { resolve = finish })
  return { promise, resolve }
}

describe('Today scope data lifecycle', () => {
  let root: Root
  let current: ReturnType<typeof useTodayScopeData>
  let renders: (typeof current)[]

  function ScopeHarness(props: Scope) {
    current = useTodayScopeData(props)
    renders.push(current)
    return null
  }

  async function renderScope(overrides: Partial<Scope> = {}) {
    await act(async () => {
      root.render(<ScopeHarness activeCountries={population} continent={null} preferredJourneyContinent={null} {...overrides} />)
    })
  }

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    renders = []
    root = createRoot(document.createElement('div'))
    loadHistory.mockReset().mockResolvedValue(new Map())
    vi.mocked(buildWorldCountriesTodayPlan).mockClear()
  })

  afterEach(() => {
    act(() => root.unmount())
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('keeps a newer same-scope reload when an earlier load finishes later', async () => {
    const older = deferredHistory()
    loadHistory.mockReturnValueOnce(older.promise)
    await renderScope()
    expect(current.evidenceStatus).toBe('loading')

    await act(async () => current.loadEvidence())
    expect(current.evidenceStatus).toBe('ready')
    const refreshedPlan = current.plan
    expect(refreshedPlan).not.toBeNull()

    await act(async () => older.resolve(new Map()))
    expect(current.plan).toBe(refreshedPlan)
    expect(loadHistory).toHaveBeenCalledTimes(2)
  })

  it('makes an empty population ready without reading storage and supersedes an in-flight load', async () => {
    const older = deferredHistory()
    loadHistory.mockReturnValueOnce(older.promise)
    await renderScope()

    await renderScope({ activeCountries: [] })
    const emptyProgress = current.recallProgress
    expect(current.evidenceStatus).toBe('ready')
    expect(emptyProgress?.size).toBe(0)
    expect(current.scopeSummaries).toEqual([])

    await act(async () => older.resolve(new Map()))
    expect(current.evidenceStatus).toBe('ready')
    expect(current.recallProgress).toBe(emptyProgress)
    expect(loadHistory).toHaveBeenCalledTimes(1)
  })

  it('keeps the current scope failure when a previous scope succeeds afterward', async () => {
    const older = deferredHistory()
    loadHistory.mockReturnValueOnce(older.promise).mockRejectedValueOnce(new Error('Current scope unavailable'))
    await renderScope({ continent: 'Europe' })

    await renderScope({ continent: 'Asia' })
    expect(current.scopedCountries).toEqual([japan])
    expect(current.evidenceStatus).toBe('error')

    await act(async () => older.resolve(new Map()))
    expect(current.evidenceStatus).toBe('error')
    expect(current.plan).toBeNull()
    expect(current.progress).toBeNull()
    expect(current.scopeSummaries).toEqual([])
    expect(loadHistory).toHaveBeenCalledTimes(2)
  })

  it.each(['ready', 'error'])('hides previous %s evidence on the first render of the next scope', async previousStatus => {
    if (previousStatus === 'error') loadHistory.mockRejectedValueOnce(new Error('Old scope unavailable'))
    await renderScope({ continent: 'Europe' })
    expect(current.evidenceStatus).toBe(previousStatus)

    const nextRender = renders.length
    await renderScope({ continent: 'Asia' })
    expect(renders[nextRender]).toMatchObject({
      scopedCountries: [japan],
      evidenceStatus: 'loading',
      plan: null,
      recallProgress: null,
      progress: null,
      scopeSummaries: [],
    })
    expect(current.evidenceStatus).toBe('ready')
  })

  it('reorders geography, updates Learning and applies Journey preference using one RecallSnapshot', async () => {
    const planner = vi.mocked(buildWorldCountriesTodayPlan)
    await renderScope()
    const initialSnapshot = planner.mock.lastCall![0].recallSnapshot
    const initialEstablishment = planner.mock.lastCall![0].establishedCountryIds
    const initialReadiness = planner.mock.lastCall![0].establishedReadinessByCountry
    expect(initialEstablishment).toBe(current.establishedCountryIds)
    expect(initialReadiness).toBe(current.learningReadinessByCountry)
    const initialLearningStates = current.learningStates
    expect(current.plan?.curriculumRecommendation?.continent).toBe('Europe')

    act(() => setWorldContinentOrder(['asia', 'europe']))
    const reorderedGeography = current.geographicOrder
    expect(reorderedGeography.countries).toEqual([japan, norway])
    expect(current.scopeSummaries.map(summary => summary.id)).toEqual(['Asia', 'Europe'])
    expect(current.plan?.curriculumRecommendation?.continent).toBe('Asia')
    expect(current.learningStates).toBe(initialLearningStates)
    expect(planner.mock.lastCall![0].establishedCountryIds).toBe(initialEstablishment)
    expect(planner.mock.lastCall![0].recallSnapshot).toBe(initialSnapshot)
    expect(current.learningReadinessByCountry).toBe(initialReadiness)
    expect(planner.mock.lastCall![0].establishedReadinessByCountry).toBe(initialReadiness)

    act(() => { markSubregionCountriesLearned(japan.subregionId, 1, population) })
    const updatedReadiness = current.learningReadinessByCountry
    expect(updatedReadiness).not.toBe(initialReadiness)
    expect(planner.mock.lastCall![0].establishedCountryIds).toBe(current.establishedCountryIds)
    expect(current.establishedCountryIds.countries.has(japan.id)).toBe(true)
    expect(updatedReadiness.get(japan.id)).toBe('COUNTRIES_LEARNED')
    expect(updatedReadiness.get(norway.id)).toBe('NOT_LEARNED')
    expect(planner.mock.lastCall![0].establishedReadinessByCountry).toBe(updatedReadiness)
    expect(current.plan?.curriculumRecommendation?.track).toBe('capitals')
    expect(current.geographicOrder).toBe(reorderedGeography)
    expect(planner.mock.lastCall![0].recallSnapshot).toBe(initialSnapshot)
    expect(current.learningReadinessByCountry).toBe(updatedReadiness)

    await renderScope({ preferredJourneyContinent: 'europe' })
    expect(current.plan?.curriculumRecommendation?.continent).toBe('Europe')
    expect(planner.mock.lastCall![0].recallSnapshot).toBe(initialSnapshot)
    expect(current.learningReadinessByCountry).toBe(updatedReadiness)
    expect(planner.mock.lastCall![0].establishedReadinessByCountry).toBe(updatedReadiness)
    expect(loadHistory).toHaveBeenCalledTimes(1)
  })

  it('reads visible Continent evidence and retains World Learning state without passing Journey preference', async () => {
    markSubregionCountriesLearned(japan.subregionId, 1, population)
    const planner = vi.mocked(buildWorldCountriesTodayPlan)
    await renderScope({ continent: 'Europe', preferredJourneyContinent: 'asia' })

    expect(loadHistory).toHaveBeenCalledWith(expect.objectContaining({ countryIds: ['NO'] }))
    expect(current.learningStates).toEqual([{ subregionId: japan.subregionId, countriesLearnedAt: 1 }])
    expect(planner.mock.lastCall![0]).not.toHaveProperty('preferredJourneyContinent')
    const continentPlan = current.plan

    await renderScope({ continent: 'Europe', preferredJourneyContinent: 'europe' })
    expect(current.plan).toBe(continentPlan)
    expect(loadHistory).toHaveBeenCalledTimes(1)
  })
})
