import { useMemo } from 'react'
import { useRails } from '@/app/layout/PageLayoutContext'
import type { Continent } from '@/features/world-countries/data/countries'
import { getSubregionDefinition, type SubregionDefinition } from '@/features/world-countries/data/subregions'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'
import { getFreeRecallModeLabel } from './freeRecallPresentation'
import { getFreeRecallMissingCapitalIds, getFreeRecallMissingCountryIds, getFreeRecallRecalledCapitalIds, getFreeRecallRecalledCountryIds, type FreeRecallRun } from './freeRecallSession'

export function FreeRecallSessionRails({ run, onBackToSetup, onFinish }: { run: FreeRecallRun; onBackToSetup: () => void; onFinish: () => void }) {
  const rails = useMemo(() => ({
    left: <FreeRecallGeographyRail run={run} />,
    right: <FreeRecallSessionControls run={run} onBackToSetup={onBackToSetup} onFinish={onFinish} />,
    leftLabel: 'Geography',
    rightLabel: 'Free Recall',
  }), [onBackToSetup, onFinish, run])
  useRails(rails)
  return null
}

function FreeRecallGeographyRail({ run }: { run: FreeRecallRun }) {
  const groups = groupSubregionsByContinent(run)
  return (
    <WorldCountriesPanel className="space-y-4" aria-labelledby="world-countries-free-recall-geography-heading">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Selected geography</p>
        <h2 id="world-countries-free-recall-geography-heading" className="mt-1 text-lg font-bold text-zinc-100">Free Recall context</h2>
      </div>
      <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
        <p className="text-xs uppercase tracking-wider text-zinc-500">{run.scopeLabel} scope</p>
        <ul className="mt-2 space-y-3 text-sm text-zinc-300">
          {groups.map(group => (
            <li key={group.continent}>
              <p className="font-semibold text-zinc-200">{group.continent}</p>
              <ul className="mt-1 space-y-1 pl-3 text-zinc-400">
                {group.subregions.map(subregion => <li key={subregion.id}>{subregion.label}</li>)}
              </ul>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-zinc-500">{run.scopeCountries.length} Countries in this snapshot</p>
      </div>
      <p className="text-xs leading-relaxed text-zinc-500">The map reveals only Countries you recall. Use your own sequence.</p>
    </WorldCountriesPanel>
  )
}

function FreeRecallSessionControls({ run, onBackToSetup, onFinish }: { run: FreeRecallRun; onBackToSetup: () => void; onFinish: () => void }) {
  const recalledCountryIds = getFreeRecallRecalledCountryIds(run.session)
  const recalledCapitalIds = getFreeRecallRecalledCapitalIds(run.session)
  const countryById = new Map(run.scopeCountries.map(country => [country.id, country]))
  const phaseLabel = run.session.phase === 'capital'
    ? `Capital for ${countryById.get(run.session.pendingCapitalCountryId ?? '')?.country ?? 'recalled Country'}`
    : 'Country recall'
  return (
    <WorldCountriesPanel className="space-y-4" aria-labelledby="world-countries-free-recall-session-controls-heading">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Free Recall</p>
        <h2 id="world-countries-free-recall-session-controls-heading" className="mt-1 text-lg font-bold text-zinc-100">{getFreeRecallModeLabel(run.mode)}</h2>
        <p className="mt-1 text-xs text-zinc-500">{phaseLabel}</p>
      </div>
      <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3 text-sm tabular-nums text-zinc-300" aria-live="polite">
        <p>Countries recalled: {recalledCountryIds.length} / {run.scopeCountries.length}</p>
        {run.mode === 'countries-capitals' && <p className="mt-1">Capitals recalled: {recalledCapitalIds.length} / {run.scopeCountries.length}</p>}
      </div>
      <RecalledCountriesList run={run} />
      {run.session.phase !== 'complete' && <button type="button" onClick={onFinish} className="w-full rounded-xl border border-amber-500/50 bg-amber-500/10 px-3 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/20">Finish &amp; reveal missing answers</button>}
      <button type="button" onClick={onBackToSetup} className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm font-medium text-zinc-300 hover:border-zinc-500 hover:text-zinc-100">Back to setup</button>
    </WorldCountriesPanel>
  )
}

function RecalledCountriesList({ run }: { run: FreeRecallRun }) {
  const recalled = new Set(getFreeRecallRecalledCountryIds(run.session))
  const capitalOutcomes = run.session.capitalOutcomes
  const countries = run.scopeCountries.filter(country => recalled.has(country.id))
  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3" aria-label="Recalled Countries">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs uppercase tracking-wider text-zinc-500">Recalled Countries</h3>
        <span className="text-xs tabular-nums text-zinc-500">{countries.length}</span>
      </div>
      {countries.length > 0 ? (
        <ul className="mt-2 space-y-1 text-sm text-zinc-200">
          {countries.map(country => <li key={country.id}>{country.country}{run.mode === 'countries-capitals' && <span className="ml-2 text-xs text-zinc-500">{capitalOutcomes[country.id] === 'recalled' ? 'Capital recalled' : capitalOutcomes[country.id] === 'skipped' ? 'Capital skipped' : 'Capital pending'}</span>}</li>)}
        </ul>
      ) : <p className="mt-2 text-sm text-zinc-500">None yet</p>}
    </section>
  )
}

export function FreeRecallResultsRails({ run, onRecallAgain, onChangeSetup, onExit }: { run: FreeRecallRun; onRecallAgain: () => void; onChangeSetup: () => void; onExit: () => void }) {
  const rails = useMemo(() => ({
    right: <FreeRecallResultsControls run={run} onRecallAgain={onRecallAgain} onChangeSetup={onChangeSetup} onExit={onExit} />,
    leftLabel: 'Results',
    rightLabel: 'Free Recall',
  }), [onChangeSetup, onExit, onRecallAgain, run])
  useRails(rails)
  return null
}

function FreeRecallResultsControls({ run, onRecallAgain, onChangeSetup, onExit }: { run: FreeRecallRun; onRecallAgain: () => void; onChangeSetup: () => void; onExit: () => void }) {
  const countryById = new Map(run.scopeCountries.map(country => [country.id, country]))
  const missingCountries = getFreeRecallMissingCountryIds(run.session).map(countryId => countryById.get(countryId)).filter((country): country is NonNullable<typeof country> => Boolean(country))
  const missingCapitals = run.mode === 'countries-capitals'
    ? getFreeRecallMissingCapitalIds(run.session).map(countryId => countryById.get(countryId)).filter((country): country is NonNullable<typeof country> => Boolean(country))
    : []
  return (
    <WorldCountriesPanel className="space-y-4" aria-labelledby="world-countries-free-recall-results-controls-heading">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-green-400">Free Recall</p>
        <h2 id="world-countries-free-recall-results-controls-heading" className="mt-1 text-lg font-bold text-zinc-100">Results</h2>
      </div>
      <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3 text-sm tabular-nums text-zinc-300">
        <p>Countries recalled: {run.session.recalledCountryIds.length} / {run.scopeCountries.length}</p>
        {run.mode === 'countries-capitals' && <p className="mt-1">Capitals recalled: {getFreeRecallRecalledCapitalIds(run.session).length} / {run.scopeCountries.length}</p>}
      </div>
      <ResultsList title="Missed Countries" items={missingCountries.map(country => ({ label: country.country }))} emptyLabel="All Countries recalled." />
      {run.mode === 'countries-capitals' && <ResultsList title="Missed Capitals" items={missingCapitals.map(country => ({ label: country.capital }))} emptyLabel="All Capitals recalled." />}
      <button type="button" data-primary-action onClick={onRecallAgain} className="w-full rounded-xl bg-cyan-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-cyan-500">Recall again</button>
      <button type="button" onClick={onChangeSetup} className="w-full rounded-lg border border-zinc-700 px-3 py-2.5 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">Change setup</button>
      <button type="button" onClick={onExit} className="w-full rounded-lg border border-zinc-700 px-3 py-2.5 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">Back to Playground</button>
    </WorldCountriesPanel>
  )
}

function ResultsList({ title, items, emptyLabel }: { title: string; items: readonly { label: string }[]; emptyLabel: string }) {
  return <section className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3" aria-label={title}><h3 className="text-xs uppercase tracking-wider text-zinc-500">{title}</h3>{items.length > 0 ? <ul className="mt-2 space-y-1 text-sm text-zinc-300">{items.map((item, index) => <li key={`${item.label}-${index}`}>{item.label}</li>)}</ul> : <p className="mt-2 text-sm text-zinc-500">{emptyLabel}</p>}</section>
}

function groupSubregionsByContinent(run: FreeRecallRun): readonly { continent: Continent; subregions: readonly SubregionDefinition[] }[] {
  const groups: Array<{ continent: Continent; subregions: SubregionDefinition[] }> = []
  for (const subregionId of run.subregionIds) {
    const subregion = getSubregionDefinition(subregionId)
    const group = groups.find(candidate => candidate.continent === subregion.continent)
    if (group) group.subregions.push(subregion)
    else groups.push({ continent: subregion.continent, subregions: [subregion] })
  }
  return groups
}
