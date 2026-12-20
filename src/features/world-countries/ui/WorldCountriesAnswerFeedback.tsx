import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { WorldCountriesTypedAnswerResult } from './WorldCountriesTypedAnswer'
import { SpellingPracticeControls } from './MiniSpellingPractice'

export type WorldCountriesAnswerFeedbackResult = Pick<WorldCountriesTypedAnswerResult,
  'outcome' | 'canonicalAnswer' | 'message' | 'detail' | 'submittedAnswer'>

export const SUCCESS_FEEDBACK_DURATION_MS = 500
export const CORRECTION_FEEDBACK_DURATION_MS = 1800

type FloatingFeedbackPlacement = 'below' | 'center'

export function useWorldCountriesAnswerFeedback({
  result,
  onContinue,
  allowIncorrectSpellingPractice = false,
  allowFuzzySpellingPractice = true,
  continueLabel,
  floating,
}: {
  result: WorldCountriesAnswerFeedbackResult | null
  onContinue: () => void
  allowIncorrectSpellingPractice?: boolean
  allowFuzzySpellingPractice?: boolean
  continueLabel?: string
  floating?: FloatingFeedbackPlacement
}): {
  feedbackOverlay: ReactNode | null
  feedbackActive: boolean
} {
  const spellingPracticeAvailable = result !== null && isSpellingPracticeAvailable(result, allowIncorrectSpellingPractice, allowFuzzySpellingPractice)

  useEffect(() => {
    if (!result || spellingPracticeAvailable || continueLabel) return
    const timer = window.setTimeout(onContinue, getFeedbackDuration(result))
    return () => window.clearTimeout(timer)
  }, [continueLabel, onContinue, result, spellingPracticeAvailable])

  const feedbackOverlay = useMemo(() => result && (
    <WorldCountriesAnswerFeedback
      result={result}
      allowIncorrectSpellingPractice={allowIncorrectSpellingPractice}
      allowFuzzySpellingPractice={allowFuzzySpellingPractice}
      onContinue={onContinue}
      floating={floating}
      continueLabel={continueLabel}
    />
  ), [allowFuzzySpellingPractice, allowIncorrectSpellingPractice, continueLabel, floating, onContinue, result])

  return { feedbackOverlay, feedbackActive: result !== null }
}

function isSpellingPracticeAvailable(
  result: WorldCountriesAnswerFeedbackResult,
  allowIncorrectSpellingPractice: boolean,
  allowFuzzySpellingPractice: boolean,
): boolean {
  return (allowFuzzySpellingPractice && result.outcome === 'fuzzy')
    || (allowIncorrectSpellingPractice && result.outcome === 'incorrect')
}

function getFeedbackDuration(result: WorldCountriesAnswerFeedbackResult): number {
  return result.outcome === 'exact' || result.outcome === 'fuzzy'
    ? SUCCESS_FEEDBACK_DURATION_MS
    : CORRECTION_FEEDBACK_DURATION_MS
}

const feedbackShellClass = `
  w-full max-w-[420px]
  max-h-full
  overflow-y-auto
  rounded-[22px]
  border
  px-5 py-[18px]
  text-center
  backdrop-blur-[18px]
  backdrop-saturate-125
  shadow-[0_20px_75px_rgba(0,0,0,0.34)]
  animate-world-answer-feedback-in
`

const feedbackToneClass = {
  exact: `
    border-green-300/30
    bg-[rgba(10,20,16,0.42)]
    shadow-[0_20px_75px_rgba(0,0,0,0.34),0_0_60px_rgba(74,222,128,0.10)]
  `,
  fuzzy: `
    border-amber-300/30
    bg-[rgba(24,18,10,0.46)]
    shadow-[0_20px_75px_rgba(0,0,0,0.34),0_0_60px_rgba(251,191,36,0.08)]
  `,
  incorrect: `
    border-rose-400/30
    bg-[rgba(26,14,18,0.46)]
    shadow-[0_20px_75px_rgba(0,0,0,0.34),0_0_60px_rgba(251,113,133,0.08)]
  `,
  revealed: `
    border-amber-300/25
    bg-[rgba(24,18,10,0.44)]
    shadow-[0_20px_75px_rgba(0,0,0,0.34),0_0_52px_rgba(251,191,36,0.06)]
  `,
  'wrong-kind': `
    border-zinc-400/25
    bg-[rgba(24,24,27,0.46)]
    shadow-[0_20px_75px_rgba(0,0,0,0.34),0_0_52px_rgba(161,161,170,0.05)]
  `,
} as const

const titleClass = {
  exact: 'text-green-50',
  fuzzy: 'text-amber-50',
  incorrect: 'text-rose-50',
  revealed: 'text-amber-50',
  'wrong-kind': 'text-zinc-100',
} as const

const secondaryClass = {
  exact: 'text-green-200/80',
  fuzzy: 'text-amber-200',
  incorrect: 'text-rose-200',
  revealed: 'text-amber-200',
  'wrong-kind': 'text-zinc-300',
} as const

const iconClass = {
  exact: 'border-green-300/35 bg-green-500/15 text-green-200',
  fuzzy: 'border-amber-300/30 bg-amber-400/10 text-amber-200',
  incorrect: 'border-rose-300/30 bg-rose-400/10 text-rose-200',
  revealed: 'border-amber-300/30 bg-amber-400/10 text-amber-200',
  'wrong-kind': 'border-zinc-400/25 bg-zinc-400/10 text-zinc-200',
} as const

export function WorldCountriesAnswerFeedback({ result, onContinue, allowIncorrectSpellingPractice = false, allowFuzzySpellingPractice = true, inline = false, floating, continueLabel }: {
  result: WorldCountriesAnswerFeedbackResult
  onContinue?: () => void
  allowIncorrectSpellingPractice?: boolean
  allowFuzzySpellingPractice?: boolean
  inline?: boolean
  floating?: FloatingFeedbackPlacement
  continueLabel?: string
}) {
  const { outcome } = result
  const [practiceOpen, setPracticeOpen] = useState(false)
  const spellingPracticeAvailable = Boolean(onContinue) && isSpellingPracticeAvailable(result, allowIncorrectSpellingPractice, allowFuzzySpellingPractice)
  const interactive = spellingPracticeAvailable || Boolean(continueLabel)
  const title = outcome === 'exact' || outcome === 'fuzzy'
    ? 'Correct'
    : outcome === 'incorrect'
      ? 'Incorrect'
      : outcome === 'wrong-kind'
        ? 'Try again'
        : 'Answer revealed'
  const icon = outcome === 'exact' || outcome === 'fuzzy' ? '✓' : outcome === 'incorrect' ? '×' : outcome === 'wrong-kind' ? '↺' : '↗'
  const statusText = outcome === 'wrong-kind'
    ? typeof result.message === 'string' ? result.message : 'Try the requested answer type.'
    : outcome === 'incorrect'
    ? `Incorrect.${typeof result.message === 'string' ? ` ${result.message}` : ''}`
    : outcome === 'revealed'
      ? `Answer revealed. ${result.canonicalAnswer}`
      : outcome === 'fuzzy'
        ? `Correct. Spelling: ${result.canonicalAnswer}. You typed: ${result.submittedAnswer ?? ''}`
        : `Correct. ${result.canonicalAnswer}`
  const spellingPracticeControls = spellingPracticeAvailable && onContinue && (
    <SpellingPracticeControls
      answer={result.canonicalAnswer}
      practiceOpen={practiceOpen}
      onPracticeOpenChange={setPracticeOpen}
      onContinue={onContinue}
      continueLabel={continueLabel}
    />
  )

  const panel = (
    <section
      data-world-answer-feedback
      data-world-answer-outcome={outcome}
      aria-label={`${title} answer feedback`}
      className={`${inline ? 'w-full rounded-xl border px-4 py-3 text-left' : feedbackShellClass} ${interactive ? 'pointer-events-auto' : ''} ${feedbackToneClass[outcome]}`}
    >
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{statusText}</span>
      {!inline && <div aria-hidden="true" className={`mx-auto mb-2 grid size-12 place-items-center rounded-full border text-2xl font-black animate-world-answer-feedback-icon ${iconClass[outcome]}`}>
        {icon}
      </div>}
      <div className={`text-[18px] font-extrabold ${titleClass[outcome]}`}>{title}</div>

      {outcome === 'exact' && (
        <div className={`mt-0.5 text-[13px] ${secondaryClass[outcome]}`}>{result.canonicalAnswer}</div>
      )}

      {outcome === 'fuzzy' && (
        <>
          {!practiceOpen && (
            <div data-fuzzy-answer-comparison>
              <div className={`mt-0.5 text-[13px] ${secondaryClass[outcome]}`}>
                Spelling: <strong>{result.canonicalAnswer}</strong>
              </div>
              <div className="mt-1.5 text-xs text-zinc-300">
                <span className="text-zinc-500">You typed:</span>{' '}
                {result.submittedAnswer}
              </div>
            </div>
          )}
          {spellingPracticeControls}
        </>
      )}

      {outcome === 'incorrect' && (
        <>
          {(!spellingPracticeAvailable || !practiceOpen) && (
            <>
              <div className={`mt-0.5 text-[13px] ${secondaryClass[outcome]}`}>
                {result.message ?? 'Try again.'}
              </div>
              {result.detail && <div className="mt-1.5 text-xs text-zinc-300">{result.detail}</div>}
            </>
          )}
          {spellingPracticeControls}
        </>
      )}

      {outcome === 'revealed' && (
        <div className={`mt-0.5 text-[13px] ${secondaryClass[outcome]}`}>
          <strong>{result.canonicalAnswer}</strong>
        </div>
      )}
      {(inline || floating) && outcome === 'wrong-kind' && <p className="text-sm text-zinc-300">{result.message}</p>}
      {continueLabel && onContinue && !spellingPracticeAvailable && (
        <button type="button" autoFocus data-primary-action onClick={onContinue} className="mt-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">{continueLabel}</button>
      )}
    </section>
  )

  if (!floating) return panel

  const placement = floating === 'below' ? 'inset-x-0 top-full mt-2' : 'inset-0 items-center'
  return (
    <div className={`pointer-events-none absolute z-20 flex justify-center px-3 ${placement}`}>
      {panel}
    </div>
  )
}
