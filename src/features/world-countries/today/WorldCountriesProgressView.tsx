import { useMemo } from 'react'
import { useRails } from '@/app/layout/PageLayoutContext'
import type { Continent, Country, CountryId } from '@/features/world-countries/data/countries'
import { getContinentMetadata } from '@/features/world-countries/geography/continentMetadataStore'
import { getContinentsInEffectiveOrder, getSubregionsForContinentInEffectiveOrder } from '@/features/world-countries/geography/queries'
import { getWorldMetadata } from '@/features/world-countries/geography/worldMetadataStore'
import type { RecallProgress, CountryProgress } from '@/features/world-countries/learning/recallProgress'
import { deriveWorldCountriesScopeProgress, type WorldCountriesScopeProgress } from '@/features/world-countries/learning/scopeProgress'
import { deriveWorldCountriesScopeStatus, formatWorldCountriesScopeStatus, type WorldCountriesScopeStatus } from '@/features/world-countries/learning/scopeStatus'
import type { LearningStates } from '@/features/world-countries/learning/learningProgress'
import { getWorldCountriesLearningStateList, type WorldCountriesEstablishedCountryIds, type WorldCountriesLearningReadiness } from '@/features/world-countries/learning/learningReadiness'
import { getWorldCountriesProgressLegend, getWorldCountriesSkillStatusLabel, WORLD_COUNTRIES_CORE_FINISH_LINE_EXPLANATION, WORLD_COUNTRIES_SKILL_STATUSES, type WorldCountriesSkillStatus } from '@/features/world-countries/learning/progressPresentation'
import { GeographyBreadcrumbs } from '@/features/world-countries/ui/GeographyBreadcrumbs'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'
import { WorldCountriesRecallBar } from '@/features/world-countries/ui/WorldCountriesRecallBar'
import { WorldMasterySummary } from '@/features/world-countries/ui/WorldMasterySummary'
import type { WorldCountriesTodayPlan } from './todayPlan'
import { deriveWorldCountriesJourneyPresentation, type WorldCountriesJourneyPresentation } from './journeyPresentation'

interface ProgressRowData {
  id: string
  label: string
  progress: WorldCountriesScopeProgress
  /** Highest ladder rung this row has reached; drives the headline and count. */
  scopeStatus: WorldCountriesScopeStatus
  regionSummary?: string
  journeyPosition?: {
    journey: string
    mastery?: string
  }
}

export function WorldCountriesProgressView({
  scopeLabel,
  scopeContinent,
  scopeCountries,
  progress,
  countryProgressById,
  readinessByCountry,
  recallProgress,
  learningStates,
  establishedCountryIds,
  recommendationsBySubregion,
  onBack,
}: {
  scopeLabel: string
  scopeContinent?: Continent
  scopeCountries: readonly Country[]
  progress: WorldCountriesScopeProgress | null
  countryProgressById: ReadonlyMap<CountryId, CountryProgress>
  readinessByCountry: ReadonlyMap<CountryId, WorldCountriesLearningReadiness>
  recallProgress: RecallProgress | null
  learningStates: LearningStates
  establishedCountryIds: WorldCountriesEstablishedCountryIds
  recommendationsBySubregion?: WorldCountriesTodayPlan['curriculumRecommendationsBySubregion']
  onBack: () => void
}) {
  const scopeStatus = useMemo(
    () => deriveWorldCountriesScopeStatus(
      scopeCountries.map(country => country.id),
      readinessByCountry,
      countryProgressById,
    ),
    [countryProgressById, readinessByCountry, scopeCountries],
  )

  const rows = useMemo<ProgressRowData[]>(() => {
    if (!recallProgress) return []
    const activeSubregionIds = [...new Set(scopeCountries.map(country => country.subregionId))]
    const statusFor = (entries: readonly Country[]) => deriveWorldCountriesScopeStatus(
      entries.map(country => country.id),
      readinessByCountry,
      countryProgressById,
    )

    if (!scopeContinent) {
      return getContinentsInEffectiveOrder(scopeCountries, getWorldMetadata()).map(continent => {
        const continentCountries = scopeCountries.filter(country => country.continent === continent)
        const continentSubregions = getSubregionsForContinentInEffectiveOrder(
          continent,
          continentCountries,
          getContinentMetadata(continent),
        )
        const completeRegions = continentSubregions.filter(subregion => {
          const subregionCountries = continentCountries.filter(country => country.subregionId === subregion.id)
          return deriveWorldCountriesScopeProgress(`subregion:${subregion.id}`, subregionCountries.map(country => country.id), countryProgressById).complete
        }).length
        return {
          id: `continent:${continent}`,
          label: continent,
          progress: deriveWorldCountriesScopeProgress(`continent:${continent}`, continentCountries.map(country => country.id), countryProgressById, readinessByCountry, establishedCountryIds),
          scopeStatus: statusFor(continentCountries),
          regionSummary: `${completeRegions} of ${continentSubregions.length} regions with complete recall`,
        }
      })
    }

    return getSubregionsForContinentInEffectiveOrder(
      scopeContinent,
      scopeCountries,
      getContinentMetadata(scopeContinent),
    )
      .filter(subregion => activeSubregionIds.includes(subregion.id))
      .map(subregion => ({
        id: `subregion:${subregion.id}`,
        label: subregion.label,
        progress: deriveWorldCountriesScopeProgress(
          `subregion:${subregion.id}`,
          scopeCountries.filter(country => country.subregionId === subregion.id).map(country => country.id),
          countryProgressById,
          readinessByCountry,
          establishedCountryIds,
        ),
        scopeStatus: statusFor(scopeCountries.filter(country => country.subregionId === subregion.id)),
        journeyPosition: getJourneyProgressLabel(deriveWorldCountriesJourneyPresentation({
          subregionId: subregion.id,
          entries: scopeCountries,
          establishedCountryIds,
          learningState: getWorldCountriesLearningStateList(learningStates).find(state => state.subregionId === subregion.id),
          recallProgress,
          recommendedTrack: recommendationsBySubregion?.get(subregion.id)?.track ?? null,
        })),
      }))
  }, [countryProgressById, establishedCountryIds, learningStates, readinessByCountry, recallProgress, recommendationsBySubregion, scopeContinent, scopeCountries])

  const rails = useMemo(() => ({
    left: <WorldCountriesPanel className="space-y-4"><GeographyBreadcrumbs items={[{ label: 'World', current: scopeLabel === 'World' }, ...(scopeLabel === 'World' ? [] : [{ label: scopeLabel, current: true }])]} /><div><p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Progress</p><h2 className="mt-1 text-lg font-bold text-zinc-100">Your learning map</h2><p className="mt-2 text-sm leading-relaxed text-zinc-400">Progress is derived from retained recall and existing Learning milestones.</p></div><button type="button" onClick={onBack} className="w-full rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">Back to {scopeLabel}</button></WorldCountriesPanel>,
    right: <WorldCountriesPanel className="space-y-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Progress guide</p><h2 className="mt-1 text-lg font-bold text-zinc-100">Recall states</h2><p className="mt-2 text-sm leading-relaxed text-zinc-400">Journey position reflects existing Learning milestones and recall progress.</p></div><p className="text-xs text-zinc-400" aria-label="Core recall progress legend">{getWorldCountriesProgressLegend('core')}</p><p className="text-xs leading-relaxed text-zinc-500">{WORLD_COUNTRIES_CORE_FINISH_LINE_EXPLANATION}</p><button type="button" onClick={onBack} className="w-full rounded-lg bg-cyan-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-cyan-500">Back to guided home</button></WorldCountriesPanel>,
    leftLabel: 'Progress',
    rightLabel: 'Progress guide',
  }), [onBack, scopeLabel])
  useRails(rails)

  return (
    <section className="space-y-4 animate-fade-in" aria-labelledby="world-countries-progress-heading">
      <div className="space-y-1"><p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">World Countries · Progress</p><h1 id="world-countries-progress-heading" className="text-2xl font-black text-zinc-100">{scopeLabel} progress</h1><p className="text-sm text-zinc-500">A concise view of current recall and Learning state.</p></div>
      <WorldMasterySummary progress={progress} scopeStatus={progress === null ? null : scopeStatus} scopeLabel={scopeLabel} />
      {progress && progress.totalCountries > 0 && (
        <WorldCountriesPanel as="section" aria-label={`${scopeLabel} curriculum progress`}>
          <CurriculumDistributions progress={progress} />
        </WorldCountriesPanel>
      )}
      {progress === null ? <p role="status" className="text-sm text-zinc-400">Loading progress…</p> : rows.length === 0 ? <p className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-sm text-zinc-400">No active Countries are available in this scope.</p> : <div className="grid gap-3 sm:grid-cols-2">{rows.map(row => <ProgressRow key={row.id} {...row} />)}</div>}
    </section>
  )
}

function ProgressRow({ label, progress, scopeStatus, regionSummary, journeyPosition }: ProgressRowData) {
  return (
    <WorldCountriesPanel as="article" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-zinc-100">{label}</h2>
        <span className="text-xs tabular-nums text-cyan-300">{formatWorldCountriesScopeStatus(scopeStatus)}</span>
      </div>
      <WorldCountriesRecallBar
        totalCountries={progress.totalCountries}
        countryCounts={progress.locationToCountryStateCounts}
        capitalCounts={progress.countryToCapitalStateCounts}
        flagCounts={progress.flagToCountryStateCounts}
      />
      <p className="text-sm font-semibold text-zinc-200">{scopeStatus.countLabel}</p>
      <CurriculumDistributions progress={progress} />
      {regionSummary && <p className="text-xs text-zinc-400">{regionSummary}</p>}
      {journeyPosition && <><p data-journey-position className="text-xs text-violet-200"><span className="font-semibold uppercase tracking-wider text-violet-300">Journey</span> · {journeyPosition.journey}</p>{journeyPosition.mastery && <p data-mastery-position className="text-xs text-violet-200"><span className="font-semibold uppercase tracking-wider text-violet-300">Countries and Capitals mastery</span> · {journeyPosition.mastery}</p>}</>}
    </WorldCountriesPanel>
  )
}

function CurriculumDistributions({ progress }: { progress: WorldCountriesScopeProgress }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <ProgressStateDistribution label="Countries" counts={progress.locationToCountryStateCounts}
        established={progress.locationToCountryEstablishedCountries} mastered={progress.locationToCountryMasteredCountries} />
      <ProgressStateDistribution label="Capitals" counts={progress.countryToCapitalStateCounts}
        established={progress.countryToCapitalEstablishedCountries} mastered={progress.countryToCapitalMasteredCountries} />
      <ProgressStateDistribution label="Flags" counts={progress.flagToCountryStateCounts}
        established={progress.flagToCountryEstablishedCountries} mastered={progress.flagToCountryMasteredCountries} />
    </div>
  )
}

function ProgressStateDistribution({ label, counts, established, mastered }: {
  label: 'Countries' | 'Capitals' | 'Flags'
  counts: Readonly<Record<WorldCountriesSkillStatus, number>>
  established: number
  mastered: number
}) {
  const states = WORLD_COUNTRIES_SKILL_STATUSES.filter(state => state !== 'mastered')
  return (
    <section aria-label={`${label} recall distribution`} className="space-y-1.5">
      <h3 className="text-xs font-semibold text-zinc-300">{label}</h3>
      <p className="text-[11px] font-semibold tabular-nums text-zinc-300">{established} established</p>
      <ul aria-label={`${label} recall state counts`} className="space-y-1 text-[11px] text-zinc-400">
        <li data-progress-state="mastered" className="tabular-nums">Mastered {mastered}</li>
        {states.map(state => (
          <li key={state} data-progress-state={state} className="tabular-nums">{getWorldCountriesSkillStatusLabel(state)} {counts[state]}</li>
        ))}
      </ul>
    </section>
  )
}

function getJourneyProgressLabel(journey: WorldCountriesJourneyPresentation): ProgressRowData['journeyPosition'] {
  // This indicator is explicitly primary Countries-and-Capitals mastery; preserve its meaning under Mastered+.
  const mastery = journey.regionLearned ? (journey.coreRecallComplete ? 'Mastered' : 'Building') : undefined
  switch (journey.currentStageId) {
    case 'countries': return { journey: journey.hasCountryPractice ? 'Recall the countries' : 'Meet the countries' }
    case 'capitals': return { journey: 'Add the capitals' }
    case 'flags': return { journey: 'Learn the flags', mastery }
    case null: return journey.curriculumComplete ? { journey: 'All curriculum dimensions learned', mastery }
      : journey.regionLearned ? { journey: 'Countries and capitals learned', mastery } : undefined
  }
}
