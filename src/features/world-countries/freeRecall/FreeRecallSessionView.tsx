import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { resolveCountryName } from '@/features/world-countries/learning/answerMatching'
import { classifyRecallAnswer, getRecallAnswerKindMistakeMessage } from '@/features/world-countries/learning/recallAnswerMatching'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { TaskDock } from '@/features/world-countries/ui/MapSurface'
import { useWorldCountriesAnswerFeedback, type WorldCountriesAnswerFeedbackResult } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'
import { WorldCountriesMapActivitySurface, type WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import { getFreeRecallModeLabel } from './freeRecallPresentation'
import { finishFreeRecall, getFreeRecallMissingCapitalIds, getFreeRecallMissingCountryIds, getFreeRecallRecalledCapitalIds, getFreeRecallRecalledCountryIds, submitFreeRecallCapital, submitFreeRecallCountry, type FreeRecallRun, type FreeRecallSessionState } from './freeRecallSession'

const RECALLED_COUNTRY_COLOR = '#22c55e'
const MISSED_COUNTRY_COLOR = '#f59e0b'

export function FreeRecallSessionView({ run, onSessionChange, onFinish }: {
  run: FreeRecallRun
  onSessionChange: (session: FreeRecallSessionState) => void
  onFinish: () => void
}) {
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<WorldCountriesAnswerFeedbackResult | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingTarget = run.session.pendingCapitalCountryId ?? ''
  const answerPhase = `${run.session.phase}:${pendingTarget}`
  const countryById = useMemo(() => new Map(run.scopeCountries.map(country => [country.id, country])), [run.scopeCountries])

  useEffect(() => {
    setAnswer('')
    inputRef.current?.focus()
  }, [answerPhase])

  const clearFeedback = useCallback(() => {
    setFeedback(null)
    inputRef.current?.focus()
  }, [])
  const { feedbackOverlay, feedbackActive } = useWorldCountriesAnswerFeedback({
    result: feedback,
    onContinue: clearFeedback,
    allowFuzzySpellingPractice: false,
  })

  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const submittedAnswer = answer.trim()
    const session = run.session
    if (!submittedAnswer || feedbackActive || session.phase === 'complete') return

    if (session.phase === 'capital') {
      const target = countryById.get(session.pendingCapitalCountryId ?? '')
      if (!target) return
      const match = classifyRecallAnswer('country-to-capital', submittedAnswer, target, {
        fuzzy: run.fuzzyMatching,
        countryCandidates: run.population,
        capitalCandidates: run.population.map(country => country.capital),
      })
      const outcome: FreeRecallFeedbackOutcome = match === 'exact' || match === 'fuzzy' ? match : match === 'wrong-kind' ? 'wrong-kind' : 'incorrect'
      if (outcome === 'exact' || outcome === 'fuzzy') {
        const next = submitFreeRecallCapital(session, 'recalled')
        onSessionChange(next.state)
        setFeedback(createFeedback(outcome, target.capital, outcome === 'fuzzy' ? `Correct. The canonical answer is ${target.capital}.` : `Correct. ${target.capital}`, submittedAnswer))
      } else {
        setFeedback(createFeedback(outcome, submittedAnswer, outcome === 'wrong-kind' ? getRecallAnswerKindMistakeMessage('country-to-capital') : 'Not quite. Try again; the answer stays hidden.', submittedAnswer))
      }
      setAnswer('')
      return
    }

    const resolution = resolveCountryName(submittedAnswer, run.population, { fuzzy: run.fuzzyMatching })
    if (resolution.kind === 'ambiguous') {
      setFeedback(createFeedback('wrong-kind', submittedAnswer, 'That Country answer is ambiguous. Be more specific.', submittedAnswer))
      setAnswer('')
      return
    }
    if (!resolution.country) {
      setFeedback(createFeedback('incorrect', submittedAnswer, 'Country not recognized. Try again; unrecalled answers stay hidden.', submittedAnswer))
      setAnswer('')
      return
    }
    const scopeIds = new Set(run.scopeCountries.map(country => country.id))
    if (!scopeIds.has(resolution.country.id)) {
      setFeedback(createFeedback('wrong-kind', submittedAnswer, 'That Country is outside the selected scope.', submittedAnswer))
      setAnswer('')
      return
    }
    const result = submitFreeRecallCountry(session, resolution.country.id)
    if (result.outcome === 'duplicate') {
      setFeedback(createFeedback('wrong-kind', submittedAnswer, 'Already recalled.', submittedAnswer))
      setAnswer('')
      return
    }
    if (result.outcome !== 'accepted') return
    onSessionChange(result.state)
    const outcome: FreeRecallFeedbackOutcome = resolution.kind === 'fuzzy' ? 'fuzzy' : 'exact'
    setFeedback(createFeedback(outcome, resolution.country.country, outcome === 'fuzzy' ? `Correct. The canonical answer is ${resolution.country.country}.` : `Correct. ${resolution.country.country}`, submittedAnswer))
    setAnswer('')
  }, [answer, countryById, feedbackActive, onSessionChange, run])

  const skipCapital = useCallback(() => {
    if (feedbackActive || run.session.phase !== 'capital') return
    const result = submitFreeRecallCapital(run.session, 'skipped')
    if (result.outcome === 'skipped') {
      onSessionChange(result.state)
      setAnswer('')
      inputRef.current?.focus()
    }
  }, [feedbackActive, onSessionChange, run.session])

  const finish = useCallback(() => {
    if (feedbackActive || run.session.phase === 'complete') return
    onSessionChange(finishFreeRecall(run.session))
    onFinish()
  }, [feedbackActive, onFinish, onSessionChange, run.session])

  const map = <FreeRecallActiveMap run={run} />
  const target = run.session.phase === 'capital' ? countryById.get(run.session.pendingCapitalCountryId ?? '') : undefined
  const answerKind = target ? 'capital' : 'country'
  const task: WorldCountriesActivityTask = {
    direction: 'Free Recall',
    cue: target ? `What is the capital of ${target.country}?` : 'Name a Country in the selected scope',
    answerKind,
    sessionContext: <><span className="text-zinc-300">{run.scopeLabel}</span> · {getFreeRecallModeLabel(run.mode)}</>,
    progress: { label: 'Countries recalled', current: run.session.recalledCountryIds.length, total: run.scopeCountries.length },
  }
  const dock = (
    <TaskDock variant="form" answerKind={feedbackActive ? undefined : answerKind}>
      <div className="space-y-3">
        <form onSubmit={submit} className="flex gap-2" autoComplete="off" data-np-autofill="off">
          <label className="sr-only" htmlFor="world-countries-free-recall-answer">{target ? 'Capital answer' : 'Country answer'}</label>
          <input ref={inputRef} id="world-countries-free-recall-answer" name="free-recall-answer" aria-describedby="world-countries-task-cue" value={answer} onChange={event => setAnswer(event.target.value)} autoComplete="off" data-np-autofill="off" spellCheck={false} autoCorrect="off" placeholder={target ? 'Type the Capital…' : 'Type a Country…'} disabled={feedbackActive} className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-base text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/30 disabled:opacity-50" />
          <button type="submit" data-primary-action disabled={!answer.trim() || feedbackActive} className="rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40">Check</button>
        </form>
        {target && <button type="button" onClick={skipCapital} disabled={feedbackActive} className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40">Skip capital</button>}
      </div>
    </TaskDock>
  )

  return (
    <section className="space-y-3 animate-fade-in">
      <FreeRecallSessionMapSurface task={task} map={map} feedbackOverlay={feedbackOverlay} dock={dock} mapMeta={<FreeRecallProgressMeta run={run} />} />
    </section>
  )
}

export function FreeRecallResultsView({ run }: { run: FreeRecallRun }) {
  const missingCountries = getFreeRecallMissingCountryIds(run.session)
  const recalledCapitalIds = getFreeRecallRecalledCapitalIds(run.session)
  const missingCapitalIds = getFreeRecallMissingCapitalIds(run.session)
  const task: WorldCountriesActivityTask = {
    direction: 'Free Recall',
    cue: 'Free Recall results',
    sessionContext: <><span className="text-zinc-300">{run.scopeLabel}</span> · {getFreeRecallModeLabel(run.mode)}</>,
  }
  const summary = (
    <TaskDock variant="completion" tone="ready">
      <div className="space-y-1 text-sm text-zinc-200" role="status" aria-live="polite">
        <p className="font-semibold text-green-300">Recall complete</p>
        <p>Countries recalled: {run.session.recalledCountryIds.length} / {run.scopeCountries.length}</p>
        {run.mode === 'countries-capitals' && <p>Capitals recalled: {recalledCapitalIds.length} / {run.scopeCountries.length}</p>}
        <p className="text-xs text-zinc-400">Missing answers are now revealed on the map and in the Results rail.</p>
      </div>
    </TaskDock>
  )
  return (
    <section className="space-y-3 animate-fade-in" aria-labelledby="world-countries-free-recall-results-heading">
      <FreeRecallSessionMapSurface task={{ ...task, cue: <span id="world-countries-free-recall-results-heading">Free Recall results</span> }} map={<FreeRecallResultsMap run={run} />} mapMeta={<span>Countries recalled: {run.session.recalledCountryIds.length} / {run.scopeCountries.length}{run.mode === 'countries-capitals' ? ` · Capitals recalled: ${recalledCapitalIds.length} / ${run.scopeCountries.length}` : ''}</span>} dock={summary} />
      <div className="sr-only">{missingCountries.length} Countries missed. {run.mode === 'countries-capitals' ? `${missingCapitalIds.length} Capitals missed.` : ''}</div>
    </section>
  )
}

function FreeRecallSessionMapSurface({ task, map, mapMeta, feedbackOverlay, dock }: { task: WorldCountriesActivityTask; map: ReactNode; mapMeta?: ReactNode; feedbackOverlay?: ReactNode; dock?: ReactNode }) {
  return <WorldCountriesMapActivitySurface task={task} map={map} mapMeta={mapMeta} feedbackOverlay={feedbackOverlay} dock={dock} dockPlacement="stacked" />
}

function FreeRecallActiveMap({ run }: { run: FreeRecallRun }) {
  const mapContinent = getSingleContinent(run.scopeCountries)
  const recalledIds = getFreeRecallRecalledCountryIds(run.session)
  const recalledSet = new Set(recalledIds)
  const hiddenCountryIds = run.population.filter(country => !recalledSet.has(country.id)).map(country => country.id)
    const colors = new Map(recalledIds.map(countryId => [countryId, RECALLED_COUNTRY_COLOR] as const))
  const descriptions = new Map(recalledIds.map(countryId => [countryId, 'Recalled Country'] as const))
  return (
    <GeographyOverviewMap
      level={mapContinent ? 'continent' : 'world'}
      continent={mapContinent}
      selectedCountryIds={run.scopeCountries.map(country => country.id)}
      countryColorsById={colors}
      countryAccessibleDescriptionsById={descriptions}
      countryPopulation={run.population}
      namedCountryIds={recalledIds}
      hiddenCountryIds={hiddenCountryIds}
      hideCountriesOutsidePopulation
      interactive={false}
      cameraIntent={{ kind: 'default' }}
      ariaLabel={`${mapContinent ?? 'World'} map for Free Recall; recalled Countries are shown`}
    />
  )
}

function FreeRecallResultsMap({ run }: { run: FreeRecallRun }) {
  const mapContinent = getSingleContinent(run.scopeCountries)
  const recalled = new Set(getFreeRecallRecalledCountryIds(run.session))
  const scopeIds = run.scopeCountries.map(country => country.id)
  const colors = new Map(run.scopeCountries.map(country => [country.id, recalled.has(country.id) ? RECALLED_COUNTRY_COLOR : MISSED_COUNTRY_COLOR] as const))
  const descriptions = new Map(run.scopeCountries.map(country => [country.id, recalled.has(country.id) ? 'Recalled Country' : 'Missed Country'] as const))
  return (
    <GeographyOverviewMap
      level={mapContinent ? 'continent' : 'world'}
      continent={mapContinent}
      selectedCountryIds={scopeIds}
      countryColorsById={colors}
      countryAccessibleDescriptionsById={descriptions}
      countryPopulation={run.population}
      namedCountryIds={scopeIds}
      hideCountriesOutsidePopulation
      interactive={false}
      cameraIntent={{ kind: 'default' }}
      ariaLabel={`${mapContinent ?? 'World'} map for Free Recall results; recalled and missed Countries are shown`}
    />
  )
}

function FreeRecallProgressMeta({ run }: { run: FreeRecallRun }) {
  const recalledCapitalIds = getFreeRecallRecalledCapitalIds(run.session)
  return <span>Countries recalled: {run.session.recalledCountryIds.length} / {run.scopeCountries.length}{run.mode === 'countries-capitals' ? ` · Capitals recalled: ${recalledCapitalIds.length} / ${run.scopeCountries.length}` : ''}</span>
}

function getSingleContinent(countries: readonly Country[]): Country['continent'] | undefined {
  const continents = [...new Set(countries.map(country => country.continent))]
  return continents.length === 1 ? continents[0] : undefined
}

type FreeRecallFeedbackOutcome = 'exact' | 'fuzzy' | 'incorrect' | 'wrong-kind'

function createFeedback(outcome: FreeRecallFeedbackOutcome, canonicalAnswer: string, message: string, submittedAnswer: string): WorldCountriesAnswerFeedbackResult {
  return { outcome, canonicalAnswer, message, submittedAnswer }
}
