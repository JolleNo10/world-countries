// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DrillResults } from './DrillResults'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

vi.mock('./DrillResultsRails', () => ({ DrillResultsRails: () => null }))
vi.mock('@/features/world-countries/learning/CountryLearningMap', () => ({ CountryLearningMap: () => null }))
const useCountryColorsMock = vi.hoisted(() => vi.fn(() => ({ recallProgress: undefined })))
vi.mock('@/features/world-countries/learning/useWorldCountriesCountryColors', () => ({
  useWorldCountriesCountryColors: useCountryColorsMock,
}))
vi.mock('@/features/world-countries/CountryPopulationContext', () => ({
  useCountryPopulation: () => [],
}))

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  useCountryColorsMock.mockClear()
  document.body.replaceChildren()
})

describe('World Countries Drill results', () => {
  it('provides a focused Run again action outside the responsive rail', () => {
    const mount = document.createElement('div')
    const onAgain = vi.fn()
    document.body.append(mount)

    act(() => {
      root = createRoot(mount)
      root.render(createElement(DrillResults, {
        mode: 'countries',
        scopeCountries: [],
        answers: [],
        onAgain,
        onChangeSetup: vi.fn(),
      }))
    })

    const runAgain = [...mount.querySelectorAll('button')].find(button => button.textContent === 'Run again')
    expect(document.activeElement).toBe(runAgain)
    act(() => runAgain?.click())
    expect(onAgain).toHaveBeenCalledOnce()
  })

  it('shows Flag performance and skips primary map evidence for Flags-only results', () => {
    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(DrillResults, {
        mode: 'flags',
        scopeCountries: [{ id: 'NO', country: 'Norway', capital: 'Oslo', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' }],
        answers: [{ countryId: 'NO', skill: 'flag-to-country', answer: 'Sweden', correct: false, at: 1, ms: 325 }],
        onAgain: vi.fn(),
        onChangeSetup: vi.fn(),
      }))
    })

    expect(mount.querySelector('h1')?.textContent).toBe('Flags')
    expect(mount.textContent).toContain('Flag recall performance')
    expect(mount.querySelector('[aria-label^="Map legend"]')).toBeNull()
    expect(useCountryColorsMock).not.toHaveBeenCalled()
  })
})
