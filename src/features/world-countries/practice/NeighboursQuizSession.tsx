import { useVoiceSession } from '../ui/VoiceAnswerSession'
import { VoiceAnswer } from '../ui/VoiceAnswer'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { resolveCountryName } from '@/features/world-countries/learning/answerMatching'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { TaskDock } from '@/features/world-countries/ui/MapSurface'
import { getWorldCountriesTaskHighlightFill } from '@/features/world-countries/ui/WorldCountriesAnswerSemantics'
import { CORRECTION_FEEDBACK_DURATION_MS, SUCCESS_FEEDBACK_DURATION_MS, WorldCountriesAnswerFeedback, WorldCountriesFeedbackOverlay, type WorldCountriesAnswerFeedbackResult } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'
import { WorldCountriesMapActivitySurface, type WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import {
  applyNeighboursGuess,
  deriveNeighboursTargetProgress,
  getCurrentNeighboursTarget,
  isNeighboursTargetPerfect,
  NEIGHBOURS_SCORING_RULE,
  revealNeighboursRemaining,
  revealNeighboursMap,
  showNeighboursNumber,
  type NeighboursQuizRun,
  type NeighboursQuizSessionState,
} from './neighboursRun'
import { NeighboursQuizSessionTools, type NeighboursQuizMapState } from './NeighboursQuizSessionTools'
import { getQuizContinueLabel, QuizSessionFrame } from './QuizSessionFrame'

type NeighboursFeedback = WorldCountriesAnswerFeedbackResult | {
  outcome: 'already-found'
  countryName?: string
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

  const guessFeedback = feedback && feedback.outcome !== 'already-found' ? feedback : null

  const showNumber = useCallback(() => {
    onSessionChange(showNeighboursNumber(session))
  }, [onSessionChange, session])
  const showMap = useCallback(() => {
    onSessionChange(revealNeighboursMap(session))
  }, [onSessionChange, session])
  const revealRemaining = useCallback(() => {
    setFeedback(null)
    onSessionChange(revealNeighboursRemaining(session))
  }, [onSessionChange, session])
  const sessionTools = useMemo(() => target?.phase === 'active' ? (
    <NeighboursQuizSessionTools
      target={target}
      countryById={countryById}
      mapState={mapState}
      onShowNumber={showNumber}
      onShowMap={showMap}
      onRevealRemaining={revealRemaining}
    />
  ) : null, [countryById, mapState, revealRemaining, showMap, showNumber, target])
  const [voiceEnabled] = useVoiceSession()
  const autoAdvance = voiceEnabled && target != null && target.phase !== 'active'
  useEffect(() => {
    if (!autoAdvance || !target) return
    const duration = isNeighboursTargetPerfect(target) ? SUCCESS_FEEDBACK_DURATION_MS : CORRECTION_FEEDBACK_DURATION_MS
    const timer = window.setTimeout(onAdvance, duration)
    return () => window.clearTimeout(timer)
  }, [autoAdvance, target, onAdvance])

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
  const completed = session.targetIndex + Number(isCheckpoint)
  const correct = session.targets.slice(0, completed).filter(isNeighboursTargetPerfect).length
  const answerFeedback: WorldCountriesAnswerFeedbackResult | null = !isCheckpoint
    ? guessFeedback
    : isNeighboursTargetPerfect(target)
      ? { outcome: 'exact', canonicalAnswer: 'All neighbours found.', message: null }
      : target.phase === 'complete'
        ? { outcome: 'incorrect', canonicalAnswer: '', message: 'All neighbours found, with a hint or wrong guess.' }
        : { outcome: 'revealed', canonicalAnswer: 'Review this target.', message: null }

  const submit = (value: string, voice = false) => {
    const submittedAnswer = value.trim()
    if (!submittedAnswer || isCheckpoint || session.phase === 'complete') return
    const resolution = resolveCountryName(submittedAnswer, run.countries, { fuzzy: !voice && run.fuzzyMatching })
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
        message: result.outcome === 'found'
          ? resolution.kind === 'fuzzy'
            ? `Spelling: ${resolution.country?.country}. You typed: ${submittedAnswer}`
            : 'Correct.'
          : resolution.country
            ? `${resolution.country.country} is not a neighbour.`
            : resolution.kind === 'ambiguous' ? 'That Country answer is ambiguous.' : 'Country not recognized.',
        submittedAnswer,
      })
    }
    setAnswer('')
    onSessionChange(result.state)
    inputRef.current?.focus()
  }

  const task: WorldCountriesActivityTask = {
    cue: <span id="world-countries-neighbours-quiz-question">Name the countries that border {targetCountry.country}</span>,
    answerKind: 'country',
    showStandardProgress: target.showNumberUsed,
    progress: {
      label: 'Neighbours',
      current: progress.foundCount,
      total: progress.totalCount,
    },
  }
  const checkpointDock = (
    <TaskDock variant="checkpoint" tone={target.phase === 'complete' ? 'ready' : 'neutral'} contentSizing="contained">
      <div data-neighbours-checkpoint-content className="min-w-0 w-full max-w-full space-y-3">
        {guessFeedback?.outcome === 'fuzzy' && <p className="text-sm text-zinc-300">{guessFeedback.message}</p>}
        <div>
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
      </div>
    </TaskDock>
  )
  const answerDock = (
    <TaskDock variant="form">
      <div className="space-y-3">
        <form onSubmit={event => { event.preventDefault(); submit(answer) }} className="flex gap-2" autoComplete="off" data-np-autofill="off">
          <label className="sr-only" htmlFor="neighbours-answer">Recall answer</label>
          <div className="flex min-w-0 flex-1 items-center rounded-xl border border-zinc-700 bg-zinc-900 pr-1 focus-within:border-cyan-500 focus-within:ring-2 focus-within:ring-cyan-500/30">
            <input ref={inputRef} id="neighbours-answer" name="neighbours-answer" aria-describedby="world-countries-neighbours-quiz-question" value={answer} onChange={event => setAnswer(event.target.value)} autoComplete="off" data-np-autofill="off" spellCheck={false} autoCorrect="off" placeholder="Type your answer…" disabled={isCheckpoint} className="min-w-0 flex-1 bg-transparent pl-4 pr-1 py-3 text-base text-zinc-100 outline-none placeholder:text-zinc-600 disabled:opacity-50" />
            <VoiceAnswer answerKind="country" answers={progress.remainingIds.map(id => countryById.get(id)!.country)} attempt={session} paused={isCheckpoint} onAnswer={value => submit(value, true)} />
          </div>
          <button type="submit" disabled={!answer.trim() || isCheckpoint} className="rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40">Check</button>
        </form>
      </div>
    </TaskDock>
  )

  return (
    <QuizSessionFrame challenge={challengeLabel} scope={run.scopeLabel ?? 'World'} position={session.targetIndex + 1}
      total={run.questions.length} completed={completed} correct={correct} scoringRule={NEIGHBOURS_SCORING_RULE}
      tools={sessionTools} onExit={onExit}>
      {answerFeedback && <WorldCountriesAnswerFeedback
        result={answerFeedback}
        allowFuzzySpellingPractice={false}
        continueLabel={isCheckpoint && !autoAdvance ? getQuizContinueLabel(session.targetIndex + 1, run.questions.length) : undefined}
        onContinue={isCheckpoint && !autoAdvance ? onAdvance : undefined}
      />}
      {!isCheckpoint && feedback?.outcome === 'already-found' && (
        <WorldCountriesFeedbackOverlay>
          <p data-neighbours-informational-feedback role="status" className="rounded-xl border border-zinc-700 bg-zinc-900 px-5 py-3 text-center text-sm font-semibold text-zinc-300">
            Already found{feedback.countryName ? ` ${feedback.countryName}` : ''}.
          </p>
        </WorldCountriesFeedbackOverlay>
      )}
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
        dock={isCheckpoint ? checkpointDock : answerDock}
        dockPlacement="stacked"
      />
    </QuizSessionFrame>
  )
}
