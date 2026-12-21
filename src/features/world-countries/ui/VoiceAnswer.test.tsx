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

  it('discards runaway repetition and listens again before accepting the next answer', async () => {
    const receives: Array<(audio: Blob) => void> = []
    voice.captureAnswer.mockImplementation((_signal: AbortSignal, callback: (audio: Blob) => void) => {
      receives.push(callback)
      return new Promise(() => {})
    })
    voice.transcribe.mockResolvedValueOnce('Brasile, '.repeat(12)).mockResolvedValueOnce('Roseau')
    const { element, onAnswer } = mountVoice()
    const button = element.querySelector<HTMLButtonElement>('button[aria-label="Voice answers"]')!
    act(() => button.click())

    await act(async () => { receives[0]?.(new Blob(['audio'])) })
    expect(onAnswer).not.toHaveBeenCalled()
    expect(element.textContent).toContain("Couldn't understand input. Try again.")
    expect(receives).toHaveLength(2)

    await act(async () => { receives[1]?.(new Blob(['audio'])) })
    expect(onAnswer).toHaveBeenCalledOnce()
    expect(onAnswer).toHaveBeenCalledWith('Roseau')
    expect(element.textContent).not.toContain("Couldn't understand input. Try again.")
  })

  it('retries empty, punctuation-only, and excessively long transcripts while preserving ordinary unknown answers', async () => {
    const receives: Array<(audio: Blob) => void> = []
    voice.captureAnswer.mockImplementation((_signal: AbortSignal, callback: (audio: Blob) => void) => {
      receives.push(callback)
      return new Promise(() => {})
    })
    voice.transcribe.mockResolvedValueOnce('').mockResolvedValueOnce(',,, !!!').mockResolvedValueOnce('x'.repeat(161)).mockResolvedValueOnce('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twentyone').mockResolvedValueOnce('Atlantis')
    const { element, onAnswer } = mountVoice()
    act(() => element.querySelector<HTMLButtonElement>('button[aria-label="Voice answers"]')!.click())

    for (let index = 0; index < 4; index += 1) {
      await act(async () => { receives[index]?.(new Blob(['audio'])) })
      expect(onAnswer).not.toHaveBeenCalled()
      expect(element.textContent).toContain("Couldn't understand input. Try again.")
      expect(receives).toHaveLength(index + 2)
    }

    await act(async () => { receives[4]?.(new Blob(['audio'])) })
    expect(onAnswer).toHaveBeenCalledWith('Atlantis')
    expect(element.textContent).not.toContain("Couldn't understand input. Try again.")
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
