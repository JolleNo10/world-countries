import { useCallback, useMemo, type ReactNode } from 'react'
import { useRails } from '@/app/layout/PageLayoutContext'
import type { CountryId } from '@/features/world-countries/data/countries'
import { evaluateRecallAnswer } from '@/features/world-countries/learning/recallAnswerEvaluation'
import { deriveRecallTaskPresentation } from '@/features/world-countries/learning/recallTaskPresentation'
import { getCurrentRecallStep, getRecallSessionTotalSteps, type RecallSessionState } from '@/features/world-countries/learning/recallSession'
import { CountryFlag } from '@/features/world-countries/ui/CountryFlag'
import { FlagSelectionQuestion } from '@/features/world-countries/ui/FlagSelectionQuestion'
import { WorldCountriesTypedAnswer } from '@/features/world-countries/ui/WorldCountriesTypedAnswer'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'
import { WorldCountriesSessionProgress } from '@/features/world-countries/ui/WorldCountriesActivity'
import type { PracticeFlagSelectionAnswer, PracticeQuizDirection, PracticeRecallAnswer, PracticeQuizRun } from './practiceRun'

const revealButtonClass = 'w-full rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-3 text-sm font-semibold text-zinc-300 hover:border-zinc-500 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-40'

export function RecallQuizSession({ challengeLabel, run, session, fuzzyMatching, correctCount, answeredCount, onAnswer, onAdvance, onExit }: {
  challengeLabel: string
  run: PracticeQuizRun
  session: RecallSessionState<PracticeQuizDirection>
  fuzzyMatching: boolean
  correctCount: number
  answeredCount: number
  onAnswer: (answer: PracticeRecallAnswer) => void
  onAdvance: (countryId: CountryId) => void
  onExit?: () => void
}) {
  const rails = useMemo(() => onExit ? ({
    right: <WorldCountriesPanel><button type="button" onClick={onExit} className="w-full rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">Exit Quiz</button></WorldCountriesPanel>,
    rightLabel: 'Quiz',
  }) : ({}), [onExit])
  useRails(rails)

  const step = getCurrentRecallStep(session)
  const countryId = step?.countryId
  const country = run.countries.find(candidate => candidate.id === countryId)
  const advance = useCallback(() => {
    if (countryId !== undefined) onAdvance(countryId)
  }, [countryId, onAdvance])
  if (!step || !country) return null

  const skill = step.skill
  const questionNumber = session.countryIndex + 1
  const totalQuestions = getRecallSessionTotalSteps(session)
  let question: string
  let controls: ReactNode

  if (skill === 'country-to-flag') {
    const options = run.flagSelection?.optionsByTarget.get(country.id)
    if (!run.flagSelection || !options) return null
    question = `Select the flag of ${country.country}.`
    controls = (
      <FlagSelectionQuestion
        key={country.id}
        country={country}
        options={options}
        countriesById={run.flagSelection.activeCountriesById}
        revealButtonClass={revealButtonClass}
        cueId="world-countries-recall-quiz-question"
        onAnswer={result => {
          const target = { countryId: country.id, skill } as const
          const answer: PracticeFlagSelectionAnswer = result.kind === 'revealed'
            ? { ...target, outcome: 'revealed' }
            : { ...target, outcome: result.correct ? 'exact' : 'incorrect', selectedCountryId: result.selectedCountryId }
          onAnswer(answer)
        }}
        onFeedbackComplete={advance}
      />
    )
  } else {
    const task = deriveRecallTaskPresentation(skill, country)
    const expectedAnswer = task.answerKind === 'capital' ? country.capital : country.country
    question = skill === 'country-to-capital'
      ? `What is the capital of ${country.country}?`
      : skill === 'capital-to-country'
        ? `What country is ${country.capital} the capital of?`
        : task.cue
    controls = (
      <WorldCountriesTypedAnswer
        key={country.id}
        promptKey={`${country.id}-${skill}`}
        answerKind={task.answerKind}
        correctAnswer={expectedAnswer}
        cueId="world-countries-recall-quiz-question"
        evaluate={answer => evaluateRecallAnswer({
          skill,
          answer,
          country,
          fuzzy: fuzzyMatching,
          expectedAnswer,
          answerKind: task.answerKind,
          countryCandidates: run.countries,
          capitalCandidates: run.countries.map(candidate => candidate.capital),
        })}
        onAnswer={(answer, evaluation) => {
          if (evaluation.outcome === 'wrong-kind') return
          onAnswer({ countryId: country.id, skill, outcome: evaluation.outcome, submittedAnswer: answer })
        }}
        reveal={{ canonicalAnswer: expectedAnswer, answerKind: task.answerKind, message: `The ${task.answerKind} is ${expectedAnswer}.` }}
        onTransition={advance}
      >
        {typed => (
          <>
            {typed.input}
            <button type="button" disabled={!typed.isAnswerable} onClick={() => {
              if (!typed.reveal()) return
              onAnswer({ countryId: country.id, skill, outcome: 'revealed' })
            }} className={revealButtonClass}>Don&apos;t know</button>
            {typed.feedbackOverlay}
          </>
        )}
      </WorldCountriesTypedAnswer>
    )
  }

  return (
    <section className="mx-auto w-full max-w-2xl space-y-6 py-8" aria-labelledby="world-countries-recall-quiz-question">
      <div className="space-y-2 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-violet-400" data-quiz-active-challenge>World Countries / Quiz · {challengeLabel}</p>
        <p className="text-sm font-semibold tabular-nums text-zinc-500">Question {questionNumber} / {totalQuestions}</p>
        <h1 id="world-countries-recall-quiz-question" className="text-3xl font-black text-zinc-100">{question}</h1>
      </div>
      {skill === 'flag-to-country' && <CountryFlag countryId={country.id} alt="Flag to identify" className="mx-auto h-44 w-full max-w-sm sm:h-60" />}
      <div className="space-y-3">
        <WorldCountriesSessionProgress progress={{ label: 'Accuracy', current: correctCount, total: answeredCount }} />
        {controls}
      </div>
    </section>
  )
}
