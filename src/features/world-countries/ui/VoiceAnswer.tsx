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
  const [heard, setHeard] = useState('')
  const [cycle, setCycle] = useState(0)
  const [covered, setCovered] = useState(false)
  const submit = useRef(onAnswer)
  useLayoutEffect(() => { submit.current = onAnswer })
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
      setStatus(error instanceof Error ? error.message : 'Voice input unavailable')
    }
    setStatus('Listening')
    void captureAnswer(recording.signal, audio => {
      recording.abort()
      setStatus('Transcribing')
      void transcribe(audio, request.signal, hotwords, prompt).then(transcript => {
        if (request.signal.aborted) return
        const text = collapseRepeatedPlaceName(transcript)
        if (text) {
          const answer = normalizeVoiceAnswer(text, answerKind, names)
          setHeard(answer === text ? text : text + '\u201d \u2192 \u201c' + answer)
          submit.current(answer)
        }
        setCycle(value => value + 1)
      }).catch(failed)
    }).catch(failed)
    return () => { recording.abort(); request.abort() }
  }, [attempt, paused, enabled, covered, cycle, setEnabled, prompt, hotwords, answerKind, names])
  return <div className="text-sm"><button type="button" aria-pressed={enabled} onClick={() => { setStatus(''); setEnabled(!enabled) }}>Voice answers {enabled ? 'on' : 'off'}</button> <span role="status">{enabled && (paused || covered) ? 'Paused' : status}{heard && ' · Heard “' + heard + '”'}</span></div>
}
