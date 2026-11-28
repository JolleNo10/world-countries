import { useMemo, useRef, useState } from 'react'
import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { CountryFlag } from '@/features/world-countries/ui/CountryFlag'
import { useWorldCountriesAnswerFeedback } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'
import type { PracticeFlagSelectionAnswer } from './practiceRun'

export function FlagQuizChoices({ country, options, countriesById, revealButtonClass, onAnswer, onAdvance }: {
  country: Country
  options: readonly CountryId[]
  countriesById: ReadonlyMap<CountryId, Country>
  revealButtonClass: string
  onAnswer: (answer: PracticeFlagSelectionAnswer) => void
  onAdvance: () => void
}) {
  const answered = useRef(false)
  const [answer, setAnswer] = useState<PracticeFlagSelectionAnswer | null>(null)
  const feedback = useMemo(() => {
    if (!answer) return null
    return {
      outcome: answer.outcome,
      canonicalAnswer: country.country,
      message: answer.selectedCountryId !== undefined && answer.outcome === 'incorrect'
        ? `You selected ${countriesById.get(answer.selectedCountryId)?.country}. The correct flag is ${country.country}’s.`
        : undefined,
    }
  }, [answer, countriesById, country.country])
  const { feedbackOverlay } = useWorldCountriesAnswerFeedback({ result: feedback, onContinue: onAdvance })

  function resolve(selectedCountryId?: CountryId) {
    if (answered.current || (selectedCountryId !== undefined && !options.includes(selectedCountryId))) return
    answered.current = true
    const target = { countryId: country.id, skill: 'country-to-flag' } as const
    const nextAnswer: PracticeFlagSelectionAnswer = selectedCountryId === undefined
      ? { ...target, outcome: 'revealed' }
      : { ...target, outcome: selectedCountryId === country.id ? 'exact' : 'incorrect', selectedCountryId }
    setAnswer(nextAnswer)
    onAnswer(nextAnswer)
  }

  return (
    <>
      <div role="group" aria-labelledby="world-countries-recall-quiz-question" className="grid grid-cols-2 gap-2 sm:gap-4">
        {options.map((id, index) => {
          const correct = answer !== null && id === country.id
          const wrong = answer?.outcome === 'incorrect' && id === answer.selectedCountryId
          const optionLabel = `Flag option ${index + 1}`
          const caption = correct ? 'Correct flag' : wrong ? `You selected ${countriesById.get(id)?.country}` : null
          return (
            <button
              key={id}
              type="button"
              autoFocus={index === 0}
              aria-label={caption ? `${optionLabel}. ${caption}` : optionLabel}
              disabled={answer !== null}
              onClick={() => resolve(id)}
              className={`min-w-0 rounded-xl border bg-zinc-900 p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:p-3 ${correct ? 'border-green-400 text-green-300' : wrong ? 'border-rose-400 text-rose-300' : 'border-zinc-700 enabled:hover:border-cyan-500'}`}
            >
              <CountryFlag countryId={id} alt="" className="h-24 sm:h-32" />
              {caption && <span className="mt-2 block text-sm font-semibold">{caption}</span>}
            </button>
          )
        })}
      </div>
      <button type="button" disabled={answer !== null} onClick={() => resolve()} className={revealButtonClass}>Don&apos;t know</button>
      {feedbackOverlay}
    </>
  )
}
