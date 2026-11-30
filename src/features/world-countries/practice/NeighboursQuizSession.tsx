import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useRails } from '@/app/layout/PageLayoutContext'
import { resolveCountryName } from '@/features/world-countries/learning/answerMatching'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { TaskDock, useMapSurfacePresentation } from '@/features/world-countries/ui/MapSurface'
import { getWorldCountriesTaskHighlightFill } from '@/features/world-countries/ui/WorldCountriesAnswerSemantics'
import { useWorldCountriesAnswerFeedback } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'
import { WorldCountriesMapActivitySurface, type WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import type { WorldCountriesTypedAnswerResult } from '@/features/world-countries/ui/WorldCountriesTypedAnswer'
import {
  applyNeighboursGuess,
  deriveNeighboursTargetProgress,
  getCurrentNeighboursTarget,
  revealNeighboursRemaining,
  revealNeighboursMap,
  showNeighboursNumber,
  type NeighboursQuizRun,
  type NeighboursQuizSessionState,
} from './neighboursRun'
import { NeighboursQuizCheckpointRail, NeighboursQuizSessionTools, type NeighboursQuizMapState } from './NeighboursQuizSessionTools'

type NeighboursFeedback = WorldCountriesTypedAnswerResult | {
  outcome: 'already-found'
  countryName?: string
}

function NeighboursQuizMapMeta({ targetIndex, totalTargets }: {
  targetIndex: number
  totalTargets: number
}) {
  const presentation = useMapSurfacePresentation()
  return (
    <div data-neighbours-map-meta className="space-y-1">
      {presentation === 'standard' && <p>Question {targetIndex + 1} / {totalTargets}</p>}
      <p>Type every Country that shares a land border with the target.</p>
    </div>
  )
}

export function NeighboursQuizSession({ challengeLabel, run, session, onSessionChange, onAdvance, onExit }: {
  challengeLabel: string
  run: NeighboursQuizRun
  session: NeighboursQuizSessionState
  onSessionChange: (session: NeighboursQuizSessionState) => void
  onAdvance: () => void
  onExit?: () => void
}) {
  const target = getCurrentNeighboursTarget(session)
  const countryById = useMemo(() => new Map(run.countries.map(country => [country.id, country])), [run.countries])
  const targetCountry = target ? countryById.get(target.targetId) : undefined
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<NeighboursFeedback | null>(null)
  const [mapState, setMapState] = useState<NeighboursQuizMapState>('loading')
  const inputRef = useRef<HTMLInputElement>(null)
  const targetKey = target ? `${session.targetIndex}-${target.targetId}` : null

  useEffect(() => {
    setAnswer('')
    setFeedback(null)
    inputRef.current?.focus()
  }, [targetKey])

  const clearFeedback = useCallback(() => {
    setFeedback(null)
    inputRef.current?.focus()
  }, [])
  const answerFeedback = feedback && feedback.outcome !== 'already-found' ? feedback : null
  const { feedbackOverlay, feedbackActive } = useWorldCountriesAnswerFeedback({
    result: answerFeedback,
    onContinue: clearFeedback,
    allowFuzzySpellingPractice: false,
  })

  const showNumber = useCallback(() => {
    onSessionChange(showNeighboursNumber(session))
  }, [onSessionChange, session])
  const showMap = useCallback(() => {
    onSessionChange(revealNeighboursMap(session))
  }, [onSessionChange, session])
  const revealRemaining = useCallback(() => {
    onSessionChange(revealNeighboursRemaining(session))
  }, [onSessionChange, session])
  const advanceTarget = useCallback(() => {
    onAdvance()
  }, [onAdvance])

  const nextTargetLabel = session.targetIndex + 1 >= run.questions.length ? 'See results →' : 'Next Country →'
  const sessionTools = useMemo(() => target ? (
    <NeighboursQuizSessionTools
      target={target}
      countryById={countryById}
      mapState={mapState}
      onShowNumber={showNumber}
      onShowMap={showMap}
      onRevealRemaining={revealRemaining}
    />
  ) : null, [countryById, mapState, revealRemaining, showMap, showNumber, target])
  const checkpointRail = useMemo(() => target && target.phase !== 'active' ? (
    <NeighboursQuizCheckpointRail targetIndex={session.targetIndex} totalTargets={run.questions.length} />
  ) : null, [run.questions.length, session.targetIndex, target])
  const rails = useMemo(() => {
    if (!target) return {}
    const exitButton = onExit ? <button type="button" onClick={onExit} className="w-full rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">Exit Quiz</button> : null
    return target.phase === 'active'
      ? { right: <div className="space-y-3">{sessionTools}{exitButton}</div>, rightLabel: 'Session' }
      : { right: <div className="space-y-3">{checkpointRail}{exitButton}</div>, rightLabel: 'Checkpoint' }
  }, [checkpointRail, onExit, sessionTools, target])
  useRails(rails)

  if (!target || !targetCountry) return null

  const progress = deriveNeighboursTargetProgress(target)
  const visibleIds = new Set([target.targetId, ...progress.resolvedIds])
  const hiddenCountryIds = target.revealMapUsed
    ? []
    : run.countries.map(country => country.id).filter(countryId => !visibleIds.has(countryId))
  const countryColorsById = new Map([
    ...progress.foundIds.map(countryId => [countryId, '#22c55e'] as const),
    ...progress.revealedIds.map(countryId => [countryId, '#f97316'] as const),
  ])
  const namedCountryIds = [...new Set([target.targetId, ...progress.resolvedIds])]
  const isCheckpoint = target.phase !== 'active'

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const submittedAnswer = answer.trim()
    if (!submittedAnswer || isCheckpoint || session.phase === 'complete' || feedbackActive) return
    const resolution = resolveCountryName(submittedAnswer, run.countries, { fuzzy: run.fuzzyMatching })
    const result = applyNeighboursGuess(session, {
      countryId: resolution.country?.id,
      submittedAnswer,
    })
    if (result.outcome === 'already-found') {
      setFeedback({ outcome: 'already-found', countryName: resolution.country?.country })
    } else {
      setFeedback({
        outcome: result.outcome === 'found'
          ? resolution.kind === 'fuzzy' ? 'fuzzy' : 'exact'
          : 'incorrect',
        canonicalAnswer: resolution.country?.country ?? submittedAnswer,
        answerKind: 'country',
        message: result.outcome === 'found'
          ? result.outcome === 'found' && resolution.kind === 'fuzzy'
            ? `Spelling: ${resolution.country?.country}. You typed: ${submittedAnswer}`
            : 'Correct.'
          : resolution.country
            ? `${resolution.country.country} is not a neighbour.`
            : resolution.kind === 'ambiguous' ? 'That Country answer is ambiguous.' : 'Country not recognized.',
        submittedAnswer,
        promptKey: targetKey ?? `${session.targetIndex}-${target.targetId}`,
        latencyMs: 0,
      })
    }
    setAnswer('')
    onSessionChange(result.state)
    inputRef.current?.focus()
  }

  const task: WorldCountriesActivityTask = {
    direction: 'World Countries / Quiz · ' + challengeLabel,
    cue: <span id="world-countries-neighbours-quiz-question">Name the countries that border {targetCountry.country}</span>,
    answerKind: 'country',
    progress: {
      label: 'Neighbours',
      current: progress.foundCount,
      total: progress.totalCount,
    },
  }
  const checkpointDock = (
    <TaskDock variant="checkpoint" tone={target.phase === 'complete' ? 'ready' : 'neutral'} contentSizing="contained">
      <div data-neighbours-checkpoint-content className="min-w-0 w-full max-w-full space-y-3">
        <div>
          <p className="text-sm font-semibold text-zinc-100">{target.phase === 'complete' ? 'All neighbours found.' : 'Review this target.'}</p>
          <p className="mt-1 text-xs text-zinc-400">{progress.foundCount} / {progress.totalCount} named · {progress.revealedCount} revealed · {target.incorrectGuesses.length} incorrect guess{target.incorrectGuesses.length === 1 ? '' : 'es'}{progress.hintUses > 0 ? ` · ${progress.hintUses} hint${progress.hintUses === 1 ? '' : 's'} used` : ''}</p>
        </div>
        <ul className="flex min-w-0 max-w-full flex-wrap gap-2" aria-label="Resolved neighbours">
          {target.requiredNeighbourIds.map(countryId => {
            const named = progress.foundIds.includes(countryId)
            return <li key={countryId} className={`min-w-0 max-w-full break-words rounded-lg border px-2.5 py-1.5 text-xs ${named ? 'border-green-500/30 bg-green-500/10 text-green-100' : 'border-amber-500/30 bg-amber-500/10 text-amber-100'}`}>
              <span className="font-medium">{countryById.get(countryId)?.country ?? countryId}</span>
              <span className="ml-1.5 opacity-75">{named ? 'Named' : 'Revealed / missed'}</span>
            </li>
          })}
        </ul>
        <button type="button" data-primary-action autoFocus onClick={advanceTarget} className="w-full max-w-full rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">{nextTargetLabel}</button>
      </div>
    </TaskDock>
  )
  const answerDock = (
    <TaskDock variant="form">
      <div className="space-y-3">
        <form onSubmit={submit} className="flex gap-2" autoComplete="off" data-np-autofill="off">
          <label className="sr-only" htmlFor="neighbours-answer">Recall answer</label>
          <input ref={inputRef} id="neighbours-answer" name="neighbours-answer" aria-describedby="world-countries-neighbours-quiz-question" value={answer} onChange={event => setAnswer(event.target.value)} autoComplete="off" data-np-autofill="off" spellCheck={false} autoCorrect="off" placeholder="Type your answer…" disabled={isCheckpoint} className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-base text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/30 disabled:opacity-50" />
          <button type="submit" disabled={!answer.trim() || isCheckpoint} className="rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40">Check</button>
        </form>
        {feedback?.outcome === 'already-found' && <p data-neighbours-informational-feedback role="status" className="text-sm font-semibold text-zinc-300">Already found{feedback.countryName ? ` ${feedback.countryName}` : ''}.</p>}
      </div>
    </TaskDock>
  )

  return (
    <WorldCountriesMapActivitySurface
      task={task}
      map={
        <>
          <GeographyOverviewMap
            level="world"
            countryPopulation={run.countries}
            highlightedCountryIds={[target.targetId]}
            highlightFill={getWorldCountriesTaskHighlightFill('country')}
            countryColorsById={countryColorsById}
            hiddenCountryIds={hiddenCountryIds}
            hideCountriesOutsidePopulation
            namedCountryIds={namedCountryIds}
            cameraIntent={{ kind: 'target-neighbourhood', targetCountryId: target.targetId, contextCountryIds: target.requiredNeighbourIds }}
            interactive={false}
            onMapStateChange={setMapState}
            ariaLabel={`World map with ${targetCountry.country} highlighted for Neighbours Quiz`}
          />
          {mapState === 'error' && <p className="mt-2 text-center text-xs text-amber-300">The map is unavailable; continue with the typed Country prompt.</p>}
          <div className="sr-only" aria-live="polite">{progress.foundCount} neighbours named. {progress.revealedCount} neighbours revealed.</div>
        </>
      }
      mapMeta={<NeighboursQuizMapMeta targetIndex={session.targetIndex} totalTargets={run.questions.length} />}
      feedbackOverlay={feedbackOverlay}
      dock={isCheckpoint ? checkpointDock : answerDock}
      dockPlacement="stacked"
    />
  )
}
