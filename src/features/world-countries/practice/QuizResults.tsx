import { useMemo } from 'react'
import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { CountryFlag } from '@/features/world-countries/ui/CountryFlag'
import { QuizResultsFrame } from './QuizResultsFrame'
import { getPracticeMissedCountryIds, summarizePracticeAnswers, type PracticeRecallAnswer, type PracticeQuizRun } from './practiceRun'

export function QuizResults({ run, quizLabel = 'Quiz', answers, onRetryMissed, onNewQuiz, onChangeSetup }: {
  run: PracticeQuizRun
  quizLabel?: string
  answers: readonly PracticeRecallAnswer[]
  onRetryMissed: () => void
  onNewQuiz: () => void
  onChangeSetup: () => void
}) {
  const summary = summarizePracticeAnswers(answers)
  const missedCountryIds = getPracticeMissedCountryIds(run, answers)
  const answerByCountryId = useMemo(() => new Map<CountryId, PracticeRecallAnswer>(answers.map(answer => [answer.countryId, answer])), [answers])
  const countryById = useMemo(() => new Map(run.countries.map(country => [country.id, country])), [run.countries])
  const reviewHeading = run.skill === 'country-to-capital' ? 'Missed Capitals' : run.skill === 'capital-to-country' ? 'Missed Countries' : run.skill === 'flag-to-country' ? 'Missed Flag Questions' : 'Missed Flag Matches'

  return (
    <QuizResultsFrame challenge={quizLabel} scope={run.scopeLabel} correct={summary.correct} total={run.countryIds.length}
      onRetryMissed={onRetryMissed} onNewQuiz={onNewQuiz} onChangeSetup={onChangeSetup}>
      {missedCountryIds.length > 0 && (
        <section className="space-y-3" aria-labelledby="world-countries-recall-quiz-missed-heading">
          <div>
            <h2 id="world-countries-recall-quiz-missed-heading" className="text-lg font-bold text-zinc-100">{reviewHeading}</h2>
            <p className="mt-1 text-sm text-zinc-500">Review follows the order of this quiz run.</p>
          </div>
          <ol className="space-y-2">
            {missedCountryIds.map(countryId => {
              const country = countryById.get(countryId)
              const answer = answerByCountryId.get(countryId)
              if (!country || !answer) return null
              const selectedCountry = answer.selectedCountryId === undefined ? undefined : run.flagSelection?.activeCountriesById.get(answer.selectedCountryId)
              return <MissedQuizAnswer key={countryId} country={country} answer={answer} selectedCountry={selectedCountry} />
            })}
          </ol>
        </section>
      )}
    </QuizResultsFrame>
  )
}

function MissedQuizAnswer({ country, answer, selectedCountry }: {
  country: Country
  answer: PracticeRecallAnswer
  selectedCountry?: Country
}) {
  const flagQuestion = answer.skill === 'flag-to-country' || answer.skill === 'country-to-flag'
  return (
    <li className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      {flagQuestion ? (
        <div className="flex items-center gap-3 font-semibold text-zinc-100"><CountryFlag countryId={country.id} alt="" className="h-12 w-20 shrink-0" /><span>{country.country}</span></div>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><span className="font-semibold text-zinc-100">{country.country}</span><span className="font-semibold text-cyan-300">{country.capital}</span></div>
      )}
      {selectedCountry ? (
        <div className="mt-2 flex items-center gap-3 text-sm text-red-300"><CountryFlag countryId={selectedCountry.id} alt="" className="h-12 w-20 shrink-0" /><span>You selected {selectedCountry.country}</span></div>
      ) : (
        <p className="mt-2 text-sm text-red-300">{answer.outcome === 'revealed' ? "Didn't know" : `Your answer: ${answer.submittedAnswer || '—'}`}</p>
      )}
    </li>
  )
}