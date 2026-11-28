import type { ReactNode } from 'react'
import type { Country } from '@/features/world-countries/data/countries'
import { getRecallAnswerKindMistakeMessage } from '@/features/world-countries/learning/recallAnswerMatching'
import type { WorldCountriesAnswerKind } from '@/features/world-countries/ui/WorldCountriesAnswerSemantics'
import {
  isWorldCountriesTypedAnswerResolved,
  WorldCountriesTypedAnswer,
  type WorldCountriesTypedAnswerEvaluation,
  type WorldCountriesTypedAnswerRenderState,
} from '@/features/world-countries/ui/WorldCountriesTypedAnswer'

export interface SchedulerAnswerEvaluation {
  correct: boolean
  fuzzyMatch: boolean
  wrongAnswerKind?: boolean
  canonicalAnswer: string
}

export function evaluateMapLearningAnswer(
  evaluation: SchedulerAnswerEvaluation,
  answerKind: WorldCountriesAnswerKind,
  formatFeedback: () => string,
): WorldCountriesTypedAnswerEvaluation {
  return {
    outcome: evaluation.wrongAnswerKind ? 'wrong-kind' : evaluation.fuzzyMatch ? 'fuzzy' : evaluation.correct ? 'exact' : 'incorrect',
    canonicalAnswer: evaluation.canonicalAnswer,
    answerKind,
    message: evaluation.wrongAnswerKind
      ? getRecallAnswerKindMistakeMessage(answerKind === 'capital' ? 'country-to-capital' : 'capital-to-country')
      : formatFeedback(),
  }
}

export function StagedLearningTypedQuestion({
  country,
  promptKey,
  cueId,
  answerKind,
  evaluate,
  onSubmit,
  onRecordAnswer,
  orderedRepair = false,
  allowIncorrectSpellingPractice = false,
  children,
}: {
  country: Country
  promptKey: string
  cueId?: string
  answerKind: WorldCountriesAnswerKind
  evaluate: (answer: string) => WorldCountriesTypedAnswerEvaluation
  onSubmit: (correct: boolean, latencyMs: number) => void
  onRecordAnswer?: (country: Country, correct: boolean, latencyMs: number) => void
  orderedRepair?: boolean
  allowIncorrectSpellingPractice?: boolean
  children: (typed: WorldCountriesTypedAnswerRenderState) => ReactNode
}) {
  return (
    <WorldCountriesTypedAnswer
      promptKey={promptKey}
      cueId={cueId}
      answerKind={answerKind}
      correctAnswer={answerKind === 'capital' ? country.capital : country.country}
      allowIncorrectSpellingPractice={allowIncorrectSpellingPractice}
      evaluate={answer => {
        const evaluation = evaluate(answer)
        return orderedRepair && evaluation.outcome === 'incorrect'
          ? { ...evaluation, detail: 'The ordered repair traversal rewinds before the next clean pass.' }
          : evaluation
      }}
      onAnswer={(_answer, evaluation, latencyMs) => onRecordAnswer?.(
        country, isWorldCountriesTypedAnswerResolved(evaluation.outcome), latencyMs,
      )}
      onTransition={result => onSubmit(result.outcome !== 'incorrect', result.latencyMs)}
    >
      {children}
    </WorldCountriesTypedAnswer>
  )
}
