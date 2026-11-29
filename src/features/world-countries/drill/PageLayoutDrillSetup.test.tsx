// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PageLayout } from '@/app/layout/PageLayout'
import { PageLayoutProvider } from '@/app/layout/PageLayoutContext'
import { SettingsProvider } from '@/app/settings/SettingsContext'
import { WorldCountries } from '../WorldCountries'

const loadRecallProgressMock = vi.hoisted(() => vi.fn(async () => new Map()))
vi.mock('@/features/world-countries/learning/recallProgress', async importOriginal => ({ ...await importOriginal<typeof import('@/features/world-countries/learning/recallProgress')>(), loadRecallProgress: loadRecallProgressMock }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | null = null
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); localStorage.clear(); vi.unstubAllGlobals() })

function productButton(mount: HTMLElement, label: string) {
  return [...mount.querySelectorAll<HTMLButtonElement>('nav[aria-label="World Countries product navigation"] button')].find(button => button.textContent === label)
}
async function renderShell() {
  const mount = document.createElement('div'); document.body.append(mount)
  await act(async () => {
    root = createRoot(mount)
    root.render(createElement(
      SettingsProvider,
      null,
      createElement(
        PageLayoutProvider,
        null,
        createElement(PageLayout, null, createElement(WorldCountries, { answerMode: 'typing' })),
      ),
    ))
    await Promise.resolve()
    await Promise.resolve()
  })
  return mount
}

describe('World Countries activity boundary', () => {
  it('defaults to Home and publishes the product navigation', async () => {
    const mount = await renderShell()
    expect(mount.querySelector('[role="tablist"]')).toBeNull()
    expect(mount.textContent).toContain('Your world')
    expect(mount.textContent).not.toContain('Due reviews')
    expect(mount.querySelector('nav[aria-label="World Countries product navigation"]')).not.toBeNull()
  })

  it('opens each Playground Practice card in a fixed setup', async () => {
    localStorage.setItem('world-countries-drill-preferences', JSON.stringify({ subregionIds: ['northern-europe'], mode: 'countries', order: 'ordered' }))
    const mount = await renderShell()
    await act(async () => productButton(mount, 'Playground')?.click())
    for (const [activity, label] of [
      ['locate-countries', 'Locate Countries'],
      ['countries-from-capitals', 'Countries from Capitals'],
      ['capitals', 'Capital Practice'],
      ['country-from-shape', 'Country from Shape'],
    ] as const) {
      await act(async () => mount.querySelector<HTMLButtonElement>(`[data-play-activity="${activity}"]`)?.click())
      expect(mount.textContent).toContain(label)
      expect(mount.textContent).toContain(`Start ${label}`)
      expect(mount.textContent).not.toContain('Purpose')
      expect(mount.textContent).not.toContain('Learn & Practise')
      expect(mount.textContent).not.toContain('Drill mode')
      await act(async () => [...mount.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Back to World')?.click())
      await act(async () => productButton(mount, 'Playground')?.click())
    }
  })
})