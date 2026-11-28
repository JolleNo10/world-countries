// @vitest-environment jsdom

import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Country } from '@/features/world-countries/data/countries'
import { getSubregionLearningState } from '@/features/world-countries/learning/subregionLearningStore'
import { CountryLearningFlow } from './CountryLearningFlow'

const useRailsMock = vi.hoisted(() => vi.fn())
const learningMapSurfaceMock = vi.hoisted(() => vi.fn())
const recordAttemptMock = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('@/app/layout/PageLayoutContext', () => ({ useRails: useRailsMock }))
vi.mock('@/features/world-countries/learning/recallProgress', async importOriginal => ({
  ...(await importOriginal<typeof import('@/features/world-countries/learning/recallProgress')>()),
  recordCountryRecallAttempt: recordAttemptMock,
}))
vi.mock('./LearningMapSurface', () => ({ LearningMapSurface: (props: { context: ReactNode; mapMeta?: ReactNode; children: ReactNode }) => { learningMapSurfaceMock(props); return createElement('div', null, props.mapMeta, props.context, props.children) } }))
vi.mock('./StagedWalkthroughStep', () => ({
  StagedWalkthroughStep: ({ onMove, onContinue }: { onMove: (offset: -1 | 1) => void; onContinue: () => void }) => <>
    <button type="button" data-testid="walkthrough-previous" onClick={() => onMove(-1)}>Previous</button>
    <button type="button" data-testid="walkthrough-next" onClick={() => onMove(1)}>Next</button>
    <button type="button" data-testid="start-location" onClick={onContinue}>Start location</button>
  </>,
}))
vi.mock('./SchedulerLocationPracticeStep', () => ({
  SchedulerLocationPracticeStep: ({ onSelect, onBack }: { onSelect: (correct: boolean, latencyMs: number) => void; onBack: () => void }) => <>
    <button type="button" data-testid="location-submit" onClick={() => onSelect(true, 100)}>Correct location</button>
    <button type="button" data-testid="location-back" onClick={onBack}>Back to Meet countries</button>
  </>,
}))
vi.mock('./SchedulerPracticeStep', () => ({
  SchedulerPracticeStep: ({ onSubmit }: { onSubmit: (correct: boolean, latencyMs: number) => void }) => <button type="button" data-testid="practice-submit" onClick={() => onSubmit(true, 100)}>Correct Country</button>,
}))
vi.mock('./StagedLearningReadyStep', () => ({
  StagedLearningReadyStep: ({ title, summary, nextDescription, nextLabel, onNext, celebration }: { title: string; summary: string; nextDescription: string; nextLabel: string; onNext: () => void; celebration?: string }) => <><div data-testid="ready-copy">{title} {summary} {nextDescription} {nextLabel}</div>{celebration && <span data-celebration-level={celebration} />}<button type="button" data-testid="ready-next" onClick={onNext}>Next</button></>,
  FinalRecallGate: ({ onStart }: { onStart: () => void }) => <button type="button" data-testid="final-start" onClick={onStart}>Final recall</button>,
}))
vi.mock('./StagedFinalRecallStep', () => ({ StagedFinalRecallStep: ({ entries: finalEntries, onSubmit, onRecordAnswer }: { entries: readonly Country[]; onSubmit: (correct: boolean) => void; onRecordAnswer?: (country: Country, correct: boolean, latencyMs: number) => void }) => <button type="button" data-testid="final-submit" onClick={() => { onRecordAnswer?.(finalEntries[0]!, true, 1234); onSubmit(true) }}>Correct final</button> }))
vi.mock('@/features/world-countries/mnemonics/GeographyMnemonicView', () => ({ GeographyMnemonicView: () => null }))
vi.mock('@/features/world-countries/mnemonics/GeographyMnemonicEditor', () => ({ GeographyMnemonicEditor: () => null }))
vi.mock('@/features/world-countries/mnemonics/CountryCapitalMnemonicPanel', () => ({ CountryCapitalMnemonicPanel: () => null }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const entries: Country[] = [
  { id: 'NO', country: 'Norway', capital: 'Oslo', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
]

const walkthroughEntries: Country[] = [
  { id: 'IS', country: 'Iceland', capital: 'Reykjavík', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
  ...entries,
]
const fullWalkthroughEntries: Country[] = [
  ...walkthroughEntries,
  { id: 'DK', country: 'Denmark', capital: 'Copenhagen', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
  { id: 'FI', country: 'Finland', capital: 'Helsinki', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
]
const setProgressEntries: Country[] = [
  ...fullWalkthroughEntries,
  { id: 'EE', country: 'Estonia', capital: 'Tallinn', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
  { id: 'LV', country: 'Latvia', capital: 'Riga', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
  { id: 'LT', country: 'Lithuania', capital: 'Vilnius', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
  { id: 'GB', country: 'United Kingdom', capital: 'London', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
  { id: 'IE', country: 'Ireland', capital: 'Dublin', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
]

let root: Root | null = null
let railRoot: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  act(() => railRoot?.unmount())
  root = null
  railRoot = null
  document.body.replaceChildren()
  localStorage.clear()
  useRailsMock.mockReset()
  learningMapSurfaceMock.mockReset()
  recordAttemptMock.mockClear()
})

function renderRail() {
  const config = useRailsMock.mock.calls[useRailsMock.mock.calls.length - 1]?.[0] as { right?: ReactNode; left?: ReactNode } | undefined
  const mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    railRoot = createRoot(mount)
    railRoot.render(createElement('div', null, config?.right))
  })
  return mount
}

function renderLeftRail() {
  const config = useRailsMock.mock.calls[useRailsMock.mock.calls.length - 1]?.[0] as { left?: ReactNode } | undefined
  const mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    railRoot?.unmount()
    railRoot = createRoot(mount)
    railRoot.render(createElement('div', null, config?.left))
  })
  return mount
}

function renderFlow(flowEntries: readonly Country[] = entries, countriesEstablished = false, capitalsEstablished = false, recordCompletion = true, recordFinalRecallEvidence = recordCompletion, subregionId: 'northern-europe' | null = 'northern-europe'): HTMLDivElement {
  const container = document.createElement('div')
  document.body.append(container)
  act(() => {
    root = createRoot(container)
    root.render(
      <CountryLearningFlow
        continent="Europe"
        subregion={subregionId ?? undefined}
        entries={flowEntries}
        countriesEstablished={countriesEstablished}
        capitalsEstablished={capitalsEstablished}
        recordCompletion={recordCompletion}
        recordFinalRecallEvidence={recordFinalRecallEvidence}
        newItemsPerSet={3}
        schedulerSettings={{ masteryLatencyFactor: 1.4, sessionUnmasteredShare: 0.5 }}
        fuzzyMatching={false}
        onPhaseChange={() => undefined}
        onExit={() => undefined}
      />,
    )
  })
  return container
}

function reachCountryFinalGate(container: HTMLDivElement): HTMLDivElement {
  act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
  for (let attempt = 0; attempt < 3; attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="location-submit"]')!.click())
  act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
  for (let attempt = 0; attempt < 3; attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="practice-submit"]')!.click())
  act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())

  const finalRecallRail = renderRail()
  expect(finalRecallRail.textContent).not.toContain('Skip final recall')
  act(() => [...finalRecallRail.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Back to Final recall')?.click())
  return renderRail()
}

function expectCountryWalkthrough(container: HTMLDivElement, task: unknown, country: Country) {
  expect(container.textContent).toContain(country.country)
  expect(container.textContent).not.toContain(country.capital)
  expect(container.textContent).not.toContain('Country ↔ Capital')
  expect(task).toMatchObject({ direction: 'Meet the countries', cue: country.country })
  expect(task).not.toHaveProperty('answerKind')
  expect(container.textContent).not.toMatch(/Step [23]/)
}

describe('CountryLearningFlow scheduler progress wiring', () => {
  it('offers the initial Subregion shortcut and opens the full Final recall gate', () => {
    const container = renderFlow(fullWalkthroughEntries)
    const initialRail = renderRail()
    expect([...initialRail.querySelectorAll<HTMLButtonElement>('button')].slice(0, 3).map(button => button.textContent)).toEqual(['Skip to Find', 'Jump to final recall', 'Exit'])

    act(() => [...initialRail.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Jump to final recall')?.click())

    expect(container.querySelector('[data-testid="final-start"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="final-submit"]')).toBeNull()
    const finalRecallRail = renderLeftRail()
    expect(finalRecallRail.textContent).toContain('Final recall')
    expect(finalRecallRail.textContent).toContain('All 4 Countries')
    expect(finalRecallRail.querySelectorAll('[data-learning-set="active-scope"]')).toHaveLength(4)

    const backRail = renderRail()
    act(() => [...backRail.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Back to learning')?.click())
    expect(container.querySelector('[data-testid="start-location"]')).not.toBeNull()
    expect(renderRail().textContent).toContain('Jump to final recall')

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="walkthrough-next"]')!.click())
    expect(renderRail().textContent).not.toContain('Jump to final recall')
  })

  it('uses the existing Final recall evidence and completion path after a direct jump', () => {
    const container = renderFlow()
    const initialRail = renderRail()

    act(() => [...initialRail.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Jump to final recall')?.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="final-start"]')!.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="final-submit"]')!.click())

    expect(recordAttemptMock).toHaveBeenCalledWith('NO', 'location-to-country', expect.objectContaining({ ok: true, evidenceKind: 'recall' }))
    expect(getSubregionLearningState('northern-europe')).toMatchObject({ countriesLearnedAt: expect.any(Number) })
  })

  it('starts the complete Country Final recall order after the shortcut gate', () => {
    const container = renderFlow(fullWalkthroughEntries)
    const initialRail = renderRail()

    act(() => [...initialRail.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Jump to final recall')?.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="final-start"]')!.click())

    expect(learningMapSurfaceMock.mock.calls[learningMapSurfaceMock.mock.calls.length - 1]?.[0].task).toMatchObject({ direction: 'Final recall', progress: { current: 1, total: 4 } })
  })

  it('does not expose the Subregion shortcut for a temporary proficiency scope', () => {
    const container = renderFlow(entries, false, false, true, true, null)
    expect(container.querySelector('[data-testid="start-location"]')).not.toBeNull()
    expect(renderRail().textContent).not.toContain('Jump to final recall')
  })

  it('reports the actual completed Set outcome and truthful next stage', () => {
    const container = renderFlow(entries)
    expect(container.textContent).not.toContain('Set 1')

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
    for (let attempt = 0; attempt < 20 && container.querySelector('[data-testid="location-submit"]'); attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="location-submit"]')!.click())
    expect(container.querySelector('[data-celebration-level]')).toBeNull()
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    expect(learningMapSurfaceMock.mock.calls[learningMapSurfaceMock.mock.calls.length - 1]?.[0].task).toMatchObject({ direction: 'Recall the countries', sessionContext: '1 country' })
    expect(container.textContent).not.toMatch(/Step [23]/)
    for (let attempt = 0; attempt < 20 && container.querySelector('[data-testid="practice-submit"]'); attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="practice-submit"]')!.click())

    expect(container.querySelector('[data-celebration-level]')?.getAttribute('data-celebration-level')).toBe('set')
    expect(container.querySelector('[data-testid="ready-copy"]')?.textContent).toContain('Practice complete')
    expect(container.querySelector('[data-testid="ready-copy"]')?.textContent).not.toContain('Set 1')
    expect(container.querySelector('[data-testid="ready-copy"]')?.textContent).toContain('You recalled all 1 country in this practice.')
    expect(container.querySelector('[data-testid="ready-copy"]')?.textContent).toContain('Start final recall')
  })

  it('keeps the Country walkthrough focused on Country identity while moving between Countries', () => {
    const container = renderFlow(fullWalkthroughEntries)
    const latestTask = () => learningMapSurfaceMock.mock.calls[learningMapSurfaceMock.mock.calls.length - 1]?.[0].task

    expectCountryWalkthrough(container, latestTask(), fullWalkthroughEntries[0]!)
    expect(container.querySelector('[data-learning-active-scope]')?.textContent).toBe('Current Set · 2 Countries')
    expect(container.querySelector('[data-learning-full-scope]')?.textContent).toBe('Northern Europe · 4 Countries total')

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="walkthrough-next"]')!.click())
    expectCountryWalkthrough(container, latestTask(), fullWalkthroughEntries[1]!)

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="walkthrough-previous"]')!.click())
    expectCountryWalkthrough(container, latestTask(), fullWalkthroughEntries[0]!)
  })

  it('retains Set identity when a Learning plan has multiple Sets', () => {
    const container = renderFlow(fullWalkthroughEntries)

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
    expect(learningMapSurfaceMock.mock.calls[learningMapSurfaceMock.mock.calls.length - 1]?.[0].task).toMatchObject({ sessionContext: 'Set 1 · 2 countries' })
  })

  it('seeds Country progress from existing durable state on a fresh flow', () => {
    const container = renderFlow(entries, true)
    const leftRail = renderLeftRail()

    expect(leftRail.textContent).toContain('Meet the countries')
    expect(leftRail.textContent).not.toContain('Learning progress')
    expect(container.querySelector('[data-testid="start-location"]')).not.toBeNull()
  })

  it('keeps full-order map numbering and previous/current/upcoming Set states aligned', () => {
    const container = renderFlow(setProgressEntries)
    const latestTask = () => learningMapSurfaceMock.mock.calls[learningMapSurfaceMock.mock.calls.length - 1]?.[0]

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
    for (let attempt = 0; attempt < 20 && container.querySelector('[data-testid="location-submit"]'); attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="location-submit"]')!.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    for (let attempt = 0; attempt < 20 && container.querySelector('[data-testid="practice-submit"]'); attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="practice-submit"]')!.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())

    const leftRail = renderLeftRail()
    expect(leftRail.querySelectorAll('[data-learning-set="previous"]')).toHaveLength(3)
    expect(leftRail.querySelectorAll('[data-learning-set="current"]')).toHaveLength(3)
    expect(leftRail.querySelectorAll('[data-learning-set="upcoming"]')).toHaveLength(3)
    expect(leftRail.querySelector('[data-learning-set="previous"]')?.textContent).toContain('Iceland')
    expect(leftRail.querySelector('[data-learning-set="current"]')?.textContent).toContain('Finland')
    expect(leftRail.querySelector('[data-learning-set="upcoming"]')?.textContent).toContain('Lithuania')

    const labels = latestTask().presentation.countryLabelsById as ReadonlyMap<string, string>
    expect(labels.get('FI')).toBe('4. Finland')
    expect(labels.get('EE')).toBe('5. Estonia')
    expect(labels.get('LV')).toBe('6. Latvia')
    expect(labels.get('FI')).not.toBe('1. Finland')
  })

  it('keeps Country context truthful through Combined and Final phases', () => {
    const container = renderFlow(fullWalkthroughEntries)
    const finishSet = () => {
      act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
      for (let attempt = 0; attempt < 20 && container.querySelector('[data-testid="location-submit"]'); attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="location-submit"]')!.click())
      act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
      for (let attempt = 0; attempt < 20 && container.querySelector('[data-testid="practice-submit"]'); attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="practice-submit"]')!.click())
      act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    }

    finishSet()
    finishSet()

    const combinedRail = renderLeftRail()
    expect(combinedRail.textContent).toContain("Mix what you've learned")
    expect(combinedRail.textContent).toContain('4 of 4 Countries introduced')
    expect(combinedRail.querySelectorAll('[data-learning-set="introduced"]')).toHaveLength(4)
    expect(combinedRail.querySelector('[data-learning-current-set]')).toBeNull()

    for (let attempt = 0; attempt < 20 && container.querySelector('[data-testid="practice-submit"]'); attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="practice-submit"]')!.click())
    expect(container.querySelector('[data-celebration-level]')).toBeNull()
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())

    const finalRecallRail = renderLeftRail()
    expect(finalRecallRail.textContent).toContain('Final recall')
    expect(finalRecallRail.textContent).toContain('All 4 Countries')
    expect(finalRecallRail.querySelectorAll('[data-learning-set="active-scope"]')).toHaveLength(4)
    expect(finalRecallRail.querySelector('[data-learning-current-set]')).toBeNull()
    expect(finalRecallRail.querySelector('[data-learning-previous-set]')).toBeNull()
    expect(finalRecallRail.textContent).toContain('All 4 Countries')
    expect(finalRecallRail.textContent).not.toContain('Upcoming')
  })

  it('keeps location scheduler progress on the center task surface', () => {
    const container = document.createElement('div')
    document.body.append(container)
    act(() => {
      root = createRoot(container)
      root.render(
        <CountryLearningFlow
          continent="Europe"
          subregion="northern-europe"
          entries={entries}
          newItemsPerSet={3}
          schedulerSettings={{ masteryLatencyFactor: 1.4, sessionUnmasteredShare: 0.5 }}
          fuzzyMatching={false}
          onPhaseChange={() => undefined}
          onExit={() => undefined}
        />,
      )
    })

    expect(renderRail().querySelector('[role="progressbar"]')).toBeNull()

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())

    const locationRail = renderRail()
    expect(locationRail.textContent).not.toContain('Practice progress')
    expect(learningMapSurfaceMock.mock.calls[learningMapSurfaceMock.mock.calls.length - 1]?.[0].task.progress).toMatchObject({ label: 'Find', current: 0, total: 1 })
  })

  it('passes Country answer semantics to the shared map surface for active location practice', () => {
    const container = document.createElement('div')
    document.body.append(container)
    act(() => {
      root = createRoot(container)
      root.render(
        <CountryLearningFlow
          continent="Europe"
          subregion="northern-europe"
          entries={entries}
          newItemsPerSet={3}
          schedulerSettings={{ masteryLatencyFactor: 1.4, sessionUnmasteredShare: 0.5 }}
          fuzzyMatching={false}
          onPhaseChange={() => undefined}
          onExit={() => undefined}
        />,
      )
    })

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
    expect(learningMapSurfaceMock.mock.calls[learningMapSurfaceMock.mock.calls.length - 1]?.[0]).toMatchObject({ task: { answerKind: 'country', direction: 'Find the countries', sessionContext: '1 country' }, cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' } })
    expect(container.textContent).not.toMatch(/Step [23]/)
  })

  it('returns from Location Practice to Meet the countries with journey-consistent wording', () => {
    const container = renderFlow()
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())

    expect(renderRail().textContent).toContain('Back to Meet countries')
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="location-back"]')!.click())

    expect(container.querySelector('[data-testid="start-location"]')).not.toBeNull()
    expect(learningMapSurfaceMock.mock.calls[learningMapSurfaceMock.mock.calls.length - 1]?.[0].task).toMatchObject({ direction: 'Meet the countries', cue: 'Norway' })
  })

  it('keeps established Country progress after completing and restarting Learning', () => {
    const container = renderFlow()
    expect(renderLeftRail().textContent).toContain('Meet the countries')

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
    for (let attempt = 0; attempt < 3; attempt += 1) {
      act(() => container.querySelector<HTMLButtonElement>('[data-testid="location-submit"]')!.click())
    }
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    for (let attempt = 0; attempt < 3; attempt += 1) {
      act(() => container.querySelector<HTMLButtonElement>('[data-testid="practice-submit"]')!.click())
    }
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="final-submit"]')!.click())

    expect(getSubregionLearningState('northern-europe')).toMatchObject({ countriesLearnedAt: expect.any(Number) })
    act(() => [...container.querySelectorAll('button')].find(button => button.textContent === 'Learn again')?.click())

    expect(container.querySelector('[data-testid="start-location"]')).not.toBeNull()
    const restartedRail = renderLeftRail()
    expect(restartedRail.textContent).toContain('Meet the countries')
    expect(restartedRail.textContent).not.toContain('Learning progress')
  })

  it('records Curriculum Final recall as Country recall evidence after staged practice', () => {
    const container = renderFlow()

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
    for (let attempt = 0; attempt < 3; attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="location-submit"]')!.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    for (let attempt = 0; attempt < 3; attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="practice-submit"]')!.click())
    expect(recordAttemptMock).not.toHaveBeenCalled()

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="final-submit"]')!.click())

    expect(recordAttemptMock).toHaveBeenCalledWith('NO', 'location-to-country', expect.objectContaining({
      ok: true,
      ms: 1234,
      evidenceKind: 'recall',
    }))
    expect(getSubregionLearningState('northern-europe')).toMatchObject({ countriesLearnedAt: expect.any(Number) })
  })

  it('records Relearn Final recall without writing a Country Learning milestone', () => {
    const container = renderFlow(entries, true, true, false, true)

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="start-location"]')!.click())
    for (let attempt = 0; attempt < 3; attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="location-submit"]')!.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    for (let attempt = 0; attempt < 3; attempt += 1) act(() => container.querySelector<HTMLButtonElement>('[data-testid="practice-submit"]')!.click())
    expect(recordAttemptMock).not.toHaveBeenCalled()

    act(() => container.querySelector<HTMLButtonElement>('[data-testid="ready-next"]')!.click())
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="final-submit"]')!.click())

    expect(recordAttemptMock).toHaveBeenCalledWith('NO', 'location-to-country', expect.objectContaining({
      ok: true,
      ms: 1234,
      evidenceKind: 'recall',
    }))
    expect(getSubregionLearningState('northern-europe')).toBeNull()
  })

  it('confirms skipping Final recall before completing Country Learning', () => {
    const container = renderFlow(entries, false, false, true)
    const finalGateRail = reachCountryFinalGate(container)
    const actionButtons = [...finalGateRail.querySelectorAll<HTMLButtonElement>('button')]

    expect(actionButtons.slice(0, 3).map(button => button.textContent)).toEqual(['Skip final recall', 'Back', 'Exit'])
    const skipTrigger = actionButtons[0]!
    act(() => {
      skipTrigger.focus()
      skipTrigger.click()
    })

    const dialog = container.querySelector<HTMLElement>('[role="dialog"]')!
    const labelledTitle = dialog.querySelector(`#${dialog.getAttribute('aria-labelledby')}`)
    const describedText = dialog.querySelector(`#${dialog.getAttribute('aria-describedby')}`)
    expect(labelledTitle?.textContent).toBe('Skip final recall?')
    expect(describedText?.textContent).toContain('counts as one successful recall for each Country')
    expect(dialog.textContent).toContain('Northern Europe · Countries')
    expect([...dialog.querySelectorAll('button')].map(button => button.textContent)).toEqual(['Dismiss', 'Skip as completed'])
    expect(document.activeElement).toBe(dialog.querySelector('[data-testid="final-recall-skip-dismiss"]'))
    expect(getSubregionLearningState('northern-europe')).toBeNull()
    expect(container.querySelector('[data-testid="final-start"]')).not.toBeNull()

    act(() => dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(skipTrigger)
    expect(renderRail().textContent).toContain('Skip final recall')

    act(() => {
      skipTrigger.focus()
      skipTrigger.click()
    })
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="final-recall-skip-confirm"]')!.click())

    expect(recordAttemptMock).toHaveBeenCalledWith('NO', 'location-to-country', expect.objectContaining({
      ok: true,
      evidenceKind: 'recall',
    }))
    expect(container.textContent).toContain('Countries learned')
    expect(getSubregionLearningState('northern-europe')).toMatchObject({ countriesLearnedAt: expect.any(Number) })
    expect(container.querySelector('[data-testid="final-recall-skip-confirm"]')).toBeNull()
  })

  it('completes a temporary Country run when Final recall is skipped without writing a milestone', () => {
    const container = renderFlow(entries, false, false, false)
    const finalGateRail = reachCountryFinalGate(container)

    act(() => [...finalGateRail.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Skip final recall')?.click())
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('temporary Countries run')
    act(() => container.querySelector<HTMLButtonElement>('[data-testid="final-recall-skip-confirm"]')!.click())

    expect(container.textContent).toContain("doesn't change your guided region progress")
    expect(getSubregionLearningState('northern-europe')).toBeNull()
  })
})
