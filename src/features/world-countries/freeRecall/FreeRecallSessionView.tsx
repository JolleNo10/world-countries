import { VoiceAnswer } from '../ui/VoiceAnswer'
﻿import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Continent, Country, CountryId } from '@/features/world-countries/data/countries'
import { resolveCountryName } from '@/features/world-countries/learning/answerMatching'
import { classifyRecallAnswer, getRecallAnswerKindMistakeMessage } from '@/features/world-countries/learning/recallAnswerMatching'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { TaskDock } from '@/features/world-countries/ui/MapSurface'
import { useWorldCountriesAnswerFeedback, type WorldCountriesAnswerFeedbackResult } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'
import { WorldCountriesMapActivitySurface, type WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import { FreeRecallSessionRails } from './FreeRecallSessionRails'
import { getFreeRecallModeLabel } from './freeRecallPresentation'
import { beginFreeRecallCapital, finishFreeRecall, getFreeRecallMissingCapitalIds, getFreeRecallMissingCountryIds, getFreeRecallRecalledCapitalIds, getFreeRecallRecalledCountryIds, submitFreeRecallCapital, submitFreeRecallCountry, type FreeRecallRun, type FreeRecallSessionState } from './freeRecallSession'

const RECALLED_COUNTRY_COLOR = '#22c55e'
const MISSED_COUNTRY_COLOR = '#f59e0b'

export function FreeRecallSessionView({ run, onSessionChange, onSessionComplete, onBackToSetup }: {
  run: FreeRecallRun
  onSessionChange: (session: FreeRecallSessionState) => void
  onSessionComplete: (session: FreeRecallSessionState) => void
  onBackToSetup: () => void
}) {
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<WorldCountriesAnswerFeedbackResult | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const sessionRef = useRef(run.session)
  const interactionLockedRef = useRef(false)
  sessionRef.current = run.session
  const pendingTarget = run.session.pendingCapitalCountryId ?? ''
  const answerPhase = run.session.phase + ':' + pendingTarget
  const countryById = useMemo(() => new Map(run.scopeCountries.map(country => [country.id, country])), [run.scopeCountries])

  useEffect(() => {
    setAnswer('')
  }, [answerPhase])
  const clearFeedback = useCallback(() => {
    setFeedback(null)
    const session = sessionRef.current
    if (session.phase === 'countries' && session.pendingCapitalCountryId) onSessionChange(beginFreeRecallCapital(session))
    else if (session.phase === 'complete') onSessionComplete(session)
  }, [onSessionChange, onSessionComplete])
  const { feedbackOverlay, feedbackActive } = useWorldCountriesAnswerFeedback({
    result: feedback,
    onContinue: clearFeedback,
    allowFuzzySpellingPractice: false,
  })

  useEffect(() => {
    if (feedbackActive || run.session.phase === 'complete') return
    interactionLockedRef.current = false
    inputRef.current?.focus()
  }, [answerPhase, feedbackActive, run.session.phase])

  const submit = useCallback((value: string, voice = false) => {
    const submittedAnswer = value.trim()
    const session = run.session
    if (!submittedAnswer || feedbackActive || interactionLockedRef.current || session.phase === 'complete') return
    interactionLockedRef.current = true

    if (session.phase === 'capital') {
      const target = countryById.get(session.pendingCapitalCountryId ?? '')
      if (!target) {
        interactionLockedRef.current = false
        return
      }
      const match = classifyRecallAnswer('country-to-capital', submittedAnswer, target, {
        fuzzy: !voice && run.fuzzyMatching, countryCandidates: run.population, capitalCandidates: run.population.map(country => country.capital),
      })
      const outcome: FreeRecallFeedbackOutcome = match === 'exact' || match === 'fuzzy' ? match : match === 'wrong-kind' ? 'wrong-kind' : 'incorrect'
      if (outcome === 'exact' || outcome === 'fuzzy') {
        const next = submitFreeRecallCapital(session, 'recalled')
        onSessionChange(next.state)
        setFeedback(createFeedback(outcome, target.capital, outcome === 'fuzzy' ? 'Correct. The canonical answer is ' + target.capital + '.' : 'Correct. ' + target.capital, submittedAnswer))
      } else {
        setFeedback(createFeedback(outcome, submittedAnswer, outcome === 'wrong-kind' ? getRecallAnswerKindMistakeMessage('country-to-capital') : 'Not quite. Try again; the answer stays hidden.', submittedAnswer))
      }
      setAnswer('')
      return
    }

    const resolution = resolveCountryName(submittedAnswer, run.population, { fuzzy: !voice && run.fuzzyMatching })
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
    if (result.outcome !== 'accepted') {
      interactionLockedRef.current = false
      return
    }
    onSessionChange(result.state)
    const outcome: FreeRecallFeedbackOutcome = resolution.kind === 'fuzzy' ? 'fuzzy' : 'exact'
    setFeedback(createFeedback(outcome, resolution.country.country, outcome === 'fuzzy' ? 'Correct. The canonical answer is ' + resolution.country.country + '.' : 'Correct. ' + resolution.country.country, submittedAnswer))
    setAnswer('')
  }, [countryById, feedbackActive, onSessionChange, run])

  const skipCapital = useCallback(() => {
    if (feedbackActive || interactionLockedRef.current || run.session.phase !== 'capital') return
    interactionLockedRef.current = true
    const result = submitFreeRecallCapital(run.session, 'skipped')
    if (result.outcome === 'skipped') {
      onSessionChange(result.state)
      if (result.state.phase === 'complete') onSessionComplete(result.state)
      setAnswer('')
    } else interactionLockedRef.current = false
  }, [feedbackActive, onSessionChange, onSessionComplete, run.session])

  const finish = useCallback(() => {
    if (feedbackActive || interactionLockedRef.current || run.session.phase === 'complete') return
    interactionLockedRef.current = true
    const finished = finishFreeRecall(run.session)
    onSessionChange(finished)
    onSessionComplete(finished)
  }, [feedbackActive, onSessionChange, onSessionComplete, run.session])
  const target = run.session.phase === 'capital' ? countryById.get(run.session.pendingCapitalCountryId ?? '') : undefined
  const answerKind = target ? 'capital' : 'country'
  const mapViewOptions = useMemo(() => getFreeRecallMapViewOptions(run), [run])
  const [mapView, setMapView] = useState<FreeRecallMapView>(() => getInitialFreeRecallMapView(mapViewOptions))
  useEffect(() => {
    if (mapView !== 'world' && !mapViewOptions.includes(mapView)) setMapView(getInitialFreeRecallMapView(mapViewOptions))
  }, [mapView, mapViewOptions])
  const map = <div className="space-y-2"><FreeRecallMapViewSelector options={mapViewOptions} value={mapView} onChange={setMapView} /><FreeRecallActiveMap run={run} mapView={mapView} /></div>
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
        <form onSubmit={event => { event.preventDefault(); submit(answer) }} className="flex gap-2" autoComplete="off" data-np-autofill="off">
          <label className="sr-only" htmlFor="world-countries-free-recall-answer">{target ? 'Capital answer' : 'Country answer'}</label>
          <div className="flex min-w-0 flex-1 items-center rounded-xl border border-zinc-700 bg-zinc-900 pr-1 focus-within:border-cyan-500 focus-within:ring-2 focus-within:ring-cyan-500/30">
            <input ref={inputRef} id="world-countries-free-recall-answer" name="free-recall-answer" aria-describedby="world-countries-task-cue" value={answer} onChange={event => setAnswer(event.target.value)} autoComplete="off" data-np-autofill="off" spellCheck={false} autoCorrect="off" placeholder={target ? 'Type the Capital…' : 'Type a Country…'} disabled={feedbackActive || run.session.phase === 'complete'} className="min-w-0 flex-1 bg-transparent pl-4 pr-1 py-3 text-base text-zinc-100 outline-none placeholder:text-zinc-600 disabled:opacity-50" />
            <VoiceAnswer answerKind={answerKind} answers={target ? [target.capital] : run.scopeCountries.filter(country => !run.session.recalledCountryIds.includes(country.id)).map(country => country.country)} attempt={run.session} paused={feedbackActive || run.session.phase === 'complete'} onAnswer={value => submit(value, true)} />
          </div>
          <button type="submit" data-primary-action disabled={!answer.trim() || feedbackActive || run.session.phase === 'complete'} className="rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40">Check</button>
        </form>
        {target && <button type="button" onClick={skipCapital} disabled={feedbackActive} className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40">Skip capital</button>}
        {!feedbackActive && run.session.phase !== 'complete' && <button type="button" onClick={finish} className="w-full rounded-xl border border-amber-500/50 bg-amber-500/10 px-3 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40">Finish &amp; reveal missing answers</button>}
      </div>
    </TaskDock>
  )

  return (
    <section className="space-y-3 animate-fade-in">
      <FreeRecallSessionRails run={run} onBackToSetup={onBackToSetup} />
      <FreeRecallSessionMapSurface task={task} map={map} feedbackOverlay={feedbackOverlay} dock={dock} mapMeta={<FreeRecallProgressMeta run={run} />} />
    </section>
  )
}

export function FreeRecallResultsView({ run, onRecallAgain, onChangeSetup, onExit }: { run: FreeRecallRun; onRecallAgain: () => void; onChangeSetup: () => void; onExit?: () => void }) {
  const missingCountries = getFreeRecallMissingCountryIds(run.session)
  const recalledCapitalIds = getFreeRecallRecalledCapitalIds(run.session)
  const missingCapitalIds = getFreeRecallMissingCapitalIds(run.session)
  const mapViewOptions = useMemo(() => getFreeRecallMapViewOptions(run), [run])
  const [mapView, setMapView] = useState<FreeRecallMapView>(() => getInitialFreeRecallMapView(mapViewOptions))
  useEffect(() => {
    if (mapView !== 'world' && !mapViewOptions.includes(mapView)) setMapView(getInitialFreeRecallMapView(mapViewOptions))
  }, [mapView, mapViewOptions])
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
        <div className="mt-3 space-y-2">
          <button type="button" data-primary-action onClick={onRecallAgain} className="w-full rounded-xl bg-cyan-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-cyan-500">Recall again</button>
          <button type="button" onClick={onChangeSetup} className="w-full rounded-lg border border-zinc-700 px-3 py-2.5 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">Change setup</button>
          {onExit && <button type="button" onClick={onExit} className="w-full rounded-lg border border-zinc-700 px-3 py-2.5 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">Back to Playground</button>}
        </div>
      </div>
    </TaskDock>
  )
  return (
    <section className="space-y-3 animate-fade-in" aria-labelledby="world-countries-free-recall-results-heading">
      <FreeRecallSessionMapSurface task={{ ...task, cue: <span id="world-countries-free-recall-results-heading">Free Recall results</span> }} map={<div className="space-y-2"><FreeRecallMapViewSelector options={mapViewOptions} value={mapView} onChange={setMapView} /><FreeRecallResultsMap run={run} mapView={mapView} /></div>} mapMeta={<span>Countries recalled: {run.session.recalledCountryIds.length} / {run.scopeCountries.length}{run.mode === 'countries-capitals' ? ` · Capitals recalled: ${recalledCapitalIds.length} / ${run.scopeCountries.length}` : ''}</span>} dock={summary} />
      <div className="sr-only">{missingCountries.length} Countries missed. {run.mode === 'countries-capitals' ? `${missingCapitalIds.length} Capitals missed.` : ''}</div>
    </section>
  )
}

function FreeRecallSessionMapSurface({ task, map, mapMeta, feedbackOverlay, dock }: { task: WorldCountriesActivityTask; map: ReactNode; mapMeta?: ReactNode; feedbackOverlay?: ReactNode; dock?: ReactNode }) {
  return <WorldCountriesMapActivitySurface task={task} map={map} mapMeta={mapMeta} feedbackOverlay={feedbackOverlay} dock={dock} dockPlacement="stacked" />
}

function FreeRecallActiveMap({ run, mapView }: { run: FreeRecallRun; mapView: FreeRecallMapView }) {
  const mapContinent = mapView === 'world' ? undefined : mapView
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

function FreeRecallResultsMap({ run, mapView }: { run: FreeRecallRun; mapView: FreeRecallMapView }) {
  const mapContinent = mapView === 'world' ? undefined : mapView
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

type FreeRecallMapView = 'world' | Continent

function getFreeRecallMapViewOptions(run: FreeRecallRun): readonly FreeRecallMapView[] {
  const continents = [...new Set(run.scopeCountries.map(country => country.continent))]
  return continents.length > 1 ? ['world', ...continents] : continents
}

function getInitialFreeRecallMapView(options: readonly FreeRecallMapView[]): FreeRecallMapView {
  return options.length === 1 ? options[0]! : 'world'
}

function FreeRecallMapViewSelector({ options, value, onChange }: { options: readonly FreeRecallMapView[]; value: FreeRecallMapView; onChange: (value: FreeRecallMapView) => void }) {
  if (options.length < 2) return null
  return <fieldset className="flex flex-wrap items-center justify-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/40 p-1" aria-label="Free Recall map view"><legend className="sr-only">Map view</legend>{options.map(option => <label key={option} className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${value === option ? 'bg-cyan-500/15 text-cyan-100' : 'text-zinc-400 hover:text-zinc-100'}`}><input type="radio" name="free-recall-map-view" value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />{option === 'world' ? 'World' : option}</label>)}</fieldset>
}

type FreeRecallFeedbackOutcome = 'exact' | 'fuzzy' | 'incorrect' | 'wrong-kind'

function createFeedback(outcome: FreeRecallFeedbackOutcome, canonicalAnswer: string, message: string, submittedAnswer: string): WorldCountriesAnswerFeedbackResult {
  return { outcome, canonicalAnswer, message, submittedAnswer }
}
