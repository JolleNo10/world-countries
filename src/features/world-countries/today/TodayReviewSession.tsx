import { useLayoutEffect, useRef, useState } from 'react'
import type { Country } from '@/features/world-countries/data/countries'
import { evaluateRecallAnswer } from '@/features/world-countries/learning/recallAnswerEvaluation'
import { recordCountryRecallAttempt } from '@/features/world-countries/learning/recallProgress'
import { deriveRecallTaskPresentation } from '@/features/world-countries/learning/recallTaskPresentation'
import { CountryLearningMap } from '@/features/world-countries/learning/CountryLearningMap'
import type { CountryFactCategory } from '@/features/world-countries/data/countryFacts'
import type { PreviousAnswerReference } from '@/features/world-countries/ui/PreviousAnswerFactsPanel'
import { TaskDock } from '@/features/world-countries/ui/MapSurface'
import { WorldCountriesMapActivitySurface, WorldCountriesTaskContext, type WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import { WorldCountriesFlagActivitySurface } from '@/features/world-countries/ui/WorldCountriesFlagActivitySurface'
import { getWorldCountriesTaskHighlightFill } from '@/features/world-countries/ui/WorldCountriesAnswerSemantics'
import {
  WorldCountriesTypedAnswer,
  isWorldCountriesTypedAnswerResolved,
} from '@/features/world-countries/ui/WorldCountriesTypedAnswer'
import {
  createWorldCountriesTodayReviewQueue,
  getCurrentWorldCountriesTodayReviewPrompt,
  getWorldCountriesTodayReviewStillNeedsWork,
  isWorldCountriesTodayReviewQueueComplete,
  submitWorldCountriesTodayReviewPrompt,
  type WorldCountriesTodayReviewQueueState,
} from './reviewQueue'
import { TodayReviewRails, type WorldCountriesGuidedRecallMode } from './TodayRails'
import type { WorldCountriesTodayReviewCandidate } from './todayPlan'
import {
  classifyWorldCountriesTodayReviewReason,
  worldCountriesTodayReviewReasonLabel,
} from './reviewReason'

export interface WorldCountriesTodayReviewCheckpoint {
  reviewed: number
  correctFirstTry: number
  recoveredOnRetry: number
  stillNeedsWork: number
}

export interface WorldCountriesTodayReviewCompletion {
  checkpoint: WorldCountriesTodayReviewCheckpoint
  mode: WorldCountriesGuidedRecallMode
}

export function TodayReviewSession({
  candidates,
  activeCountries,
  fuzzyMatching,
  mode = 'review',
  onDone,
  onExit,
}: {
  candidates: readonly WorldCountriesTodayReviewCandidate[]
  activeCountries: readonly Country[]
  fuzzyMatching: boolean
  mode?: WorldCountriesGuidedRecallMode
  onDone: (checkpoint: WorldCountriesTodayReviewCheckpoint) => void
  onExit: () => void
}) {
  const [queue, setQueue] = useState<WorldCountriesTodayReviewQueueState>(() => createWorldCountriesTodayReviewQueue(candidates))
  const [exiting, setExiting] = useState(false)
  const [previousResolvedAnswer, setPreviousResolvedAnswer] = useState<PreviousAnswerReference | null>(null)
  const lifecycle = useRef<{
    status: 'ready' | 'answered' | 'advancing' | 'exiting' | 'closed'
    cursor: number
    write: Promise<void> | null
  }>({ status: 'ready', cursor: 0, write: null })
  useLayoutEffect(() => {
    const session = lifecycle.current
    session.status = 'ready'
    return () => { session.status = 'closed' }
  }, [])
  const prompt = getCurrentWorldCountriesTodayReviewPrompt(queue)

  if (!prompt) return null
  const promptKey = String(queue.cursor)
  const { candidate } = prompt
  const country = candidate.country
  const skill = candidate.target.skill
  const presentation = deriveRecallTaskPresentation(skill, country)
  const { answerKind } = presentation
  const isLocationQuestion = skill === 'location-to-country'
  const isFlagQuestion = skill === 'flag-to-country'
  const expectedAnswer = answerKind === 'country' ? country.country : country.capital
  let cue = presentation.cue
  switch (skill) {
    case 'location-to-country': cue = 'Which country is this?'; break
    case 'country-to-capital': cue = `Capital of ${presentation.cue}`; break
  }
  const reviewReason = mode === 'consolidation'
    ? 'Weak spot to strengthen'
    : worldCountriesTodayReviewReasonLabel(
      classifyWorldCountriesTodayReviewReason(candidate),
      candidate.schedule.overdueDays,
    )
  const activityTask: WorldCountriesActivityTask = {
    ...presentation,
    cue,
    sessionContext: mode === 'consolidation' ? 'Weak-spot practice' : 'Guided review',
    reviewReason,
    progress: {
      label: mode === 'consolidation' ? 'Practice' : 'Review',
      current: queue.cursor + 1,
      total: queue.prompts.length,
    },
  }

  const finishOrAdvance = async (result: 'correct' | 'incorrect' | 'skip') => {
    const session = lifecycle.current
    const expectedStatus = result === 'skip' ? 'ready' : 'answered'
    if (session.status !== expectedStatus || session.cursor !== queue.cursor) return
    session.status = 'advancing'
    // Advancement serializes writes, so only the current prompt can have a pending write.
    await session.write
    if (session.status !== 'advancing') return

    if (result !== 'skip') {
      const category: CountryFactCategory = skill === 'location-to-country'
        ? 'country'
        : skill === 'country-to-capital' ? 'capital' : 'flag'
      setPreviousResolvedAnswer({ countryId: country.id, category, occurrence: session.cursor })
    }
    const nextQueue = submitWorldCountriesTodayReviewPrompt(queue, result)
    session.write = null
    session.cursor = nextQueue.cursor
    const complete = isWorldCountriesTodayReviewQueueComplete(nextQueue)
    session.status = complete ? 'closed' : 'ready'
    setQueue(nextQueue)
    if (complete) {
      onDone({
        reviewed: nextQueue.reviewed,
        correctFirstTry: nextQueue.correctFirstTry,
        recoveredOnRetry: nextQueue.recoveredOnRetry,
        stillNeedsWork: getWorldCountriesTodayReviewStillNeedsWork(nextQueue),
      })
    }
  }

  const exit = async () => {
    const session = lifecycle.current
    if (session.status === 'exiting' || session.status === 'closed') return
    session.status = 'exiting'
    setExiting(true)
    await session.write
    if (session.status !== 'exiting') return
    session.status = 'closed'
    onExit()
  }

  return (
    <>
      <TodayReviewRails
        continent={country.continent}
        subregion={country.subregion}
        promptKind={prompt.kind}
        cursor={queue.cursor}
        promptCount={queue.prompts.length}
        blockSize={candidates.length}
        reviewed={queue.reviewed}
        reviewReason={reviewReason}
        mode={mode}
        previousAnswer={previousResolvedAnswer?.countryId === country.id ? null : previousResolvedAnswer}
        onExit={() => { void exit() }}
      />
      <WorldCountriesTypedAnswer
        promptKey={promptKey}
        answerKind={answerKind}
        correctAnswer={expectedAnswer}
        evaluate={answer => evaluateRecallAnswer({
          skill,
          answer,
          country,
          fuzzy: fuzzyMatching,
          expectedAnswer,
          answerKind,
          countryCandidates: activeCountries,
          capitalCandidates: activeCountries.map(entry => entry.capital),
          incorrectMessage: `The correct answer is ${expectedAnswer}.`,
        })}
        onAnswer={(_answer, evaluation, latencyMs) => {
          const session = lifecycle.current
          if (session.status !== 'ready' || session.cursor !== queue.cursor) return
          session.status = 'answered'
          session.write = recordCountryRecallAttempt(country.id, skill, {
            at: Date.now(),
            ok: isWorldCountriesTypedAnswerResolved(evaluation.outcome),
            ms: latencyMs,
            evidenceKind: 'recall',
            attemptType: mode === 'consolidation' ? 'strengthen' : 'review',
          }).catch(() => undefined)
        }}
        onTransition={result => {
          if (result.promptKey === promptKey) {
            return finishOrAdvance(result.outcome === 'incorrect' ? 'incorrect' : 'correct')
          }
        }}
      >
        {typed => {
          const dock = !exiting && (
            <TaskDock variant="form" answerKind={typed.feedbackActive ? undefined : answerKind}>
              {typed.input}
              {typed.isAnswerable && prompt.kind === 'retry' && (
                <button type="button" onClick={() => { void finishOrAdvance('skip') }} className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">
                  Skip for now
                </button>
              )}
            </TaskDock>
          )
          if (isFlagQuestion) {
            return (
              <WorldCountriesFlagActivitySurface task={activityTask} countryId={country.id} feedbackOverlay={typed.feedbackOverlay} answerDock={dock} />
            )
          }

          const answerResolved = isWorldCountriesTypedAnswerResolved(typed.outcome)
          const map = (
            <div className="relative">
              <CountryLearningMap
                continent={country.continent}
                scopeCountries={activeCountries}
                cameraIntent={{ kind: 'subregion-learning', subregionId: country.subregionId }}
                highlightFill={getWorldCountriesTaskHighlightFill(answerKind)}
                taskTargetCountryId={isLocationQuestion ? country.id : null}
                highlightedCountryId={country.id}
                namedCountryId={answerResolved || !isLocationQuestion ? country.id : null}
                showHighlightedNames={Boolean(answerResolved || !isLocationQuestion)}
                showHoverNames={false}
                ariaLabel={isLocationQuestion && !typed.feedbackActive
                  ? 'Map showing the selected location for guided recall without the Country name revealed'
                  : `Map with ${country.country} highlighted for guided recall`}
              />
            </div>
          )
          return (
            <WorldCountriesMapActivitySurface
              task={activityTask}
              map={map}
              feedbackOverlay={typed.feedbackOverlay}
              dock={dock}
              dockPlacement="stacked"
              className="animate-fade-in"
            />
          )
        }}
      </WorldCountriesTypedAnswer>
    </>
  )
}
