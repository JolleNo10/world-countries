import { useLayoutEffect, useRef, useState } from 'react'
import { SpellingPeek } from './SpellingPeek'

interface MiniSpellingPracticeProps {
  answer: string
  onComplete: () => void
}

interface SpellingPracticeControlsProps {
  answer: string
  practiceOpen: boolean
  onPracticeOpenChange: (open: boolean) => void
  onContinue: () => void
  continueLabel?: string
}

function normalizeSpelling(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFC')
    .toLocaleLowerCase()
}

/** A local, non-recording spelling repetition for a fuzzy-accepted answer. */
export function MiniSpellingPractice({ answer, onComplete }: MiniSpellingPracticeProps) {
  const [value, setValue] = useState('')
  const [correctCount, setCorrectCount] = useState(0)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [complete, setComplete] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useLayoutEffect(() => {
    if (!complete) inputRef.current?.focus()
  }, [complete, correctCount, feedback])

  const submit = () => {
    if (!value.trim() || complete) return

    if (normalizeSpelling(value) !== normalizeSpelling(answer)) {
      setCorrectCount(0)
      setFeedback('Not quite. Try again from memory.')
      setValue('')
      return
    }

    if (correctCount === 1) {
      setComplete(true)
      setFeedback('Two correct spellings in a row.')
      onComplete()
      return
    }

    setCorrectCount(1)
    setFeedback('Correct. Spell it once more.')
    setValue('')
  }

  return (
    <div id="world-countries-mini-spelling-practice" data-mini-spelling-practice className="mt-3 border-t border-white/[0.09] pt-3 text-left animate-fade-in">
      {complete ? (
        <div className="space-y-2 text-center">
          <p className="text-sm font-semibold text-amber-100">Spelling practice complete.</p>
          <p className="text-xs text-zinc-300">Continue when you are ready.</p>
        </div>
      ) : (
        <>
          <p id="world-countries-spelling-instructions" className="mb-2 whitespace-nowrap text-xs text-zinc-300">Type the canonical spelling from memory.</p>
          <SpellingPeek answer={answer} inputRef={inputRef} />
          <form
            autoComplete="off"
            data-np-autofill="off"
            onSubmit={event => {
              event.preventDefault()
              submit()
            }}
            data-spelling-answer-row
            className="mt-[14px] grid grid-cols-[minmax(0,1fr)_auto] gap-[14px]"
          >
            <label className="sr-only" htmlFor="spelling-answer">Spelling answer</label>
            <input
              ref={inputRef}
              type="text"
              id="spelling-answer"
              name="spelling-answer"
              value={value}
              onChange={event => setValue(event.target.value)}
              autoComplete="off"
              data-np-autofill="off"
              spellCheck={false}
              autoCorrect="off"
              aria-describedby="world-countries-spelling-instructions"
              placeholder="Type your answer…"
              className="min-w-0 rounded-[10px] border border-amber-300/20 bg-black/20 px-3 py-2.5 text-center text-base font-medium text-amber-50 outline-none transition-colors placeholder:text-zinc-600 focus:border-amber-300/50 focus:ring-1 focus:ring-amber-300/30"
            />
            <button
              type="submit"
              data-mini-spelling-action="check"
              disabled={!value.trim()}
              className="rounded-[10px] border border-amber-300/20 bg-amber-400/[0.08] px-3 py-2.5 text-sm font-semibold text-amber-200 transition-colors hover:bg-amber-400/[0.14] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Check
            </button>
          </form>
          <p aria-live="polite" className="mt-2 min-h-5 text-xs text-amber-100/90">
            {feedback ? `${feedback} ${correctCount} / 2 correct` : `${correctCount} / 2 correct`}
          </p>
        </>
      )}
    </div>
  )
}

/** Actions and temporary inline practice state shared by eligible typed recall. */
export function SpellingPracticeControls({ answer, practiceOpen, onPracticeOpenChange, onContinue, continueLabel = 'Continue' }: SpellingPracticeControlsProps) {
  const [practiceComplete, setPracticeComplete] = useState(false)
  const practiceButtonRef = useRef<HTMLButtonElement>(null)
  const continueButtonRef = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (!practiceOpen && !practiceComplete) practiceButtonRef.current?.focus()
  }, [practiceOpen, practiceComplete])

  useLayoutEffect(() => {
    if (practiceComplete) continueButtonRef.current?.focus()
  }, [practiceComplete])

  return (
    <>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          ref={practiceButtonRef}
          type="button"
          data-fuzzy-spelling-action="practice"
          aria-controls="world-countries-mini-spelling-practice"
          aria-expanded={practiceOpen}
          onClick={() => {
            setPracticeComplete(false)
            onPracticeOpenChange(!practiceOpen)
          }}
          className="rounded-[11px] border border-amber-300/30 bg-amber-400/15 px-3 py-2.5 text-sm font-semibold text-amber-50 transition-colors hover:bg-amber-400/20 focus:outline-none focus:ring-2 focus:ring-amber-300/50 focus:ring-offset-2 focus:ring-offset-transparent"
        >
          Mini practise spelling
        </button>
        <button
          ref={continueButtonRef}
          type="button"
          data-fuzzy-spelling-action="continue"
          onClick={onContinue}
          className="rounded-[11px] border border-white/10 bg-white/[0.05] px-3 py-2.5 text-sm font-semibold text-zinc-100 transition-colors hover:bg-white/[0.09] focus:outline-none focus:ring-2 focus:ring-zinc-300/40 focus:ring-offset-2 focus:ring-offset-transparent"
        >
          {continueLabel}
        </button>
      </div>
      {practiceOpen && (
        <MiniSpellingPractice
          answer={answer}
          onComplete={() => setPracticeComplete(true)}
        />
      )}
    </>
  )
}
