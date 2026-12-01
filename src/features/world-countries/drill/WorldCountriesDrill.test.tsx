// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsProvider } from '@/app/settings/SettingsContext'
import { CountryPopulationProvider } from '@/features/world-countries/CountryPopulationContext'
import { countries, type Country } from '@/features/world-countries/data/countries'
import { WorldCountriesDrill } from './WorldCountriesDrill'
import { getCurrentDrillStep, getDrillSessionSkills, type DrillAnswerRecord, type DrillSessionState } from './drillSessionState'
import type { WorldCountriesSetupActivity } from './setupActivity'

const drillSessionProps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
const drillResultsProps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
const practiceResultsProps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
const drillSetupProps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
const loadRecallProgressMock = vi.hoisted(() => vi.fn(async () => new Map()))
const recordCountryRecallAttemptMock = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const resolveProficiencyScopeMock = vi.hoisted(() => vi.fn(() => ({ counts: { weak: 0, developing: 0 }, countryIds: [], countries: [] })))

vi.mock('./DrillSetup', () => ({
  DrillSetup: (props: Record<string, unknown>) => {
    drillSetupProps.current = props
    return createElement(
      'div',
      null,
      createElement('button', { type: 'button', 'data-testid': 'start-drill', onClick: () => (props.onStart as () => void)() }, 'Start Drill'),
      createElement('button', { type: 'button', 'data-testid': 'select-proficiency', onClick: () => {
        ;(props.onScopeSourceChange as (source: string) => void)('proficiency')
        ;(props.onProficiencySelectionChange as (selection: readonly string[]) => void)(['weak'])
      } }, 'Select weak'),
      createElement('button', { type: 'button', 'data-testid': 'start-practice', onClick: () => (props.onStart as () => void)() }, 'Start Practice'),
      createElement('button', { type: 'button', 'data-testid': 'setup-exit', onClick: () => (props.onExit as (() => void) | undefined)?.() }, 'Exit setup'),
    )
  },
}))

vi.mock('./DrillSession', () => ({
  DrillSession: (props: Record<string, unknown>) => {
    drillSessionProps.current = props
    return createElement('div', { 'data-testid': 'practice-session' })
  },
}))

vi.mock('@/features/world-countries/practice/PracticeSession', () => ({
  PracticeSession: (props: Record<string, unknown>) => {
    drillSessionProps.current = props
    return createElement('div', { 'data-testid': 'practice-session' })
  },
}))

vi.mock('./DrillResults', () => ({
  DrillResults: (props: Record<string, unknown>) => {
    drillResultsProps.current = props
    return createElement('div', { 'data-testid': 'drill-results' })
  },
}))

vi.mock('@/features/world-countries/practice/PracticeResults', () => ({
  PracticeResults: (props: Record<string, unknown>) => {
    practiceResultsProps.current = props
    return createElement('div', { 'data-testid': 'practice-results' })
  },
}))

vi.mock('@/features/world-countries/learning/recallProgress', async importOriginal => ({
  ...await importOriginal<typeof import('@/features/world-countries/learning/recallProgress')>(),
  loadRecallProgress: loadRecallProgressMock,
  recordCountryRecallAttempt: recordCountryRecallAttemptMock,
}))
vi.mock('./drillProficiencyScope', async importOriginal => ({ ...await importOriginal<typeof import('./drillProficiencyScope')>(), resolveDrillProficiencyScope: resolveProficiencyScopeMock }))

let root: Root | null = null

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>(resolvePromise => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

function renderDrill(props: Partial<Parameters<typeof WorldCountriesDrill>[0]> = {}) {
  const mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    root = createRoot(mount)
    root.render(createElement(SettingsProvider, null,
      createElement(WorldCountriesDrill, { answerMode: 'typing', ...props }),
    ))
  })
  return mount
}

afterEach(() => {
  act(() => root?.unmount())
  root = null
  drillSessionProps.current = null
  drillResultsProps.current = null
  practiceResultsProps.current = null
  drillSetupProps.current = null
  document.body.replaceChildren()
  loadRecallProgressMock.mockClear()
  recordCountryRecallAttemptMock.mockClear()
  resolveProficiencyScopeMock.mockReset()
  resolveProficiencyScopeMock.mockImplementation(() => ({ counts: { weak: 0, developing: 0 }, countryIds: [], countries: [] }))
  localStorage.clear()
})

describe('WorldCountriesDrill activity integration', () => {
  it('toggles the effective World geography from partial to complete and back to empty', () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }))

    renderDrill()
    const toggleWorld = drillSetupProps.current?.onToggleWorld as (() => void) | undefined
    expect(toggleWorld).toBeTypeOf('function')
    expect((drillSetupProps.current?.selection as { subregionIds: readonly string[] }).subregionIds).toEqual(['northern-europe'])

    act(() => toggleWorld?.())
    const completeSelection = (drillSetupProps.current?.selection as { subregionIds: readonly string[] }).subregionIds
    expect(new Set(completeSelection).size).toBeGreaterThan(1)

    act(() => (drillSetupProps.current?.onToggleWorld as () => void)())
    expect((drillSetupProps.current?.selection as { subregionIds: readonly string[] }).subregionIds).toEqual([])
  })

  it('keeps assisted answers in session history without recording durable Drill evidence', () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      continent: 'Europe', subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }))

    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(SettingsProvider, null,
        createElement(WorldCountriesDrill, { answerMode: 'typing' }),
      ))
    })

    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const onAnswer = drillSessionProps.current?.onAnswer as (record: Record<string, unknown>) => void
    act(() => onAnswer({ countryId: 'NO', skill: 'location-to-country', answer: 'Norway', correct: true, at: 1, ms: 100, assisted: true }))
    expect(recordCountryRecallAttemptMock).not.toHaveBeenCalled()

    expect(recordCountryRecallAttemptMock).not.toHaveBeenCalled()
  })

  it('waits for an accepted recorded Flag answer before publishing results and tolerates write failure', async () => {
    const deferred = createDeferred<void>()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered',
    }))
    renderActivity([retryCountries[0]])
    act(() => document.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())

    const props = drillSessionProps.current as {
      state: DrillSessionState
      onAnswer: (record: DrillAnswerRecord) => void
      onContinueStep: (correct: boolean, stepKey: string) => void
    }
    const step = getCurrentDrillStep(props.state)!
    act(() => {
      props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 10, ms: 240 })
      props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 11, ms: 241 })
      props.onContinueStep(true, `${step.countryId}-${step.skill}`)
    })
    expect(drillResultsProps.current).toBeNull()
    expect(recordCountryRecallAttemptMock).toHaveBeenCalledWith('NO', 'flag-to-country', expect.objectContaining({ ok: true, ms: 240, attemptType: 'drill', evidenceKind: 'recall' }))

    await act(async () => {
      deferred.resolve()
      await deferred.promise
    })
    expect(drillResultsProps.current?.mode).toBe('flags')

    recordCountryRecallAttemptMock.mockRejectedValueOnce(new Error('storage unavailable'))
    act(() => (drillResultsProps.current?.onAgain as () => void)())
    const retryProps = drillSessionProps.current as typeof props
    const retryStep = getCurrentDrillStep(retryProps.state)!
    act(() => props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'stale', correct: false, at: 12, ms: 1 }))
    act(() => {
      retryProps.onAnswer({ countryId: retryStep.countryId, skill: retryStep.skill, answer: 'wrong', correct: false, at: 20, ms: 400 })
      retryProps.onContinueStep(false, `${retryStep.countryId}-${retryStep.skill}`)
    })
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    expect(drillResultsProps.current?.mode).toBe('flags')
    expect(recordCountryRecallAttemptMock).toHaveBeenCalledTimes(2)
  })

  it('waits for recorded evidence before returning from an active run', async () => {
    const deferred = createDeferred<void>()
    const onExit = vi.fn()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    renderActivity([retryCountries[0]], { kind: 'drill' }, onExit)
    act(() => document.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const props = drillSessionProps.current as { state: DrillSessionState; onAnswer: (record: DrillAnswerRecord) => void; onExit: () => void }
    const step = getCurrentDrillStep(props.state)!
    act(() => props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 }))
    act(() => props.onExit())
    expect(onExit).not.toHaveBeenCalled()
    await act(async () => {
      deferred.resolve()
      await deferred.promise
    })
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('keeps a run closed across rerenders and accepts only one deferred exit', async () => {
    const deferred = createDeferred<void>()
    const onExit = vi.fn()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    const mount = renderActivity([retryCountries[0]], { kind: 'drill' }, onExit)
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())

    const props = drillSessionProps.current as {
      state: DrillSessionState
      onAnswer: (record: DrillAnswerRecord) => void
      onContinueStep: (correct: boolean, stepKey: string) => void
      onExit: () => void
    }
    const step = getCurrentDrillStep(props.state)!
    act(() => props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 }))
    act(() => { props.onExit(); props.onExit() })
    act(() => root!.render(createElement(SettingsProvider, null,
      createElement(CountryPopulationProvider, {
        countries: [retryCountries[0]],
        children: createElement(WorldCountriesDrill, { answerMode: 'typing', onExit }),
      }),
    )))

    act(() => {
      props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'late', correct: false, at: 2, ms: 100 })
      props.onContinueStep(true, step.countryId + '-' + step.skill)
    })
    expect(mount.querySelector('[data-testid="start-drill"]')).not.toBeNull()
    expect(recordCountryRecallAttemptMock).toHaveBeenCalledTimes(1)
    expect(drillResultsProps.current).toBeNull()

    await act(async () => { deferred.resolve(); await deferred.promise })
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('lets a newer launch supersede a deferred exit', async () => {
    const deferred = createDeferred<void>()
    const onExit = vi.fn()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    const mount = renderActivity([retryCountries[0]], { kind: 'drill' }, onExit)
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const props = drillSessionProps.current as { state: DrillSessionState; onAnswer: (record: DrillAnswerRecord) => void; onExit: () => void }
    const step = getCurrentDrillStep(props.state)!
    act(() => props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 }))
    act(() => props.onExit())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())

    await act(async () => { deferred.resolve(); await deferred.promise })
    expect(onExit).not.toHaveBeenCalled()
    expect(drillSessionProps.current?.state).not.toBe(props.state)
    expect(mount.querySelector('[data-testid="practice-session"]')).not.toBeNull()
  })

  it('does not publish obsolete completion after a newer lifecycle starts', async () => {
    const deferred = createDeferred<void>()
    const onExit = vi.fn()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    const mount = renderActivity([retryCountries[0]], { kind: 'drill' }, onExit)
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const props = drillSessionProps.current as { state: DrillSessionState; onAnswer: (record: DrillAnswerRecord) => void; onContinueStep: (correct: boolean, stepKey: string) => void; onExit: () => void }
    const step = getCurrentDrillStep(props.state)!
    act(() => {
      props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 })
      props.onContinueStep(true, step.countryId + '-' + step.skill)
    })
    expect(drillResultsProps.current).toBeNull()

    act(() => props.onExit())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    await act(async () => { deferred.resolve(); await deferred.promise })

    expect(onExit).not.toHaveBeenCalled()
    expect(drillResultsProps.current).toBeNull()
    expect(drillSessionProps.current?.state).not.toBe(props.state)
  })

  it('invalidates an incompatible population change while evidence is pending', async () => {
    const deferred = createDeferred<void>()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    const mount = renderActivity()
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const props = drillSessionProps.current as { state: DrillSessionState; onAnswer: (record: DrillAnswerRecord) => void; onContinueStep: (correct: boolean, stepKey: string) => void }
    const step = getCurrentDrillStep(props.state)!
    act(() => props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 }))

    act(() => root!.render(createElement(SettingsProvider, null,
      createElement(CountryPopulationProvider, {
        countries: retryCountries.slice(0, 2),
        children: createElement(WorldCountriesDrill, { answerMode: 'typing' }),
      }),
    )))
    act(() => props.onContinueStep(true, step.countryId + '-' + step.skill))
    expect(mount.querySelector('[data-testid="start-drill"]')).not.toBeNull()
    expect(drillResultsProps.current).toBeNull()

    await act(async () => { deferred.resolve(); await deferred.promise })
    expect(mount.querySelector('[data-testid="start-drill"]')).not.toBeNull()
    expect(drillResultsProps.current).toBeNull()
  })

  it('returns to navigation when an accepted evidence write fails', async () => {
    const onExit = vi.fn()
    recordCountryRecallAttemptMock.mockRejectedValueOnce(new Error('storage unavailable'))
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    const mount = renderActivity([retryCountries[0]], { kind: 'drill' }, onExit)
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const props = drillSessionProps.current as { state: DrillSessionState; onAnswer: (record: DrillAnswerRecord) => void; onExit: () => void }
    const step = getCurrentDrillStep(props.state)!
    act(() => {
      props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 })
      props.onExit()
    })
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    expect(onExit).toHaveBeenCalledOnce()
  })


  it('waits for setup navigation after incompatible population invalidation', async () => {
    const deferred = createDeferred<void>()
    const onExit = vi.fn()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    const mount = renderActivity()
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const props = drillSessionProps.current as { state: DrillSessionState; onAnswer: (record: DrillAnswerRecord) => void }
    const step = getCurrentDrillStep(props.state)!
    act(() => props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 }))
    act(() => root!.render(createElement(SettingsProvider, null,
      createElement(CountryPopulationProvider, {
        countries: retryCountries.slice(0, 2),
        children: createElement(WorldCountriesDrill, { answerMode: 'typing', onExit }),
      }),
    )))

    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="setup-exit"]')!.click())
    expect(onExit).not.toHaveBeenCalled()
    await act(async () => { deferred.resolve(); await deferred.promise })
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('lets a newer setup launch supersede pending external navigation', async () => {
    const deferred = createDeferred<void>()
    const onExit = vi.fn()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    const mount = renderActivity()
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const props = drillSessionProps.current as { state: DrillSessionState; onAnswer: (record: DrillAnswerRecord) => void }
    const step = getCurrentDrillStep(props.state)!
    act(() => props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 }))
    act(() => root!.render(createElement(SettingsProvider, null,
      createElement(CountryPopulationProvider, {
        countries: retryCountries.slice(0, 2),
        children: createElement(WorldCountriesDrill, { answerMode: 'typing', onExit }),
      }),
    )))
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="setup-exit"]')!.click())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())

    await act(async () => { deferred.resolve(); await deferred.promise })
    expect(onExit).not.toHaveBeenCalled()
    expect(mount.querySelector('[data-testid="practice-session"]')).not.toBeNull()
    expect(drillSessionProps.current?.state).not.toBe(props.state)
  })

  it('publishes duplicate setup navigation requests only once', async () => {
    const deferred = createDeferred<void>()
    const onExit = vi.fn()
    recordCountryRecallAttemptMock.mockReturnValueOnce(deferred.promise)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'flags', order: 'ordered' }))
    const mount = renderActivity()
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const props = drillSessionProps.current as { state: DrillSessionState; onAnswer: (record: DrillAnswerRecord) => void }
    const step = getCurrentDrillStep(props.state)!
    act(() => props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'Norway', correct: true, at: 1, ms: 100 }))
    act(() => root!.render(createElement(SettingsProvider, null,
      createElement(CountryPopulationProvider, {
        countries: retryCountries.slice(0, 2),
        children: createElement(WorldCountriesDrill, { answerMode: 'typing', onExit }),
      }),
    )))
    act(() => {
      const exit = mount.querySelector<HTMLButtonElement>('[data-testid="setup-exit"]')!
      exit.click()
      exit.click()
    })
    expect(onExit).not.toHaveBeenCalled()
    await act(async () => { deferred.resolve(); await deferred.promise })
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('publishes ordinary setup navigation immediately when no evidence is pending', () => {
    const onExit = vi.fn()
    const mount = renderDrill({ onExit })
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="setup-exit"]')!.click())
    expect(onExit).toHaveBeenCalledOnce()
  })

  it('opens the first setup view in Drill with the Countries + Capitals perspective', () => {
    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(SettingsProvider, null,
        createElement(WorldCountriesDrill, { answerMode: 'multiple-choice' }),
      ))
    })

    expect(drillSetupProps.current?.activity).toEqual({ kind: 'drill' })
    expect(drillSetupProps.current?.mode).toBe('countries-capitals')
  })

  it('opens Drill setup focused on a requested Subregion without starting a session', () => {
    renderDrill({ initialScope: { kind: 'subregion', subregionId: 'eastern-europe' } })

    expect(drillSetupProps.current?.activity).toEqual({ kind: 'drill' })
    expect(drillSetupProps.current?.setupContinent).toBe('Europe')
    expect((drillSetupProps.current?.selection as { subregionIds: readonly string[] }).subregionIds).toEqual(['eastern-europe'])
    expect(drillSessionProps.current).toBeNull()
  })

  it('opens World setup with every active Subregion while retaining saved Drill preferences', () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      subregionIds: ['northern-europe'], mode: 'capitals', order: 'ordered',
    }))

    renderDrill({ initialScope: { kind: 'world' } })

    expect(drillSetupProps.current?.setupContinent).toBeNull()
    const selectedSubregionIds = (drillSetupProps.current?.selection as { subregionIds: readonly string[] }).subregionIds
    expect(new Set(selectedSubregionIds)).toEqual(new Set(countries.map(country => country.subregionId)))
    expect(selectedSubregionIds).toHaveLength(new Set(countries.map(country => country.subregionId)).size)
    expect(drillSetupProps.current?.mode).toBe('capitals')
    expect(drillSetupProps.current?.order).toBe('ordered')
    expect(drillSessionProps.current).toBeNull()
  })

  it('opens Continent setup with every active Subregion while retaining saved Drill preferences', () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      subregionIds: ['northern-europe'], mode: 'capitals', order: 'ordered',
    }))

    renderDrill({ initialScope: { kind: 'continent', continent: 'Europe' } })

    expect(drillSetupProps.current?.setupContinent).toBe('Europe')
    const selectedSubregionIds = (drillSetupProps.current?.selection as { subregionIds: readonly string[] }).subregionIds
    const expectedSubregionIds = new Set(countries.filter(country => country.continent === 'Europe').map(country => country.subregionId))
    expect(new Set(selectedSubregionIds)).toEqual(expectedSubregionIds)
    expect(drillSetupProps.current?.mode).toBe('capitals')
    expect(drillSetupProps.current?.order).toBe('ordered')
  })

  it('starts Country from Shape as non-recording Practice with the full active map population', () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      continent: 'Europe', subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }))

    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(SettingsProvider, null,
        createElement(WorldCountriesDrill, { answerMode: 'multiple-choice', initialActivity: { kind: 'practice', mode: 'country-from-shape' } }),
      ))
    })

    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())

    expect(getDrillSessionSkills(drillSessionProps.current?.state as DrillSessionState)).toEqual(['shape-to-country'])
    expect(drillSessionProps.current?.interaction).toBe('recall')
    expect((drillSessionProps.current?.activeCountries as readonly Country[]).length).toBeGreaterThan((drillSessionProps.current?.entries as readonly Country[]).length)

    act(() => (drillSessionProps.current?.onAnswer as (record: { countryId: string; skill: string; answer: string; correct: boolean }) => void)({
      countryId: 'NO', skill: 'shape-to-country', answer: 'Norway', correct: true,
    }))
    expect(recordCountryRecallAttemptMock).not.toHaveBeenCalled()
  })

  it.each([
    { mode: 'locate-countries', skill: 'location-to-country', interaction: 'location-click' },
    { mode: 'countries-from-capitals', skill: 'capital-to-country', interaction: 'location-click' },
    { mode: 'countries-from-flags', skill: 'flag-to-country', interaction: 'location-click' },
  ] as const)('starts $mode as non-recording Practice', ({ mode, skill, interaction }) => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      continent: 'Europe', subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }))

    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(SettingsProvider, null,
        createElement(WorldCountriesDrill, { answerMode: 'multiple-choice', initialActivity: { kind: 'practice', mode } }),
      ))
    })

    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())

    expect(mount.querySelector('[data-testid="practice-session"]')).not.toBeNull()
    expect(drillSessionProps.current?.activity).toBeUndefined()
    expect(drillSessionProps.current?.interaction).toBe(interaction)
    expect((drillSessionProps.current?.state as { skills?: readonly string[] }).skills).toEqual([skill])
    act(() => (drillSessionProps.current?.onAnswer as (record: Record<string, unknown>) => void)({ countryId: 'NO', skill, answer: 'Norway', correct: true }))
    expect(recordCountryRecallAttemptMock).not.toHaveBeenCalled()
  })
  it('switches Map Challenge from Country-name through Capital to Flag cues without changing the activity owner', () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      continent: 'Europe', subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }))

    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(SettingsProvider, null,
        createElement(WorldCountriesDrill, { answerMode: 'typing', initialActivity: { kind: 'practice', mode: 'locate-countries' } }),
      ))
    })

    expect(drillSetupProps.current?.activity).toEqual({ kind: 'practice', mode: 'locate-countries' })
    act(() => (drillSetupProps.current?.onPracticeModeChange as (mode: string) => void)('countries-from-capitals'))
    expect(drillSetupProps.current?.activity).toEqual({ kind: 'practice', mode: 'countries-from-capitals' })
    act(() => (drillSetupProps.current?.onPracticeModeChange as (mode: string) => void)('countries-from-flags'))
    expect(drillSetupProps.current?.activity).toEqual({ kind: 'practice', mode: 'countries-from-flags' })
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())

    expect(drillSessionProps.current?.interaction).toBe('location-click')
    expect((drillSessionProps.current?.state as { skills?: readonly string[] }).skills).toEqual(['flag-to-country'])
  })

  it('invalidates a pending Map Challenge launch when its cue changes', async () => {
    const pendingProgress = createDeferred<Map<string, never>>()
    loadRecallProgressMock.mockImplementationOnce(() => pendingProgress.promise)
    resolveProficiencyScopeMock.mockReturnValue({ counts: { weak: 1, developing: 0 }, countryIds: ['AL'], countries: [{ id: 'AL' }] } as never)

    const mount = renderDrill({ initialActivity: { kind: 'practice', mode: 'locate-countries' } })
    act(() => (drillSetupProps.current?.onSelectContinent as (continent: string) => void)('Europe'))
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="select-proficiency"]')!.click())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())
    act(() => (drillSetupProps.current?.onPracticeModeChange as (mode: string) => void)('countries-from-capitals'))

    await act(async () => {
      pendingProgress.resolve(new Map<string, never>())
      await pendingProgress.promise
    })
    expect(mount.querySelector('[data-testid="practice-session"]')).toBeNull()
    expect(drillSetupProps.current?.activity).toEqual({ kind: 'practice', mode: 'countries-from-capitals' })
  })

  it('starts a proficiency Drill scope while leaving the geographic selection intact', async () => {
    resolveProficiencyScopeMock.mockReturnValue({ counts: { weak: 1, developing: 0 }, countryIds: ['AL'], countries: [{ id: 'AL' }] } as never)
    const storedPreferences = {
      continent: 'Europe', subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify(storedPreferences))

    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(SettingsProvider, null,
        createElement(WorldCountriesDrill, { answerMode: 'typing' }),
      ))
    })

    act(() => (drillSetupProps.current?.onSelectContinent as (continent: string) => void)('Europe'))
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="select-proficiency"]')!.click())
    await act(async () => {
      mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click()
      await Promise.resolve()
    })

    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['AL'])
    expect(drillSessionProps.current?.activity).toBeUndefined()
    expect(JSON.parse(localStorage.getItem('world-countries-drill-preferences')!)).toEqual({ subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered' })
  })

  it('resolves a Needs work scope across the World when no Continent is open', async () => {
    resolveProficiencyScopeMock.mockReturnValue({ counts: { weak: 1, developing: 0 }, countryIds: ['AL'], countries: [{ id: 'AL' }] } as never)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }))

    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(SettingsProvider, null,
        createElement(WorldCountriesDrill, { answerMode: 'typing' }),
      ))
    })

    expect(drillSetupProps.current?.setupContinent).toBeNull()
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="select-proficiency"]')!.click())
    await act(async () => {
      mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click()
      await Promise.resolve()
    })

    expect(resolveProficiencyScopeMock).toHaveBeenCalledWith(expect.objectContaining({ continent: null }))
    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['AL'])
    expect(drillSessionProps.current?.scopeLabel).toBe('World')
  })

  it('starts proficiency Practice with the practice skill and transient Country scope', async () => {
    resolveProficiencyScopeMock.mockReturnValue({ counts: { weak: 1, developing: 0 }, countryIds: ['AL'], countries: [{ id: 'AL' }] } as never)
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      continent: 'Europe', subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }))

    const mount = document.createElement('div')
    document.body.append(mount)
    act(() => {
      root = createRoot(mount)
      root.render(createElement(SettingsProvider, null,
        createElement(WorldCountriesDrill, { answerMode: 'typing', initialActivity: { kind: 'practice', mode: 'countries-from-capitals' } }),
      ))
    })

    act(() => (drillSetupProps.current?.onSelectContinent as (continent: string) => void)('Europe'))
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="select-proficiency"]')!.click())
    await act(async () => {
      mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click()
      await Promise.resolve()
    })

    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['AL'])
    expect(drillSessionProps.current?.activity).toBeUndefined()
    expect(drillSessionProps.current?.interaction).toBe('location-click')
    expect((drillSessionProps.current?.state as DrillSessionState).skills).toEqual(['capital-to-country'])
  })

  it('does not let an older proficiency Drill replace a newer Practice launch', async () => {
    const olderProgress = createDeferred<Map<string, never>>()
    const newerProgress = createDeferred<Map<string, never>>()
    loadRecallProgressMock
      .mockImplementationOnce(() => olderProgress.promise)
      .mockImplementationOnce(() => newerProgress.promise)
    resolveProficiencyScopeMock
      .mockReturnValueOnce({ counts: { weak: 1, developing: 0 }, countryIds: ['BE'], countries: [{ id: 'BE' }] } as never)
      .mockReturnValueOnce({ counts: { weak: 1, developing: 0 }, countryIds: ['AL'], countries: [{ id: 'AL' }] } as never)

    const mount = renderDrill({ initialActivity: { kind: 'practice', mode: 'countries-from-capitals' } })
    act(() => (drillSetupProps.current?.onSelectContinent as (continent: string) => void)('Europe'))
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="select-proficiency"]')!.click())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())

    await act(async () => {
      newerProgress.resolve(new Map<string, never>())
      await newerProgress.promise
    })
    expect(drillSessionProps.current?.interaction).toBe('location-click')
    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['BE'])

    await act(async () => {
      olderProgress.resolve(new Map<string, never>())
      await olderProgress.promise
    })
    expect(drillSessionProps.current?.interaction).toBe('location-click')
    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['BE'])
  })

  it('keeps the newest of two out-of-order proficiency Drill launches', async () => {
    const olderProgress = createDeferred<Map<string, never>>()
    const newerProgress = createDeferred<Map<string, never>>()
    loadRecallProgressMock
      .mockImplementationOnce(() => olderProgress.promise)
      .mockImplementationOnce(() => newerProgress.promise)
    resolveProficiencyScopeMock
      .mockReturnValueOnce({ counts: { weak: 1, developing: 0 }, countryIds: ['BE'], countries: [{ id: 'BE' }] } as never)
      .mockReturnValueOnce({ counts: { weak: 1, developing: 0 }, countryIds: ['AL'], countries: [{ id: 'AL' }] } as never)

    const mount = renderDrill({ initialActivity: { kind: 'practice', mode: 'countries-from-capitals' } })
    act(() => (drillSetupProps.current?.onSelectContinent as (continent: string) => void)('Europe'))
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="select-proficiency"]')!.click())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())

    await act(async () => {
      newerProgress.resolve(new Map<string, never>())
      await newerProgress.promise
    })
    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['BE'])

    await act(async () => {
      olderProgress.resolve(new Map<string, never>())
      await olderProgress.promise
    })
    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['BE'])
  })

  it('does not resurrect an abandoned proficiency launch after returning to World setup', async () => {
    const pendingProgress = createDeferred<Map<string, never>>()
    loadRecallProgressMock.mockImplementationOnce(() => pendingProgress.promise)
    resolveProficiencyScopeMock.mockReturnValue({ counts: { weak: 1, developing: 0 }, countryIds: ['AL'], countries: [{ id: 'AL' }] } as never)

    const mount = renderDrill()
    act(() => (drillSetupProps.current?.onSelectContinent as (continent: string) => void)('Europe'))
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="select-proficiency"]')!.click())
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    act(() => (drillSetupProps.current?.onWorld as () => void)())

    await act(async () => {
      pendingProgress.resolve(new Map<string, never>())
      await pendingProgress.promise
    })
    expect(mount.querySelector('[data-testid="start-drill"]')).not.toBeNull()
    expect(mount.querySelector('[data-testid="practice-session"]')).toBeNull()
  })

})

const retryCountries = [
  { id: 'NO', country: 'Norway', capital: 'Oslo', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
  { id: 'SE', country: 'Sweden', capital: 'Stockholm', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
  { id: 'FI', country: 'Finland', capital: 'Helsinki', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' },
] satisfies readonly Country[]

const multiContinentRetryCountries = [
  ...retryCountries,
  { id: 'IN', country: 'India', capital: 'New Delhi', continent: 'Asia', subregionId: 'south-asia', subregion: 'South Asia' },
] satisfies readonly Country[]

function renderActivity(runCountries: readonly Country[] = retryCountries, initialActivity: WorldCountriesSetupActivity = { kind: 'drill' }, onExit?: () => void) {
  const mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    root = createRoot(mount)
    root.render(createElement(SettingsProvider, null,
      createElement(CountryPopulationProvider, {
        countries: runCountries,
        children: createElement(WorldCountriesDrill, { answerMode: 'typing', initialActivity, onExit }),
      }),
    ))
  })
  return mount
}

async function completeDrillRun(shouldFail: (step: NonNullable<ReturnType<typeof getCurrentDrillStep>>) => boolean) {
  const initialState = drillSessionProps.current?.state as DrillSessionState
  const totalSteps = initialState.countryOrder.length * getDrillSessionSkills(initialState).length
  for (let index = 0; index < totalSteps; index += 1) {
    const props = drillSessionProps.current as {
      state: DrillSessionState
      onAnswer: (record: DrillAnswerRecord) => void
      onContinueStep: (correct: boolean, stepKey: string) => void
    }
    const step = getCurrentDrillStep(props.state)
    if (!step) throw new Error('Expected an active Drill step')
    const correct = !shouldFail(step)
    act(() => {
      props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: correct ? 'correct' : 'incorrect', correct, at: index + 1, ms: 100 })
      props.onContinueStep(correct, `${step.countryId}-${step.skill}`)
    })
  }
  await act(async () => { await Promise.resolve(); await Promise.resolve() })
}

function completePracticeRun() {
  const initialState = drillSessionProps.current?.state as DrillSessionState
  const totalSteps = initialState.countryOrder.length * getDrillSessionSkills(initialState).length
  for (let index = 0; index < totalSteps; index += 1) {
    const props = drillSessionProps.current as {
      state: DrillSessionState
      onAnswer: (record: Pick<DrillAnswerRecord, 'countryId' | 'skill' | 'answer' | 'correct'>) => void
      onContinue: (correct: boolean) => void
    }
    const step = getCurrentDrillStep(props.state)
    if (!step) throw new Error('Expected an active Practice step')
    act(() => {
      props.onAnswer({ countryId: step.countryId, skill: step.skill, answer: 'answer', correct: true })
      props.onContinue(true)
    })
  }
}

describe('WorldCountriesDrill Practice lifecycle', () => {
  it.each([
    { mode: 'countries-from-capitals', skill: 'capital-to-country' },
    { mode: 'countries-from-flags', skill: 'flag-to-country' },
  ] as const)('keeps $mode Practice non-recording and restarts its configured activity', ({ mode, skill }) => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }))
    renderActivity(retryCountries, { kind: 'practice', mode })

    act(() => document.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())
    expect(drillSessionProps.current?.interaction).toBe('location-click')
    expect((drillSessionProps.current?.state as DrillSessionState).skills).toEqual([skill])

    completePracticeRun()
    expect((practiceResultsProps.current?.answers as readonly DrillAnswerRecord[])).toHaveLength(3)
    expect(recordCountryRecallAttemptMock).not.toHaveBeenCalled()

    act(() => (practiceResultsProps.current?.onAgain as () => void)())
    expect(drillSessionProps.current?.interaction).toBe('location-click')
    expect((drillSessionProps.current?.state as DrillSessionState).skills).toEqual([skill])

    completePracticeRun()
    expect((practiceResultsProps.current?.answers as readonly DrillAnswerRecord[])).toHaveLength(3)
    expect(recordCountryRecallAttemptMock).not.toHaveBeenCalled()
  })
})

describe('WorldCountriesDrill Flag Practice setup retention', () => {
  it('Change setup retains the Flag cue and geographic configuration', () => {
    const storedPreferences = { subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered' }
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify(storedPreferences))
    const mount = renderActivity(retryCountries, { kind: 'practice', mode: 'countries-from-flags' })
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())
    completePracticeRun()
    act(() => (practiceResultsProps.current?.onChangeSetup as () => void)())
    expect(drillSetupProps.current?.activity).toEqual({ kind: 'practice', mode: 'countries-from-flags' })
    expect((drillSetupProps.current?.selection as { subregionIds: readonly string[] }).subregionIds).toEqual(['northern-europe'])
  })

  it('discards Flag Practice when its launched Country population becomes incompatible', () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered' }))
    const mount = renderActivity(retryCountries.slice(0, 2), { kind: 'practice', mode: 'countries-from-flags' })
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-practice"]')!.click())
    expect(mount.querySelector('[data-testid="practice-session"]')).not.toBeNull()
    act(() => root!.render(createElement(SettingsProvider, null,
      createElement(CountryPopulationProvider, { countries: retryCountries.slice(0, 1), children: createElement(WorldCountriesDrill, { answerMode: 'typing', initialActivity: { kind: 'practice', mode: 'countries-from-flags' } }) }),
    )))
    expect(mount.querySelector('[data-testid="practice-session"]')).toBeNull()
    expect(mount.querySelector('[data-testid="start-practice"]')).not.toBeNull()
    expect(drillSetupProps.current?.activity).toEqual({ kind: 'practice', mode: 'countries-from-flags' })
  })
})
describe('WorldCountriesDrill failed-Country retry', () => {
  it('uses a transient Country subset, retries all mode skills, narrows repeatedly, and keeps Run again configured', async () => {
    const storedPreferences = {
      subregionIds: ['northern-europe'], mode: 'countries-capitals', order: 'ordered',
    }
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify(storedPreferences))
    renderActivity()

    act(() => document.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    const initialState = drillSessionProps.current?.state as DrillSessionState
    const configuredCountryIds = [...initialState.countryIds]
    expect(configuredCountryIds).toEqual(['NO', 'SE', 'FI'])

    await completeDrillRun(step => step.countryId === 'NO' && step.skill === 'country-to-capital' || step.countryId === 'SE' && step.skill === 'location-to-country')
    expect(drillResultsProps.current?.retryFailedCountryCount).toBe(2)
    expect((drillResultsProps.current?.answers as readonly DrillAnswerRecord[])).toHaveLength(6)

    act(() => (drillResultsProps.current?.onRetryFailedCountries as () => void)())
    const firstRetryState = drillSessionProps.current?.state as DrillSessionState
    expect(firstRetryState.countryIds).toEqual(['NO', 'SE'])
    expect(getDrillSessionSkills(firstRetryState)).toEqual(['location-to-country', 'country-to-capital'])
    expect((drillSessionProps.current?.selection as { subregionIds: readonly string[] }).subregionIds).toEqual(['northern-europe'])
    expect(JSON.parse(localStorage.getItem('world-countries-drill-preferences')!)).toEqual(storedPreferences)

    await completeDrillRun(step => step.countryId === 'NO' && step.skill === 'country-to-capital')
    expect(drillResultsProps.current?.retryFailedCountryCount).toBe(1)
    expect((drillResultsProps.current?.answers as readonly DrillAnswerRecord[])).toHaveLength(4)

    act(() => (drillResultsProps.current?.onRetryFailedCountries as () => void)())
    const secondRetryState = drillSessionProps.current?.state as DrillSessionState
    expect(secondRetryState.countryIds).toEqual(['NO'])
    expect(getDrillSessionSkills(secondRetryState)).toEqual(['location-to-country', 'country-to-capital'])

    await completeDrillRun(() => false)
    expect(drillResultsProps.current?.retryFailedCountryCount).toBe(0)

    act(() => (drillResultsProps.current?.onAgain as () => void)())
    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(configuredCountryIds)
  })

  it('retries failed Countries from a multi-Continent session without changing its selection snapshot', async () => {
    const storedPreferences = {
      subregionIds: ['northern-europe', 'south-asia'], mode: 'countries-capitals', order: 'ordered',
    }
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify(storedPreferences))
    renderActivity(multiContinentRetryCountries)

    act(() => document.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['NO', 'SE', 'FI', 'IN'])

    await completeDrillRun(step => step.countryId === 'IN')
    expect(drillResultsProps.current?.retryFailedCountryCount).toBe(1)
    act(() => (drillResultsProps.current?.onRetryFailedCountries as () => void)())

    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['IN'])
    expect((drillSessionProps.current?.selection as { subregionIds: readonly string[] }).subregionIds).toEqual(storedPreferences.subregionIds)
    expect(JSON.parse(localStorage.getItem('world-countries-drill-preferences')!)).toEqual(storedPreferences)
  })

  it('retries failed Countries with the Capitals sub mode through the generic workflow', async () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({
      continent: 'Europe', subregionIds: ['northern-europe'], mode: 'capitals', order: 'ordered',
    }))
    renderActivity()

    act(() => document.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    await completeDrillRun(step => step.countryId === 'NO')

    expect(drillResultsProps.current?.retryFailedCountryCount).toBe(1)
    act(() => (drillResultsProps.current?.onRetryFailedCountries as () => void)())

    const retryState = drillSessionProps.current?.state as DrillSessionState
    expect(retryState.mode).toBe('capitals')
    expect(getDrillSessionSkills(retryState)).toEqual(['country-to-capital'])
    expect(retryState.countryIds).toEqual(['NO'])
  })

  it('discards an active run when the active Country population becomes incompatible', () => {
    const storedPreferences = {
      subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered',
    }
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify(storedPreferences))
    const mount = renderActivity()

    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="start-drill"]')!.click())
    expect((drillSessionProps.current?.state as DrillSessionState).countryIds).toEqual(['NO', 'SE', 'FI'])

    act(() => {
      root!.render(createElement(SettingsProvider, null,
        createElement(CountryPopulationProvider, {
          countries: retryCountries.slice(0, 2),
          children: createElement(WorldCountriesDrill, { answerMode: 'typing' }),
        }),
      ))
    })

    expect(mount.querySelector('[data-testid="start-drill"]')).not.toBeNull()
    expect(JSON.parse(localStorage.getItem('world-countries-drill-preferences')!)).toEqual(storedPreferences)
  })
})