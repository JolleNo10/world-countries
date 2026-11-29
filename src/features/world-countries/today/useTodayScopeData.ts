import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import type { ContinentId, SubregionId } from '@/features/world-countries/data/subregions'
import { getWorldCountriesInEffectiveOrder } from '@/features/world-countries/geography/effectiveOrder'
import { getContinentsInEffectiveOrder, getSubregionsForContinentInEffectiveOrder } from '@/features/world-countries/geography/queries'
import { getContinentMetadata } from '@/features/world-countries/geography/continentMetadataStore'
import { getWorldMetadata } from '@/features/world-countries/geography/worldMetadataStore'
import { getAllSubregionLearningStates, useWorldCountriesSubregionLearningRevision } from '@/features/world-countries/learning/subregionLearningStore'
import { useWorldCountriesGeographyRevision } from '@/features/world-countries/geography/geographyRefresh'
import { deriveCountryProgress, deriveRecallSnapshot, type RecallProgressConfig } from '@/features/world-countries/learning/recallProgress'
import { deriveWorldCountriesLearningReadinessFromTracks, getWorldCountriesEstablishedCountryIds, isWorldCountriesLearningComplete } from '@/features/world-countries/learning/learningReadiness'
import { loadRecallHistory, type RecallHistory } from '@/features/world-countries/learning/recallHistory'
import { CURRICULUM_RECALL_SKILLS } from '@/features/world-countries/learning/recallTargets'
import { deriveWorldCountriesScopeProgress } from '@/features/world-countries/learning/scopeProgress'
import { deriveWorldCountriesScopeStatus } from '@/features/world-countries/learning/scopeStatus'
import { createWorldCountriesStatusMapPresentation } from '@/features/world-countries/learning/countryStatusMap'
import { buildWorldCountriesTodayPlan, type WorldCountriesTodayPlan } from './todayPlan'

type EvidenceState =
  | { status: 'loading'; config: RecallProgressConfig }
  | { status: 'ready'; config: RecallProgressConfig; history: RecallHistory }
  | { status: 'error'; config: RecallProgressConfig }

interface ScopeSummaryData {
  label: string
  progress: ReturnType<typeof deriveWorldCountriesScopeProgress>
  scopeStatus: ReturnType<typeof deriveWorldCountriesScopeStatus>
}

type ScopeSummary = ScopeSummaryData & (
  | { kind: 'continent'; id: Continent; subregionIds: ReadonlySet<SubregionId> }
  | { kind: 'subregion'; id: SubregionId }
)

export function useTodayScopeData({
  activeCountries,
  continent,
  preferredJourneyContinent,
}: {
  activeCountries: readonly Country[]
  continent: Continent | null
  preferredJourneyContinent: ContinentId | null
}) {
  const scopedCountries = useMemo(
    () => continent ? activeCountries.filter(country => country.continent === continent) : activeCountries,
    [activeCountries, continent],
  )
  const recallConfig = useMemo<RecallProgressConfig>(() => ({
    countryIds: scopedCountries.map(country => country.id),
    skills: CURRICULUM_RECALL_SKILLS,
  }), [scopedCountries])
  const [loadedEvidence, setEvidence] = useState<EvidenceState>({ status: 'loading', config: recallConfig })
  const evidence = loadedEvidence.config === recallConfig ? loadedEvidence : null
  const evidenceStatus = evidence?.status ?? 'loading'
  const readyEvidence = evidence?.status === 'ready' ? evidence : null
  const geographyRevision = useWorldCountriesGeographyRevision()
  const learningRevision = useWorldCountriesSubregionLearningRevision()

  const loadEvidence = useCallback(async () => {
    if (scopedCountries.length === 0) {
      setEvidence({ status: 'ready', config: recallConfig, history: new Map() })
      return
    }
    // An older load can finish after a newer scope or refresh starts.
    const loading = { status: 'loading', config: recallConfig } as const
    setEvidence(loading)
    const evidenceStartedAt = import.meta.env.DEV ? performance.now() : 0
    try {
      const history = await loadRecallHistory(recallConfig)
      if (import.meta.env.DEV) {
        let attempts = 0
        for (const targetAttempts of history.values()) attempts += targetAttempts.length
        console.log('[WC perf] evidence-load', {
          scope: continent ?? 'world',
          ms: performance.now() - evidenceStartedAt,
          countries: scopedCountries.length,
          targets: history.size,
          attempts,
        })
      }
      setEvidence(current => current === loading ? { status: 'ready', config: recallConfig, history } : current)
    } catch {
      setEvidence(current => current === loading ? { status: 'error', config: recallConfig } : current)
    }
  }, [continent, recallConfig, scopedCountries.length])

  useEffect(() => { void loadEvidence() }, [loadEvidence])

  const learningStates = useMemo(() => {
    void learningRevision
    return getAllSubregionLearningStates(activeCountries)
  }, [activeCountries, learningRevision])
  const geographicOrder = useMemo(() => {
    void geographyRevision
    return getWorldCountriesInEffectiveOrder(scopedCountries)
  }, [geographyRevision, scopedCountries])
  const recallSnapshot = useMemo(() => {
    if (!readyEvidence) return null
    const progressStartedAt = import.meta.env.DEV ? performance.now() : 0
    const snapshot = deriveRecallSnapshot(recallConfig, readyEvidence.history)
    if (import.meta.env.DEV) {
      console.log('[WC perf] recall-progress', {
        scope: continent ?? 'world',
        ms: performance.now() - progressStartedAt,
        countries: recallConfig.countryIds.length,
        targets: snapshot.progress.size,
      })
    }
    return snapshot
  }, [continent, readyEvidence, recallConfig])
  const recallProgress = recallSnapshot?.progress ?? null
  const establishedCountryIds = useMemo(
    () => getWorldCountriesEstablishedCountryIds(scopedCountries, learningStates, recallProgress ?? new Map()),
    [learningStates, recallProgress, scopedCountries],
  )
  const learningReadinessByCountry = useMemo(() => new Map(scopedCountries.map(({ id }) => [
    id,
    deriveWorldCountriesLearningReadinessFromTracks(establishedCountryIds.countries.has(id), establishedCountryIds.capitals.has(id)),
  ])), [establishedCountryIds, scopedCountries])
  const worldJourneyPreference = continent ? null : preferredJourneyContinent
  const plan = useMemo<WorldCountriesTodayPlan | null>(() => {
    if (!recallSnapshot) return null
    const planStartedAt = import.meta.env.DEV ? performance.now() : 0
    const todayPlan = buildWorldCountriesTodayPlan({
      activeCountries: scopedCountries,
      recallSnapshot,
      establishedReadinessByCountry: learningReadinessByCountry,
      flagEstablishedCountryIds: establishedCountryIds.flags,
      learningStates,
      effectiveCountries: geographicOrder.countries,
      effectiveSubregionIds: geographicOrder.subregionIds,
      ...(continent ? {} : { preferredJourneyContinent: worldJourneyPreference }),
    })
    if (import.meta.env.DEV && todayPlan) {
      console.log('[WC perf] today-plan', {
        scope: continent ?? 'world',
        ms: performance.now() - planStartedAt,
        countries: scopedCountries.length,
        due: todayPlan.dueCandidates.length,
        consolidation: todayPlan.consolidationCandidates.length,
      })
    }
    return todayPlan
  }, [continent, establishedCountryIds, geographicOrder, learningReadinessByCountry, learningStates, recallSnapshot, scopedCountries, worldJourneyPreference])
  const scopeLearningComplete = evidenceStatus === 'ready'
    && isWorldCountriesLearningComplete(learningReadinessByCountry, scopedCountries.length)
  const continentLearningComplete = Boolean(continent && scopeLearningComplete)
  const worldLearningComplete = Boolean(!continent && scopeLearningComplete)
  const countryProgressById = useMemo(
    () => new Map(scopedCountries.map(country => [
      country.id,
      deriveCountryProgress(country.id, recallProgress ?? new Map()),
    ] as const)),
    [recallProgress, scopedCountries],
  )
  const progress = useMemo(
    () => recallProgress ? deriveWorldCountriesScopeProgress(
      continent ? `continent:${continent}` : 'world',
      recallConfig.countryIds,
      countryProgressById,
      learningReadinessByCountry,
      establishedCountryIds,
    ) : null,
    [continent, countryProgressById, establishedCountryIds, learningReadinessByCountry, recallConfig, recallProgress],
  )
  const statusMap = useMemo(() => createWorldCountriesStatusMapPresentation({
    countries: scopedCountries,
    readinessByCountry: learningReadinessByCountry,
    recallProgress: recallProgress ?? new Map(),
    learningComplete: worldLearningComplete,
  }), [learningReadinessByCountry, recallProgress, scopedCountries, worldLearningComplete])

  const scopeStatus = useMemo(
    () => deriveWorldCountriesScopeStatus(
      scopedCountries.map(country => country.id),
      learningReadinessByCountry,
      countryProgressById,
    ),
    [countryProgressById, learningReadinessByCountry, scopedCountries],
  )
  const scopeSummaries = useMemo<readonly ScopeSummary[]>(() => {
    void geographyRevision
    if (!recallProgress) return []
    if (!continent) {
      return getContinentsInEffectiveOrder(scopedCountries, getWorldMetadata()).map(candidate => {
        const entries = scopedCountries.filter(country => country.continent === candidate)
        const countryIds = entries.map(country => country.id)
        return {
          kind: 'continent',
          id: candidate,
          subregionIds: new Set(entries.map(country => country.subregionId)),
          label: candidate,
          progress: deriveWorldCountriesScopeProgress(`continent:${candidate}`, countryIds, countryProgressById, learningReadinessByCountry, establishedCountryIds),
          scopeStatus: deriveWorldCountriesScopeStatus(
            countryIds,
            learningReadinessByCountry,
            countryProgressById,
          ),
        }
      })
    }
    return getSubregionsForContinentInEffectiveOrder(continent, scopedCountries, getContinentMetadata(continent)).map(subregion => {
      const entries = scopedCountries.filter(country => country.subregionId === subregion.id)
      const countryIds = entries.map(country => country.id)
      return {
        kind: 'subregion',
        id: subregion.id,
        label: subregion.label,
        progress: deriveWorldCountriesScopeProgress(`subregion:${subregion.id}`, countryIds, countryProgressById, learningReadinessByCountry, establishedCountryIds),
        scopeStatus: deriveWorldCountriesScopeStatus(
          countryIds,
          learningReadinessByCountry,
          countryProgressById,
        ),
      }
    })
  }, [continent, countryProgressById, establishedCountryIds, geographyRevision, learningReadinessByCountry, recallProgress, scopedCountries])

  return {
    scopedCountries,
    evidenceStatus,
    loadEvidence,
    learningStates,
    geographicOrder,
    plan,
    recallProgress,
    learningReadinessByCountry,
    countryProgressById,
    establishedCountryIds,
    progress,
    scopeStatus,
    statusMap,
    continentLearningComplete,
    worldLearningComplete,
    scopeSummaries,
  }
}
