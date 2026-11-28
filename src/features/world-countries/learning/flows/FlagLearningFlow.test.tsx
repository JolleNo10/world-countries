// @vitest-environment jsdom

import { act, type ComponentProps, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { countries } from '@/features/world-countries/data/countries'
import { getCountryFlagUrl } from '@/features/world-countries/data/countryFlags'
import { CORRECTION_FEEDBACK_DURATION_MS, SUCCESS_FEEDBACK_DURATION_MS } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'
import * as scheduler from '../schedulerLearningSession'
import { getSubregionLearningState } from '../subregionLearningStore'
import { FlagLearningFlow } from './FlagLearningFlow'

const useRails = vi.hoisted(() => vi.fn<(rails: { left?: ReactNode; right?: ReactNode }) => void>())
const recordAttempt = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('@/app/layout/PageLayoutContext', () => ({ useRails }))
vi.mock('../recallProgress', async importOriginal => ({
  ...await importOriginal<typeof import('../recallProgress')>(),
  recordCountryRecallAttempt: recordAttempt,
}))

const norway = countries.find(country => country.id === 'NO')!
const japan = countries.find(country => country.id === 'JP')!
const iceland = countries.find(country => country.id === 'IS')!
const roots: Root[] = []

function mountRoot() {
  const mount = document.createElement('div')
  document.body.append(mount)
  const root = createRoot(mount)
  roots.push(root)
  return { root, mount }
}

afterEach(() => {
  act(() => roots.splice(0).forEach(root => root.unmount()))
  document.body.replaceChildren()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

function click(mount: HTMLElement, label: string) {
  const button = [...mount.querySelectorAll('button')].find(button => button.textContent?.trim().startsWith(label))
  expect(button, label).toBeDefined()
  act(() => button!.click())
}

function answer(mount: HTMLElement, value: string) {
  const input = mount.querySelector('input')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  click(mount, 'Check')
}

function renderFlow(options: Partial<ComponentProps<typeof FlagLearningFlow>> = {}) {
  const { root, mount } = mountRoot()
  const { root: railRoot, mount: railMount } = mountRoot()
  const props: ComponentProps<typeof FlagLearningFlow> = {
    continent: norway.continent, subregion: norway.subregionId, entries: [norway], activeCountries: [norway, japan],
    newItemsPerSet: 3, schedulerSettings: { sessionUnmasteredShare: 0.5 }, fuzzyMatching: true,
    onPhaseChange: vi.fn(), onExit: vi.fn(), recordCompletion: true, recordFinalRecallEvidence: true, ...options,
  }
  const render = (overrides: Partial<typeof props> = {}) =>
    act(() => root.render(<FlagLearningFlow {...props} {...overrides} />))
  const rails = () => {
    const current = useRails.mock.lastCall?.[0]
    act(() => railRoot.render(<>{current?.left}{current?.right}</>))
    return railMount
  }
  render()
  return { mount, render, rails }
}

it('commits one recognition grid per occurrence, uses the launch pool, and submits after feedback exactly once', () => {
  vi.useFakeTimers()
  const clock = vi.spyOn(performance, 'now').mockReturnValue(100)
  const submit = vi.spyOn(scheduler, 'submitSchedulerLearningAnswer')
  const { mount, render, rails } = renderFlow()
  click(mount, 'Select flags')
  expect(mount.querySelector('h1')?.textContent).toContain(norway.country)
  const options = () => [...mount.querySelectorAll<HTMLButtonElement>('button[aria-label^="Flag option"]')]
  const flags = () => options().map(button => button.querySelector('img')?.getAttribute('src'))
  const initial = flags()
  expect(new Set(initial)).toEqual(new Set([getCountryFlagUrl(norway.id), getCountryFlagUrl(japan.id)]))

  render({ activeCountries: [norway, iceland] })
  expect(flags()).toEqual(initial)
  const staleRails = rails()
  expect(staleRails.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('0')
  const first = options()[0]!
  clock.mockReturnValue(245)
  act(() => {
    [...mount.querySelectorAll('button')].find(button => button.textContent === "Don't know")!.click()
    first.click()
  })
  act(() => vi.advanceTimersByTime(CORRECTION_FEEDBACK_DURATION_MS - 1))
  expect(submit).not.toHaveBeenCalled()
  expect(options().every(button => button.disabled)).toBe(true)
  expect(mount.querySelector('[data-world-answer-outcome="revealed"]')).not.toBeNull()

  act(() => vi.advanceTimersByTime(1))
  expect(submit).toHaveBeenCalledTimes(1)
  expect(submit).toHaveBeenCalledWith(expect.objectContaining({ currentKey: norway.id }), { correct: false, latencyMs: 145 }, expect.anything(), expect.any(Function))
  expect(mount.querySelector('h1')?.textContent).toContain(norway.country)
  expect(options()[0]).not.toBe(first)
  expect(options().every(button => !button.disabled)).toBe(true)
  expect(new Set(flags())).toEqual(new Set(initial))
  click(staleRails, 'Next: Recall')
  expect(options()).toHaveLength(2)

  clock.mockReturnValue(500)
  act(() => options().find(button => button.querySelector('img')?.getAttribute('src') === getCountryFlagUrl(norway.id))!.click())
  expect(submit).toHaveBeenCalledTimes(1)
  act(() => vi.advanceTimersByTime(SUCCESS_FEEDBACK_DURATION_MS))
  expect(submit).toHaveBeenCalledTimes(2)
  expect(submit).toHaveBeenLastCalledWith(expect.objectContaining({ currentKey: norway.id }), { correct: true, latencyMs: 255 }, expect.anything(), expect.any(Function))

  click(mount, "Don't know")
  click(rails(), 'Back')
  act(() => vi.advanceTimersByTime(CORRECTION_FEEDBACK_DURATION_MS))
  expect(submit).toHaveBeenCalledTimes(2)
  expect(mount.querySelector('img')?.alt).toBe('Flag of Norway')
  expect(recordAttempt).not.toHaveBeenCalled()
})

it('uses neutral non-map prompts, shared fuzzy feedback and ordered repair, and records Final recall only', () => {
  vi.useFakeTimers()
  const clock = vi.spyOn(performance, 'now').mockReturnValue(100)
  const country = { ...norway, countryAliases: ['Norge'] }
  const { mount, rails } = renderFlow({ entries: [country], activeCountries: [country] })
  click(mount, 'Recall flags')
  expect(mount.querySelector('img')?.alt).toBe('Flag to identify')
  expect(mount.textContent + rails().textContent).not.toContain('Norway')
  expect(rails().querySelector('ol')).toBeNull()
  expect(mount.querySelector('input')?.getAttribute('aria-describedby')).toBe(mount.querySelector('h1')?.id)

  answer(mount, 'Norwya')
  expect(mount.querySelector('[data-world-answer-outcome="fuzzy"]')).not.toBeNull()
  expect(mount.querySelector('[data-fuzzy-spelling-action="practice"]')).not.toBeNull()
  expect(recordAttempt).not.toHaveBeenCalled()
  click(rails(), 'Back')
  click(rails(), 'Jump to final recall')
  click(mount, 'Start final recall')
  expect(mount.textContent + rails().textContent).not.toContain('Norway')

  clock.mockReturnValue(210)
  answer(mount, 'Iceland')
  expect(mount.querySelector('[data-world-answer-outcome="incorrect"]')?.textContent).toContain('Norway')
  expect(recordAttempt).toHaveBeenNthCalledWith(1, 'NO', 'flag-to-country', expect.objectContaining({
    ok: false, ms: 110, evidenceKind: 'recall', attemptType: 'learning',
  }))
  act(() => vi.advanceTimersByTime(CORRECTION_FEEDBACK_DURATION_MS))
  expect(mount.textContent).toContain('Repair traversal')
  expect(getSubregionLearningState(norway.subregionId, [country])).toBeNull()

  const repairInput = mount.querySelector('input')
  clock.mockReturnValue(340)
  answer(mount, 'Iceland')
  act(() => vi.advanceTimersByTime(CORRECTION_FEEDBACK_DURATION_MS))
  expect(recordAttempt).toHaveBeenNthCalledWith(2, 'NO', 'flag-to-country', expect.objectContaining({ ok: false, ms: 130 }))
  expect(mount.textContent).toContain('Repair traversal')
  expect(mount.querySelector('input')).not.toBe(repairInput)

  clock.mockReturnValue(460)
  answer(mount, 'Norge')
  act(() => vi.advanceTimersByTime(SUCCESS_FEEDBACK_DURATION_MS))
  expect(mount.textContent).not.toContain('Flag Learning complete')
  clock.mockReturnValue(760)
  answer(mount, 'Norway')
  act(() => vi.advanceTimersByTime(SUCCESS_FEEDBACK_DURATION_MS))
  expect(mount.textContent).toContain('Flag Learning complete')
  expect(recordAttempt).toHaveBeenCalledTimes(4)
  expect(recordAttempt).toHaveBeenNthCalledWith(3, 'NO', 'flag-to-country', expect.objectContaining({ ok: true, ms: 120 }))
  expect(getSubregionLearningState(norway.subregionId, [country])).toEqual({ subregionId: norway.subregionId, flagsLearnedAt: expect.any(Number) })
})

it.each([
  { label: 'whole scope', recordCompletion: true, partial: false, grantsMilestone: true },
  { label: 'partial scope', recordCompletion: true, partial: true, grantsMilestone: false },
  { label: 'Relearn', recordCompletion: false, partial: false, grantsMilestone: false },
])('confirms skip according to the launch permissions for $label', ({ recordCompletion, partial, grantsMilestone }) => {
  const active = partial ? [norway, iceland, japan] : [norway, japan]
  const { mount, render, rails } = renderFlow({ activeCountries: active, recordCompletion })
  render({ activeCountries: [norway, japan, iceland] })
  click(rails(), 'Jump to final recall')
  click(rails(), 'Skip final recall')
  click(mount, 'Skip as completed')
  expect(mount.textContent).toContain('Flag Learning complete')
  if (grantsMilestone) {
    expect(getSubregionLearningState(norway.subregionId, active)?.flagsLearnedAt).toEqual(expect.any(Number))
    expect(getSubregionLearningState(norway.subregionId, [norway, iceland])).toBeNull()
    expect(recordAttempt).toHaveBeenCalledTimes(1)
    expect(recordAttempt).toHaveBeenCalledWith('NO', 'flag-to-country', expect.objectContaining({ ok: true, ms: NaN, attemptType: 'learning' }))
    click(mount, 'Learn again')
    expect(mount.querySelector('h1')?.textContent).toBe('Norway')
    click(rails(), 'Jump to final recall')
    click(rails(), 'Skip final recall')
    click(mount, 'Skip as completed')
    expect(recordAttempt).toHaveBeenCalledTimes(1)
  } else {
    expect(getSubregionLearningState(norway.subregionId, active)).toBeNull()
    expect(recordAttempt).not.toHaveBeenCalled()
  }
})

it('waits for accepted Flag evidence before completing the return to Today', async () => {
  vi.useFakeTimers()
  let finishWrite!: () => void
  recordAttempt.mockImplementationOnce(() => new Promise<void>(resolve => { finishWrite = resolve }))
  const onDone = vi.fn()
  const onExit = vi.fn()
  const { mount, rails } = renderFlow({ onDone, onExit })
  click(rails(), 'Jump to final recall')
  click(mount, 'Start final recall')
  answer(mount, 'Norway')
  act(() => vi.advanceTimersByTime(SUCCESS_FEEDBACK_DURATION_MS))

  click(mount, 'Back to Learning')
  click(rails(), 'Exit')
  click(mount, 'Learn again')
  expect(onDone).not.toHaveBeenCalled()
  expect(onExit).not.toHaveBeenCalled()
  expect(mount.textContent).toContain('Flag Learning complete')

  await act(async () => finishWrite())
  expect(onDone).toHaveBeenCalledTimes(1)
  expect(onExit).not.toHaveBeenCalled()
  expect(recordAttempt).toHaveBeenCalledTimes(1)
})
