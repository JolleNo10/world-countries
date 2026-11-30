// @vitest-environment jsdom

import { act, createElement, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PageLayout } from '@/app/layout/PageLayout'
import { PageLayoutProvider } from '@/app/layout/PageLayoutContext'
import { SettingsProvider } from '@/app/settings/SettingsContext'
import { countries } from '@/features/world-countries/data/countries'
import { CountryPopulationProvider } from '@/features/world-countries/CountryPopulationContext'
import { RECITE_PROGRESS_STORAGE_KEY } from './legacyReciteProgress'
import { WorldCountriesFreeRecall } from './WorldCountriesFreeRecall'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const mapRender = vi.hoisted(() => vi.fn())

vi.mock('@/features/world-countries/maps/GeographyOverviewMap', () => ({
  GeographyOverviewMap: (props: Record<string, unknown>) => {
    mapRender(props)
    useEffect(() => {
      const onMapStateChange = props.onMapStateChange
      if (typeof onMapStateChange !== 'function') return
      onMapStateChange('loading')
      onMapStateChange('ready')
    }, [props.continent, props.level, props.onMapStateChange])
    return createElement('div', { 'data-testid': 'free-recall-map' })
  },
}))

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  localStorage.clear()
  mapRender.mockClear()
  vi.useRealTimers()
})

async function renderFreeRecall(entries = countries.filter(country => country.id === 'NO')) {
  const mount = document.createElement('div')
  document.body.append(mount)
  await act(async () => {
    root = createRoot(mount)
    root.render(createElement(SettingsProvider, null,
      createElement(PageLayoutProvider, null,
        createElement(PageLayout, null,
          createElement(CountryPopulationProvider, {
            countries: entries,
            children: createElement(WorldCountriesFreeRecall, { answerMode: 'typing' }),
          }),
        ),
      ),
    ))
    await Promise.resolve()
    await Promise.resolve()
  })
  return mount
}

function buttonContaining(mount: HTMLElement, text: string): HTMLButtonElement {
  const button = [...mount.querySelectorAll<HTMLButtonElement>('button')].find(candidate => candidate.textContent?.includes(text))
  if (!button) throw new Error(`Missing button containing ${text}`)
  return button
}

async function openScope(mount: HTMLElement, mode: 'countries' | 'countries-capitals' = 'countries') {
  await act(async () => mount.querySelector<HTMLButtonElement>('[aria-label="Open Europe setup"]')?.click())
  await act(async () => buttonContaining(mount, 'Northern Europe').click())
  if (mode === 'countries-capitals') await act(async () => mount.querySelector<HTMLInputElement>('input[type="radio"][value="countries-capitals"]')?.click())
}

function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function activeMapProps(): Record<string, unknown> {
  const active = mapRender.mock.calls
    .map(([props]) => props as Record<string, unknown>)
    .filter(props => props.interactive === false)
  return active[active.length - 1] ?? {}
}

describe('World Countries Free Recall workflow', () => {
  it('offers exactly two modes and gates Start on geographic scope and map readiness', async () => {
    const mount = await renderFreeRecall()
    expect(mount.querySelectorAll('input[type="radio"]')).toHaveLength(2)
    expect(mount.textContent).toContain('Countries')
    expect(mount.textContent).toContain('Countries + Capitals')
    expect(mount.textContent).not.toContain('Reveal as you go')
    expect(mount.textContent).not.toContain('Random assistance')
    expect(mount.textContent).toContain('Start Free Recall')
    expect(buttonContaining(mount, 'Start Free Recall').disabled).toBe(true)
    await openScope(mount)
    expect(buttonContaining(mount, 'Start Free Recall').disabled).toBe(false)
  })

  it('recalls Countries in any order and progressively reveals only recalled map geometry', async () => {
    vi.useFakeTimers()
    const mount = await renderFreeRecall(countries.filter(country => ['NO', 'SE'].includes(country.id)))
    await openScope(mount)
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())

    const input = mount.querySelector<HTMLInputElement>('#world-countries-free-recall-answer')!
    expect(document.activeElement).toBe(input)
    expect(mount.querySelectorAll('[data-primary-action]')).toHaveLength(1)
    const finishButton = buttonContaining(mount, 'Finish & reveal missing answers')
    expect(finishButton.hasAttribute('data-primary-action')).toBe(false)
    expect(input.compareDocumentPosition(finishButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await act(async () => {
      typeInto(input, 'Sweden')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    const map = activeMapProps()
    expect(map.hiddenCountryIds).toEqual(['NO'])
    expect(map.namedCountryIds).toEqual(['SE'])
    expect(mount.textContent).toContain('Countries recalled: 1 / 2')
    expect(mount.textContent).not.toContain('Find the next Country')

    await act(async () => vi.advanceTimersByTime(500))
    expect(document.activeElement).toBe(input)
    await act(async () => {
      typeInto(input, 'Norway')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect([...mount.querySelectorAll<HTMLButtonElement>('button')].some(button => button.textContent?.includes('Finish & reveal missing answers'))).toBe(false)
    expect(mount.querySelector('#world-countries-free-recall-results-heading')).toBeNull()
    await act(async () => vi.advanceTimersByTime(500))
    expect(mount.textContent).toContain('Recall complete')
    expect(mount.textContent).toContain('Countries recalled: 2 / 2')
    expect(mount.textContent).toContain('Recall again')
    expect(mount.textContent).toContain('Change setup')
  })

  it('locks overlapping submissions to the first accepted Country', async () => {
    vi.useFakeTimers()
    const mount = await renderFreeRecall(countries.filter(country => ['NO', 'SE'].includes(country.id)))
    await openScope(mount)
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())
    const input = mount.querySelector<HTMLInputElement>('#world-countries-free-recall-answer')!
    await act(async () => typeInto(input, 'Norway'))
    await act(async () => {
      const form = mount.querySelector('form')!
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(mount.textContent).toContain('Countries recalled: 1 / 2')
    expect(activeMapProps().namedCountryIds).toEqual(['NO'])
    expect(activeMapProps().hiddenCountryIds).toEqual(['SE'])
  })

  it('ignores feedback callbacks after leaving a run and starting another', async () => {
    vi.useFakeTimers()
    const mount = await renderFreeRecall(countries.filter(country => ['NO', 'SE'].includes(country.id)))
    await openScope(mount)
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())
    const input = mount.querySelector<HTMLInputElement>('#world-countries-free-recall-answer')!
    await act(async () => {
      typeInto(input, 'Norway')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => buttonContaining(mount, 'Back to setup').click())
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())
    await act(async () => vi.advanceTimersByTime(500))

    expect(mount.querySelector('#world-countries-free-recall-results-heading')).toBeNull()
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name a Country in the selected scope')
    expect(mount.textContent).toContain('Countries recalled: 0 / 2')
  })

  it('inspects participating Continent maps without changing global recall membership', async () => {
    vi.useFakeTimers()
    const mount = await renderFreeRecall(countries.filter(country => ['NO', 'JP'].includes(country.id)))
    await act(async () => mount.querySelector<HTMLButtonElement>('[aria-label="Select world"]')?.click())
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())

    const mapViewInputs = [...mount.querySelectorAll<HTMLInputElement>('input[name="free-recall-map-view"]')]
    expect(mapViewInputs.map(input => input.value)).toEqual(['world', 'Europe', 'Asia'])
    expect(mapViewInputs.find(input => input.value === 'world')?.checked).toBe(true)
    const initialMap = activeMapProps()
    expect(initialMap.level).toBe('world')
    expect(initialMap.hiddenCountryIds).toEqual(['NO', 'JP'])

    await act(async () => mapViewInputs.find(input => input.value === 'Asia')?.click())
    expect(activeMapProps().continent).toBe('Asia')
    expect(activeMapProps().hiddenCountryIds).toEqual(['NO', 'JP'])

    const input = mount.querySelector<HTMLInputElement>('#world-countries-free-recall-answer')!
    await act(async () => {
      typeInto(input, 'Norway')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(activeMapProps().hiddenCountryIds).toEqual(['JP'])
    expect(mount.textContent).toContain('Countries recalled: 1 / 2')
  })

  it('uses a Capital phase with retry and explicit skip without revealing the answer', async () => {
    vi.useFakeTimers()
    const mount = await renderFreeRecall()
    await openScope(mount, 'countries-capitals')
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())
    const input = mount.querySelector<HTMLInputElement>('#world-countries-free-recall-answer')!
    await act(async () => {
      typeInto(input, 'Norway')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => vi.advanceTimersByTime(500))
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('What is the capital of Norway?')
    expect(mount.textContent).not.toContain('Oslo')

    await act(async () => {
      typeInto(input, 'London')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.querySelector('[data-world-answer-outcome="incorrect"]')).not.toBeNull()
    expect(mount.textContent).not.toContain('Oslo')
    await act(async () => vi.advanceTimersByTime(1800))
    expect(mount.querySelector('#world-countries-free-recall-answer')).not.toBeNull()

    expect(buttonContaining(mount, 'Skip capital').disabled).toBe(false)
    await act(async () => buttonContaining(mount, 'Skip capital').click())
    expect(mount.textContent).toContain('Recall complete')
    expect(mount.textContent).toContain('Capitals recalled: 0 / 1')
    expect(mount.textContent).toContain('Missed Capitals')
    expect(mount.textContent).toContain('Oslo')
  })

  it('keeps overlapping Country submissions bound to one pending Capital', async () => {
    vi.useFakeTimers()
    const mount = await renderFreeRecall(countries.filter(country => ['NO', 'SE'].includes(country.id)))
    await openScope(mount, 'countries-capitals')
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())
    const input = mount.querySelector<HTMLInputElement>('#world-countries-free-recall-answer')!

    await act(async () => {
      typeInto(input, 'Norway')
      const form = mount.querySelector('form')!
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Countries recalled: 1 / 2')
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name a Country in the selected scope')
    expect(mount.querySelector('#world-countries-free-recall-results-heading')).toBeNull()

    await act(async () => vi.advanceTimersByTime(500))
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('What is the capital of Norway?')
    await act(async () => {
      typeInto(input, 'Oslo')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => vi.advanceTimersByTime(500))
    expect(mount.textContent).toContain('Capitals recalled: 1 / 2')
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name a Country in the selected scope')
  })

  it('accepts aliases and fuzzy Countries, while leaving the retained Recite record untouched', async () => {
    vi.useFakeTimers()
    const sentinel = '{"version":1,"outcomes":{"countries":{"NO":{"outcome":"recalled","completedAt":1}}}}'
    localStorage.setItem(RECITE_PROGRESS_STORAGE_KEY, sentinel)
    const mount = await renderFreeRecall(countries.filter(country => ['NO', 'SE'].includes(country.id)))
    await openScope(mount)
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())
    const input = mount.querySelector<HTMLInputElement>('#world-countries-free-recall-answer')!
    await act(async () => {
      typeInto(input, 'Noreway')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Spelling: Norway')
    await act(async () => vi.advanceTimersByTime(500))
    expect(localStorage.getItem(RECITE_PROGRESS_STORAGE_KEY)).toBe(sentinel)
  })

  it('keeps the active run snapshot and returns to setup without exposing destination navigation', async () => {
    const mount = await renderFreeRecall(countries.filter(country => ['NO', 'SE'].includes(country.id)))
    await openScope(mount)
    await act(async () => buttonContaining(mount, 'Start Free Recall').click())
    expect(mount.querySelector('nav[aria-label="World Countries product navigation"]')).toBeNull()
    await act(async () => buttonContaining(mount, 'Back to setup').click())
    expect(mount.querySelector('#world-countries-free-recall-heading')).not.toBeNull()
    expect(mount.textContent).toContain('Countries + Capitals')
  })
})
