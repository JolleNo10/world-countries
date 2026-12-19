// @vitest-environment jsdom

import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { countries } from '@/features/world-countries/data/countries'
import { getCountryFacts } from '@/features/world-countries/data/countryFacts'
import type { CurriculumRecallSkill } from '@/features/world-countries/learning/recallTargets'
import { deriveWorldCountriesReviewSchedule } from '@/features/world-countries/learning/reviewSchedule'

const recordAttemptMock = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const useRailsMock = vi.hoisted(() => vi.fn())
const countryLearningMapMock = vi.hoisted(() => vi.fn())

vi.mock('@/features/world-countries/learning/recallProgress', () => ({
  recordCountryRecallAttempt: recordAttemptMock,
}))
vi.mock('@/app/layout/PageLayoutContext', () => ({
  useRails: useRailsMock,
  usePageLayoutPresentation: vi.fn(),
}))
vi.mock('@/features/world-countries/learning/CountryLearningMap', () => ({
  CountryLearningMap: (props: Record<string, unknown>) => {
    countryLearningMapMock(props)
    return createElement('div', { 'data-testid': 'today-map' })
  },
}))

import { TodayReviewSession } from './TodayReviewSession'

let root: Root | null = null
let railRoot: Root | null = null

function renderRails(mount: HTMLElement): void {
  const config = useRailsMock.mock.calls[useRailsMock.mock.calls.length - 1]?.[0] as { left?: ReactNode; right?: ReactNode } | undefined
  act(() => {
    if (!railRoot) railRoot = createRoot(mount)
    railRoot.render(createElement('div', null, config?.left, config?.right))
  })
}

afterEach(() => {
  act(() => root?.unmount())
  act(() => railRoot?.unmount())
  root = null
  railRoot = null
  document.body.replaceChildren()
  recordAttemptMock.mockClear()
  useRailsMock.mockReset()
  countryLearningMapMock.mockReset()
  vi.useRealTimers()
})

function candidate(countryId: string, skill: CurriculumRecallSkill = 'location-to-country') {
  const country = countries.find(entry => entry.id === countryId)!
  return {
    country,
    target: { countryId, skill },
    schedule: deriveWorldCountriesReviewSchedule([
      { at: 0, ok: true, ms: 1, evidenceKind: 'recall', localDate: '2026-08-01' },
      { at: 1, ok: false, ms: 1, evidenceKind: 'recall', localDate: '2026-08-02' },
    ], { localDate: '2026-08-19' }),
  }
}

describe('Today review session', () => {
  it('hides the location answer until feedback and records typed recall evidence', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)
    const done = vi.fn()
    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(TodayReviewSession, {
        candidates: [candidate('NO'), candidate('SE'), candidate('FI')],
        activeCountries: countries.filter(country => ['NO', 'SE', 'FI'].includes(country.id)),
        fuzzyMatching: false,
        onDone: done,
        onExit: vi.fn(),
      }))
    })

    expect(mount.textContent).not.toContain('Norway')
    expect(countryLearningMapMock.mock.calls[0]?.[0]).toMatchObject({ taskTargetCountryId: 'NO', highlightFill: '#0891b2', cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' } })
    const input = mount.querySelector<HTMLInputElement>('input[aria-label="Recall answer"]')!
    expect(input.getAttribute('name')).toBe('recall-answer')
    expect(input.placeholder).toBe('Type your answer…')
    expect(input.getAttribute('autoComplete')).toBe('off')
    expect(input.getAttribute('data-np-autofill')).toBe('off')
    expect(input.form?.getAttribute('data-np-autofill')).toBe('off')
    expect(input.getAttribute('aria-describedby')).toBe('world-countries-task-cue')
    expect(mount.querySelector('#world-countries-task-cue')?.textContent).toBe('Which country is this?')
    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setValue?.call(input, 'Sweden')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })

    expect(recordAttemptMock).toHaveBeenCalledWith('NO', 'location-to-country', expect.objectContaining({ ok: false, evidenceKind: 'recall', attemptType: 'review' }))
    expect(mount.textContent).toContain('The correct answer is Norway.')
    expect(mount.textContent).not.toContain('Skip for now')
    expect(mount.querySelector('[data-world-countries-task-direction]')?.textContent).toBe('Location → Country')
  })

  it('uses the Capital cue for Country-to-Capital review prompts', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)
    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(TodayReviewSession, {
        candidates: [candidate('NO', 'country-to-capital')],
        activeCountries: countries.filter(country => ['NO', 'SE', 'FI'].includes(country.id)),
        fuzzyMatching: false,
        onDone: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    expect(mount.querySelector('[data-world-countries-task-direction]')?.textContent).toBe('Country → Capital')
    expect(countryLearningMapMock.mock.calls[0]?.[0]).toMatchObject({ highlightFill: '#8b5cf6', cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' } })
  })

  it('uses the same typed recall/evidence session for targeted consolidation', async () => {
    const mount = document.createElement('div')
    const railMount = document.createElement('div')
    document.body.append(mount, railMount)
    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(TodayReviewSession, {
        candidates: [candidate('NO')],
        activeCountries: countries.filter(country => ['NO', 'SE', 'FI'].includes(country.id)),
        fuzzyMatching: false,
        mode: 'consolidation',
        onDone: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    renderRails(railMount)
    expect(railMount.textContent).toContain('Weak-spot practice')
    expect(railMount.textContent).toContain('Strengthen weak spots')
    expect(railMount.textContent).toContain('First pass 0 / 1')
    expect(railMount.textContent).not.toContain('Initial reviews')
    expect(railMount.textContent).not.toContain('Guided consolidation')

    const input = mount.querySelector<HTMLInputElement>('input[aria-label="Recall answer"]')!
    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setValue?.call(input, 'Norway')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })

    expect(recordAttemptMock).toHaveBeenCalledWith('NO', 'location-to-country', expect.objectContaining({ ok: true, evidenceKind: 'recall', attemptType: 'strengthen' }))
  })

  it('keeps review workflow state in the rails without revealing a hidden Country', async () => {
    const mount = document.createElement('div')
    const railMount = document.createElement('div')
    document.body.append(mount, railMount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(TodayReviewSession, {
        candidates: [candidate('NO'), candidate('SE'), candidate('FI')],
        activeCountries: countries.filter(country => ['NO', 'SE', 'FI'].includes(country.id)),
        fuzzyMatching: false,
        onDone: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    renderRails(railMount)
    expect(railMount.textContent).toContain('World')
    expect(railMount.textContent).toContain('Europe')
    expect(railMount.textContent).toContain('Northern Europe')
    expect(railMount.textContent).toContain('Review progress')
    expect(railMount.textContent).toContain('Why now')
    expect(railMount.textContent).toContain('Recent mistake')
    expect(railMount.textContent).toContain('Exit Review')
    expect(mount.textContent).not.toContain('Exit Review')
    expect(mount.textContent).not.toContain('Northern Europe')
    expect(mount.textContent).not.toContain('Norway')

    await act(async () => {
      mount.querySelector<HTMLButtonElement>('[aria-label="Expand map"]')?.click()
      await Promise.resolve()
    })
    expect(mount.querySelector('[data-world-countries-task-reason]')?.textContent).toContain('Recent mistake')
  })
})

function renderSession(candidates: ReturnType<typeof candidate>[], options: {
  mode?: 'review' | 'consolidation'
  fuzzyMatching?: boolean
} = {}) {
  vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] })
  const mount = document.createElement('div')
  const railMount = document.createElement('div')
  document.body.append(mount, railMount)
  const onDone = vi.fn()
  const onExit = vi.fn()
  act(() => {
    root = createRoot(mount)
    root.render(createElement(TodayReviewSession, {
      candidates,
      activeCountries: candidates.map(entry => entry.country),
      fuzzyMatching: false,
      onDone,
      onExit,
      ...options,
    }))
  })
  renderRails(railMount)
  return { mount, railMount, onDone, onExit }
}

function submitAnswer(mount: HTMLElement, value: string, repeats = 1) {
  const input = mount.querySelector<HTMLInputElement>('input[aria-label="Recall answer"]')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    for (let count = 0; count < repeats; count += 1) {
      input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    }
  })
}

async function elapse(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}

function deferredWrite() {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail })
  recordAttemptMock.mockReturnValueOnce(promise)
  return { resolve, reject }
}

function exitButton(railMount: HTMLElement) {
  return [...railMount.querySelectorAll('button')].find(button => button.textContent === 'Exit Review')!
}

describe('recorded Flag Review and Strengthen', () => {
  it('uses a neutral flag cue and accepts a Country alias after non-resolving Capital feedback', async () => {
    const { mount, railMount, onDone } = renderSession([candidate('GB', 'flag-to-country')])
    expect(mount.querySelector('img')?.getAttribute('alt')).toBe('Flag to identify')
    expect(mount.querySelector('input')?.getAttribute('aria-describedby')).toBe('world-countries-task-cue')
    expect(mount.querySelector('h1')?.textContent).toBe('Identify the flag')
    expect(mount.textContent).toContain('Flag → Country')
    expect(mount.textContent).not.toContain('United Kingdom')
    expect(railMount.textContent).not.toContain('United Kingdom')
    expect(railMount.textContent).toContain('Northern Europe')
    expect(countryLearningMapMock).not.toHaveBeenCalled()

    submitAnswer(mount, 'London')
    expect(mount.querySelector('[data-world-answer-outcome="wrong-kind"]')).not.toBeNull()
    expect(recordAttemptMock).not.toHaveBeenCalled()
    await elapse(650)

    await elapse(275)
    submitAnswer(mount, 'UK', 2)
    expect(mount.querySelector('[data-world-answer-outcome="exact"]')).not.toBeNull()
    expect(recordAttemptMock).toHaveBeenCalledTimes(1)
    expect(recordAttemptMock).toHaveBeenCalledWith('GB', 'flag-to-country', {
      at: Date.now(), ok: true, evidenceKind: 'recall', attemptType: 'review', ms: 925,
    })
    await elapse(500)
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledWith({ reviewed: 1, correctFirstTry: 1, recoveredOnRetry: 0, stillNeedsWork: 0 })
  })

  it('uses fuzzy Country matching and records Strengthen provenance', () => {
    const { mount, onDone } = renderSession([candidate('NO', 'flag-to-country')], { mode: 'consolidation', fuzzyMatching: true })
    submitAnswer(mount, 'Norwy')
    expect(mount.querySelector('[data-world-answer-outcome="fuzzy"]')).not.toBeNull()
    expect(mount.textContent).toContain('Spelling: Norway')
    expect(recordAttemptMock).toHaveBeenCalledTimes(1)
    expect(recordAttemptMock).toHaveBeenCalledWith('NO', 'flag-to-country', expect.objectContaining({
      ok: true, evidenceKind: 'recall', attemptType: 'strengthen',
    }))
    expect(onDone).not.toHaveBeenCalled()
  })

  it('switches from map to Flag and back, delays the Flag retry and skips it without writing', async () => {
    const { mount, onDone } = renderSession([
      candidate('SE'), candidate('NO', 'flag-to-country'), candidate('FI', 'country-to-capital'), candidate('GB'),
    ])
    expect(mount.querySelector('[data-testid="today-map"]')).not.toBeNull()
    act(() => mount.querySelector<HTMLButtonElement>('[aria-label="Expand map"]')?.click())
    submitAnswer(mount, 'Sweden')
    await elapse(500)

    expect(mount.querySelector('[data-testid="today-map"]')).toBeNull()
    expect(mount.querySelector('[aria-label="Collapse map"]')).toBeNull()
    expect(mount.querySelector('[data-world-answer-outcome]')).toBeNull()
    submitAnswer(mount, 'Sweden')
    expect(mount.textContent).toContain('The correct answer is Norway.')
    expect(mount.querySelector('img[alt="Flag to identify"]')).not.toBeNull()
    await elapse(1800)

    expect(mount.querySelector('[data-testid="today-map"]')).not.toBeNull()
    expect(mount.querySelector('h1')?.textContent).toBe('Capital of Finland')
    expect(mount.querySelector('[aria-label="Expand map"]')).not.toBeNull()
    expect(mount.querySelector('[data-world-answer-outcome]')).toBeNull()
    submitAnswer(mount, 'Helsinki')
    await elapse(500)
    submitAnswer(mount, 'United Kingdom')
    await elapse(500)

    expect(mount.querySelector('img[alt="Flag to identify"]')).not.toBeNull()
    const skip = [...mount.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Skip for now')!
    await act(async () => { skip.click(); skip.click() })
    expect(recordAttemptMock).toHaveBeenCalledTimes(4)
    expect(recordAttemptMock).toHaveBeenNthCalledWith(2, 'NO', 'flag-to-country', expect.objectContaining({ ok: false }))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledWith({ reviewed: 4, correctFirstTry: 3, recoveredOnRetry: 0, stillNeedsWork: 1 })
  })
})

describe('recorded Review return lifecycle', () => {
  it('waits for an accepted write and lets explicit exit win over pending completion', async () => {
    const { mount, railMount, onDone, onExit } = renderSession([candidate('NO', 'flag-to-country')])
    const write = deferredWrite()
    submitAnswer(mount, 'Norway', 2)
    await elapse(500)
    act(() => { exitButton(railMount).click(); exitButton(railMount).click() })
    expect(onDone).not.toHaveBeenCalled()
    expect(onExit).not.toHaveBeenCalled()
    expect(mount.querySelector('input')).toBeNull()

    await act(async () => write.resolve())
    expect(recordAttemptMock).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it.each(['completion', 'exit'])('ignores pending %s after unmount', async action => {
    const { mount, railMount, onDone, onExit } = renderSession([candidate('NO', 'flag-to-country')])
    const write = deferredWrite()
    submitAnswer(mount, 'Norway')
    await elapse(500)
    if (action === 'exit') act(() => exitButton(railMount).click())
    act(() => root?.unmount())
    root = null
    await act(async () => write.resolve())
    expect(onDone).not.toHaveBeenCalled()
    expect(onExit).not.toHaveBeenCalled()
  })

  it('can exit after a failed write', async () => {
    const { mount, railMount, onDone, onExit } = renderSession([candidate('NO', 'flag-to-country')])
    const write = deferredWrite()
    submitAnswer(mount, 'Norway')
    await elapse(500)
    act(() => exitButton(railMount).click())
    await act(async () => write.reject(new Error('Storage unavailable')))
    expect(onExit).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
  })

  it('rejects submission once exit starts, even before the unanswered prompt is removed', async () => {
    const { mount, railMount, onDone, onExit } = renderSession([candidate('NO', 'flag-to-country')])
    await act(async () => {
      exitButton(railMount).click()
      submitAnswer(mount, 'Norway')
    })
    expect(onExit).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
    expect(recordAttemptMock).not.toHaveBeenCalled()
  })

  it('ignores an obsolete exit action after completion has published', async () => {
    const { mount, railMount, onDone, onExit } = renderSession([candidate('NO', 'flag-to-country')])
    submitAnswer(mount, 'Norway')
    await elapse(500)
    await act(async () => exitButton(railMount).click())
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onExit).not.toHaveBeenCalled()
  })
})

describe('previous answer facts', () => {
  it('publishes canonical facts after resolution, maps each curriculum skill, suppresses same-country prompts, and resets expansion', async () => {
    const { mount, railMount } = renderSession([
      candidate('NO'), candidate('SE', 'country-to-capital'), candidate('FI', 'flag-to-country'), candidate('GB'),
    ])
    expect(railMount.textContent).not.toContain('Previous answer')

    submitAnswer(mount, 'Norway')
    await elapse(500)
    renderRails(railMount)
    expect(railMount.textContent).toContain('Previous answer')
    expect(railMount.textContent).toContain(getCountryFacts('NO', 'country')[0].text)
    const factsPanel = railMount.querySelector('[aria-labelledby="world-countries-previous-answer-heading"]')!
    expect(factsPanel.querySelector('a[href]')).toBeNull()
    expect(factsPanel.textContent).not.toContain(getCountryFacts('NO', 'capital')[0].text)
    const moreFacts = [...railMount.querySelectorAll('button')].find(button => button.textContent === 'More facts')!
    act(() => moreFacts.click())
    expect(railMount.querySelector('button[aria-expanded="true"]')).not.toBeNull()
    expect(factsPanel.textContent).toContain(getCountryFacts('NO', 'capital')[0].text)
    expect(factsPanel.textContent).toContain(getCountryFacts('NO', 'flag')[0].text)
    expect(factsPanel.querySelector('a[href]')).toBeNull()

    submitAnswer(mount, 'Stockholm')
    await elapse(500)
    renderRails(railMount)
    expect(railMount.textContent).toContain(getCountryFacts('SE', 'capital')[0].text)
    expect(railMount.textContent).toContain('Stockholm')
    expect(railMount.querySelector('button[aria-expanded="false"]')?.textContent).toBe('More facts')

    submitAnswer(mount, 'Finland')
    await elapse(500)
    renderRails(railMount)
    expect(railMount.textContent).toContain(getCountryFacts('FI', 'flag')[0].text)
    expect(railMount.querySelector('img[alt="Flag of Finland"]')).not.toBeNull()
  })

  it('publishes canonical facts after incorrect resolution and suppresses a delayed same-country retry', async () => {
    const { mount, railMount } = renderSession([candidate('NO'), candidate('SE'), candidate('FI')])
    submitAnswer(mount, 'Sweden')
    await elapse(1800)
    renderRails(railMount)
    expect(railMount.textContent).toContain(getCountryFacts('NO', 'country')[0].text)
    expect(railMount.textContent).not.toContain('Sweden')

    submitAnswer(mount, 'Finland')
    await elapse(1800)
    renderRails(railMount)
    expect(railMount.textContent).toContain(getCountryFacts('SE', 'country')[0].text)
  })
})