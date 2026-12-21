import { useRef, useEffect, useState, type FormEvent, type ReactNode } from 'react'
interface Props {
  onAnswer: (value: string) => void
  answeredCorrect: boolean | null
  correctAnswer: string
  ariaLabel?: string
  ariaDescribedBy?: string
  resetKey?: string | number
  showCorrectAnswer?: boolean
  endAction?: ReactNode
  compact?: boolean
  accent?: {
    borderClassName: string
    focusBorderClassName: string
    submitButtonClassName: string
  }
}

export function TypingInput({ onAnswer, answeredCorrect, correctAnswer, ariaLabel = 'Recall answer', ariaDescribedBy, resetKey, showCorrectAnswer = true, compact = false, endAction, accent }: Props) {
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const submittedRef = useRef(false)

  useEffect(() => {
    if (answeredCorrect !== null) return
    submittedRef.current = false
    setValue('')
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50)
    return () => window.clearTimeout(timer)
  }, [answeredCorrect, resetKey])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const submit = (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    if (submittedRef.current) return
    const answer = value.trim()
    if (answer && answeredCorrect === null) {
      submittedRef.current = true
      onAnswer(answer)
    }
  }

  const canSubmit = Boolean(value.trim())

  const borderCls =
    answeredCorrect === null
      ? `${accent?.borderClassName ?? 'border-zinc-700'} ${accent?.focusBorderClassName ?? 'focus-within:border-violet-500'}`
      : answeredCorrect
      ? 'border-green-500 bg-green-500/10'
      : 'border-red-500 bg-red-500/10'

  return (
    <form className="flex w-full flex-col gap-3" onSubmit={submit} autoComplete="off" data-np-autofill="off">
      <div className={`${compact ? 'flex rounded-[9px] border' : 'flex rounded-xl border'} overflow-hidden transition-all duration-200 ${borderCls}`}>
        <input
          ref={inputRef}
          type="text"
          id="recall-answer"
          name="recall-answer"
          autoComplete="off"
          data-np-autofill="off"
          spellCheck={false}
          autoCorrect="off"
          inputMode="text"
          value={value}
          onChange={e => {
            if (answeredCorrect !== null) return
            setValue(e.target.value)
          }}
          placeholder="Type your answer…"
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          disabled={answeredCorrect !== null}
          className={`${compact ? 'flex-1 bg-zinc-800/95 px-4 py-3 text-base' : 'flex-1 bg-zinc-800 px-5 py-4 text-xl'} min-w-0 outline-none font-medium placeholder-zinc-600
            ${answeredCorrect === true ? 'text-green-300' : ''}
            ${answeredCorrect === false ? 'animate-shake text-red-300' : ''}
            ${answeredCorrect === null ? 'text-zinc-100' : ''}
          `}
        />
        {endAction && (
          <div className={compact ? 'flex items-center bg-zinc-800/95 pr-1' : 'flex items-center bg-zinc-800 pr-1'}>
            {endAction}
          </div>
        )}
        {answeredCorrect === null && (
          <button
            type="submit"
            disabled={!canSubmit}
            className={`${accent?.submitButtonClassName ?? (compact ? 'bg-cyan-600 px-3.5 hover:bg-cyan-500' : 'bg-zinc-700 px-5 hover:bg-violet-600')} ${compact ? 'px-3.5' : 'px-5'} text-sm font-medium text-zinc-300 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {compact ? <>Check <span aria-label="Enter" className="ml-2 inline-flex min-w-[22px] items-center justify-center rounded-[5px] border border-white/25 border-b-2 px-1.5 py-px text-[11px]">↵</span></> : '↵'}
          </button>
        )}
        {answeredCorrect === true && <div className="flex items-center bg-zinc-800 px-5 text-xl text-green-400">✓</div>}
        {answeredCorrect === false && <div className="flex items-center bg-zinc-800 px-5 text-xl text-red-400">×</div>}
      </div>

      {answeredCorrect === false && showCorrectAnswer && (
        <div className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm">
          <span className="text-zinc-400">Correct answer: </span>
          <span className="font-bold text-green-300">{correctAnswer}</span>
        </div>
      )}
    </form>
  )
}
