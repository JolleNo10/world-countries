import { collapseRepeatedPlaceName, normalizeVoiceAnswer } from '../learning/voiceAnswerNormalization'
import type { WorldCountriesAnswerKind } from './WorldCountriesAnswerSemantics'
import { useVoiceHotwords, useVoiceSession } from './VoiceAnswerSession'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { captureAnswer, transcribe } from '@/core/voiceInput'

export function VoiceAnswer({ answerKind, answers, attempt, paused, onAnswer }: {
  answerKind: WorldCountriesAnswerKind
  answers: readonly string[]
  attempt: unknown
  paused: boolean
  onAnswer: (text: string) => void
}) {
  const { names, hotwords, prompt } = useVoiceHotwords(answerKind, answers)
  const [enabled, setEnabled] = useVoiceSession()
  const [status, setStatus] = useState('')
  const [notice, setNotice] = useState('')
  const [cycle, setCycle] = useState(0)
  const [covered, setCovered] = useState(false)
  const submit = useRef(onAnswer)
  useLayoutEffect(() => { submit.current = onAnswer })
  useEffect(() => { setNotice('') }, [attempt, enabled])
  useEffect(() => {
    if (!enabled) return
    const check = () => setCovered(Boolean(document.querySelector('[aria-modal="true"]')) || document.hidden)
    const observer = new MutationObserver(check)
    check()
    observer.observe(document.body, { childList: true, subtree: true })
    document.addEventListener('visibilitychange', check)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', check) }
  }, [enabled])
  useLayoutEffect(() => {
    if (!enabled || paused || covered) return
    const recording = new AbortController()
    const request = new AbortController()
    const failed = (error: unknown) => {
      if (request.signal.aborted) return
      setEnabled(false)
      console.error('Voice input failed', error)
      setStatus('Voice input unavailable')
    }
    setStatus('Listening')
    void captureAnswer(recording.signal, audio => {
      recording.abort()
      setStatus('Transcribing')
      void transcribe(audio, request.signal, hotwords, prompt).then(transcript => {
        if (request.signal.aborted) return
        const text = collapseRepeatedPlaceName(transcript)
        if (text) {
          setNotice('')
          const answer = normalizeVoiceAnswer(text, answerKind, names)
          console.debug('Voice answer', { transcript, answer })
          submit.current(answer)
        } else {
          setNotice("Couldn't understand input. Try again.")
        }
        setCycle(value => value + 1)
      }).catch(failed)
    }).catch(failed)
    return () => { recording.abort(); request.abort() }
  }, [attempt, paused, enabled, covered, cycle, setEnabled, prompt, hotwords, answerKind, names])
  const state = !enabled ? 'Off' : paused || covered ? 'Paused' : status
  return (
    <div className="flex shrink-0 items-center text-xs">
      <button
        type="button"
        aria-label="Voice answers"
        aria-pressed={enabled}
        title={`Voice answers: ${state}`}
        onClick={() => { setStatus(''); setNotice(''); setEnabled(!enabled) }}
        className={`inline-flex size-10 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-cyan-400 ${
          enabled && state !== 'Paused'
            ? 'bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
            : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round"
          className={`size-5 ${state === 'Listening' ? 'motion-safe:animate-pulse' : state === 'Transcribing' ? 'motion-safe:animate-spin' : ''}`}>
          {state === 'Transcribing' ? <path d="M21 12a9 9 0 1 1-9-9" /> : (
            <>
              <rect x="9" y="2" width="6" height="13" rx="3" />
              <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3" />
              {!enabled && <path d="M3 3l18 18" />}
            </>
          )}
        </svg>
      </button>
      <span role="status" className={notice || (!enabled && status) ? 'max-w-40 leading-tight text-amber-300' : 'sr-only'}>
        {notice || (enabled ? state : status)}
      </span>
    </div>
  )
}
