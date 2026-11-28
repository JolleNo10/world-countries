// @vitest-environment jsdom

import { act, createElement, type ComponentProps, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  WorldCountriesTypedAnswer,
  type WorldCountriesTypedAnswerEvaluation,
  type WorldCountriesTypedAnswerRenderState,
} from './WorldCountriesTypedAnswer'

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function evaluationFor(answer: string): WorldCountriesTypedAnswerEvaluation {
  if (answer === 'fuzzy') return { outcome: 'fuzzy', canonicalAnswer: 'Norway', answerKind: 'country', message: 'Correct. The canonical answer is Norway.' }
  if (answer === 'Norway') return { outcome: 'exact', canonicalAnswer: 'Norway', answerKind: 'country', message: 'Correct.' }
  return { outcome: 'incorrect', canonicalAnswer: 'Norway', answerKind: 'country', message: 'The correct country is Norway.' }
}

function typeInto(input: HTMLInputElement, value: string): void {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function renderAnswer(
  mount: HTMLElement,
  props: Partial<Omit<ComponentProps<typeof WorldCountriesTypedAnswer>, 'children'>> = {},
  onAnswer = vi.fn(),
  onTransition = vi.fn(),
) {
    root = createRoot(mount)
    act(() => root?.render(createElement(WorldCountriesTypedAnswer, {
      promptKey: 'NO-country',
      answerKind: 'country',
      correctAnswer: 'Norway',
      evaluate: evaluationFor,
      onAnswer,
      onTransition,
      ...props,
      children: (state: WorldCountriesTypedAnswerRenderState): ReactNode => createElement('div', null,
      state.feedbackOverlay,
      state.input,
      state.isAnswerable && createElement('button', { type: 'button', onClick: state.reveal, 'data-testid': 'reveal' }, 'Reveal'),
      ),
    })))
  return { onAnswer, onTransition }
}

describe('WorldCountriesTypedAnswer', () => {
  it.each([
    ['country', 'border-cyan-500/60', 'focus-within:border-cyan-400', 'bg-cyan-600', 'hover:bg-cyan-500'],
    ['capital', 'border-violet-500/60', 'focus-within:border-violet-400', 'bg-violet-600', 'hover:bg-violet-500'],
  ] as const)('uses the %s answer accent for the input and Check action', (answerKind, borderClass, focusClass, buttonClass, hoverClass) => {
    const mount = document.createElement('div')
    document.body.append(mount)
    renderAnswer(mount, { answerKind })

    const input = mount.querySelector<HTMLInputElement>('input')!
    const check = mount.querySelector<HTMLButtonElement>('button[type="submit"]')!
    expect(input.parentElement?.className).toContain(borderClass)
    expect(input.parentElement?.className).toContain(focusClass)
    expect(check.className).toContain(buttonClass)
    expect(check.className).toContain(hoverClass)
  })

  it('updates the answer accent when the prompt kind changes', () => {
    const mount = document.createElement('div')
    document.body.append(mount)
    renderAnswer(mount)
    expect(mount.querySelector<HTMLInputElement>('input')?.parentElement?.className).toContain('border-cyan-500/60')

    act(() => root?.render(createElement(WorldCountriesTypedAnswer, {
      promptKey: 'NO-capital',
      answerKind: 'capital',
      correctAnswer: 'Oslo',
      evaluate: answer => ({
        outcome: answer === 'Oslo' ? 'exact' : 'incorrect',
        canonicalAnswer: 'Oslo',
        answerKind: 'capital',
        message: 'Correct.',
      }),
      onAnswer: vi.fn(),
      onTransition: vi.fn(),
      children: (state: WorldCountriesTypedAnswerRenderState): ReactNode => createElement('div', null, state.input),
    })))

    expect(mount.querySelector<HTMLInputElement>('input')?.parentElement?.className).toContain('border-violet-500/60')
    expect(mount.querySelector<HTMLButtonElement>('button[type="submit"]')?.className).toContain('bg-violet-600')
  })

  it.each([
    ['Norway', 'border-green-500'],
    ['Sweden', 'border-red-500'],
  ] as const)('keeps %s feedback styling ahead of the answer accent', (answer, feedbackClass) => {
    const mount = document.createElement('div')
    document.body.append(mount)
    renderAnswer(mount)
    const input = mount.querySelector<HTMLInputElement>('input')!
    typeInto(input, answer)
    act(() => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))

    expect(input.parentElement?.className).toContain(feedbackClass)
    expect(input.parentElement?.className).not.toContain('border-cyan-500/60')
  })

  it('submits through the native form once and auto-transitions after exact feedback', () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    const { onAnswer, onTransition } = renderAnswer(mount)
    const input = mount.querySelector<HTMLInputElement>('input')!

    expect(input.getAttribute('aria-label')).toBe('Recall answer')
    expect(input.getAttribute('name')).toBe('recall-answer')
    expect(input.id).toBe('recall-answer')
    expect(input.placeholder).toBe('Type your answer…')
    expect(input.getAttribute('autoComplete')).toBe('off')
    expect(input.getAttribute('data-np-autofill')).toBe('off')
    expect(input.getAttribute('spellcheck')).toBe('false')
    expect(input.getAttribute('autocorrect')).toBe('off')
    expect(input.form?.getAttribute('data-np-autofill')).toBe('off')
    typeInto(input, 'Norway')
    const submit = () => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    act(() => {
      submit()
      submit()
    })

    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(input.disabled).toBe(true)
    act(() => vi.advanceTimersByTime(499))
    expect(onTransition).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onTransition).toHaveBeenCalledTimes(1)
    expect(onTransition).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'exact' }))
  })

  it.each(['Enter', 'Check'] as const)('uses the same immediate evaluation path for %s submission', submission => {
    const mount = document.createElement('div')
    document.body.append(mount)
    const { onAnswer } = renderAnswer(mount)
    const input = mount.querySelector<HTMLInputElement>('input')!

    typeInto(input, 'Norway')
    act(() => {
      if (submission === 'Enter') {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
        input.form?.requestSubmit()
      } else {
        mount.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
      }
    })

    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(mount.querySelector('[data-world-answer-feedback]')).not.toBeNull()
    expect(mount.textContent).toContain('Correct')
  })

  it('holds incorrect feedback for the correction dwell before transition', () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    const { onTransition } = renderAnswer(mount)
    const input = mount.querySelector<HTMLInputElement>('input')!

    typeInto(input, 'Sweden')
    act(() => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(input.disabled).toBe(true)
    expect(mount.textContent).toContain('The correct country is Norway.')
    act(() => vi.advanceTimersByTime(1799))
    expect(onTransition).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onTransition).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'incorrect' }))
  })

  it('offers spelling practice for an incorrect answer only when enabled', () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    const { onTransition } = renderAnswer(mount, { allowIncorrectSpellingPractice: true })
    const input = mount.querySelector<HTMLInputElement>('input')!

    typeInto(input, 'Sweden')
    act(() => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    act(() => vi.advanceTimersByTime(1800))

    expect(onTransition).not.toHaveBeenCalled()
    const practiceButton = mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="practice"]')!
    expect(practiceButton).not.toBeNull()
    act(() => practiceButton.click())

    const spellingInput = mount.querySelector<HTMLInputElement>('#spelling-answer')!
    typeInto(spellingInput, 'Norway')
    act(() => spellingInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    typeInto(spellingInput, 'Norway')
    act(() => spellingInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    act(() => mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="continue"]')?.click())

    expect(onTransition).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'incorrect' }))
  })

  it('keeps fuzzy remediation active until its explicit continuation', () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    const { onTransition } = renderAnswer(mount)
    const input = mount.querySelector<HTMLInputElement>('input')!

    typeInto(input, 'fuzzy')
    act(() => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(onTransition).not.toHaveBeenCalled()
    const practiceButton = mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="practice"]')!
    expect(document.activeElement).toBe(practiceButton)
    act(() => {
      practiceButton.click()
    })
    const spellingInput = mount.querySelector<HTMLInputElement>('#spelling-answer')!
    expect(document.activeElement).toBe(spellingInput)
    typeInto(spellingInput, 'Norway')
    act(() => spellingInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(document.activeElement).toBe(spellingInput)
    typeInto(spellingInput, 'Norway')
    act(() => spellingInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    const continueButton = mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="continue"]')!
    expect(document.activeElement).toBe(continueButton)
    act(() => continueButton.click())
    expect(onTransition).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'fuzzy' }))
    expect(onTransition).toHaveBeenCalledTimes(1)
  })

  it('resets and refocuses the same prompt after an incorrect retry dwell', () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    renderAnswer(mount, { retryOnIncorrect: true })
    const input = mount.querySelector<HTMLInputElement>('input')!

    typeInto(input, 'Sweden')
    act(() => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    act(() => vi.advanceTimersByTime(1800))
    const retryInput = mount.querySelector<HTMLInputElement>('input')!
    expect(retryInput.value).toBe('')
    expect(retryInput.disabled).toBe(false)
    expect(document.activeElement).toBe(retryInput)
  })

  it('gives a neutral retry for the opposite answer kind without scoring or disabling the input', () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    const onAnswer = vi.fn()
    const onTransition = vi.fn()
    renderAnswer(mount, {
      answerKind: 'capital',
      correctAnswer: 'Oslo',
      evaluate: () => ({
        outcome: 'wrong-kind',
        canonicalAnswer: 'Oslo',
        answerKind: 'capital',
        message: "That's the Country — enter its Capital.",
      }),
    }, onAnswer, onTransition)

    const input = mount.querySelector<HTMLInputElement>('input')!
    typeInto(input, 'Norway')
    act(() => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))

    expect(onAnswer).not.toHaveBeenCalled()
    expect(onTransition).not.toHaveBeenCalled()
    expect(input.disabled).toBe(false)
    expect(input.value).toBe('')
    expect(mount.querySelector('[data-world-answer-outcome="wrong-kind"]')).not.toBeNull()
    expect(mount.textContent).toContain("That's the Country")
    expect(mount.textContent).not.toContain('Incorrect')

    act(() => vi.advanceTimersByTime(50))
    expect(document.activeElement).toBe(input)
    act(() => vi.advanceTimersByTime(600))
    expect(mount.querySelector('[data-world-answer-outcome="wrong-kind"]')).toBeNull()
  })

  it('starts a fresh answer attempt when completed feedback leaves the prompt key unchanged', () => {
    vi.useFakeTimers()
    let timestamp = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => timestamp)
    const mount = document.createElement('div')
    document.body.append(mount)
    const { onAnswer, onTransition } = renderAnswer(mount)
    const input = mount.querySelector<HTMLInputElement>('input')!

    timestamp = 1400
    typeInto(input, 'Sweden')
    act(() => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer.mock.calls[0]?.[2]).toBe(400)

    timestamp = 3200
    act(() => vi.advanceTimersByTime(1800))

    expect(onTransition).toHaveBeenCalledTimes(1)
    const retryInput = mount.querySelector<HTMLInputElement>('input')!
    expect(retryInput.value).toBe('')
    expect(retryInput.disabled).toBe(false)

    timestamp = 3475
    typeInto(retryInput, 'Norway')
    act(() => retryInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))

    expect(onAnswer).toHaveBeenCalledTimes(2)
    expect(onAnswer).toHaveBeenLastCalledWith(
      'Norway',
      expect.objectContaining({ outcome: 'exact' }),
      275,
    )
  })

  it('does not let a stale async transition unlock a newer answered prompt', async () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    let resolveFirstTransition!: () => void
    const firstTransition = vi.fn(() => new Promise<void>(resolve => {
      resolveFirstTransition = resolve
    }))
    const firstAnswer = vi.fn()
    renderAnswer(mount, {}, firstAnswer, firstTransition)
    const firstInput = mount.querySelector<HTMLInputElement>('input')!

    typeInto(firstInput, 'Norway')
    act(() => firstInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    act(() => vi.advanceTimersByTime(500))
    expect(firstTransition).toHaveBeenCalledTimes(1)

    const secondAnswer = vi.fn()
    act(() => root?.render(createElement(WorldCountriesTypedAnswer, {
      promptKey: 'SE-country',
      answerKind: 'country',
      correctAnswer: 'Sweden',
      evaluate: answer => ({
        outcome: answer === 'Sweden' ? 'exact' : 'incorrect',
        canonicalAnswer: 'Sweden',
        answerKind: 'country',
        message: 'Correct.',
      }),
      onAnswer: secondAnswer,
      onTransition: vi.fn(),
      children: (state: WorldCountriesTypedAnswerRenderState): ReactNode => createElement('div', null, state.input),
    })))

    const secondInput = mount.querySelector<HTMLInputElement>('input')!
    typeInto(secondInput, 'Sweden')
    act(() => secondInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(secondAnswer).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveFirstTransition()
      await Promise.resolve()
    })

    expect(secondInput.disabled).toBe(true)
    act(() => secondInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(secondAnswer).toHaveBeenCalledTimes(1)
  })

  it('clears answer state when the owner changes the prompt key', () => {
    const mount = document.createElement('div')
    document.body.append(mount)
    renderAnswer(mount)
    const input = mount.querySelector<HTMLInputElement>('input')!
    typeInto(input, 'Sweden')

    act(() => root?.render(createElement(WorldCountriesTypedAnswer, {
        promptKey: 'SE-country',
        answerKind: 'country',
        correctAnswer: 'Sweden',
        evaluate: evaluationFor,
        onAnswer: vi.fn(),
        onTransition: vi.fn(),
        children: (state: WorldCountriesTypedAnswerRenderState) => createElement('div', null, state.input),
      })))

    expect(mount.querySelector<HTMLInputElement>('input')?.value).toBe('')
  })

  it('supports reveal as an automatic revealed-feedback transition', () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    const { onTransition } = renderAnswer(mount, {
      reveal: { canonicalAnswer: 'Norway', answerKind: 'country', message: 'Answer: Norway' },
    })

    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="reveal"]')?.click())
    expect(mount.textContent).toContain('Answer revealed')
    expect(mount.textContent).toContain('Norway')
    act(() => vi.advanceTimersByTime(1799))
    expect(onTransition).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onTransition).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'revealed' }))
  })

  it('cancels a pending automatic transition when the seam unmounts', () => {
    vi.useFakeTimers()
    const mount = document.createElement('div')
    document.body.append(mount)
    const { onTransition } = renderAnswer(mount)
    const input = mount.querySelector<HTMLInputElement>('input')!

    typeInto(input, 'Norway')
    act(() => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    act(() => root?.unmount())
    act(() => vi.advanceTimersByTime(500))

    expect(onTransition).not.toHaveBeenCalled()
  })
})
