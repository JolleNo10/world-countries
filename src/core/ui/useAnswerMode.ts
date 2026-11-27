import { useState } from 'react'
import type { AnswerMode } from '@/core/types'
import { readString, safeSet } from '@/core/storage'

export const ANSWER_MODE_STORAGE_KEY = 'world-countries-answer-mode'

export function useAnswerMode() {
  const [mode, setMode] = useState<AnswerMode>(() =>
    readString(ANSWER_MODE_STORAGE_KEY) === 'typing' ? 'typing' : 'multiple-choice')

  const toggle = () => {
    const next: AnswerMode = mode === 'multiple-choice' ? 'typing' : 'multiple-choice'
    setMode(next)
    safeSet(ANSWER_MODE_STORAGE_KEY, next)
  }

  return { mode, toggle }
}
