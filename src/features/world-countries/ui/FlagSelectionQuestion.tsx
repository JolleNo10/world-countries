import { useMemo, useRef, useState } from 'react'
import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { CountryFlag } from './CountryFlag'
import { useWorldCountriesAnswerFeedback, type WorldCountriesAnswerFeedbackResult } from './WorldCountriesAnswerFeedback'

export type FlagSelectionResult = { latencyMs: number } & (
  | { kind: 'selected'; selectedCountryId: CountryId; correct: boolean }
  | { kind: 'revealed'; selectedCountryId?: never; correct: false }
)

/** Mount with a distinct React key for each prompt. */
export function FlagSelectionQuestion({ country, options, countriesById, cueId, revealButtonClass, onAnswer, onFeedbackComplete, continueLabel }: {
  country: Country
  options: readonly CountryId[]
  countriesById: ReadonlyMap<CountryId, Country>
  cueId: string
  revealButtonClass: string
  onAnswer: (answer: FlagSelectionResult) => void
  onFeedbackComplete: () => void
  continueLabel?: string
}) {
  const [startedAt] = useState(() => performance.now())
  const answered = useRef(false)
  const [answer, setAnswer] = useState<FlagSelectionResult | null>(null)
  const feedback = useMemo<WorldCountriesAnswerFeedbackResult | null>(() => {
    if (!answer) return null
    return {
      outcome: answer.kind === 'revealed' ? 'revealed' : answer.correct ? 'exact' : 'incorrect',
      canonicalAnswer: country.country,
      message: answer.kind === 'selected' && !answer.correct
        ? `You selected ${countriesById.get(answer.selectedCountryId)?.country}. The correct flag is ${country.country}’s.`
        : undefined,
    }
  }, [answer, countriesById, country.country])
  const { feedbackOverlay } = useWorldCountriesAnswerFeedback({
    result: feedback,
    onContinue: onFeedbackComplete,
    continueLabel,
    floating: continueLabel ? 'center' : undefined,
  })

  function resolve(selectedCountryId?: CountryId) {
    if (answered.current || (selectedCountryId !== undefined && !options.includes(selectedCountryId))) return
    answered.current = true
    const latencyMs = performance.now() - startedAt
    const nextAnswer: FlagSelectionResult = selectedCountryId === undefined
      ? { kind: 'revealed', correct: false, latencyMs }
      : { kind: 'selected', selectedCountryId, correct: selectedCountryId === country.id, latencyMs }
    setAnswer(nextAnswer)
    onAnswer(nextAnswer)
  }

  return (
    <>
      <div className="relative">
        <div role="group" aria-labelledby={cueId} className="grid grid-cols-2 gap-2 sm:gap-4">
          {options.map((id, index) => {
            const correct = answer !== null && id === country.id
            const wrong = answer?.kind === 'selected' && !answer.correct && id === answer.selectedCountryId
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
        {continueLabel && feedbackOverlay}
      </div>
      {(!continueLabel || !answer) && <button type="button" disabled={answer !== null} onClick={() => resolve()} className={revealButtonClass}>Don&apos;t know</button>}
      {!continueLabel && feedbackOverlay}
    </>
  )
}
