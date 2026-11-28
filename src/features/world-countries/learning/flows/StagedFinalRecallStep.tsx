import type { Continent, Country } from '@/features/world-countries/data/countries'
import type { OrderedRecallState } from '@/features/world-countries/learning/orderedRecallSession'
import { CountryLearningMap } from '@/features/world-countries/learning/CountryLearningMap'
import { TaskDock } from '@/features/world-countries/ui/MapSurface'
import { WorldCountriesMapActivitySurface, type WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import {
  WorldCountriesTypedAnswer,
  isWorldCountriesTypedAnswerResolved,
  type WorldCountriesTypedAnswerEvaluation,
} from '@/features/world-countries/ui/WorldCountriesTypedAnswer'
import { getWorldCountriesTaskHighlightFill, type WorldCountriesAnswerKind } from '@/features/world-countries/ui/WorldCountriesAnswerSemantics'
import { getRecallAnswerKindMistakeMessage } from '@/features/world-countries/learning/recallAnswerMatching'
import { useLearningMapPresentation } from './LearningMapSurface'
import type { SchedulerAnswerEvaluation } from './SchedulerPracticeStep'

export function StagedFinalRecallStep({
  continent,
  entries,
  ordered,
  stepLabel,
  showCountryName,
  answerKind,
  evaluateAnswer,
  formatFeedback,
  onSubmit,
  onRecordAnswer,
  onBack,
  onExit,
  surface = false,
  allowIncorrectSpellingPractice = false,
}: {
  continent: Continent
  entries: readonly Country[]
  ordered: OrderedRecallState<string>
  stepLabel: string
  showCountryName: boolean
  answerKind: WorldCountriesAnswerKind
  evaluateAnswer: (answer: string, country: Country) => SchedulerAnswerEvaluation
  formatFeedback: (evaluation: SchedulerAnswerEvaluation, country: Country) => string
  onSubmit: (correct: boolean) => void
  /** Report the one whole-scope free-recall answer for this Country as evidence. */
  onRecordAnswer?: (country: Country, correct: boolean, latencyMs: number) => void
  onBack: () => void
  onExit: () => void
  surface?: boolean
  allowIncorrectSpellingPractice?: boolean
}) {
  const current = entries.find(entry => entry.id === ordered.order[ordered.currentIndex])
  useLearningMapPresentation({
    cameraIntent: current ? { kind: 'subregion-learning', subregionId: current.subregionId } : { kind: 'default' },
    taskTargetCountryId: showCountryName ? null : current?.id ?? null,
    highlightedCountryId: current?.id ?? null,
    namedCountryId: showCountryName ? current?.id ?? null : null,
    showHighlightedNames: showCountryName,
    showHoverNames: true,
    ariaLabel: 'Highlighted Country for final recall',
  }, [current?.id, showCountryName])
  if (!current) return null
  const activityTask: WorldCountriesActivityTask = {
    direction: 'Final recall',
    cue: showCountryName ? current.country : answerKind === 'capital' ? `Capital of ${current.country}` : 'Name the country',
    sessionContext: ordered.mode === 'repair' ? 'Repair traversal' : stepLabel,
    answerKind,
    progress: { label: 'Country', current: ordered.currentIndex + 1, total: ordered.order.length },
  }

  return (
    <WorldCountriesTypedAnswer
      promptKey={`${ordered.currentIndex}-${current.id}`}
      answerKind={answerKind}
      correctAnswer={showCountryName ? current.capital : current.country}
      allowIncorrectSpellingPractice={allowIncorrectSpellingPractice}
      evaluate={answer => {
        const evaluation = evaluateAnswer(answer, current)
        return {
          outcome: evaluation.wrongAnswerKind ? 'wrong-kind' : evaluation.fuzzyMatch ? 'fuzzy' : evaluation.correct ? 'exact' : 'incorrect',
          canonicalAnswer: evaluation.canonicalAnswer,
          answerKind,
          message: evaluation.wrongAnswerKind
            ? getRecallAnswerKindMistakeMessage(answerKind === 'capital' ? 'country-to-capital' : 'capital-to-country')
            : formatFeedback(evaluation, current),
          detail: evaluation.wrongAnswerKind
            ? undefined
            : evaluation.correct ? undefined : 'The ordered repair traversal rewinds before the next clean pass.',
        } satisfies WorldCountriesTypedAnswerEvaluation
      }}
      onAnswer={(_answer, evaluation, latencyMs) => onRecordAnswer?.(
        current,
        isWorldCountriesTypedAnswerResolved(evaluation.outcome),
        latencyMs,
      )}
      onTransition={result => onSubmit(result.outcome !== 'incorrect')}
    >
      {typed => {
        const dock = (
          <TaskDock variant="form" answerKind={typed.feedbackActive ? undefined : answerKind}>
            {typed.input}
            {!surface && <div className="mt-3 flex gap-2"><button type="button" onClick={onBack} className="w-full rounded-[9px] border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-400 hover:text-zinc-200">Back to Final recall</button><button type="button" onClick={onExit} className="w-full rounded-[9px] border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-400 hover:text-zinc-200">Exit</button></div>}
          </TaskDock>
        )
        if (surface) return dock

        return (
          <div className="space-y-4 animate-fade-in">
            <WorldCountriesMapActivitySurface
              task={activityTask}
              map={<CountryLearningMap continent={continent} scopeCountries={entries} cameraIntent={{ kind: 'subregion-learning', subregionId: current.subregionId }} highlightFill={getWorldCountriesTaskHighlightFill(answerKind)} taskTargetCountryId={showCountryName ? null : current.id} highlightedCountryId={current.id} namedCountryId={showCountryName ? current.id : null} showHighlightedNames={showCountryName} showHoverNames ariaLabel="Highlighted Country for final recall" />}
              feedbackOverlay={typed.feedbackOverlay}
              dockPlacement="stacked"
              dock={dock}
            />
          </div>
        )
      }}
    </WorldCountriesTypedAnswer>
  )
}
