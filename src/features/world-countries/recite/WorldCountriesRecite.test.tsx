// @vitest-environment jsdom

import { act, createElement, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PageLayout } from '@/app/layout/PageLayout'
import { PageLayoutProvider } from '@/app/layout/PageLayoutContext'
import { SettingsProvider } from '@/app/settings/SettingsContext'
import { countries } from '@/features/world-countries/data/countries'
import { CountryPopulationProvider } from '@/features/world-countries/CountryPopulationContext'
import { CONTINENT_METADATA_STORAGE_KEY, setContinentMetadata } from '@/features/world-countries/geography/continentMetadataStore'
import { RECITE_PROGRESS_STORAGE_KEY } from './reciteProgress'
import { WorldCountriesRecite } from './WorldCountriesRecite'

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
    return createElement('div', { 'data-testid': 'recite-map' })
  },
}))

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  localStorage.clear()
  mapRender.mockClear()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

async function renderRecite(entries = countries.filter(country => country.id === 'NO')) {
  const mount = document.createElement('div')
  document.body.append(mount)
  await act(async () => {
    root = createRoot(mount)
    root.render(createElement(SettingsProvider, null,
      createElement(PageLayoutProvider, null,
        createElement(PageLayout, null,
          createElement(CountryPopulationProvider, {
            countries: entries,
            children: createElement(WorldCountriesRecite, { answerMode: 'multiple-choice' }),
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
  const button = [...mount.querySelectorAll<HTMLButtonElement>('button')]
    .find(candidate => candidate.textContent?.includes(text))
  if (!button) throw new Error(`Missing button containing ${text}`)
  return button
}

function openContinent(mount: HTMLElement, continent: string): void {
  const button = mount.querySelector<HTMLButtonElement>(`[aria-label="Open ${continent} setup"]`)
  if (!button) throw new Error(`Missing navigation button for ${continent}`)
  button.click()
}

function goToWorld(mount: HTMLElement): void {
  const button = mount.querySelector<HTMLButtonElement>('[aria-label="World Countries hierarchy"] button')
  if (!button) throw new Error('Missing World breadcrumb')
  button.click()
}

function activeMapProps(): Record<string, unknown> {
  const activeMaps = mapRender.mock.calls
    .map(([props]) => props as Record<string, unknown>)
    .filter(props => props.interactive === false)
  return activeMaps[activeMaps.length - 1] ?? {}
}

function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function selectRadio(mount: HTMLElement, index: number): void {
  const radio = mount.querySelectorAll<HTMLInputElement>('input[type="radio"]')[index]
  if (!radio) throw new Error(`Missing radio ${index}`)
  radio.click()
}

describe('World Countries Recite workflow', () => {
  it('opens at World setup, enters a Continent, and gates Start on scope and map readiness', async () => {
    const mount = await renderRecite()

    expect(mount.textContent).toContain('Countries + Capitals')
    expect(mount.textContent).toContain('Countries from Capitals')
    expect(mount.textContent).toContain('Countries setup may use a stronger Countries + Capitals result.')
    expect(mount.textContent).toContain('Visible')
    expect(mount.textContent).toContain('Random')
    expect(mount.querySelector('#world-countries-recite-heading')?.textContent).toBe('Ordered recall')
    const controls = mount.querySelector('[aria-labelledby="world-countries-recite-controls-heading"]')
    expect(controls).not.toBeNull()
    expect(controls?.textContent).not.toContain('status legend')
    const legend = [...mount.querySelectorAll('summary')].find(summary => summary.textContent?.includes('status legend'))
    expect(legend).not.toBeUndefined()
    const mapSurface = mount.querySelector('[data-map-surface]')
    expect(mapSurface).not.toBeNull()
    expect(mapSurface!.compareDocumentPosition(legend!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(legend?.closest('[data-map-surface]')).toBeNull()
    expect(mount.querySelector<HTMLButtonElement>('button:disabled')?.textContent).toContain('Choose a ready Country scope')

    await act(async () => selectRadio(mount, 1))
    await act(async () => mount.querySelector<HTMLInputElement>('input[type="radio"][value="random"]')?.click())
    expect(mount.querySelector('#world-countries-recite-heading')?.textContent).toBe('Random recall')
    expect(mount.textContent).toContain('Mix Country and Capital recall independently.')
    expect(mount.textContent).not.toContain('recall it in authored order')

    await act(async () => openContinent(mount, 'Europe'))
    expect(mount.querySelector<HTMLButtonElement>('button:disabled')?.textContent).toContain('Choose a ready Country scope')

    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    expect(buttonContaining(mount, 'Start Recite').disabled).toBe(false)
  })

  it('keeps a wrong typed answer active, then completes and persists only Recite progress', async () => {
    vi.useFakeTimers()
    const mount = await renderRecite()
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const activeMap = () => {
      const activeMaps = mapRender.mock.calls
        .map(([props]) => props as Record<string, unknown>)
        .filter(props => props.interactive === false)
      return activeMaps[activeMaps.length - 1]
    }
    expect(activeMap()?.highlightedCountryIds).toEqual(['NO'])
    expect(activeMap()?.cameraIntent).toEqual({ kind: 'subregion-learning', subregionId: 'northern-europe' })

    const input = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')
    expect(input).not.toBeNull()
    await act(async () => {
      typeInto(input!, 'Sweden')
      input?.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Not quite. Try again')
    expect(input?.disabled).toBe(true)
    expect(mount.textContent).not.toContain('Answer: Norway')

    await act(async () => {
      vi.advanceTimersByTime(1800)
      await Promise.resolve()
    })
    const retryInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    expect(retryInput.value).toBe('')
    expect(retryInput.disabled).toBe(false)
    await act(async () => {
      typeInto(retryInput, 'Norway')
      mount.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Correct')
    expect(mount.textContent).toContain('Norway')
    expect(mount.textContent).not.toContain('Recite complete')

    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    expect(mount.textContent).toContain('Recite complete')
    expect(mount.querySelector('[data-task-dock-message-description]')?.textContent).toContain('This completed run is now the latest Recite status')
    const actions = mount.querySelector('[data-task-dock-message-actions]')
    expect(actions?.querySelectorAll('button')).toHaveLength(2)
    expect(actions?.textContent).toContain('Recite again')
    expect(actions?.textContent).toContain('Back to setup')
    expect(JSON.parse(localStorage.getItem(RECITE_PROGRESS_STORAGE_KEY) ?? '{}')).toMatchObject({
      version: 1,
      outcomes: { countries: { NO: { outcome: 'recovered' } } },
    })
    expect(localStorage.getItem('world-countries:capital-to-country:NO')).toBeNull()

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(mount.textContent).not.toContain('Recite complete')
  })

  it('runs the Countries + Capitals prompts in order with automatic transitions', async () => {
    vi.useFakeTimers()
    const mount = await renderRecite()
    const setupMap = mapRender.mock.calls[mapRender.mock.calls.length - 1]?.[0] as Record<string, unknown>
    expect(setupMap.highlightFill).toBeUndefined()
    await act(async () => selectRadio(mount, 1))
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const countryInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')
    expect(countryInput).not.toBeNull()
    const activeMap = () => {
      const activeMaps = mapRender.mock.calls
        .map(([props]) => props as Record<string, unknown>)
        .filter(props => props.interactive === false)
      return activeMaps[activeMaps.length - 1]
    }
    expect(activeMap()?.highlightFill).toBe('#0891b2')
    expect(mount.querySelector('[data-world-countries-task-direction]')?.textContent).toBe('Ordered Country recall')
    await act(async () => {
      typeInto(countryInput!, 'Norway')
      countryInput?.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Correct')
    expect(mount.textContent).toContain('Norway')
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name the capital')
    expect(activeMap()?.highlightFill).toBe('#8b5cf6')
    expect(mount.querySelector('[data-world-countries-task-direction]')?.textContent).toBe('Country → Capital')

    const capitalInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the capital"]')
    await act(async () => {
      typeInto(capitalInput!, 'Oslo')
      capitalInput?.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Correct')
    expect(mount.textContent).toContain('Oslo')
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    expect(mount.textContent).toContain('Recite complete')
  })

  it('treats the paired Country entered during a Capital prompt as a neutral retry', async () => {
    vi.useFakeTimers()
    const mount = await renderRecite()
    await act(async () => selectRadio(mount, 1))
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const countryInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(countryInput, 'Norway')
      countryInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name the capital')
    const capitalInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the capital"]')!
    await act(async () => {
      typeInto(capitalInput, 'Norway')
      capitalInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(mount.querySelector('[data-world-answer-outcome="wrong-kind"]')).not.toBeNull()
    expect(mount.textContent).toContain("That's the Country")
    expect(mount.textContent).not.toContain('Not quite')
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name the capital')
    expect(mount.querySelector('[aria-labelledby="world-countries-recite-session-controls-heading"]')?.textContent).toContain('1 / 1 Countries')
    expect(capitalInput.value).toBe('')
    expect(capitalInput.disabled).toBe(false)

    await act(async () => vi.advanceTimersByTime(650))
    expect(mount.querySelector('[data-world-answer-outcome="wrong-kind"]')).toBeNull()
    expect(document.activeElement).toBe(mount.querySelector<HTMLInputElement>('input[aria-label="Type the capital"]'))

    const retryCapitalInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the capital"]')!
    await act(async () => {
      typeInto(retryCapitalInput, 'Oslo')
      retryCapitalInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(mount.textContent).toContain('Recite complete')
    expect(JSON.parse(localStorage.getItem(RECITE_PROGRESS_STORAGE_KEY) ?? '{}')).toMatchObject({
      outcomes: { 'countries-capitals': { NO: { outcome: 'recalled' } } },
    })
  })

  it('interleaves randomized Countries + Capitals prompts and preserves Country outcomes', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const entries = countries.filter(country => ['NO', 'SE'].includes(country.id))
    const mount = await renderRecite(entries)

    await act(async () => selectRadio(mount, 1))
    await act(async () => mount.querySelector<HTMLInputElement>('input[type="radio"][value="random"]')?.click())
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const initialMap = activeMapProps()
    const initialFrame = initialMap.cameraIntent
    expect(initialMap).toMatchObject({
      level: 'continent',
      continent: 'Europe',
      selectedCountryIds: ['SE', 'NO'],
      hiddenCountryIds: [],
      highlightedCountryIds: ['SE'],
      highlightFill: '#0891b2',
      cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' },
      taskTargetCountryId: 'SE',
    })
    expect(initialMap.selectedSubregionIds).toBeUndefined()
    expect(mount.querySelector('[data-world-countries-task-direction]')?.textContent).toBe('Random Country recall')
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Identify the highlighted Country')
    const sessionControls = () => mount.querySelector('[aria-labelledby="world-countries-recite-session-controls-heading"]')!
    expect(sessionControls().textContent).toContain('0 / 4 Prompts')

    const firstCountryInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(firstCountryInput, 'Sweden')
      firstCountryInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Correct')
    expect(activeMapProps().cameraIntent).toBe(initialFrame)
    expect(sessionControls().textContent).toContain('1 / 4 Prompts')
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(mount.querySelector('[data-world-countries-task-direction]')?.textContent).toBe('Random Country recall')
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Identify the highlighted Country')
    expect(activeMapProps()).toMatchObject({
      highlightedCountryIds: ['NO'],
      highlightFill: '#0891b2',
      cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' },
      taskTargetCountryId: 'NO',
    })
    expect(activeMapProps().cameraIntent).toBe(initialFrame)
    const sessionMapSources = mapRender.mock.calls
      .map(([props]) => props as Record<string, unknown>)
      .filter(props => props.interactive === false)
      .map(props => `${String(props.level)}:${String(props.continent ?? '')}`)
    expect(new Set(sessionMapSources)).toEqual(new Set(['continent:Europe']))

    const secondCountryInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(secondCountryInput, 'Norway')
      secondCountryInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Correct')
    expect(activeMapProps().cameraIntent).toBe(initialFrame)
    expect(sessionControls().textContent).toContain('2 / 4 Prompts')
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name the capital')
    expect(activeMapProps()).toMatchObject({
      highlightedCountryIds: ['SE'],
      highlightFill: '#8b5cf6',
      cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' },
      taskTargetCountryId: 'SE',
    })
    expect(activeMapProps().cameraIntent).toBe(initialFrame)
    const activeColors = activeMapProps().countryColorsById as ReadonlyMap<string, string>
    expect(activeColors.get('SE')).toBe('#52525b')

    await act(async () => {
      const firstCapitalInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the capital"]')!
      typeInto(firstCapitalInput, 'Stockholm')
      firstCapitalInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Correct')
    expect(sessionControls().textContent).toContain('3 / 4 Prompts')
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name the capital')
    expect(activeMapProps()).toMatchObject({
      highlightedCountryIds: ['NO'],
      highlightFill: '#8b5cf6',
      cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' },
      taskTargetCountryId: 'NO',
    })
    expect(activeMapProps().cameraIntent).toBe(initialFrame)
    const afterFirstCountry = activeMapProps().countryColorsById as ReadonlyMap<string, string>
    expect(afterFirstCountry.get('SE')).toBe('#15803d')

    await act(async () => {
      const secondCapitalInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the capital"]')!
      typeInto(secondCapitalInput, 'Oslo')
      secondCapitalInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(mount.textContent).toContain('Correct')
    expect(sessionControls().textContent).toContain('4 / 4 Prompts')
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    expect(mount.textContent).toContain('Recite complete')
    expect(JSON.parse(localStorage.getItem(RECITE_PROGRESS_STORAGE_KEY) ?? '{}')).toMatchObject({
      outcomes: { 'countries-capitals': { SE: { outcome: 'recalled' }, NO: { outcome: 'recalled' } } },
    })
  })

  it('frames a random target with the run population in its whole Subregion', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const entries = countries.filter(country => ['NO', 'SE', 'FI'].includes(country.id))
    const mount = await renderRecite(entries)

    await act(async () => mount.querySelector<HTMLInputElement>('input[type="radio"][value="random"]')?.click())
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const firstTargetId = (activeMapProps().highlightedCountryIds as string[])[0]
    expect(activeMapProps().cameraIntent).toEqual({ kind: 'subregion-learning', subregionId: 'northern-europe' })
  })

  it('updates the Random Countries + Capitals frame when the next Country changes Subregion', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const entries = countries.filter(country => ['NO', 'FR'].includes(country.id))
    const mount = await renderRecite(entries)

    await act(async () => selectRadio(mount, 1))
    await act(async () => mount.querySelector<HTMLInputElement>('input[type="radio"][value="random"]')?.click())
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Western Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const firstTargetId = (activeMapProps().highlightedCountryIds as string[])[0]
    const firstCountry = entries.find(country => country.id === firstTargetId)!
    const firstCamera = activeMapProps().cameraIntent
    expect(activeMapProps()).toMatchObject({
      highlightedCountryIds: [firstTargetId],
      highlightFill: '#0891b2',
      cameraIntent: { kind: 'subregion-learning', subregionId: firstCountry.subregionId },
      taskTargetCountryId: firstTargetId,
    })

    const countryInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(countryInput, firstCountry.country)
      countryInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    const secondTargetId = (activeMapProps().highlightedCountryIds as string[])[0]
    const secondCountry = entries.find(country => country.id === secondTargetId)!
    expect(secondTargetId).not.toBe(firstTargetId)
    expect(activeMapProps()).toMatchObject({
      highlightedCountryIds: [secondTargetId],
      highlightFill: '#0891b2',
      cameraIntent: { kind: 'subregion-learning', subregionId: secondCountry.subregionId },
      taskTargetCountryId: secondTargetId,
    })
    expect(activeMapProps().cameraIntent).not.toBe(firstCamera)

    await act(async () => {
      const secondCountryInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
      typeInto(secondCountryInput, secondCountry.country)
      secondCountryInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name the capital')
    expect(activeMapProps()).toMatchObject({
      highlightedCountryIds: [firstTargetId],
      highlightFill: '#8b5cf6',
      cameraIntent: { kind: 'subregion-learning', subregionId: firstCountry.subregionId },
      taskTargetCountryId: firstTargetId,
    })

    await act(async () => {
      const firstCapitalInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the capital"]')!
      typeInto(firstCapitalInput, firstCountry.capital)
      firstCapitalInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Name the capital')
    expect(activeMapProps()).toMatchObject({
      highlightedCountryIds: [secondTargetId],
      highlightFill: '#8b5cf6',
      cameraIntent: { kind: 'subregion-learning', subregionId: secondCountry.subregionId },
      taskTargetCountryId: secondTargetId,
    })

    await act(async () => {
      const secondCapitalInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the capital"]')!
      typeInto(secondCapitalInput, secondCountry.capital)
      secondCapitalInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    expect(mount.textContent).toContain('Recite complete')
  })

  it('wires Reveal as you go to hidden Country IDs and reveals the Country after Skip', async () => {
    const mount = await renderRecite()
    await act(async () => selectRadio(mount, 4))
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const activeMap = () => {
      const activeMaps = mapRender.mock.calls
        .map(([props]) => props as Record<string, unknown>)
        .filter(props => props.interactive === false)
      return activeMaps[activeMaps.length - 1]
    }
    expect(activeMap()?.hiddenCountryIds).toEqual(['NO'])
    expect(activeMap()?.highlightedCountryIds).toEqual([])
    expect(activeMap()?.cameraIntent).toEqual({ kind: 'subregion-learning', subregionId: 'northern-europe' })

    await act(async () => buttonContaining(mount, 'Reveal / Skip').click())
    expect(mount.textContent).toContain('Answer revealed')
    expect(mount.textContent).toContain('Norway')
    expect(activeMap()?.hiddenCountryIds).toEqual([])
  })

  it('keeps Countries from Capitals on the Country-answer color', async () => {
    const mount = await renderRecite()
    await act(async () => selectRadio(mount, 2))
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const activeMaps = mapRender.mock.calls
      .map(([props]) => props as Record<string, unknown>)
      .filter(props => props.interactive === false)
    expect(activeMaps[activeMaps.length - 1]).toMatchObject({ highlightFill: '#0891b2' })
    expect(mount.querySelector('[data-world-countries-task-cue]')?.textContent).toBe('Oslo')
  })

  it('offers mutually exclusive Random assistance and keeps its target highlighted without hiding Countries', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const entries = countries.filter(country => ['NO', 'SE', 'FR'].includes(country.id))
    const mount = await renderRecite(entries)
    const assistance = ['visible', 'reveal', 'random'].map(value => mount.querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`))

    expect(assistance).toHaveLength(3)
    expect(new Set(assistance.map(radio => radio?.name)).size).toBe(1)
    expect(assistance[0]?.checked).toBe(true)
    await act(async () => assistance[2]?.click())
    expect(assistance[0]?.checked).toBe(false)
    expect(assistance[1]?.checked).toBe(false)
    expect(assistance[2]?.checked).toBe(true)

    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const initial = activeMapProps()
    expect(initial.selectedCountryIds).toEqual(['SE', 'NO'])
    expect(initial.selectedSubregionIds).toBeUndefined()
    expect(initial.hiddenCountryIds).toEqual([])
    expect(initial.highlightedCountryIds).toEqual(['SE'])
    expect(initial.highlightFill).toBe('#0891b2')
    expect(initial.cameraIntent).toEqual({ kind: 'subregion-learning', subregionId: 'northern-europe' })

    const input = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(input, 'Norway')
      input.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(activeMapProps().highlightedCountryIds).toEqual(['SE'])
    expect(activeMapProps().hiddenCountryIds).toEqual([])

    await act(async () => {
      vi.advanceTimersByTime(1800)
      await Promise.resolve()
    })
    const retryInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(retryInput, 'Sweden')
      retryInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    const finalInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(finalInput, 'Norway')
      finalInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    expect(mount.textContent).toContain('Recite complete')
    expect(JSON.parse(localStorage.getItem(RECITE_PROGRESS_STORAGE_KEY) ?? '{}')).toMatchObject({
      outcomes: { countries: { SE: { outcome: 'recovered' }, NO: { outcome: 'recalled' } } },
    })
  })

  it('uses the snapshotted Country scope for the active map without geographic selection styling', async () => {
    const entries = countries.filter(country => ['NO', 'FR'].includes(country.id))
    const mount = await renderRecite(entries)
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    expect(activeMapProps()).toMatchObject({
      continent: 'Europe',
      selectedCountryIds: ['NO'],
      highlightedCountryIds: ['NO'],
      highlightFill: '#0891b2',
    })
    expect(activeMapProps().selectedSubregionIds).toBeUndefined()
  })

  it('keeps the active Recite geography rail on its start-time order snapshot', async () => {
    const entries = countries.filter(country => country.id === 'NO' || country.id === 'FR')
    localStorage.setItem(CONTINENT_METADATA_STORAGE_KEY, JSON.stringify([{ continentId: 'europe', subregionOrder: ['northern-europe', 'western-europe'], updatedAt: 9 }]))
    const mount = await renderRecite(entries)
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Northern Europe').click())
    await act(async () => buttonContaining(mount, 'Western Europe').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const rail = () => mount.querySelector('[aria-labelledby="world-countries-recite-session-geography-heading"]') as HTMLElement
    const initial = rail().textContent ?? ''
    expect(initial.indexOf('Northern Europe')).toBeLessThan(initial.indexOf('Western Europe'))

    await act(async () => {
      setContinentMetadata({ continentId: 'europe', subregionOrder: ['western-europe', 'northern-europe'], updatedAt: 10 })
      await Promise.resolve()
    })

    const afterImport = rail().textContent ?? ''
    expect(afterImport.indexOf('Northern Europe')).toBeLessThan(afterImport.indexOf('Western Europe'))
  })

  it('retains Europe while selecting Asia and runs one continuous World-ordered session', async () => {
    vi.useFakeTimers()
    const entries = countries.filter(country => ['NO', 'IN', 'JP'].includes(country.id))
    const mount = await renderRecite(entries)

    await act(async () => mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.click())
    await act(async () => openContinent(mount, 'Asia'))
    await act(async () => buttonContaining(mount, 'South Asia').click())
    await act(async () => goToWorld(mount))

    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.getAttribute('aria-checked')).toBe('true')
    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select Asia"]')?.getAttribute('aria-checked')).toBe('mixed')
    expect(mount.textContent).toContain('2 Continents · 2 Subregions · 2 Countries selected')

    await act(async () => buttonContaining(mount, 'Start Recite').click())
    const activeRail = () => mount.querySelector('[aria-labelledby="world-countries-recite-session-geography-heading"]') as HTMLElement
    expect(activeMapProps()).toMatchObject({ continent: 'Europe', selectedCountryIds: ['NO', 'IN'], highlightedCountryIds: ['NO'] })
    expect(activeMapProps().selectedSubregionIds).toBeUndefined()
    expect(activeRail().textContent).toContain('Europe')
    expect(activeRail().textContent).toContain('Northern Europe')
    expect(activeRail().textContent).toContain('Asia')
    expect(activeRail().textContent).toContain('South Asia')
    expect(activeRail().querySelectorAll('[data-current-continent="true"]')).toHaveLength(1)
    expect(activeRail().querySelector('[data-current-continent="true"]')?.textContent).toContain('Europe')

    const norwayInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(norwayInput, 'Norway')
      norwayInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    expect(activeMapProps()).toMatchObject({ continent: 'Asia', selectedCountryIds: ['NO', 'IN'], highlightedCountryIds: ['IN'] })
    expect(mount.querySelector('[data-current-continent="true"]')?.textContent).toContain('Asia')

    const indiaInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(indiaInput, 'India')
      indiaInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await Promise.resolve()
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    expect(mount.textContent).toContain('Recite complete')
    expect(mount.textContent).toContain('World · 2 Countries')
    expect(JSON.parse(localStorage.getItem(RECITE_PROGRESS_STORAGE_KEY) ?? '{}')).toMatchObject({
      outcomes: { countries: { NO: { outcome: 'recalled' }, IN: { outcome: 'recalled' } } },
    })
    await act(async () => buttonContaining(mount, 'Recite again').click())
    expect(activeMapProps()).toMatchObject({ continent: 'Europe', highlightedCountryIds: ['NO'] })
  })

  it('uses each target Country Continent map across a multi-continent Random run', async () => {
    vi.useFakeTimers()
    const random = vi.spyOn(Math, 'random')
    random.mockImplementationOnce(() => 0.5).mockImplementationOnce(() => 0.5).mockReturnValue(0)
    const entries = [
      countries.find(country => country.id === 'NO')!,
      countries.find(country => country.id === 'SE')!,
      countries.find(country => country.id === 'IN')!,
    ]
    const mount = await renderRecite(entries)

    await act(async () => selectRadio(mount, 0))
    await act(async () => mount.querySelector<HTMLInputElement>('input[type="radio"][value="random"]')?.click())
    await act(async () => mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.click())
    await act(async () => openContinent(mount, 'Asia'))
    await act(async () => buttonContaining(mount, 'South Asia').click())
    await act(async () => goToWorld(mount))
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    const firstTargetId = activeMapProps().taskTargetCountryId as string
    expect(activeMapProps()).toMatchObject({ level: 'continent', continent: 'Europe', taskTargetCountryId: firstTargetId, cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' } })
    expect(firstTargetId).toBe('NO')
    const firstCountry = entries.find(country => country.id === firstTargetId)!
    const firstInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(firstInput, firstCountry.country)
      firstInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(activeMapProps()).toMatchObject({ level: 'continent', continent: 'Asia', taskTargetCountryId: 'IN', cameraIntent: { kind: 'subregion-learning', subregionId: 'south-asia' } })
    const sessionMapSources = mapRender.mock.calls
      .map(([props]) => props as Record<string, unknown>)
      .filter(props => props.interactive === false)
      .map(props => `${String(props.level)}:${String(props.continent ?? '')}`)
    expect(sessionMapSources).toContain('continent:Europe')
    expect(sessionMapSources).toContain('continent:Asia')

    const secondInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(secondInput, 'India')
      secondInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })

    expect(activeMapProps()).toMatchObject({ level: 'continent', continent: 'Europe', taskTargetCountryId: 'SE', cameraIntent: { kind: 'subregion-learning', subregionId: 'northern-europe' } })
  })

  it('keeps Random Recite microstate framing on the Oceania map', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const palau = countries.find(country => country.id === 'PW')!
    const mount = await renderRecite([palau])

    await act(async () => mount.querySelector<HTMLInputElement>('input[type="radio"][value="random"]')?.click())
    await act(async () => openContinent(mount, 'Oceania'))
    await act(async () => buttonContaining(mount, 'Micronesia').click())
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    expect(activeMapProps()).toMatchObject({
      level: 'continent',
      continent: 'Oceania',
      highlightedCountryIds: ['PW'],
      taskTargetCountryId: 'PW',
      cameraIntent: { kind: 'subregion-learning', subregionId: 'micronesia' },
    })
  })

  it('supports the shared World toggle and semantic none/all Continent state', async () => {
    const entries = countries.filter(country => ['NO', 'IN'].includes(country.id))
    const mount = await renderRecite(entries)

    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.getAttribute('aria-checked')).toBe('false')
    await act(async () => mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.click())
    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select world"]')).not.toBeNull()
    await act(async () => buttonContaining(mount, 'Select world').click())
    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.getAttribute('aria-checked')).toBe('true')
    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select Asia"]')?.getAttribute('aria-checked')).toBe('true')
    expect(mount.textContent).toContain('2 Continents')
    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Clear world"]')).not.toBeNull()

    await act(async () => buttonContaining(mount, 'Clear world').click())
    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.getAttribute('aria-checked')).toBe('false')
    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select Asia"]')?.getAttribute('aria-checked')).toBe('false')
    expect(mount.textContent).toContain('0 Continents')
    expect(buttonContaining(mount, 'Choose a ready Country scope').disabled).toBe(true)
  })

  it('starts from World or a Continent with the same combined Country snapshot', async () => {
    vi.useFakeTimers()
    const entries = countries.filter(country => ['NO', 'IN'].includes(country.id))
    const mount = await renderRecite(entries)
    await act(async () => mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.click())
    await act(async () => openContinent(mount, 'Asia'))
    await act(async () => buttonContaining(mount, 'South Asia').click())
    await act(async () => goToWorld(mount))

    await act(async () => buttonContaining(mount, 'Start Recite').click())
    const fromWorldSequence = [activeMapProps().highlightedCountryIds]
    const worldInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(worldInput, 'Norway')
      worldInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    fromWorldSequence.push(activeMapProps().highlightedCountryIds)
    await act(async () => buttonContaining(mount, 'Back to setup').click())
    await act(async () => openContinent(mount, 'Europe'))
    await act(async () => buttonContaining(mount, 'Start Recite').click())
    const fromContinentSequence = [activeMapProps().highlightedCountryIds]
    const continentInput = mount.querySelector<HTMLInputElement>('input[aria-label="Type the country name"]')!
    await act(async () => {
      typeInto(continentInput, 'Norway')
      continentInput.form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    await act(async () => {
      vi.advanceTimersByTime(500)
      await Promise.resolve()
    })
    fromContinentSequence.push(activeMapProps().highlightedCountryIds)

    expect(fromWorldSequence).toEqual([['NO'], ['IN']])
    expect(fromContinentSequence).toEqual(fromWorldSequence)
  })

  it('keeps Reveal as you go scoped to the continuous run across a Continent boundary', async () => {
    vi.useFakeTimers()
    const entries = countries.filter(country => ['NO', 'IN'].includes(country.id))
    const mount = await renderRecite(entries)
    await act(async () => selectRadio(mount, 4))
    await act(async () => mount.querySelector<HTMLButtonElement>('[aria-label="Select Europe"]')?.click())
    await act(async () => openContinent(mount, 'Asia'))
    await act(async () => buttonContaining(mount, 'South Asia').click())
    await act(async () => goToWorld(mount))
    await act(async () => buttonContaining(mount, 'Start Recite').click())

    expect(activeMapProps()).toMatchObject({ continent: 'Europe', hiddenCountryIds: ['NO'] })
    await act(async () => buttonContaining(mount, 'Reveal / Skip').click())
    expect(activeMapProps()).toMatchObject({ hiddenCountryIds: [] })
    await act(async () => {
      vi.advanceTimersByTime(1800)
      await Promise.resolve()
    })
    expect(activeMapProps()).toMatchObject({ continent: 'Asia', hiddenCountryIds: ['IN'] })
  })
})
