// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { VoiceAnswer } from './VoiceAnswer'

const voice = vi.hoisted(() => ({
  captureAnswer: vi.fn(),
  transcribe: vi.fn(),
}))

vi.mock('@/core/voiceInput', () => voice)

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

function mountVoice(onAnswer = vi.fn()) {
  const element = document.createElement('div')
  document.body.append(element)
  root = createRoot(element)
  act(() => root?.render(createElement(VoiceAnswer, {
    answerKind: 'country',
    answers: ['Norway'],
    attempt: 1,
    paused: false,
    onAnswer,
  })))
  return { element, onAnswer }
}

describe('VoiceAnswer', () => {
  it('toggles voice capture and submits a transcript without displaying it', async () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined)
    let receive: ((audio: Blob) => void) | undefined
    voice.captureAnswer.mockImplementation((_signal: AbortSignal, callback: (audio: Blob) => void) => {
      receive = callback
      return new Promise(() => {})
    })
    voice.transcribe.mockResolvedValue('Norway')
    const { element, onAnswer } = mountVoice()
    const button = element.querySelector<HTMLButtonElement>('button[aria-label="Voice answers"]')!

    expect(button.getAttribute('aria-pressed')).toBe('false')
    act(() => button.click())
    expect(button.getAttribute('aria-pressed')).toBe('true')
    expect(voice.captureAnswer).toHaveBeenCalledOnce()

    await act(async () => { receive?.(new Blob(['audio'])) })
    expect(onAnswer).toHaveBeenCalledWith('Norway')
    expect(debug).toHaveBeenCalledWith('Voice answer', { transcript: 'Norway', answer: 'Norway' })
    expect(element.textContent).not.toContain('Norway')
  })

  it('turns voice capture off and shows a friendly error when capture fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    voice.captureAnswer.mockRejectedValue(new Error('permission denied at device 3'))
    const { element } = mountVoice()
    const button = element.querySelector<HTMLButtonElement>('button[aria-label="Voice answers"]')!

    await act(async () => { button.click() })

    expect(button.getAttribute('aria-pressed')).toBe('false')
    expect(log).toHaveBeenCalledWith('Voice input failed', expect.any(Error))
    expect(element.textContent).toContain('Voice input unavailable')
    expect(element.textContent).not.toContain('permission denied')
  })
})
