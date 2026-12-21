// @vitest-environment jsdom

import 'fake-indexeddb/auto'
import { act, createElement, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getAllAttemptsOrThrow } from '@/core/learning'
import { getCountryFlagUrl } from '@/features/world-countries/data/countryFlags'
import { PageLayout } from '@/app/layout/PageLayout'
import { PageLayoutProvider } from '@/app/layout/PageLayoutContext'
import { SettingsProvider, useSettings } from '@/app/settings/SettingsContext'
import { countries, type Country } from '@/features/world-countries/data/countries'
import { CountryPopulationProvider } from '@/features/world-countries/CountryPopulationContext'
import { WorldCountriesQuiz, type WorldCountriesQuizInitialScope } from './WorldCountriesQuiz'
import * as flagPixels from './flagConstructionPixels'

vi.mock('@/features/world-countries/maps/GeographyOverviewMap', () => ({
  GeographyOverviewMap: ({ level, onCountryClick, onMapStateChange }: { level: string; onCountryClick?: (country: Country) => void; onMapStateChange?: (state: 'loading' | 'ready' | 'error') => void }) => {
    useEffect(() => {
      if (level === 'world') onMapStateChange?.(mockedWorldMapState)
    }, [level, onMapStateChange])
    return createElement('button', {
      type: 'button',
      'data-testid': `quiz-map-${level}`,
      onClick: () => onCountryClick?.({ continent: 'Europe', subregionId: 'northern-europe' } as Country),
    }, `map-${level}`)
  },
}))

let root: Root | null = null
let mockedWorldMapState: 'loading' | 'ready' | 'error' = 'ready'

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
  mockedWorldMapState = 'ready'
})

function quizTree(activeCountries: readonly Country[], initialScope: WorldCountriesQuizInitialScope = { kind: 'world' }) {
  return createElement(SettingsProvider, null,
    createElement(PageLayoutProvider, null,
      createElement(PageLayout, null,
        createElement(CountryPopulationProvider, { countries: activeCountries, children: createElement(WorldCountriesQuiz, { answerMode: 'typing', initialScope }) }),
      ),
    ),
  )
}

function renderQuiz(activeCountries: readonly Country[] = countries.slice(0, 2), initialScope?: WorldCountriesQuizInitialScope) {
  const mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    root = createRoot(mount)
    root.render(quizTree(activeCountries, initialScope))
  })
  return mount
}

function renderRerenderableQuiz(activeCountries: readonly Country[]) {
  const mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    root = createRoot(mount)
    root.render(quizTree(activeCountries))
  })
  return {
    mount,
    rerender: (nextCountries: readonly Country[]) => act(() => root?.render(quizTree(nextCountries))),
  }
}

function settingsQuizTree(activeCountries: readonly Country[]) {
  return createElement(SettingsProvider, null,
    createElement(SettingsControlAndQuiz, { activeCountries }),
  )
}

function SettingsControlAndQuiz({ activeCountries }: { activeCountries: readonly Country[] }) {
  const { update } = useSettings()
  return createElement('div', null,
    createElement('button', { type: 'button', onClick: () => update({ worldCountriesFuzzyAnswerMatching: false }) }, 'Disable fuzzy matching'),
    createElement(PageLayoutProvider, null,
      createElement(PageLayout, null,
        createElement(CountryPopulationProvider, { countries: activeCountries, children: createElement(WorldCountriesQuiz, { answerMode: 'typing' }) }),
      ),
    ),
  )
}

function renderSettingsRerenderableQuiz(activeCountries: readonly Country[]) {
  const mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    root = createRoot(mount)
    root.render(settingsQuizTree(activeCountries))
  })
  return {
    mount,
    rerender: (nextCountries: readonly Country[]) => act(() => root?.render(settingsQuizTree(nextCountries))),
  }
}

function clickButton(mount: HTMLElement, text: string): void {
  const button = [...mount.querySelectorAll<HTMLButtonElement>('button')].find(candidate => candidate.textContent?.includes(text))
  if (!button) throw new Error(`Button not found: ${text}`)
  act(() => button.click())
}

function clickAriaButton(mount: HTMLElement, label: string): void {
  const button = mount.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  if (!button) throw new Error(`ARIA button not found: ${label}`)
  act(() => button.click())
}

function currentQuestionCountry(mount: HTMLElement, activeCountries: readonly Country[]): Country {
  const prompt = mount.querySelector('#world-countries-recall-quiz-question')?.textContent ?? ''
  const country = activeCountries.find(candidate => prompt.includes(candidate.country) || prompt.includes(candidate.capital))
  if (!country) throw new Error(`Could not resolve the current Country from: ${prompt}`)
  return country
}

function currentNeighboursTarget(mount: HTMLElement, activeCountries: readonly Country[]): Country {
  const prompt = mount.querySelector('#world-countries-neighbours-quiz-question')?.textContent ?? ''
  const country = activeCountries.find(candidate => prompt.includes(candidate.country))
  if (!country) throw new Error(`Could not resolve the current Neighbours target from: ${prompt}`)
  return country
}

function answerNeighboursQuestion(mount: HTMLElement, answer: string): void {
  act(() => typeInto(mount.querySelector<HTMLInputElement>('#neighbours-answer')!, answer))
  clickButton(mount, 'Check')
}

function answerCurrentQuestion(mount: HTMLElement, activeCountries: readonly Country[], answer: string): Country {
  const country = currentQuestionCountry(mount, activeCountries)
  act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, answer))
  clickButton(mount, 'Check')
  continueQuiz(mount)
  return country
}

function continueQuiz(mount: HTMLElement): void {
  const button = [...mount.querySelectorAll<HTMLButtonElement>('button')].find(candidate => candidate.textContent === 'Next question' || candidate.textContent === 'See results')
  if (!button) throw new Error('Quiz continuation button not found')
  act(() => button.click())
}

function startQuiz(mount: HTMLElement): void {
  act(() => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Start Quiz')?.click())
}

function selectQuizType(mount: HTMLElement, value: string): void {
  act(() => mount.querySelector<HTMLInputElement>(`input[name="world-countries-quiz-type"][value="${value}"]`)?.click())
}

function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('World Countries Quiz', () => {
  it('opens Continent-origin setup with that Continent selected', () => {
    const europe = countries.filter(country => country.continent === 'Europe').slice(0, 1)
    const mount = renderQuiz(europe, { kind: 'continent', continent: 'Europe' })
    clickButton(mount, 'View map and edit geography')

    expect(mount.querySelector('[data-testid="quiz-map-continent"]')).not.toBeNull()
    expect(mount.querySelector('[data-testid="quiz-map-world"]')).toBeNull()
    expect(mount.textContent).toContain('Europe')

    vi.useFakeTimers()
    startQuiz(mount)
    clickButton(mount, "Don't know")
    continueQuiz(mount)
    clickButton(mount, 'Change setup')
    clickButton(mount, 'View map and edit geography')
    expect(mount.querySelector('[data-testid="quiz-map-continent"]')).not.toBeNull()
    expect(mount.querySelector('[data-testid="quiz-map-world"]')).toBeNull()
  })
  it('offers all seven Quiz types with Capitals selected by default', () => {
    const mount = renderQuiz()

    expect(mount.textContent).toContain('Capitals')
    expect(mount.textContent).toContain('Reverse Capitals')
    expect(mount.textContent).toContain('Identify Flags')
    expect(mount.textContent).toContain('Match Flags')
    expect(mount.textContent).toContain('Similar Flags')
    expect(mount.textContent).toContain('Neighbours')
    expect((mount.querySelector('input[name="world-countries-quiz-type"][value="capitals"]') as HTMLInputElement).checked).toBe(true)
    expect(mount.querySelectorAll('input[name="world-countries-quiz-type"]')).toHaveLength(7)
  })

  it('constructs a flag and retries a wrong outline from a clean draft', async () => {
    const load = vi.spyOn(flagPixels, 'loadFlagRaster')
      .mockRejectedValueOnce(new Error('Image unavailable'))
      .mockResolvedValue({
        width: 3,
        height: 1,
        pixels: new Uint8ClampedArray([5, 20, 64, 255, 236, 25, 32, 255, 255, 255, 255, 255]),
        labels: new Uint8Array([1, 2, 3]),
      })
    const outputs: Uint8ClampedArray[] = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      createImageData: () => ({ data: new Uint8ClampedArray(12) }),
      putImageData: (output: ImageData) => outputs.push(output.data),
    } as unknown as CanvasRenderingContext2D)
    const france = countries.find(country => country.id === 'FR')!
    localStorage.setItem('world-countries-settings', JSON.stringify({ worldCountriesFlagColours: 'all' }))
    const mount = renderQuiz([france])
    selectQuizType(mount, 'construct-the-flag')
    startQuiz(mount)
    expect(mount.querySelector('h1')?.textContent).toBe('France')
    expect(mount.querySelector('[aria-label="Quiz progress"]')?.textContent).toContain('Answered0 / 1')
    expect(mount.querySelector('[aria-label="Quiz controls"]')?.textContent).toContain('Exit Quiz')
    expect(mount.querySelector('img[alt="France flag"]')).toBeNull()
    expect(load).not.toHaveBeenCalled()

    clickButton(mount, 'Square')
    expect(mount.querySelector('[data-world-feedback-overlay]')?.textContent).toContain('Square is not the right outline')
    await act(async () => clickButton(mount, 'Rectangle'))
    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('could not load')
    await act(async () => clickButton(mount, 'Retry loading'))
    expect(document.activeElement?.textContent).toContain('Black')
    clickButton(mount, 'Blue')
    expect(outputs[outputs.length - 1]).toEqual(new Uint8ClampedArray([5, 20, 64, 255, 100, 116, 139, 255, 100, 116, 139, 255]))
    expect(mount.querySelector('img[alt="France flag"]')).toBeNull()
    clickButton(mount, 'Green')
    expect(mount.textContent).toContain('Green is not on the flag')
    clickButton(mount, 'Red')
    clickButton(mount, 'White')
    expect(mount.querySelector('img[alt="France flag"]')).not.toBeNull()
    clickButton(mount, 'See results')
    expect(mount.textContent).toContain('0 / 1 correct')

    clickButton(mount, 'Retry missed')
    expect(mount.querySelector('canvas')).toBeNull()
    expect(mount.querySelector('img[alt="France flag"]')).toBeNull()
    await act(async () => clickButton(mount, 'Rectangle'))
    clickButton(mount, 'White')
    clickButton(mount, 'Red')
    clickButton(mount, 'Blue')
    expect(mount.querySelector('[data-world-feedback-overlay] [data-primary-action]')?.textContent).toBe('See results')
    clickButton(mount, 'See results')
    expect(mount.textContent).toContain('1 / 1 correct')
    expect(mount.textContent).not.toContain('Retry missed')
  })

  it('ignores Mexico emblem details in primary mode and scores the base flag', async () => {
    vi.spyOn(flagPixels, 'loadFlagRaster').mockResolvedValue({ width: 3, height: 1, pixels: new Uint8ClampedArray([0, 104, 71, 255, 255, 255, 255, 255, 206, 17, 38, 255]), labels: new Uint8Array([1, 2, 3]) })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ createImageData: () => ({ data: new Uint8ClampedArray(12) }), putImageData: () => undefined, clearRect: () => undefined, fillRect: () => undefined, set fillStyle(_value: string) {} } as unknown as CanvasRenderingContext2D)
    const mexico = countries.find(country => country.id === 'MX')!
    const mount = renderQuiz([mexico])
    selectQuizType(mount, 'construct-the-flag')
    startQuiz(mount)
    await act(async () => clickButton(mount, 'Rectangle'))
    expect(mount.querySelector('[aria-label="Quiz progress"]')?.textContent).toContain('Answered0 / 1')
    expect(mount.querySelector('canvas')).not.toBeNull()
    clickButton(mount, 'Blue')
    clickButton(mount, 'Brown')
    expect(mount.querySelector('[role="status"]')?.textContent).toBe('Brown is an emblem colour and does not count in this mode.')
    expect(mount.querySelector('[aria-label="Quiz progress"]')?.textContent).toContain('Answered0 / 1')
    expect(mount.textContent).not.toContain('Completed with a miss')
    clickButton(mount, 'Green')
    clickButton(mount, 'Red')
    clickButton(mount, 'White')
    expect(mount.querySelector('canvas')).toBeNull()
    expect(mount.querySelector('img[alt="Mexico flag"]')).not.toBeNull()
    clickButton(mount, 'See results')
    expect(mount.textContent).toContain('1 / 1 correct')
  })

  it('counts revealing before choosing an outline as a miss', () => {
    const nepal = countries.find(country => country.id === 'NP')!
    const mount = renderQuiz([nepal])
    selectQuizType(mount, 'construct-the-flag')
    startQuiz(mount)
    clickButton(mount, 'Reveal flag')
    expect(mount.textContent).toContain('Pennant · Blue, Red, White')
    clickButton(mount, 'See results')
    expect(mount.textContent).toContain('0 / 1 correct')
  })

  it('selects Reverse Capitals and starts a Capital → Country question', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])

    selectQuizType(mount, 'countries-from-capitals')
    expect(mount.textContent).toContain('Reverse Capitals')
    expect(mount.textContent).toContain('Recall the Country from a Capital.')

    startQuiz(mount)
    expect(mount.querySelector('[data-quiz-active-challenge]')?.textContent).toContain('Reverse Capitals')
    expect(mount.textContent).toContain('Question 1 / 1')
    expect(mount.querySelector('#world-countries-recall-quiz-question')?.textContent).toContain(norway.capital)
    expect(mount.querySelector('#world-countries-recall-quiz-question')?.textContent).toContain('What country')
    expect(mount.querySelector<HTMLInputElement>('input')?.placeholder).toBe('Type your answer…')
  })

  it('scores a Country answer correctly for Reverse Capitals', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    selectQuizType(mount, 'countries-from-capitals')
    startQuiz(mount)

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, norway.country))
    clickButton(mount, 'Check')
    expect(mount.querySelector('[data-world-feedback-overlay] [data-primary-action]')?.textContent).toBe('See results')
    continueQuiz(mount)

    expect(mount.textContent).toContain('1 / 1')
  })

  it('shows the canonical Country for an incorrect Capital → Country answer', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    selectQuizType(mount, 'countries-from-capitals')
    startQuiz(mount)

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Sweden'))
    clickButton(mount, 'Check')

    expect(mount.querySelector('[data-world-answer-outcome="incorrect"]')).not.toBeNull()
    expect(mount.textContent).toContain(`The correct country is ${norway.country}.`)
  })

  it('keeps the opposite Capital as a wrong-kind answer and accepts a later Country answer', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    selectQuizType(mount, 'countries-from-capitals')
    startQuiz(mount)

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, norway.capital))
    clickButton(mount, 'Check')
    expect(mount.querySelector('[data-world-answer-outcome="wrong-kind"]')).not.toBeNull()
    expect(mount.textContent).toContain("That's the Capital")
    act(() => vi.advanceTimersByTime(650))

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, norway.country))
    clickButton(mount, 'Check')
    continueQuiz(mount)
    expect(mount.textContent).toContain('1 / 1')
  })

  it('scores a fuzzy Country answer through the shared spelling lifecycle', () => {
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    selectQuizType(mount, 'countries-from-capitals')
    startQuiz(mount)

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Norwya'))
    clickButton(mount, 'Check')
    expect(mount.querySelector('[data-world-answer-outcome="fuzzy"]')).not.toBeNull()
    expect(mount.textContent).toContain('Correct')
  })

  it("reveals a missed Country and retries it in the same Capital → Country direction", () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    selectQuizType(mount, 'countries-from-capitals')
    startQuiz(mount)

    clickButton(mount, "Don't know")
    expect(mount.textContent).toContain(norway.country)
    expect(mount.textContent).toContain('Answer revealed')
    continueQuiz(mount)
    expect(mount.textContent).toContain('0 / 1')

    clickButton(mount, 'Retry missed')
    expect(mount.querySelector('#world-countries-recall-quiz-question')?.textContent).toContain(`What country is ${norway.capital} the capital of?`)
    expect(mount.querySelector<HTMLInputElement>('input')?.placeholder).toBe('Type your answer…')

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, norway.country))
    clickButton(mount, 'Check')
    continueQuiz(mount)
    expect(mount.textContent).toContain('1 / 1')

    clickButton(mount, 'New quiz')
    expect(mount.querySelector('#world-countries-recall-quiz-question')?.textContent).toContain(`What country is ${norway.capital} the capital of?`)
    clickButton(mount, "Don't know")
    continueQuiz(mount)
    clickButton(mount, 'Change setup')
    expect(mount.querySelector('#world-countries-quiz-heading')).not.toBeNull()
    expect((mount.querySelector('input[name="world-countries-quiz-type"][value="countries-from-capitals"]') as HTMLInputElement).checked).toBe(true)
  })

  it('uses neutral Flag recall cues, recognizes Country aliases, and keeps both directions non-recording', async () => {
    const britain = countries.find(country => country.id === 'GB')!
    const japan = countries.find(country => country.id === 'JP')!
    const mount = renderQuiz([britain, japan])
    const attemptsBefore = await getAllAttemptsOrThrow()
    vi.useFakeTimers()
    const transactions = vi.spyOn(IDBDatabase.prototype, 'transaction')
    const storageWrites = vi.spyOn(Storage.prototype, 'setItem')

    selectQuizType(mount, 'countries-from-flags')
    clickButton(mount, 'Clear world')
    clickAriaButton(mount, 'Select Europe')
    startQuiz(mount)

    expect(mount.querySelector('#world-countries-recall-quiz-question')?.textContent).toBe('Identify the flag')
    expect(mount.querySelector('img')?.getAttribute('alt')).toBe('Flag to identify')
    expect(mount.querySelector('input')?.getAttribute('aria-describedby')).toBe('world-countries-recall-quiz-question')
    expect(mount.textContent).not.toContain(britain.country)
    expect(mount.querySelector('[data-testid="quiz-map-world"]')).toBeNull()
    expect(mount.textContent).toContain('Question 1 / 1')
    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, britain.capital))
    clickButton(mount, 'Check')
    expect(mount.querySelector('[data-world-answer-outcome="wrong-kind"]')).not.toBeNull()
    act(() => vi.advanceTimersByTime(650))
    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'UK'))
    clickButton(mount, 'Check')
    expect(mount.querySelector('[data-world-answer-outcome="exact"]')).not.toBeNull()
    continueQuiz(mount)
    expect(mount.textContent).toContain('1 / 1')

    clickButton(mount, 'Change setup')
    selectQuizType(mount, 'flags-from-countries')
    startQuiz(mount)
    clickButton(mount, "Don't know")
    continueQuiz(mount)
    expect(mount.textContent).toContain('0 / 1')
    vi.useRealTimers()
    expect(transactions.mock.calls.filter(([, mode]) => mode === 'readwrite')).toEqual([])
    expect(await getAllAttemptsOrThrow()).toEqual(attemptsBefore)
    expect(storageWrites.mock.calls.filter(([key]) => key.startsWith('world-countries-subregion-learning'))).toEqual([])
  })

  it('uses the existing fuzzy feedback and shows the submitted Country on a missed Flag recall', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    selectQuizType(mount, 'countries-from-flags')
    startQuiz(mount)
    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Norwya'))
    clickButton(mount, 'Check')
    expect(mount.querySelector('[data-world-answer-outcome="fuzzy"]')).not.toBeNull()
    expect(mount.textContent).toContain('Spelling:')
    continueQuiz(mount)
    expect(mount.textContent).toContain('1 / 1')

    clickButton(mount, 'New quiz')
    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Sweden'))
    clickButton(mount, 'Check')
    expect(mount.textContent).toContain('The correct country is Norway.')
    continueQuiz(mount)
    const miss = mount.querySelector('ol li')
    expect(miss?.textContent).toContain('Norway')
    expect(miss?.textContent).toContain('Your answer: Sweden')
    expect(miss?.querySelector('img')?.getAttribute('src')).toBe(getCountryFlagUrl('NO'))
    clickButton(mount, 'Retry missed')
    expect(mount.querySelector<HTMLInputElement>('input')?.value).toBe('')
    clickButton(mount, "Don't know")
    continueQuiz(mount)
    expect(mount.querySelector('ol li')?.textContent).toContain("Didn't know")
  })

  it('locks Flag selection, advances once, and retries with the original choices available', () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const active = ['NO', 'JP', 'US', 'BR'].map(id => countries.find(country => country.id === id)!)
    const { mount, rerender } = renderRerenderableQuiz(active)

    const choices = () => [...mount.querySelectorAll<HTMLButtonElement>('button[aria-label^="Flag option"]')]
    const source = (choice: HTMLButtonElement) => choice.querySelector('img')?.getAttribute('src')
    const questionTarget = () => active.find(country => mount.querySelector('#world-countries-recall-quiz-question')?.textContent === `Select the flag of ${country.country}.`)!
    selectQuizType(mount, 'flags-from-countries')
    startQuiz(mount)

    const first = questionTarget()
    expect(choices()).toHaveLength(4)
    expect(choices().map(choice => choice.getAttribute('aria-label'))).toEqual(['Flag option 1', 'Flag option 2', 'Flag option 3', 'Flag option 4'])
    expect(choices().every(choice => choice.type === 'button' && choice.querySelector('img')?.alt === '')).toBe(true)
    expect(document.activeElement).toBe(choices()[0])
    const originalOptions = choices().map(source)
    rerender([first])
    expect(choices().map(source)).toEqual(originalOptions)

    const wrongChoice = choices().find(choice => source(choice) !== getCountryFlagUrl(first.id))!
    const selected = active.find(country => source(wrongChoice) === getCountryFlagUrl(country.id))!
    act(() => {
      wrongChoice.click()
      choices().find(choice => source(choice) === getCountryFlagUrl(first.id))?.click()
    })
    expect(choices().every(choice => choice.disabled)).toBe(true)
    expect(mount.querySelector('[data-world-feedback-overlay]')?.textContent).toContain(`You selected ${selected.country}`)
    expect(mount.textContent).toContain('Correct flag')
    expect(mount.querySelector('[role="progressbar"][aria-label="Questions answered"]')?.getAttribute('aria-valuenow')).toBe('25')
    expect(mount.textContent).toContain('0 correct')
    act(() => vi.advanceTimersByTime(3600))
    expect(mount.textContent).toContain('Question 1 / 4')
    expect(document.activeElement?.textContent).toBe('Next question')
    continueQuiz(mount)
    expect(mount.textContent).toContain('Question 2 / 4')
    expect(choices().every(choice => !choice.disabled)).toBe(true)
    expect(mount.querySelector('[data-world-answer-feedback]')).toBeNull()

    const second = questionTarget()
    act(() => choices().find(choice => source(choice) === getCountryFlagUrl(second.id))!.click())
    expect(mount.querySelector('[role="progressbar"][aria-label="Questions answered"]')?.getAttribute('aria-valuenow')).toBe('50')
    expect(mount.textContent).toContain('1 correct')
    continueQuiz(mount)
    for (let index = 0; index < 2; index++) {
      clickButton(mount, "Don't know")
      expect(mount.querySelector('[data-world-answer-outcome="revealed"]')).not.toBeNull()
      continueQuiz(mount)
    }
    expect(mount.textContent).toContain('1 / 4')
    const firstMiss = [...mount.querySelectorAll('ol li')].find(row => row.textContent?.includes(`You selected ${selected.country}`))!
    expect([...firstMiss.querySelectorAll('img')].map(img => img.getAttribute('src'))).toEqual([getCountryFlagUrl(first.id), getCountryFlagUrl(selected.id)])
    expect(mount.textContent).toContain("Didn't know")

    clickButton(mount, 'Retry missed')
    expect(mount.textContent).toContain('Question 1 / 3')
    expect(mount.querySelector('[role="progressbar"][aria-label="Questions answered"]')?.getAttribute('aria-valuenow')).toBe('0')
    expect(questionTarget().id).not.toBe(second.id)
    expect(new Set(choices().map(source))).toEqual(new Set(originalOptions))
  })

  it('plays and retries a Similar Flags question using a lookalike outside the selected geography', () => {
    vi.useFakeTimers()
    const active = ['IE', 'CI', 'JP'].map(id => countries.find(country => country.id === id)!)
    const mount = renderQuiz(active, { kind: 'continent', continent: 'Europe' })
    const flagButtons = () => [...mount.querySelectorAll<HTMLButtonElement>('button[aria-label^="Flag option"]')]
    const flagSource = (button: HTMLButtonElement) => button.querySelector('img')?.getAttribute('src')
    const expectedFlags = new Set([getCountryFlagUrl('IE'), getCountryFlagUrl('CI')])

    selectQuizType(mount, 'similar-flags')
    expect(mount.querySelector<HTMLButtonElement>('button[data-primary-action]')?.disabled).toBe(false)
    startQuiz(mount)

    expect(mount.textContent).toContain('Select the flag of Ireland.')
    expect(new Set(flagButtons().map(flagSource))).toEqual(expectedFlags)
    expect(flagButtons().map(button => button.getAttribute('aria-label'))).toEqual(['Flag option 1', 'Flag option 2'])
    act(() => flagButtons().find(button => flagSource(button) === getCountryFlagUrl('CI'))!.click())
    continueQuiz(mount)
    expect(mount.textContent).toContain('Quiz complete')
    expect(mount.textContent).toContain('0 / 1')
    expect(new Set([...mount.querySelectorAll('ol img')].map(img => img.getAttribute('src')))).toEqual(expectedFlags)

    clickButton(mount, 'Retry missed')
    expect(mount.textContent).toContain('Select the flag of Ireland.')
    expect(new Set(flagButtons().map(flagSource))).toEqual(expectedFlags)
    act(() => flagButtons().find(button => flagSource(button) === getCountryFlagUrl('IE'))!.click())
    continueQuiz(mount)
    expect(mount.textContent).toContain('1 / 1')
  })

  it('blocks Similar Flags when a scope has no available lookalike questions', () => {
    const active = ['RO', 'TD', 'US'].map(id => countries.find(country => country.id === id)!)
    const mount = renderQuiz(active, { kind: 'continent', continent: 'Europe' })

    selectQuizType(mount, 'similar-flags')
    expect(mount.querySelector('[role="alert"]')?.textContent).toContain('No similar-flag questions')
    expect(mount.querySelector<HTMLButtonElement>('button[data-primary-action]')?.disabled).toBe(true)

    selectQuizType(mount, 'flags-from-countries')
    expect(mount.querySelector<HTMLButtonElement>('button[data-primary-action]')?.disabled).toBe(false)
  })

  it('keeps ordinary Quiz fuzzy matching at the committed run setting', () => {
    const norway = countries.find(country => country.id === 'NO')!
    const { mount } = renderSettingsRerenderableQuiz([norway])
    selectQuizType(mount, 'countries-from-flags')
    startQuiz(mount)
    clickButton(mount, 'Disable fuzzy matching')
    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Norwya'))
    clickButton(mount, 'Check')

    expect(mount.querySelector('[data-world-answer-outcome="fuzzy"]')).not.toBeNull()
  })

  it('honors the existing fuzzy matching setting for Flag recall', () => {
    const norway = countries.find(country => country.id === 'NO')!
    const { mount } = renderSettingsRerenderableQuiz([norway])
    selectQuizType(mount, 'countries-from-flags')
    clickButton(mount, 'Disable fuzzy matching')
    startQuiz(mount)
    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Norwya'))
    clickButton(mount, 'Check')
    expect(mount.querySelector('[data-world-answer-outcome="incorrect"]')).not.toBeNull()
  })

  it('clears resolved Flag selection and its score when exiting and restarting', () => {
    const mount = renderQuiz()
    selectQuizType(mount, 'flags-from-countries')
    startQuiz(mount)
    clickButton(mount, "Don't know")
    expect(mount.querySelector('[data-world-answer-outcome="revealed"]')).not.toBeNull()

    clickButton(mount, 'Exit Quiz')
    expect(mount.querySelector('[data-world-answer-feedback]')).toBeNull()
    startQuiz(mount)
    expect(mount.textContent).toContain('Question 1 / 2')
    expect(mount.querySelector('[aria-label="Questions answered"]')?.getAttribute('aria-valuenow')).toBe('0')
    expect(mount.querySelector('[data-world-answer-feedback]')).toBeNull()
  })

  it('requires at least two usable flags to launch selection', () => {
    const mount = renderQuiz([countries.find(country => country.id === 'NO')!])
    selectQuizType(mount, 'flags-from-countries')
    const start = [...mount.querySelectorAll('button')].find(button => button.textContent === 'Start Quiz')
    expect(start?.disabled).toBe(true)
  })

  it('starts with all active Countries selected and normalizes the count to All for a small scope', () => {
    const mount = renderQuiz()

    expect(mount.textContent).toContain('1 Continent · 1 Subregion · 2 Countries selected')
    expect((mount.querySelector('input[value="all"]') as HTMLInputElement).checked).toBe(true)
    expect((mount.querySelector('input[value="10"]') as HTMLInputElement).disabled).toBe(true)
    expect((mount.querySelector('input[value="20"]') as HTMLInputElement).disabled).toBe(true)
    clickButton(mount, 'View map and edit geography')
    act(() => mount.querySelector<HTMLButtonElement>('[data-testid="quiz-map-world"]')?.click())
    expect(mount.querySelector('[data-testid="quiz-map-continent"]')).not.toBeNull()
    expect(mount.textContent).toContain('2 active Countries available.')
  })

  it('distinguishes an empty geographic scope from an ineligible challenge', () => {
    const empty = renderQuiz([])
    expect(empty.querySelector('[role="alert"]')?.textContent).toBe('Choose at least one Subregion')
    expect(empty.querySelectorAll('[role="alert"]')).toHaveLength(1)
    expect([...empty.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Start Quiz')?.disabled).toBe(true)

    const isolatedScope = renderQuiz([countries.find(country => country.id === 'US')!])
    selectQuizType(isolatedScope, 'neighbours')
    expect(isolatedScope.querySelector('[role="alert"]')?.textContent).toContain('land-border targets')
    expect(isolatedScope.querySelectorAll('[role="alert"]')).toHaveLength(1)

    const singleCountry = countries.find(country => country.id === 'NO')!
    const ineligible = renderQuiz([singleCountry])
    selectQuizType(ineligible, 'flags-from-countries')
    expect(ineligible.querySelector('[role="alert"]')?.textContent).toContain('distinct flags')
    expect(ineligible.querySelectorAll('[role="alert"]')).toHaveLength(1)
  })

  it('offers Neighbours with eligible-target counts and routes to its multi-answer session', () => {
    vi.useFakeTimers()
    const activeCountries = ['DE', 'PL', 'AT'].map(id => countries.find(country => country.id === id)!)
    const mount = renderQuiz(activeCountries)

    act(() => mount.querySelector<HTMLInputElement>('input[name="world-countries-quiz-type"][value="neighbours"]')?.click())
    expect(mount.textContent).toContain('Neighbours')
    expect(mount.textContent).toContain('3 questions selected from 3 eligible targets.')
    expect((mount.querySelector('input[value="10"]') as HTMLInputElement).disabled).toBe(true)
    expect(mount.querySelector('[aria-labelledby="world-countries-quiz-controls-heading"]')).toBeNull()

    startQuiz(mount)
    expect(mount.querySelector('#world-countries-neighbours-quiz-question')).not.toBeNull()
    expect(mount.textContent).toContain('Show number')
    expect(mount.textContent).toContain('Show map')
    expect(mount.querySelector('[data-neighbours-session-tools]')).not.toBeNull()
    expect(mount.querySelector('[aria-labelledby="world-countries-quiz-controls-heading"]')).toBeNull()
    expect(mount.textContent).not.toContain('What is the capital of')
  })

  it('clears setup rails when Capitals becomes the active phase', () => {
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])

    expect([...mount.querySelectorAll<HTMLButtonElement>('button')].some(button => button.textContent === 'Start Quiz')).toBe(true)
    startQuiz(mount)
    expect([...mount.querySelectorAll<HTMLButtonElement>('button')].some(button => button.textContent === 'Start Quiz')).toBe(false)
  })

  it('exits an active Quiz to its local setup', () => {
    const mount = renderQuiz()
    startQuiz(mount)
    clickButton(mount, 'Exit Quiz')
    expect(mount.textContent).toContain('Choose a focused geography challenge.')
    expect(mount.querySelector('#world-countries-recall-quiz-question')).toBeNull()
  })

  it('keeps an active Neighbours run snapshot when live geography changes', () => {
    vi.useFakeTimers()
    const activeCountries = ['DE', 'PL', 'AT'].map(id => countries.find(country => country.id === id)!)
    const rendered = renderRerenderableQuiz(activeCountries)
    act(() => rendered.mount.querySelector<HTMLInputElement>('input[name="world-countries-quiz-type"][value="neighbours"]')?.click())
    startQuiz(rendered.mount)
    const question = rendered.mount.querySelector('#world-countries-neighbours-quiz-question')?.textContent
    expect(question).toBeTruthy()

    rendered.rerender([activeCountries[0]!])

    expect(rendered.mount.querySelector('#world-countries-neighbours-quiz-question')?.textContent).toBe(question)
    expect(rendered.mount.textContent).toContain('Show map')
  })

  it('keeps Neighbours fuzzy matching from the run snapshot after Settings changes', () => {
    vi.useFakeTimers()
    const activeCountries = ['NO', 'SE'].map(id => countries.find(country => country.id === id)!)
    const rendered = renderSettingsRerenderableQuiz(activeCountries)
    act(() => rendered.mount.querySelector<HTMLInputElement>('input[name="world-countries-quiz-type"][value="neighbours"]')?.click())
    startQuiz(rendered.mount)

    const target = currentNeighboursTarget(rendered.mount, activeCountries)
    const neighbour = activeCountries.find(country => country.id !== target.id)!
    clickButton(rendered.mount, 'Disable fuzzy matching')
    answerNeighboursQuestion(rendered.mount, neighbour.country.slice(0, -1))

    expect(rendered.mount.querySelector('[data-world-answer-outcome="exact"]')).not.toBeNull()
    expect(rendered.mount.textContent).toContain('Spelling:')
    expect(rendered.mount.textContent).toContain('Next question')
    clickButton(rendered.mount, 'Next question')
    expect(rendered.mount.textContent).toContain('Question 2 / 2')
  })

  it('drives Neighbours completion, Retry missed, and New quiz through the coordinator', () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    mockedWorldMapState = 'error'
    const activeCountries = ['NO', 'SE'].map(id => countries.find(country => country.id === id)!)
    const rendered = renderRerenderableQuiz(activeCountries)
    const mount = rendered.mount

    act(() => mount.querySelector<HTMLInputElement>('input[name="world-countries-quiz-type"][value="neighbours"]')?.click())
    startQuiz(mount)
    expect(mount.textContent).toContain('The map is unavailable')

    const firstTarget = currentNeighboursTarget(mount, activeCountries)
    const firstNeighbour = activeCountries.find(country => country.id !== firstTarget.id)!
    answerNeighboursQuestion(mount, 'Japan')
    expect(mount.textContent).toContain('Country not recognized')
    answerNeighboursQuestion(mount, firstNeighbour.country)
    expect(mount.textContent).toContain('Next question')
    clickButton(mount, 'Next question')

    const secondTarget = currentNeighboursTarget(mount, activeCountries)
    const secondNeighbour = activeCountries.find(country => country.id !== secondTarget.id)!
    answerNeighboursQuestion(mount, secondNeighbour.country)
    expect(mount.textContent).toContain('See results')
    clickButton(mount, 'See results')

    expect(mount.querySelector('#quiz-results-heading')).not.toBeNull()
    expect(mount.textContent).toContain('2 / 2')
    expect(mount.textContent).toContain('1 / 2 correct')
    expect(mount.textContent).toContain('Wrong guesses')
    const retryButton = [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Retry missed'))
    expect(retryButton?.hidden).toBe(false)

    rendered.rerender([firstTarget])
    clickButton(mount, 'Retry missed')
    expect(mount.textContent).toContain('Question 1 / 1')
    expect(currentNeighboursTarget(mount, activeCountries).id).toBe(firstTarget.id)
    answerNeighboursQuestion(mount, firstNeighbour.country)
    expect(mount.textContent).toContain('See results')
    clickButton(mount, 'See results')

    expect(mount.textContent).toContain('1 / 1')
    expect([...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Retry missed'))).toBeUndefined()

    rendered.rerender(activeCountries)
    clickButton(mount, 'New quiz')
    expect(mount.textContent).toContain('Question 1 / 2')
  })

  it('keeps a combined Subregion selection across Continent navigation and starts that scope', () => {
    vi.useFakeTimers()
    const activeCountries = [countries.find(country => country.id === 'NO')!, countries.find(country => country.id === 'JP')!]
    const mount = renderQuiz(activeCountries)

    expect(mount.querySelector('[aria-label="World selection summary"]')?.textContent).toContain('2 Continents')
    expect(mount.querySelector('[aria-label="World selection summary"]')?.textContent).toContain('2 Countries selected')

    clickButton(mount, 'Clear world')
    expect(mount.querySelector('[aria-label="World selection summary"]')?.textContent).toContain('0 Continents')
    expect((mount.querySelector('input[value="10"]') as HTMLInputElement).disabled).toBe(true)

    clickAriaButton(mount, 'Select Europe')
    expect(mount.textContent).toContain('1 active Country available.')
    expect(mount.querySelector<HTMLButtonElement>('[aria-label="Select world"]')).not.toBeNull()
    clickButton(mount, 'Select world')
    expect(mount.querySelector('[aria-label="World selection summary"]')?.textContent).toContain('2 Continents')
    expect(mount.querySelector('[aria-label="World selection summary"]')?.textContent).toContain('2 Subregions')

    clickAriaButton(mount, 'Open Asia setup')
    expect(mount.querySelector('[aria-current="page"]')?.textContent).toBe('Asia')
    clickButton(mount, 'World')
    expect(mount.querySelector('[aria-label="World selection summary"]')?.textContent).toContain('2 Countries selected')

    clickButton(mount, 'Start Quiz')
    expect(mount.textContent).toContain('Question 1 / 2')
  })

  it.each([
    { countryCount: 9, defaultCount: 'all' as const, fiftyDisabled: true },
    { countryCount: 10, defaultCount: 10 as const, fiftyDisabled: true },
    { countryCount: 19, defaultCount: 10 as const, fiftyDisabled: true },
    { countryCount: 20, defaultCount: 20 as const, fiftyDisabled: true },
    { countryCount: 49, defaultCount: 20 as const, fiftyDisabled: true },
    { countryCount: 50, defaultCount: 20 as const, fiftyDisabled: false },
  ])('wires question-count defaults and availability for $countryCount active Countries', ({ countryCount, defaultCount, fiftyDisabled }) => {
    const mount = renderQuiz(countries.slice(0, countryCount))

    expect((mount.querySelector(`input[value="${defaultCount}"]`) as HTMLInputElement).checked).toBe(true)
    expect((mount.querySelector('input[value="all"]') as HTMLInputElement).disabled).toBe(false)
    expect((mount.querySelector('input[value="50"]') as HTMLInputElement).disabled).toBe(fiftyDisabled)
  })

  it('normalizes a selected numeric count as the live population shrinks', () => {
    const rendered = renderRerenderableQuiz(countries.slice(0, 20))

    expect((rendered.mount.querySelector('input[value="20"]') as HTMLInputElement).checked).toBe(true)
    rendered.rerender(countries.slice(0, 12))
    expect((rendered.mount.querySelector('input[value="10"]') as HTMLInputElement).checked).toBe(true)
    rendered.rerender(countries.slice(0, 7))
    expect((rendered.mount.querySelector('input[value="all"]') as HTMLInputElement).checked).toBe(true)
  })

  it('runs text-only reveal questions and reviews exactly the missed run', () => {
    vi.useFakeTimers()
    const mount = renderQuiz()
    act(() => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Start Quiz')?.click())

    expect(mount.textContent).toContain('What is the capital of')
    expect(mount.querySelector('[data-testid="quiz-map-continent"]')).toBeNull()
    expect(mount.textContent).toContain("Don't know")

    for (let index = 0; index < 2; index += 1) {
      act(() => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === "Don't know")?.click())
      continueQuiz(mount)
    }

    expect(mount.textContent).toContain('0 / 2')
    expect(mount.textContent).toContain('0%')
    expect(mount.textContent).toContain('Missed Capitals')
    expect(mount.querySelector('button')?.textContent).toContain('Retry missed')

    act(() => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Retry missed'))?.click())
    expect(mount.textContent).toContain('Question 1 / 2')
  })

  it('keeps a correct answer visible until the learner continues', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    startQuiz(mount)

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, norway.capital))
    act(() => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Check'))?.click())
    expect(mount.querySelector('[data-world-answer-outcome="exact"]')).not.toBeNull()

    act(() => vi.advanceTimersByTime(5000))
    expect(mount.querySelector('#quiz-results-heading')).toBeNull()
    expect(document.activeElement?.textContent).toBe('See results')
    continueQuiz(mount)
    expect(mount.textContent).toContain('1 / 1')
  })

  it('starts a normal configured run after completing Retry missed', () => {
    vi.useFakeTimers()
    const activeCountries = [countries.find(country => country.id === 'NO')!, countries.find(country => country.id === 'SE')!, countries.find(country => country.id === 'FI')!]
    const mount = renderQuiz(activeCountries)
    startQuiz(mount)

    let missedCountry: Country | undefined
    for (let index = 0; index < activeCountries.length; index += 1) {
      const current = currentQuestionCountry(mount, activeCountries)
      const shouldMiss = missedCountry === undefined
      if (shouldMiss) missedCountry = current
      act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, shouldMiss ? '__wrong__' : current.capital))
      clickButton(mount, 'Check')
      continueQuiz(mount)
    }

    expect(mount.textContent).toContain('2 / 3')
    expect(mount.textContent).toContain('Missed')

    clickButton(mount, 'Retry missed')
    expect(mount.textContent).toContain('Question 1 / 1')
    const retryCountry = currentQuestionCountry(mount, activeCountries)
    expect(retryCountry.id).toBe(missedCountry?.id)

    answerCurrentQuestion(mount, activeCountries, retryCountry.capital)
    expect(mount.textContent).toContain('1 / 1')

    clickButton(mount, 'New quiz')
    expect(mount.textContent).toContain('Question 1 / 3')
  })

  it('returns to setup without run state and retains valid selection after population changes', () => {
    vi.useFakeTimers()
    const activeCountries = [countries.find(country => country.id === 'NO')!, countries.find(country => country.id === 'SE')!]
    const rendered = renderRerenderableQuiz(activeCountries)
    startQuiz(rendered.mount)

    clickButton(rendered.mount, "Don't know")
    continueQuiz(rendered.mount)
    const remainingCountry = currentQuestionCountry(rendered.mount, activeCountries)
    answerCurrentQuestion(rendered.mount, activeCountries, remainingCountry.capital)
    expect(rendered.mount.querySelector('#quiz-results-heading')).not.toBeNull()

    rendered.rerender([activeCountries[0]!])
    clickButton(rendered.mount, 'Change setup')

    expect(rendered.mount.querySelector('#world-countries-recall-quiz-question')).toBeNull()
    expect(rendered.mount.querySelector('#quiz-results-heading')).toBeNull()
    expect(rendered.mount.textContent).not.toContain('Quiz complete')
    expect(rendered.mount.querySelector('[aria-label="World selection summary"]')?.textContent).toContain('1 Country selected')
    expect((rendered.mount.querySelector('input[value="all"]') as HTMLInputElement).checked).toBe(true)

    clickButton(rendered.mount, 'Start Quiz')
    expect(rendered.mount.textContent).toContain('Question 1 / 1')
    expect(currentQuestionCountry(rendered.mount, [activeCountries[0]!]).id).toBe(activeCountries[0]?.id)
  })

  it('returns to setup when New quiz has no remaining eligible targets', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const rendered = renderRerenderableQuiz([norway])
    startQuiz(rendered.mount)
    clickButton(rendered.mount, "Don't know")
    continueQuiz(rendered.mount)
    expect(rendered.mount.textContent).toContain('Quiz complete')

    rendered.rerender([])
    clickButton(rendered.mount, 'New quiz')
    expect(rendered.mount.textContent).toContain('Choose a focused geography challenge.')
    expect(rendered.mount.textContent).not.toContain('Quiz complete')
  })

  it('keeps an active run snapshot when the live population changes', () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const activeCountries = [countries.find(country => country.id === 'NO')!, countries.find(country => country.id === 'SE')!, countries.find(country => country.id === 'FI')!]
    const rendered = renderRerenderableQuiz(activeCountries)
    startQuiz(rendered.mount)

    const firstCountry = currentQuestionCountry(rendered.mount, activeCountries)
    const laterLiveCountry = activeCountries.find(country => country.id !== firstCountry.id)!
    rendered.rerender([laterLiveCountry])
    expect(currentQuestionCountry(rendered.mount, activeCountries).id).toBe(firstCountry.id)

    const observedOrder: string[] = []
    for (let index = 0; index < activeCountries.length; index += 1) {
      const current = currentQuestionCountry(rendered.mount, activeCountries)
      observedOrder.push(current.id)
      answerCurrentQuestion(rendered.mount, activeCountries, current.capital)
    }

    expect(observedOrder).toEqual(['SE', 'FI', 'NO'])
    expect(rendered.mount.textContent).toContain('3 / 3')

    clickButton(rendered.mount, 'New quiz')
    expect(rendered.mount.textContent).toContain('Question 1 / 1')
    expect(currentQuestionCountry(rendered.mount, [laterLiveCountry]).id).toBe(laterLiveCountry.id)
  })

  it('scores a fuzzy answer as correct through the shared spelling lifecycle', () => {
    const sweden = countries.find(country => country.id === 'SE')!
    const mount = renderQuiz([sweden])
    startQuiz(mount)

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'Stockholmm'))
    act(() => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Check'))?.click())
    expect(mount.querySelector('[data-world-answer-outcome="fuzzy"]')).not.toBeNull()
    expect(mount.textContent).toContain('Correct')

    act(() => mount.querySelector<HTMLButtonElement>('[data-fuzzy-spelling-action="continue"]')?.click())
    expect(mount.textContent).toContain('1 / 1')
  })

  it('shows the canonical capital for an incorrect answer before advancing', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    startQuiz(mount)

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'London'))
    act(() => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Check'))?.click())
    expect(mount.querySelector('[data-world-answer-outcome="incorrect"]')).not.toBeNull()
    expect(mount.textContent).toContain(`The correct capital is ${norway.capital}.`)
    act(() => vi.advanceTimersByTime(1799))
    expect(mount.textContent).toContain(`The correct capital is ${norway.capital}.`)
    expect(mount.querySelector('#quiz-results-heading')).toBeNull()
    continueQuiz(mount)
    expect(mount.textContent).toContain('0 / 1 correct')
  })

  it('records the final answer before showing results exactly once', () => {
    vi.useFakeTimers()
    const norway = countries.find(country => country.id === 'NO')!
    const mount = renderQuiz([norway])
    startQuiz(mount)

    act(() => typeInto(mount.querySelector<HTMLInputElement>('input')!, 'London'))
    act(() => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Check'))?.click())
    continueQuiz(mount)

    expect(mount.textContent).toContain('0 / 1')
    expect(mount.querySelectorAll('#quiz-results-heading')).toHaveLength(1)
    expect(mount.textContent).toContain('Your answer: London')
  })
})
