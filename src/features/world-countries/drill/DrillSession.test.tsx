// @vitest-environment jsdom

import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Country } from '@/features/world-countries/data/countries'
import { countries } from '@/features/world-countries/data/countries'
import { createDrillSelection } from './drillSelection'
import { createDrillSession } from './drillSessionState'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const useRailsMock = vi.hoisted(() => vi.fn())
const learningMapMock = vi.hoisted(() => vi.fn())
const countryCapitalPanelMock = vi.hoisted(() => vi.fn())

vi.mock('@/app/layout/PageLayoutContext', () => ({
  useRails: useRailsMock,
  usePageLayoutPresentation: vi.fn(),
}))

vi.mock('@/features/world-countries/learning/CountryLearningMap', () => ({
  CountryLearningMap: (props: Record<string, unknown>) => {
    learningMapMock(props)
    return createElement('div', { 'data-testid': 'country-learning-map' })
  },
}))

vi.mock('@/features/world-countries/mnemonics/CountryCapitalMnemonicPanel', () => ({
  CountryCapitalMnemonicPanel: (props: Record<string, unknown>) => {
    countryCapitalPanelMock(props)
    const country = props.country as Country
    return createElement('article', { 'data-testid': 'country-capital-mnemonic' }, `${country.country} ↔ ${country.capital}`)
  },
}))

import { DrillSession } from './DrillSession'
import { PracticeSession } from '@/features/world-countries/practice/PracticeSession'

const norway: Country = {
  id: 'NO',
  country: 'Norway',
  capital: 'Oslo',
  continent: 'Europe',
  subregionId: 'northern-europe',
  subregion: 'Northern Europe',
}

const sweden: Country = {
  id: 'SE',
  country: 'Sweden',
  capital: 'Stockholm',
  continent: 'Europe',
  subregionId: 'northern-europe',
  subregion: 'Northern Europe',
}

const finland: Country = {
  id: 'FI',
  country: 'Finland',
  capital: 'Helsinki',
  continent: 'Europe',
  subregionId: 'northern-europe',
  subregion: 'Northern Europe',
}

function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

let root: Root | null = null
let railRoot: Root | null = null

function renderRightRail(mount: HTMLElement): void {
  const config = useRailsMock.mock.calls[useRailsMock.mock.calls.length - 1]?.[0] as { right?: ReactNode } | undefined
  act(() => {
    if (!railRoot) railRoot = createRoot(mount)
    railRoot.render(createElement('div', null, config?.right))
  })
}

afterEach(() => {
  vi.useRealTimers()
  act(() => root?.unmount())
  act(() => railRoot?.unmount())
  root = null
  railRoot = null
  document.body.replaceChildren()
  useRailsMock.mockReset()
  learningMapMock.mockReset()
  countryCapitalPanelMock.mockReset()
})

describe('DrillSession map presentation', () => {
  it('keeps expanded task context in the dominant card and isolates progress', async () => {
    const mount = document.createElement('div')
    const railMount = document.createElement('div')
    document.body.append(mount, railMount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries-capitals', countryIds: ['NO', 'SE'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        onAnswer: vi.fn(),
        onContinueStep: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    expect(mount.querySelector('[data-world-countries-task-progress]')).toBeNull()
    expect(mount.querySelector('[data-world-countries-task][data-world-countries-task-presentation="standard"]')).not.toBeNull()
    renderRightRail(railMount)
    expect(railMount.textContent).toContain('Country 1 / 2')
    expect(railMount.textContent).not.toContain('Location → Country')

    await act(async () => {
      mount.querySelector<HTMLButtonElement>('[aria-label="Expand map"]')?.click()
      await Promise.resolve()
    })

    const taskPrompt = mount.querySelector('[data-world-countries-task]')
    const progressCard = mount.querySelector('[data-world-countries-task-progress]')
    const taskMain = taskPrompt?.querySelector('[data-world-countries-task-main]')

    expect(progressCard?.textContent).toContain('Country 1 / 2')
    expect(progressCard?.querySelector('[role="progressbar"]')).not.toBeNull()
    expect(taskPrompt?.textContent).toContain('Europe · Countries + Capitals')
    expect(taskPrompt?.querySelector('[data-world-countries-task-copy]')?.className).toContain('text-left')
    expect(taskMain).not.toBeNull()
    expect(taskMain?.querySelector('[data-world-countries-task-cue]')).not.toBeNull()
    expect(taskMain?.querySelector('[data-world-countries-task-context]')?.parentElement).toBe(taskMain)
    expect(taskPrompt?.querySelector('[data-world-countries-task-copy]')?.textContent).toContain('Location → Country')
    expect(taskPrompt?.querySelector('[data-world-countries-task-copy]')?.textContent).toContain('Name the highlighted country')
    expect(progressCard?.textContent).not.toContain('Europe')
    expect(progressCard?.textContent).not.toContain('Countries + Capitals')
    expect(progressCard?.textContent).not.toContain('Location → Country')
    expect(progressCard?.textContent).not.toContain('Name the highlighted country')
    expect(progressCard?.textContent).not.toContain('Exit Drill')
    expect(taskPrompt?.getAttribute('data-world-countries-task-presentation')).toBe('expanded')
  })

  it.each([
    ['typed recall', 'typing', 'recall'],
    ['multiple choice', 'multiple-choice', 'recall'],
  ] as const)('keeps the %s task usable below the expanded header', async (_label, answerMode, _interaction) => {
    const mount = document.createElement('div')
    document.body.append(mount)
    const onAnswer = vi.fn()

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode,
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO', 'SE'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        onAnswer,
        onContinueStep: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    const input = mount.querySelector<HTMLInputElement>('input')
    if (input) act(() => typeInto(input, 'draft answer'))
    const draft = input?.value

    await act(async () => {
      mount.querySelector<HTMLButtonElement>('[aria-label="Expand map"]')?.click()
      await Promise.resolve()
    })

    expect(mount.querySelector('[data-map-surface-dock] [data-task-dock], [data-map-surface-dock] p')).not.toBeNull()
    expect(mount.querySelector('[data-world-countries-task-progress]')).not.toBeNull()
    if (draft !== undefined) expect(mount.querySelector<HTMLInputElement>('input')?.value).toBe(draft)

    await act(async () => {
      mount.querySelector<HTMLButtonElement>('[aria-label="Collapse map"]')?.click()
      await Promise.resolve()
    })

    expect(mount.querySelector('[data-world-countries-task][data-world-countries-task-presentation="standard"]')).not.toBeNull()
    if (draft !== undefined) expect(mount.querySelector<HTMLInputElement>('input')?.value).toBe(draft)

    if (answerMode === 'multiple-choice') {
      const choice = mount.querySelector<HTMLButtonElement>('[data-task-dock] button')
      expect(choice).not.toBeNull()
      await act(async () => choice?.click())
      expect(onAnswer).toHaveBeenCalled()
    }

  })

  it('uses one direction and cue without an answer-kind badge', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)
    root = createRoot(mount)

    for (const answerMode of ['typing', 'multiple-choice'] as const) {
      await act(async () => {
        root?.render(createElement(DrillSession, {
          answerMode,
          fuzzyMatching: false,
          state: createDrillSession({ mode: 'countries', skills: ['country-to-capital'], countryIds: ['NO'] }),
          selection: createDrillSelection(['northern-europe']),
          entries: [norway, sweden],
          onAnswer: vi.fn(),
          onContinueStep: vi.fn(),
          onExit: vi.fn(),
        }))
      })

      expect(mount.querySelectorAll('[data-answer-kind]')).toHaveLength(0)
      expect(mount.querySelector('[data-world-countries-task]')?.textContent).toContain('Country → Capital')
      expect(mount.querySelector('[data-world-countries-task]')?.textContent).toContain('Norway')
    }
  })

  it('does not repeat task direction or activity in the typed answer dock', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'typing',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        onAnswer: vi.fn(),
        onContinueStep: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    expect(mount.querySelector('[data-task-dock]')?.textContent).not.toContain('DRILL')
    expect(mount.querySelector('[data-task-dock]')?.textContent).not.toContain('Location → Country')
  })

  it('uses typed Flag recall with neutral artwork regardless of the global answer mode', async () => {
    const mount = document.createElement('div')
    const railMount = document.createElement('div')
    document.body.append(mount, railMount)
    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'flags', countryIds: ['NO'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway],
        onAnswer: vi.fn(),
        onContinueStep: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    expect(mount.querySelector('[data-world-countries-flag-activity]')).not.toBeNull()
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toContain('Which country does this flag belong to?')
    expect(mount.querySelector('input')).not.toBeNull()
    expect(mount.querySelector('[data-task-dock] button')?.textContent).toContain('Check')
    expect(mount.querySelector('img')?.getAttribute('alt')).toBe('Flag to identify')
    expect(learningMapMock).not.toHaveBeenCalled()
    renderRightRail(railMount)
    expect(railMount.textContent).not.toContain('Show mnemonics')
    expect(railMount.textContent).not.toContain('Norway')
    expect(railMount.textContent).not.toContain('Oslo')
  })

  it('accepts Country aliases as recorded Flag recall', async () => {
    const unitedKingdom = countries.find(country => country.id === 'GB')!
    const onAnswer = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)
    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'multiple-choice', fuzzyMatching: false,
        state: createDrillSession({ mode: 'flags', countryIds: ['GB'] }),
        selection: createDrillSelection(['northern-europe']), entries: [unitedKingdom],
        onAnswer, onContinueStep: vi.fn(), onExit: vi.fn(),
      }))
    })
    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Britain'))
    await act(async () => mount.querySelector<HTMLButtonElement>('button[type="submit"]')?.click())

    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ countryId: 'GB', skill: 'flag-to-country', answer: 'Britain', correct: true, evidenceKind: 'recall' }))
  })

  it('shows wrong-kind feedback without resolving or recording a Flag step', async () => {
    const unitedKingdom = countries.find(country => country.id === 'GB')!
    const onAnswer = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)
    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'typing', fuzzyMatching: false,
        state: createDrillSession({ mode: 'flags', countryIds: ['GB'] }),
        selection: createDrillSelection(['northern-europe']), entries: [unitedKingdom],
        onAnswer, onContinueStep: vi.fn(), onExit: vi.fn(),
      }))
    })
    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'London'))
    await act(async () => mount.querySelector<HTMLButtonElement>('button[type="submit"]')?.click())

    expect(mount.textContent).toContain("That's the Capital — enter the Country.")
    expect(onAnswer).not.toHaveBeenCalled()
  })

  it('changes only the semantic map tone when Countries + Capitals changes answer domain', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)
    root = createRoot(mount)

    await act(async () => {
      root?.render(createElement(DrillSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries-capitals', skills: ['location-to-country'], countryIds: ['NO'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway],
        onAnswer: vi.fn(),
        onContinueStep: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    const locationProps = learningMapMock.mock.calls[learningMapMock.mock.calls.length - 1]?.[0] as Record<string, unknown>
    expect(locationProps).toMatchObject({ highlightedCountryId: 'NO', highlightFill: '#0891b2' })

    await act(async () => {
      root?.render(createElement(DrillSession, {
        answerMode: 'typing',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries-capitals', skills: ['country-to-capital'], countryIds: ['NO'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway],
        onAnswer: vi.fn(),
        onContinueStep: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    const capitalProps = learningMapMock.mock.calls[learningMapMock.mock.calls.length - 1]?.[0] as Record<string, unknown>
    expect(capitalProps).toMatchObject({ highlightedCountryId: 'NO', highlightFill: '#8b5cf6' })
  })

  it('offers mnemonic editing for each single-Country Drill skill without leaking the answer', async () => {
    const mount = document.createElement('div')
    const railMount = document.createElement('div')
    document.body.append(mount, railMount)

    for (const mode of ['countries', 'countries-capitals', 'capitals'] as const) {
      await act(async () => {
        root = root ?? createRoot(mount)
        root.render(createElement(DrillSession, {
          answerMode: 'multiple-choice',
          fuzzyMatching: false,
          state: createDrillSession({ mode, countryIds: ['NO'] }),
          selection: createDrillSelection(['northern-europe']),
          entries: [norway],
          onAnswer: vi.fn(),
          onContinueStep: vi.fn(),
          onExit: vi.fn(),
        }))
      })

      renderRightRail(railMount)
      expect(railMount.textContent).toContain('Show mnemonics')
      expect(railMount.textContent).not.toContain('Norway')
      expect(railMount.textContent).not.toContain('Oslo')
    }
  })

  it('marks only the assisted question, changes mnemonic Country with the question, and pauses auto-advance until close', async () => {
    vi.useFakeTimers()
    const onAnswer = vi.fn()
    const onContinueStep = vi.fn()
    const mount = document.createElement('div')
    const railMount = document.createElement('div')
    document.body.append(mount, railMount)
    const firstState = createDrillSession({ mode: 'countries', countryIds: ['NO', 'SE'] })

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: firstState,
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        onAnswer,
        onContinueStep,
        onExit: vi.fn(),
      }))
    })

    renderRightRail(railMount)
    await act(async () => [...railMount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent === 'Show mnemonics')?.click())
    renderRightRail(railMount)
    expect(railMount.textContent).toContain('Norway ↔ Oslo')
    expect(countryCapitalPanelMock).toHaveBeenCalledWith(expect.objectContaining({ country: norway }))

    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Norway'))?.click())
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({ countryId: 'NO', assisted: true, correct: true }))

    await act(async () => vi.advanceTimersByTime(500))
    expect(onContinueStep).not.toHaveBeenCalled()

    renderRightRail(railMount)
    await act(async () => [...railMount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent === 'Hide mnemonics')?.click())
    await act(async () => vi.advanceTimersByTime(500))
    expect(onContinueStep).toHaveBeenCalledWith(true, expect.any(String))

    const nextState = createDrillSession({ mode: 'countries', countryIds: ['SE'] })
    await act(async () => root?.render(createElement(DrillSession, {
      answerMode: 'multiple-choice',
      fuzzyMatching: false,
      state: nextState,
      selection: createDrillSelection(['northern-europe']),
      entries: [norway, sweden],
      onAnswer,
      onContinueStep,
      onExit: vi.fn(),
    })))

    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Sweden'))?.click())
    expect(onAnswer).toHaveBeenLastCalledWith(expect.objectContaining({ countryId: 'SE', correct: true }))
    expect(onAnswer.mock.calls[onAnswer.mock.calls.length - 1]?.[0]).not.toHaveProperty('assisted')

    renderRightRail(railMount)
    await act(async () => [...railMount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent === 'Show mnemonics')?.click())
    renderRightRail(railMount)
    expect(countryCapitalPanelMock).toHaveBeenLastCalledWith(expect.objectContaining({ country: sweden }))
  })

  it('keeps a Location → Country target visible without naming it', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway],
        onAnswer: vi.fn(),
        onContinueStep: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    const mapProps = learningMapMock.mock.calls[0][0] as Record<string, unknown>
    expect(mapProps.highlightedCountryId).toBe('NO')
    expect(mapProps.taskTargetCountryId).toBe('NO')
    expect(mapProps.namedCountryId).toBeNull()
    expect(mapProps.countryColorsById).toBeUndefined()
    expect(mapProps.ariaLabel).toBe('Map showing the selected location for recall without the Country name revealed')
    expect(mount.textContent).toContain('Name the highlighted country')
  })

  it('isolates a Shape Practice prompt and reveals the full active Subregion after an incorrect answer', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO', 'SE'], skills: ['shape-to-country'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        activeCountries: [norway, sweden, finland],
        onAnswer: vi.fn(),
        onContinue: vi.fn(),
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    const isolatedProps = learningMapMock.mock.calls[0][0] as Record<string, unknown>
    expect(isolatedProps).toMatchObject({
      scopeCountries: [norway, sweden, finland],
      visibleCountryIds: ['NO'],
      cameraIntent: { kind: 'fit-countries', countryIds: ['NO'] },
      highlightedCountryId: null,
      namedCountryId: null,
      taskTargetCountryId: null,
    })
    expect(mount.textContent).toContain('Name this country')

    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Sweden'))?.click())

    const contextProps = learningMapMock.mock.calls[learningMapMock.mock.calls.length - 1][0] as Record<string, unknown>
    expect(contextProps).toMatchObject({
      visibleCountryIds: ['NO', 'SE', 'FI'],
      cameraIntent: { kind: 'fit-countries', countryIds: ['NO', 'SE', 'FI'] },
      highlightedCountryId: 'NO',
      namedCountryId: 'NO',
    })
  })

  it('keeps a correct Shape Practice answer in the isolated view through feedback', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO', 'SE'], skills: ['shape-to-country'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        activeCountries: [norway, sweden, finland],
        onAnswer: vi.fn(),
        onContinue: vi.fn(),
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Norway'))?.click())

    const feedbackProps = learningMapMock.mock.calls[learningMapMock.mock.calls.length - 1][0] as Record<string, unknown>
    expect(feedbackProps).toMatchObject({
      visibleCountryIds: ['NO'],
      cameraIntent: { kind: 'fit-countries', countryIds: ['NO'] },
    })
  })

  it('uses active Subregion Countries when a Shape Practice session is narrowed to one Country', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'typing',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO'], skills: ['shape-to-country'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway],
        activeCountries: [norway, sweden, finland],
        onAnswer: vi.fn(),
        onContinue: vi.fn(),
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Sweden'))
    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Check'))?.click())

    const contextProps = learningMapMock.mock.calls[learningMapMock.mock.calls.length - 1][0] as Record<string, unknown>
    expect(contextProps).toMatchObject({
      scopeCountries: [norway, sweden, finland],
      visibleCountryIds: ['NO', 'SE', 'FI'],
      cameraIntent: { kind: 'fit-countries', countryIds: ['NO', 'SE', 'FI'] },
      highlightedCountryId: 'NO',
    })
  })

  it('uses map clicks for Locate Countries practice', async () => {
    const onAnswer = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        interaction: 'location-click',
        state: createDrillSession({ mode: 'countries', countryIds: ['NO', 'SE'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        onAnswer,
        onContinue: vi.fn(),
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    const initialMapProps = learningMapMock.mock.calls[0][0] as Record<string, unknown>
    expect(initialMapProps.onCountryClick).toBeTypeOf('function')
    expect(initialMapProps.answerSelectionCountryIds).toEqual(['NO', 'SE'])
    expect(initialMapProps.taskTargetCountryId).toBeNull()
    expect(initialMapProps.highlightedCountryId).toBeNull()
    expect(initialMapProps.namedCountryId).toBeNull()
    expect(mount.textContent).toContain('Name the highlighted country')
    expect(mount.textContent).toContain('Click a Country on the map to answer.')
    expect(mount.querySelector('input')).toBeNull()

    await act(async () => (initialMapProps.onCountryClick as (countryId: string) => void)('SE'))
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({
      countryId: 'NO',
      answer: 'Sweden',
      correct: false,
    }))
    const feedbackMapProps = learningMapMock.mock.calls[learningMapMock.mock.calls.length - 1][0] as Record<string, unknown>
    expect(feedbackMapProps.highlightedCountryId).toBe('NO')
    expect(feedbackMapProps.taskTargetCountryId).toBe('NO')
    expect(feedbackMapProps.namedCountryId).toBe('NO')
    expect(mount.textContent).toContain('That was Sweden')
  })

  it('uses the capital as the target for Locate Capitals practice', async () => {
    const onAnswer = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        interaction: 'location-click',
        state: createDrillSession({ mode: 'countries', countryIds: ['NO', 'SE'], skills: ['capital-to-country'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        onAnswer,
        onContinue: vi.fn(),
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    const initialMapProps = learningMapMock.mock.calls[0][0] as Record<string, unknown>
    expect(initialMapProps.onCountryClick).toBeTypeOf('function')
    expect(initialMapProps.answerSelectionCountryIds).toEqual(['NO', 'SE'])
    expect(initialMapProps.taskTargetCountryId).toBeNull()
    expect(initialMapProps.highlightedCountryId).toBeNull()
    expect(initialMapProps.namedCountryId).toBeNull()
    expect(initialMapProps.ariaLabel).toBe('Map for clicking the Country whose Capital is shown')
    expect(mount.textContent).toContain('Oslo')
    expect(mount.textContent).toContain('Oslo')
    expect(mount.textContent).toContain('Click a Country on the map to answer.')
    expect(mount.querySelector('input')).toBeNull()

    await act(async () => (initialMapProps.onCountryClick as (countryId: string) => void)('SE'))
    expect(onAnswer).toHaveBeenCalledWith(expect.objectContaining({
      countryId: 'NO',
      skill: 'capital-to-country',
      answer: 'Sweden',
      correct: false,
    }))
    const feedbackMapProps = learningMapMock.mock.calls[learningMapMock.mock.calls.length - 1][0] as Record<string, unknown>
    expect(feedbackMapProps.highlightedCountryId).toBe('NO')
    expect(feedbackMapProps.taskTargetCountryId).toBe('NO')
    expect(feedbackMapProps.namedCountryId).toBe('NO')
    expect(mount.textContent).toContain('That was Sweden')
  })

  it('keeps the selected scope neutral for typed Capital → Country Practice until feedback', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        interaction: 'recall',
        state: createDrillSession({ mode: 'countries', countryIds: ['NO'], skills: ['capital-to-country'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway],
        onAnswer: vi.fn(),
        onContinue: vi.fn(),
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    const mapProps = learningMapMock.mock.calls[0][0] as Record<string, unknown>
    expect(mapProps.highlightedCountryId).toBeNull()
    expect(mapProps.namedCountryId).toBeNull()
    expect(mount.textContent).toContain('Oslo')
    expect(mount.textContent).toContain('Oslo')
  })

  it('keeps the canonical Country highlighted during correction feedback', async () => {
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO', 'SE'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        onAnswer: vi.fn(),
        onContinueStep: vi.fn(),
        onExit: vi.fn(),
      }))
    })

    const wrongAnswer = [...mount.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Sweden'))
    await act(async () => wrongAnswer?.click())

    const mapProps = learningMapMock.mock.calls[learningMapMock.mock.calls.length - 1]?.[0] as Record<string, unknown>
    expect(mapProps.highlightedCountryId).toBe('NO')
    expect(mapProps.namedCountryId).toBe('NO')
    expect(mount.textContent).toContain('The correct country is Norway.')
  })

  it('advances promptly after correct feedback', async () => {
    vi.useFakeTimers()
    const onContinueStep = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway],
        onAnswer: vi.fn(),
        onContinueStep,
        onExit: vi.fn(),
      }))
    })

    await act(async () => mount.querySelector<HTMLButtonElement>('button:not([aria-label="Expand map"])')?.click())
    expect(onContinueStep).not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTime(499))
    expect(onContinueStep).not.toHaveBeenCalled()
    await act(async () => vi.advanceTimersByTime(1))
    expect(onContinueStep).toHaveBeenCalledWith(true, expect.any(String))
  })

  it('waits for explicit continuation after a fuzzy spelling answer', async () => {
    vi.useFakeTimers()
    const onContinue = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'typing',
        fuzzyMatching: true,
        state: createDrillSession({ mode: 'countries', skills: ['country-to-capital'], countryIds: ['SE'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [sweden],
        onAnswer: vi.fn(),
        onContinue,
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    const input = mount.querySelector<HTMLInputElement>('input')!
    act(() => typeInto(input, 'Stockholmm'))
    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Check'))?.click())

    expect(input.disabled).toBe(true)
    expect(mount.textContent).toContain('Spelling: Stockholm')

    expect(onContinue).not.toHaveBeenCalled()
    expect(input.disabled).toBe(true)
    expect(document.activeElement).toBe(mount.querySelector('[data-fuzzy-spelling-action="practice"]'))

    await act(async () => mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="practice"]')?.click())
    const miniPractice = mount.querySelector<HTMLElement>('[data-mini-spelling-practice]')!

    expect(miniPractice.querySelector('[data-mini-spelling-action="return"]')).toBeNull()
    expect(onContinue).not.toHaveBeenCalled()
    expect(input.disabled).toBe(true)

    await act(async () => mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="practice"]')?.click())

    expect(mount.querySelector('[data-mini-spelling-practice]')).toBeNull()
    expect(document.activeElement).toBe(mount.querySelector('[data-fuzzy-spelling-action="practice"]'))

    await act(async () => mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="continue"]')?.click())

    expect(onContinue).toHaveBeenCalledWith(true)
  })

  it('requires two consecutive exact spellings in mini practise without advancing', async () => {
    const onContinue = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'typing',
        fuzzyMatching: true,
        state: createDrillSession({ mode: 'countries', skills: ['country-to-capital'], countryIds: ['SE'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [sweden],
        onAnswer: vi.fn(),
        onContinue,
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    const drillInput = mount.querySelector<HTMLInputElement>('input')!
    act(() => typeInto(drillInput, 'Stockholmm'))
    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')]
      .find(button => button.textContent?.includes('Check'))?.click())
    await act(async () => mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="practice"]')?.click())

    const miniPractice = mount.querySelector<HTMLElement>('[data-mini-spelling-practice]')!
    expect(mount.querySelector('[data-fuzzy-answer-comparison]')).toBeNull()
    expect(miniPractice.textContent).toContain('Peek at spelling')
    expect(miniPractice.textContent).toContain('Hold Ctrl')
    const spellingInput = miniPractice.querySelector<HTMLInputElement>('input')!
    expect(miniPractice.querySelector('[data-spelling-peek-answer]')).toBeNull()
    await act(async () => spellingInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control', ctrlKey: true, bubbles: true })))
    const peekAnswer = miniPractice.querySelector<HTMLElement>('[data-spelling-peek-answer]')!
    expect(peekAnswer.hasAttribute('data-spelling-answer-revealed')).toBe(true)
    expect(peekAnswer.textContent).toBe('Stockholm')
    await act(async () => spellingInput.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control', bubbles: true })))
    expect(miniPractice.querySelector('[data-spelling-peek-answer]')).toBeNull()

    const checkSpelling = async (value: string) => {
      act(() => typeInto(spellingInput, value))
      await act(async () => miniPractice.querySelector<HTMLButtonElement>('[data-mini-spelling-action="check"]')?.click())
    }

    await checkSpelling('Stockholm!')
    expect(miniPractice.textContent).toContain('Not quite. Try again from memory.')
    expect(miniPractice.textContent).toContain('0 / 2 correct')

    await checkSpelling('  STOCKHOLM  ')
    expect(miniPractice.textContent).toContain('Correct. Spell it once more.')
    expect(miniPractice.textContent).toContain('1 / 2 correct')

    await checkSpelling('Stockholm')
    expect(mount.textContent).toContain('Spelling practice complete.')
    expect(onContinue).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(mount.querySelector('[data-fuzzy-spelling-action="continue"]'))
    await act(async () => mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="continue"]')?.click())
    expect(onContinue).toHaveBeenCalledWith(true)
  })

  it('keeps incorrect feedback visible for the correction interval', async () => {
    vi.useFakeTimers()
    const onContinueStep = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(DrillSession, {
        answerMode: 'multiple-choice',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', countryIds: ['NO'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway, sweden],
        onAnswer: vi.fn(),
        onContinueStep,
        onExit: vi.fn(),
      }))
    })

    const wrongAnswer = [...mount.querySelectorAll('button')]
      .find(button => button.textContent?.includes('Sweden'))
    await act(async () => wrongAnswer?.click())
    await act(async () => vi.advanceTimersByTime(1799))
    expect(onContinueStep).not.toHaveBeenCalled()
    expect(mount.textContent).toContain('The correct country is Norway.')
    await act(async () => vi.advanceTimersByTime(1))
    expect(onContinueStep).toHaveBeenCalledWith(false, expect.any(String))
  })

  it('offers spelling practice after an incorrect answer in non-recording practice', async () => {
    const onContinue = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(PracticeSession, {
        answerMode: 'typing',
        fuzzyMatching: false,
        state: createDrillSession({ mode: 'countries', skills: ['country-to-capital'], countryIds: ['NO'] }),
        selection: createDrillSelection(['northern-europe']),
        entries: [norway],
        onAnswer: vi.fn(),
        onContinue,
        onExit: vi.fn(),
        learningStates: [],
      }))
    })

    const input = mount.querySelector<HTMLInputElement>('input')!
    act(() => typeInto(input, 'Osl') )
    await act(async () => input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))

    expect(mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="practice"]')).not.toBeNull()
    expect(onContinue).not.toHaveBeenCalled()
  })
})
