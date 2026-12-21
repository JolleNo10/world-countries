import { useEffect, useMemo, useRef, useState } from 'react'
import type { AnswerMode } from '@/core/types'
import { MultipleChoice } from '@/core/ui/MultipleChoice'
import { RecallFeedback } from '@/core/ui/RecallFeedback'
import { shuffleItems } from '@/core/shuffleItems'
import type { Country } from '@/features/world-countries/data/countries'
import { classifyRecallAnswer, type RecallAnswerMatchKind } from '@/features/world-countries/learning/recallAnswerMatching'
import { evaluateRecallAnswer } from '@/features/world-countries/learning/recallAnswerEvaluation'
import type { RecallSkill } from '@/features/world-countries/learning/recallTargets'
import { CountryLearningMap } from '@/features/world-countries/learning/CountryLearningMap'
import type { WorldCountriesMapCameraIntent } from '@/features/world-countries/maps/cameraIntent'
import { TaskDock } from '@/features/world-countries/ui/MapSurface'
import { WorldCountriesMapActivitySurface, type WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import { WorldCountriesFlagActivitySurface } from '@/features/world-countries/ui/WorldCountriesFlagActivitySurface'
import { getWorldCountriesTaskHighlightFill, type WorldCountriesAnswerKind } from '@/features/world-countries/ui/WorldCountriesAnswerSemantics'
import { isWorldCountriesTypedAnswerResolved, WorldCountriesTypedAnswer } from '@/features/world-countries/ui/WorldCountriesTypedAnswer'
import { getDrillSelectionScopeLabel, type WorldCountriesDrillSelection } from './drillSelection'
import { DrillSessionRails } from './DrillSessionRails'
import { getDrillModeDefinition } from './drillModes'
import type { WorldCountriesProficiencySelection } from './drillProficiencyScope'
import { deriveDrillSessionProgress } from './drillSessionProgress'
import { deriveRecallTaskPresentation, type WorldCountriesRecallTaskPresentation } from '@/features/world-countries/learning/recallTaskPresentation'
import {
  getCurrentDrillStep,
  type DrillAnswerRecord,
  type DrillSessionState,
} from './drillSessionState'
import { SUCCESS_FEEDBACK_DURATION_MS, CORRECTION_FEEDBACK_DURATION_MS } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'

const now = () => typeof performance === 'undefined' ? Date.now() : performance.now()

interface StepFeedback {
  answer: string
  correct: boolean
  match: RecallAnswerMatchKind
  expectedAnswer: string
  answerKind: WorldCountriesAnswerKind
}

function answerValues(skill: RecallSkill, entries: readonly Country[]): string[] {
  return entries.map(entry => skill === 'country-to-capital' ? entry.capital : entry.country)
}

function buildChoiceOptions(expected: string, values: readonly string[]): string[] {
  const alternatives = [...new Set(values.filter(value => value !== expected))]
  return shuffleItems([expected, ...shuffleItems(alternatives).slice(0, 3)])
}

export function DrillSession({
  answerMode,
  fuzzyMatching,
  state,
  selection,
  scopeLabel,
  entries,
  onAnswer,
  onContinueStep,
  onExit,
  proficiencySelection = [],
}: {
  answerMode: AnswerMode
  fuzzyMatching: boolean
  state: DrillSessionState
  selection: WorldCountriesDrillSelection
  scopeLabel?: string
  entries: readonly Country[]
  onAnswer: (record: DrillAnswerRecord) => void
  onContinueStep: (correct: boolean, stepKey: string) => void
  onExit: () => void
  proficiencySelection?: WorldCountriesProficiencySelection
}) {
  const step = getCurrentDrillStep(state)
  const [feedback, setFeedback] = useState<StepFeedback | null>(null)
  const [mnemonicOpenFor, setMnemonicOpenFor] = useState<string | null>(null)
  const [assistedFor, setAssistedFor] = useState<string | null>(null)
  const startedAtRef = useRef(now())
  const stepKey = step ? `${step.countryId}-${step.skill}` : null
  const mnemonicOpen = stepKey !== null && mnemonicOpenFor === stepKey
  const assisted = stepKey !== null && assistedFor === stepKey

  useEffect(() => {
    setFeedback(null)
    setMnemonicOpenFor(null)
    setAssistedFor(null)
    startedAtRef.current = now()
  }, [stepKey])

  useEffect(() => {
    if (!feedback || feedback.match === 'fuzzy' || mnemonicOpen) return
    const timer = window.setTimeout(() => {
      setFeedback(null)
      onContinueStep(feedback.correct, stepKey ?? '')
    }, feedback.correct ? SUCCESS_FEEDBACK_DURATION_MS : CORRECTION_FEEDBACK_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [feedback, mnemonicOpen, onContinueStep, stepKey])

  const country = step ? entries.find(entry => entry.id === step.countryId) : undefined
  const countryById = useMemo(() => new Map(entries.map(entry => [entry.id, entry])), [entries])
  const scopeCountries = useMemo(
    () => state.countryIds
      .map(countryId => countryById.get(countryId))
      .filter((entry): entry is Country => entry !== undefined),
    [state.countryIds, countryById],
  )
  const capitalCandidates = useMemo(
    () => scopeCountries.map(entry => entry.capital),
    [scopeCountries],
  )
  const currentContinentMapCountries = useMemo(
    () => entries.filter(entry => entry.continent === country?.continent),
    [entries, country],
  )
  const answerOptions = useMemo(() => {
    if (!step) return []
    const expected = country && step.skill === 'country-to-capital' ? country.capital : country?.country
    return expected ? buildChoiceOptions(expected, answerValues(step.skill, entries)) : []
  }, [country, entries, step])

  if (!step || !country) return null

  const expectedAnswer = step.skill === 'country-to-capital' ? country.capital : country.country
  const task: WorldCountriesRecallTaskPresentation = deriveRecallTaskPresentation(step.skill, country)
  const answerKind = task.answerKind
  const isLocationQuestion = step.skill === 'location-to-country'
  const isFlagRecall = step.skill === 'flag-to-country'
  const isTypedRecall = isFlagRecall || answerMode === 'typing'
  const mapCameraIntent: WorldCountriesMapCameraIntent = { kind: 'subregion-learning', subregionId: country.subregionId }

  const submit = (answer: string) => {
    if (feedback) return
    const match = classifyRecallAnswer(step.skill, answer, country, {
      fuzzy: fuzzyMatching,
      countryCandidates: scopeCountries,
      capitalCandidates,
    })
    const correct = match === 'exact' || match === 'fuzzy'
    const elapsed = Math.max(0, now() - startedAtRef.current)
    setFeedback({ answer, correct, match, expectedAnswer, answerKind })
    onAnswer({
      countryId: step.countryId,
      skill: step.skill,
      answer,
      correct,
      at: Date.now(),
      ms: elapsed,
      evidenceKind: answerMode === 'typing' ? 'recall' : 'recognition',
      ...(assisted ? { assisted: true } : {}),
    })
  }

  const feedbackText = feedback
    ? feedback.correct
      ? feedback.match === 'fuzzy'
        ? `Correct. The canonical answer is ${feedback.expectedAnswer}.`
        : 'Correct.'
      : `The correct ${feedback.answerKind} is ${feedback.expectedAnswer}.`
    : null
  const displayedFeedback = feedback
  const highlightedCountryId = country.id
  const namedCountryId = isLocationQuestion ? (feedback ? country.id : null) : country.id
  const resolvedScopeLabel = scopeLabel ?? getDrillSelectionScopeLabel(selection, entries)
  const progress = deriveDrillSessionProgress(state)
  const activityTask: WorldCountriesActivityTask = {
    direction: task.direction,
    cue: task.cue,
    sessionContext: (
      <div className="flex items-center justify-between gap-3">
        <span className="text-zinc-300">{resolvedScopeLabel} {'\u00b7'} {getDrillModeDefinition(state.mode).label}</span>
        <button type="button" onClick={onExit} className="shrink-0 rounded-md border border-zinc-700 px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:border-zinc-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
          Exit Drill
        </button>
      </div>
    ),
    answerKind,
    progress: {
      label: 'Country',
      current: progress.countryPosition,
      total: progress.totalCountries,
      percent: progress.progressPercent,
    },
  }

  const rails = <DrillSessionRails
    selection={selection}
    scopeLabel={resolvedScopeLabel}
    proficiencySelection={proficiencySelection}
    mode={state.mode}
    state={state}
    entries={entries}
    mnemonicOpen={mnemonicOpen}
    onOpenMnemonic={() => {
      if (!stepKey) return
      setMnemonicOpenFor(stepKey)
      setAssistedFor(stepKey)
    }}
    onCloseMnemonic={() => setMnemonicOpenFor(null)}
  />

  if (isTypedRecall) {
    return (
      <WorldCountriesTypedAnswer
        promptKey={`${step.countryId}-${step.skill}`}
        answerKind={answerKind}
        correctAnswer={expectedAnswer}
        allowIncorrectSpellingPractice={false}
        evaluate={answer => evaluateRecallAnswer({
          skill: step.skill,
          answer,
          country,
          fuzzy: fuzzyMatching,
          expectedAnswer,
          answerKind,
          countryCandidates: scopeCountries,
          capitalCandidates,
        })}
        onAnswer={(answer, evaluation, latencyMs) => {
          onAnswer({
            countryId: step.countryId,
            skill: step.skill,
            answer,
            correct: evaluation.outcome === 'exact' || evaluation.outcome === 'fuzzy',
            at: Date.now(),
            ms: latencyMs,
            evidenceKind: 'recall',
            ...(assisted ? { assisted: true } : {}),
          })
        }}
        onTransition={result => onContinueStep(result.outcome !== 'incorrect', stepKey ?? '')}
      >
        {typed => (
          <>
            {rails}
            {isFlagRecall ? <WorldCountriesFlagActivitySurface
              task={activityTask}
              countryId={country.id}
              feedbackOverlay={typed.feedbackOverlay}
              answerDock={(
                <TaskDock variant="form" answerKind={typed.feedbackActive ? undefined : answerKind}>
                  <section className="space-y-3">{typed.input}</section>
                </TaskDock>
              )}
            /> : <WorldCountriesMapActivitySurface
              task={activityTask}
              map={(
                <CountryLearningMap
                  continent={country.continent}
                  scopeCountries={currentContinentMapCountries}
                  highlightFill={getWorldCountriesTaskHighlightFill(answerKind)}
                  taskTargetCountryId={isLocationQuestion ? country.id : null}
                  highlightedCountryId={country.id}
                  namedCountryId={isLocationQuestion ? (isWorldCountriesTypedAnswerResolved(typed.outcome) ? country.id : null) : country.id}
                  showHighlightedNames={isLocationQuestion ? isWorldCountriesTypedAnswerResolved(typed.outcome) : true}
                  cameraIntent={mapCameraIntent}
                  ariaLabel={isLocationQuestion && !typed.outcome
                    ? 'Map showing the selected location for recall without the Country name revealed'
                    : `Map with ${country.country} highlighted for Drill recall`}
                />
              )}
              feedbackOverlay={typed.feedbackOverlay}
              dockPlacement="stacked"
              dock={(
                <TaskDock variant="form" answerKind={typed.feedbackActive ? undefined : answerKind}>
                  <section className="space-y-3">
                    {typed.input}
                  </section>
                </TaskDock>
              )}
            />}
          </>
        )}
      </WorldCountriesTypedAnswer>
    )
  }

  return (
    <>
      {rails}
            <WorldCountriesMapActivitySurface
              task={activityTask}
              map={(
                <div className="relative">
                  <CountryLearningMap
                    continent={country.continent}
                    scopeCountries={currentContinentMapCountries}
                    highlightFill={getWorldCountriesTaskHighlightFill(answerKind)}
                    taskTargetCountryId={isLocationQuestion ? country.id : null}
                    highlightedCountryId={highlightedCountryId}
                    namedCountryId={namedCountryId}
                    showHighlightedNames={Boolean(namedCountryId)}
                    cameraIntent={mapCameraIntent}
                    ariaLabel={isLocationQuestion && !feedback
                      ? 'Map showing the selected location for recall without the Country name revealed'
                      : `Map with ${country.country} highlighted for Drill recall`}
                  />
                  {displayedFeedback && <RecallFeedback correct={displayedFeedback.correct} message={feedbackText} />}
                </div>
              )}
              dockPlacement="attached"
              dock={(
          <TaskDock variant="navigation">
            <section className="space-y-3">
            {answerMode === 'multiple-choice' ? (
              <MultipleChoice
                key={`${step.countryId}-${step.skill}`}
                options={answerOptions}
                correctAnswer={expectedAnswer}
                onAnswer={submit}
                answered={feedback?.answer ?? null}
              />
            ) : null}
            </section>
          </TaskDock>
              )}
            />
    </>
  )
}
