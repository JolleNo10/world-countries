// @vitest-environment jsdom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import type { AnswerMode } from '@/core/types'
import App from './App'
import { PageLayoutProvider } from './layout/PageLayoutContext'
import { SettingsProvider } from './settings/SettingsContext'

vi.mock('./settings/usePwaUpdate', () => ({
  usePwaUpdate: () => ({
    buildTime: '2026-08-16T00:00:00.000Z',
    buildCommit: 'test',
    version: 'test',
    status: 'not-checked',
    restartRequired: false,
    busy: false,
    lastChecked: null,
    updateError: null,
    checkForUpdate: vi.fn(),
    tryBeginRestore: vi.fn(() => true),
    endRestore: vi.fn(),
  }),
}))

vi.mock('@/features/world-countries/today/WorldCountriesToday', () => ({
  WorldCountriesToday: ({ answerMode, continent, onSelectContinent }: {
    answerMode: AnswerMode
    continent?: string
    onSelectContinent: (continent: 'Europe') => void
  }) => (
    <section aria-label={continent ?? 'World Countries Home'}>
      <output aria-label="Active answer mode">{answerMode}</output>
      <button onClick={() => onSelectContinent('Europe')}>Open Europe</button>
    </section>
  ),
}))

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
  localStorage.clear()
})

it('opens on World Countries Home and passes answer mode changes to the feature', () => {
  const mount = renderApp()
  const home = mount.querySelector('main [aria-label="World Countries Home"]')

  expect(home).not.toBeNull()
  expect(mount.querySelector('header')?.textContent).toContain('World Countries')
  expect(mount.textContent).not.toMatch(/\b(?:Systems|Applications|Major System|Pi|Deck of Cards)\b/)
  expect(mount.querySelector('[aria-label="Back"], [aria-label="Stats"], [aria-label="Reference"]')).toBeNull()
  expect(mount.querySelector('[role="dialog"]')).toBeNull()
  expect(home?.querySelector('output')?.textContent).toBe('multiple-choice')

  clickButton(mount, 'button[title="Switch to typing"]')

  expect(home?.querySelector('output')?.textContent).toBe('typing')
})

it('opens and closes Settings while keeping the active Continent mounted', () => {
  const mount = renderApp()
  clickButton(mount, '[aria-label="World Countries Home"] button')
  const continent = mount.querySelector('main [aria-label="Europe"]')
  expect(continent).not.toBeNull()

  clickButton(mount, 'button[aria-label="Settings"]')

  const settings = mount.querySelector<HTMLElement>('[role="dialog"][aria-label="Settings"]')
  expect(settings).not.toBeNull()
  expect(settings?.textContent).toContain('Export complete data')
  expect(settings?.textContent).toContain('Offline mode')
  const groups = [...(settings?.querySelectorAll('h2') ?? [])].map(heading => heading.textContent)
  expect(groups).toEqual(expect.arrayContaining(['World Countries', 'App']))
  expect(groups).not.toContain('Major System')
  expect(groups).not.toContain('Pi')
  expect(mount.querySelector('main [aria-label="Europe"]')).toBe(continent)

  clickButton(mount, '[role="dialog"] button[aria-label="Close"]')

  expect(mount.querySelector('[role="dialog"]')).toBeNull()
  expect(mount.querySelector('main [aria-label="Europe"]')).toBe(continent)
})

function renderApp() {
  const mount = document.createElement('div')
  document.body.append(mount)
  act(() => {
    root = createRoot(mount)
    root.render(
      <SettingsProvider>
        <PageLayoutProvider>
          <App />
        </PageLayoutProvider>
      </SettingsProvider>,
    )
  })
  return mount
}

function clickButton(mount: HTMLElement, selector: string) {
  const button = mount.querySelector<HTMLButtonElement>(selector)
  if (!button) throw new Error(`Missing button: ${selector}`)
  act(() => button.click())
}
