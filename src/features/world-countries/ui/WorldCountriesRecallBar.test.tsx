// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { WorldCountriesRecallBar } from './WorldCountriesRecallBar'

let root: Root | null = null

afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.replaceChildren()
})

function renderBar(withFlags = false) {
  const mount = document.createElement('div')
  document.body.append(mount)
  root = createRoot(mount)
  act(() => root?.render(createElement(WorldCountriesRecallBar, {
    totalCountries: 4,
    countryCounts: { NOT_LEARNED: 0, learned: 0, weak: 1, developing: 0, strong: 1, mastered: 2 },
    capitalCounts: { NOT_LEARNED: 0, learned: 1, weak: 0, developing: 1, strong: 0, mastered: 2 },
    flagCounts: withFlags ? { NOT_LEARNED: 3, learned: 0, weak: 0, developing: 0, strong: 0, mastered: 1 } : undefined,
  })))
  return mount
}

describe('WorldCountriesRecallBar', () => {
  it('renders Country above Capital with proportional status segments', () => {
    const mount = renderBar()
    const tracks = [...mount.querySelectorAll<HTMLElement>('[data-recall-track]')]
    expect(tracks.map(track => track.dataset.recallTrack)).toEqual(['country', 'capital'])
    expect(tracks[0]?.querySelectorAll('[data-progress-state]')).toHaveLength(3)
    expect(tracks[1]?.querySelectorAll('[data-progress-state]')).toHaveLength(3)
    expect(tracks[0]?.querySelector('[data-progress-state="mastered"]')?.getAttribute('style')).toContain('width: 50%')
    expect(tracks[0]?.querySelector('[data-progress-state="strong"]')?.getAttribute('style')).toContain('width: 25%')
    expect(tracks[1]?.querySelector('[data-progress-state="learned"]')?.getAttribute('style')).toContain('width: 25%')
  })

  it('provides one accessible summary for both dimensions without visible track percentages', () => {
    const mount = renderBar()
    expect(mount.textContent).toContain('Country recall:')
    expect(mount.textContent).toContain('Capital recall:')
    expect(mount.querySelectorAll('[data-recall-track]')).toHaveLength(2)
    expect(mount.querySelectorAll('[data-track-label]')).toHaveLength(0)
    expect(mount.textContent).not.toMatch(/Country\s+\d+%|Capital\s+\d+%/)
  })

  it('includes the independent Flag distribution and summary when supplied', () => {
    const mount = renderBar(true)
    const tracks = [...mount.querySelectorAll<HTMLElement>('[data-recall-track]')]
    expect(tracks.map(track => track.dataset.recallTrack)).toEqual(['country', 'capital', 'flag'])
    expect(tracks[2]?.querySelector('[data-progress-state="mastered"]')?.getAttribute('style')).toContain('width: 25%')
    expect(mount.textContent).toContain('Flag recall:')
  })

  it('omits zero-count segments', () => {
    const mount = renderBar()
    expect(mount.querySelector('[data-recall-track="country"] [data-progress-state="learned"]')).toBeNull()
    expect(mount.querySelector('[data-recall-track="capital"] [data-progress-state="weak"]')).toBeNull()
  })
})
