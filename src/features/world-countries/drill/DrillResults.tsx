import type { Country } from '@/features/world-countries/data/countries'
import { DrillResultStats } from './DrillResultStats'
import { DrillResultsRails } from './DrillResultsRails'
import { getDrillModeDefinition, getDrillSkillLabel, type WorldCountriesDrillMode } from './drillModes'
import type { DrillAnswerRecord } from './drillSessionState'
import { summarizeDrillAnswers } from './drillResultSummary'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'
import { SkillResultCard } from '@/features/world-countries/ui/SkillResultCard'
import { CountryLearningMap } from '@/features/world-countries/learning/CountryLearningMap'
import { useWorldCountriesCountryColors } from '@/features/world-countries/learning/useWorldCountriesCountryColors'
import { getAllSubregionLearningStates } from '@/features/world-countries/learning/subregionLearningStore'
import { createWorldCountriesEstablishedLearningReadinessByCountry } from '@/features/world-countries/learning/learningReadiness'
import { createWorldCountriesStatusMapPresentation } from '@/features/world-countries/learning/countryStatusMap'
import { CORE_RECALL_SKILLS } from '@/features/world-countries/learning/recallTargets'
import { useCountryPopulation } from '@/features/world-countries/CountryPopulationContext'
import { groupCountriesByContinentWithLabel } from '@/features/world-countries/geography/continentGrouping'
import { useMemo } from 'react'
import { WorldCountriesMapLegend } from '@/features/world-countries/ui/WorldCountriesMapLegend'

export function DrillResults({
  mode,
  scopeCountries,
  answers,
  retryFailedCountryCount,
  onRetryFailedCountries,
  onAgain,
  onChangeSetup,
}: {
  mode: WorldCountriesDrillMode
  scopeCountries: readonly Country[]
  answers: readonly DrillAnswerRecord[]
  retryFailedCountryCount?: number
  onRetryFailedCountries?: () => void
  onAgain: () => void
  onChangeSetup: () => void
}) {
  const summary = summarizeDrillAnswers(answers)
  const definition = getDrillModeDefinition(mode)

  return (
    <>
      <DrillResultsRails
        mode={mode}
        scopeCountries={scopeCountries}
        answers={answers}
        retryFailedCountryCount={retryFailedCountryCount}
        onRetryFailedCountries={onRetryFailedCountries}
        onAgain={onAgain}
        onChangeSetup={onChangeSetup}
      />
      <div className="space-y-4 animate-fade-in">
        <section className="space-y-1 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Drill complete</p>
          <h1 className="text-2xl font-bold text-zinc-100">{definition.label}</h1>
          <p className="text-sm text-zinc-500">{mode === 'flags' ? 'Review your Flag recall and the Countries that need another pass.' : 'The map keeps the selected Countries in their geographic context while you review the run.'}</p>
        </section>

        <button type="button" autoFocus onClick={onAgain} className="w-full rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 xl:hidden">Run again</button>

        {mode !== 'flags' && <PrimaryDrillResultsMap scopeCountries={scopeCountries} />}

        <DrillResultStats summary={summary} answerCount={answers.length} showCountryCount />

        {(mode === 'flags' || summary.bySkill.size > 1) && (
          <WorldCountriesPanel aria-label="Results by recall skill">
            <h2 className="text-sm font-semibold text-zinc-200">{mode === 'flags' ? 'Flag recall performance' : 'Results by skill'}</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[...summary.bySkill.entries()].map(([skill, result]) => (
                <SkillResultCard key={skill} skillLabel={getDrillSkillLabel(skill)} result={result} />
              ))}
            </div>
          </WorldCountriesPanel>
        )}
      </div>
    </>
  )
}

function PrimaryDrillResultsMap({ scopeCountries }: { scopeCountries: readonly Country[] }) {
  const activeCountries = useCountryPopulation()
  const learningStates = useMemo(() => getAllSubregionLearningStates(activeCountries), [activeCountries])
  const { recallProgress } = useWorldCountriesCountryColors({ countries: scopeCountries, skills: CORE_RECALL_SKILLS })
  const statusMap = useMemo(() => recallProgress
    ? createWorldCountriesStatusMapPresentation({
      countries: scopeCountries,
      readinessByCountry: createWorldCountriesEstablishedLearningReadinessByCountry(scopeCountries, learningStates, recallProgress),
      recallProgress,
    })
    : undefined, [learningStates, recallProgress, scopeCountries])
  const { continentGroups, scopeLabel } = groupCountriesByContinentWithLabel(scopeCountries)

  return (
    <>
      {continentGroups.map(group => <CountryLearningMap
        key={group.continent}
        continent={group.continent}
        scopeCountries={group.countries}
        showNames
        countryColorsById={statusMap?.countryColorsById}
        countryPatternsById={statusMap?.countryPatternsById}
        countryInnerGlowsById={statusMap?.countryInnerGlowsById}
        countryAccessibleDescriptionsById={statusMap?.countryDescriptionsById}
        ariaLabel={`Results map for ${scopeLabel} Drill Countries`}
      />)}
      <WorldCountriesMapLegend />
    </>
  )
}
