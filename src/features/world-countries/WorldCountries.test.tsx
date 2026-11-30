// @vitest-environment jsdom

import { act, createElement, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PageLayout } from '@/app/layout/PageLayout'
import { PageLayoutProvider } from '@/app/layout/PageLayoutContext'
import { SettingsProvider } from '@/app/settings/SettingsContext'
import { WorldCountries } from './WorldCountries'

vi.mock('./drill/WorldCountriesDrill', () => ({
  WorldCountriesDrill: ({ onExit, initialActivity, initialScope, returnLabel }: { onExit?: () => void; initialActivity?: { kind: string; mode?: string }; initialScope?: { kind: string; subregionId?: string }; returnLabel?: string }) => createElement('div', { 'data-testid': 'drill-workflow' }, createElement('button', { type: 'button', onClick: onExit }, returnLabel ?? 'Exit Drill'), ['Drill workflow', initialActivity?.kind ?? 'drill', initialActivity?.mode, initialScope?.kind, initialScope?.subregionId].filter(Boolean).join(' ')),
}))

vi.mock('./freeRecall/WorldCountriesFreeRecall', () => ({
  WorldCountriesFreeRecall: ({ onExit, returnLabel }: { onExit?: () => void; returnLabel?: string }) => createElement('div', { 'data-testid': 'free-recall-workflow' }, createElement('button', { type: 'button', onClick: onExit }, returnLabel ?? 'Exit Free Recall'), 'Free Recall workflow'),
}))

vi.mock('./today/WorldCountriesToday', () => ({
  WorldCountriesToday: (props: { navigation?: ReactNode; worldJourneyContinent?: 'Europe' | null; onNavigate?: (navigation: { area: 'drill'; scope?: { kind: 'world' } | { kind: 'subregion'; subregionId: 'eastern-europe' } }) => void; onSelectContinent?: (continent: 'Europe', worldJourneyContinent: 'Europe' | null) => void; onWorld?: () => void }) => createElement('div', { 'data-testid': 'today-workflow', 'data-world-journey-continent': props.worldJourneyContinent ?? 'none' },
    props.navigation,
    createElement('button', { type: 'button', onClick: () => props.onSelectContinent?.('Europe', 'Europe') }, 'Open Europe'),
    createElement('button', { type: 'button', onClick: props.onWorld }, 'Back to World'),
    createElement('button', { type: 'button', 'data-testid': 'open-completed-region-drill', onClick: () => props.onNavigate?.({ area: 'drill', scope: { kind: 'subregion', subregionId: 'eastern-europe' } }) }, 'Drill Eastern Europe'),
    createElement('button', { type: 'button', 'data-testid': 'open-completed-world-drill', onClick: () => props.onNavigate?.({ area: 'drill', scope: { kind: 'world' } }) }, 'Drill the world'),
    'Guided home',
  ),
}))

vi.mock('./practice/WorldCountriesQuiz', () => ({
  WorldCountriesQuiz: ({ onExit, initialScope, navigation }: { onExit?: () => void; initialScope?: { kind: string; continent?: string }; navigation?: ReactNode }) => {
    const [label, setLabel] = useState('Quiz initial state')
    return createElement('div', { 'data-testid': 'quiz-workflow' },
      navigation,
      createElement('span', { 'data-testid': 'quiz-local-state' }, label),
      createElement('span', { 'data-testid': 'quiz-initial-scope' }, initialScope?.kind === 'continent' ? initialScope.continent : initialScope?.kind),
      createElement('button', { type: 'button', onClick: () => setLabel('Quiz mutated state') }, 'Mutate Quiz'),
      createElement('button', { type: 'button', onClick: onExit }, 'Exit Quiz'),
    )
  },
}))

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
})

function productButton(mount: HTMLElement, label: string) {
  return [...mount.querySelectorAll<HTMLButtonElement>('nav[aria-label="World Countries product navigation"] button')].find(button => button.textContent === label)
}

async function renderShell() {
  const mount = document.createElement('div')
  document.body.append(mount)

  await act(async () => {
    root = createRoot(mount)
    root.render(createElement(SettingsProvider, null,
      createElement(PageLayoutProvider, null,
        createElement(PageLayout, null,
          createElement(WorldCountries, { answerMode: 'typing' }),
        ),
      ),
    ))
    await Promise.resolve()
  })

  return mount
}

describe('World Countries product navigation', () => {
  it('opens on Home with compact accessible product navigation', async () => {
    const mount = await renderShell()

    expect(mount.querySelector('[data-testid="today-workflow"]')).not.toBeNull()
    expect(mount.querySelector('nav[aria-label="World Countries product navigation"]')).not.toBeNull()
    expect(productButton(mount, 'Home')?.getAttribute('aria-current')).toBe('page')
  })

  it('switches to Playground without exposing recorded Drill or Quiz cards', async () => {
    const mount = await renderShell()
    await act(async () => productButton(mount, 'Playground')?.click())

    expect(mount.querySelector('#world-countries-play-heading')).not.toBeNull()
    expect(mount.querySelector('[data-play-activity="free-recall"]')).not.toBeNull()
    expect(mount.querySelector('[data-play-activity="map-challenge"]')).not.toBeNull()
    expect(mount.querySelector('[data-play-activity="country-shapes"]')).not.toBeNull()
    expect(mount.querySelector('[data-play-activity="quiz"]')).toBeNull()
    expect(productButton(mount, 'Playground')?.getAttribute('aria-current')).toBe('page')
  })

  it('preserves the originating Continent when Playground returns Home', async () => {
    const mount = await renderShell()
    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Open Europe')?.click())
    await act(async () => productButton(mount, 'Playground')?.click())

    expect(mount.querySelector('nav[aria-label="World Countries hierarchy"]')?.textContent).toMatch(/World\s*\/\s*Europe\s*\/\s*Playground/)
    await act(async () => productButton(mount, 'Home')?.click())
    expect(mount.querySelector('[data-testid="today-workflow"]')?.getAttribute('data-world-journey-continent')).toBe('Europe')
  })

  it('opens Quiz directly and seeds its setup from the originating Continent', async () => {
    const mount = await renderShell()
    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Open Europe')?.click())
    await act(async () => productButton(mount, 'Quiz')?.click())

    expect(mount.querySelector('[data-testid="quiz-workflow"]')).not.toBeNull()
    expect(mount.querySelector('[data-testid="quiz-initial-scope"]')?.textContent).toBe('Europe')
    expect(productButton(mount, 'Quiz')?.getAttribute('aria-current')).toBe('page')
    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Exit Quiz')?.click())
    expect(mount.querySelector('[data-testid="today-workflow"]')?.getAttribute('data-world-journey-continent')).toBe('Europe')
  })

  it('does not publish product navigation during active workflows', async () => {
    const mount = await renderShell()
    await act(async () => productButton(mount, 'Playground')?.click())
    await act(async () => mount.querySelector<HTMLButtonElement>('[data-play-activity="free-recall"]')?.click())
    expect(mount.querySelector('nav[aria-label="World Countries product navigation"]')).toBeNull()

    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Back to Playground')?.click())
    await act(async () => productButton(mount, 'Quiz')?.click())
    expect(mount.querySelector('nav[aria-label="World Countries product navigation"]')).not.toBeNull()
    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Mutate Quiz')?.click())
    expect(mount.querySelector('[data-testid="quiz-local-state"]')?.textContent).toBe('Quiz mutated state')
  })

  it('routes Home Drill entries through the recorded Drill owner', async () => {
    const mount = await renderShell()
    await act(async () => mount.querySelector<HTMLButtonElement>('[data-testid="open-completed-region-drill"]')?.click())

    expect(mount.querySelector('[data-testid="drill-workflow"]')?.textContent).toContain('Drill workflow drill subregion eastern-europe')
    expect(mount.querySelector('nav[aria-label="World Countries product navigation"]')).toBeNull()
  })

  it('returns non-recording Practice to Playground with its local context', async () => {
    const mount = await renderShell()
    await act(async () => productButton(mount, 'Playground')?.click())
    await act(async () => mount.querySelector<HTMLButtonElement>('[data-play-activity="map-challenge"]')?.click())
    expect(mount.querySelector('[data-testid="drill-workflow"]')?.textContent).toContain('Back to Playground')
    await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Back to Playground')?.click())
    expect(mount.querySelector('#world-countries-play-heading')).not.toBeNull()
  })

  it('keeps the existing Playground Practice cards routed to their workflow owner', async () => {
    const mount = await renderShell()
    await act(async () => productButton(mount, 'Playground')?.click())
    await act(async () => mount.querySelector<HTMLButtonElement>('[data-play-activity="map-challenge"]')?.click())

    expect(mount.querySelector('[data-testid="drill-workflow"]')?.textContent).toContain('practice locate-countries')
  })
})