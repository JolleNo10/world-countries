// @vitest-environment jsdom

import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { countries } from '@/features/world-countries/data/countries'
import { CountryLearningMap } from '@/features/world-countries/learning/CountryLearningMap'
import europeSvg from '@/features/world-countries/maps/assets/MapChart_Map_Europe.svg?raw'
import oceaniaSvg from '@/features/world-countries/maps/assets/MapChart_Map_Oceania.svg?raw'
import { GeographyOverviewMap } from './GeographyOverviewMap'
import { SvgMapController } from './SvgMapController'
import { getSubregionLearningFrame } from './subregionLearningFrames'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | null = null
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('GeographyOverviewMap', () => {
  it('uses the shared quiet base map treatment for Countries and labels', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect id="svg-background" width="100" height="100" fill="#252525"/><g><path id="Norway"/><text id="Norway_label"><tspan>Norway</tspan></text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', ariaLabel: 'World map' })); await Promise.resolve(); await Promise.resolve() })

    const norway = mount.querySelector('path#Norway') as SVGPathElement
    expect(norway.style.fill).toBe('#5A5E66')
    expect(norway.style.stroke).toBe('#2A2D33')
    expect(norway.style.strokeWidth).toBe('1.05px')
    expect((mount.querySelector('#svg-background') as SVGElement).style.fill).toBe('#202326')
    expect((mount.querySelector('svg') as SVGElement).style.backgroundColor).toBe('rgb(32, 35, 38)')
    expect(mount.querySelector('.world-map-svg')?.getAttribute('style')).toContain('background-color: rgb(32, 35, 38)')
    expect((mount.querySelector('#Norway_label') as SVGElement).style.fill).toBe('#DDE0E5')
    expect((mount.querySelector('#Norway_label') as SVGElement).style.opacity).toBe('0.8')
    expect((mount.querySelector('#Norway_label tspan') as SVGElement).style.fill).toBe('#DDE0E5')
    expect((mount.querySelector('#Norway_label tspan') as SVGElement).style.opacity).toBe('')
  })

  it('keeps real tiny Countries at source size without task semantics', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => europeSvg })))
    const andorra = countries.find(country => country.id === 'AD')
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'continent',
        continent: 'Europe',
        countryPopulation: andorra ? [andorra] : [],
        onCountryClick: vi.fn(),
        ariaLabel: 'Europe geography map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    expect(mount.querySelector('[data-svg-map-task-target]')).toBeNull()
    expect(mount.querySelector('[data-svg-map-tiny-marker]')).toBeNull()
  })

  it('resolves a shared authored learning frame and island task target separately', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => oceaniaSvg })))
    const palau = countries.find(country => country.id === 'PW')!
    const micronesia = countries.filter(country => country.continent === 'Oceania' && country.subregionId === palau.subregionId)
    const svgElementPrototype = SVGElement.prototype as typeof SVGElement.prototype & { getBBox?: () => { x: number; y: number; width: number; height: number } }
    const previousGetBBox = svgElementPrototype.getBBox
    const boxes: Record<string, { x: number; y: number; width: number; height: number }> = {
      Palau: { x: 780, y: 266, width: 6, height: 6 },
      Micronesia: { x: 790, y: 260, width: 70, height: 20 },
      Nauru: { x: 860, y: 288, width: 6, height: 6 },
      Marshall_Islands: { x: 870, y: 266, width: 6, height: 6 },
      Kiribati: { x: 876, y: 283, width: 80, height: 18 },
    }
    Object.defineProperty(svgElementPrototype, 'getBBox', {
      configurable: true,
      value(this: SVGElement) {
        return boxes[this.id] ?? { x: 0, y: 0, width: 1, height: 1 }
      },
    })
    const mount = document.createElement('div'); document.body.append(mount)
    const authoredFrame = getSubregionLearningFrame('micronesia')!
    const authoredCamera = vi.spyOn(SvgMapController.prototype, 'setViewBoxRect')
    const taskAssistance = vi.spyOn(SvgMapController.prototype, 'setTaskAssistance')

    try {
      await act(async () => {
        root = createRoot(mount)
        root.render(createElement(GeographyOverviewMap, {
          level: 'continent',
          continent: 'Oceania',
          countryPopulation: micronesia,
          highlightedCountryIds: [palau.id],
          highlightFill: '#0891b2',
          cameraIntent: { kind: 'subregion-learning', subregionId: 'micronesia' },
          taskTargetCountryId: palau.id,
          interactive: false,
          ariaLabel: 'Random geography map',
        }))
        await Promise.resolve(); await Promise.resolve()
      })

      expect(mount.querySelector('[data-svg-map-task-representative-target="Palau"]')).not.toBeNull()
      expect((mount.querySelector('text#Palau_label') as SVGTextElement | null)?.style.display).toBe('none')
      const viewBox = mount.querySelector('svg')?.getAttribute('viewBox') ?? ''
      expect(viewBox).not.toBe('0 0 1100 720')
      expect(Number(viewBox.split(' ')[2])).toBeGreaterThanOrEqual(authoredFrame.bounds.width)
      expect(authoredCamera).toHaveBeenCalledWith(authoredFrame.bounds)
      expect(taskAssistance).toHaveBeenCalledWith(expect.objectContaining({ taskTargetId: 'Palau' }))
    } finally {
      Object.defineProperty(svgElementPrototype, 'getBBox', { configurable: true, value: previousGetBBox })
    }
  })

  it('reports grouped map hover and Country clicks through workflow-neutral callbacks', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const onHoverGroup = vi.fn(); const onCountryClick = vi.fn(); const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', onHoverGroup, onCountryClick, ariaLabel: 'World map' })); await Promise.resolve(); await Promise.resolve() })
    const path = mount.querySelector('path#Norway')
    await act(async () => { path?.dispatchEvent(new Event('pointerenter', { bubbles: true })); path?.dispatchEvent(new Event('click', { bubbles: true })) })
    expect(onHoverGroup).toHaveBeenLastCalledWith('continent-europe')
    expect(onCountryClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'NO', continent: 'Europe' }))
  })

  it('shows only a retained World Continent boundary without restyling Countries or persistent presentation', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway" d="M 10 10 h 20 v 20 h -20 z"/><text id="Norway_label">Norway</text></g><g><path id="Sweden" d="M 30 10 h 20 v 20 h -20 z"/><text id="Sweden_label">Sweden</text></g></svg>',
    })))
    const norway = countries.find(country => country.id === 'NO')!
    const sweden = countries.find(country => country.id === 'SE')!
    const onHoverGroup = vi.fn()
    const mount = document.createElement('div')
    document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'world',
        countryPopulation: [norway, sweden],
        selectedSubregionIds: ['northern-europe'],
        selectionPresentation: 'outline-only',
        countryColorsById: new Map([['NO', '#B5A678']]),
        countryInnerGlowsById: new Map([['NO', {
          color: '#769A70',
          edgeIntensity: 111,
          fadeLength: 10,
          fadeBody: 31,
          edgeConcentration: 79,
        }]]),
        countryEdgeTreatmentsById: new Map([
          ['NO', 'outline' as const],
          ['SE', 'halo' as const],
        ]),
        onHoverGroup,
        ariaLabel: 'World map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    const boundary = mount.querySelector('[data-svg-map-group-outline="continent-europe"]')
    const innerGlow = mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    const countryOutline = mount.querySelector('[data-svg-map-group-outline="country-edge-outline"]')
    const countryHalo = mount.querySelector('[data-svg-map-group-outline="country-edge-halo"]')
    const selectedSubregion = mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')
    const glowingNorway = mount.querySelector('path#Norway') as SVGPathElement
    expect(boundary).not.toBeNull()
    expect(boundary?.getAttribute('data-svg-map-group-outline-effect')).toBe('outer-boundary')
    expect(boundary?.getAttribute('visibility')).toBe('hidden')
    expect(boundary?.hasAttribute('filter')).toBe(false)
    expect(innerGlow).not.toBeNull()
    expect(countryOutline).not.toBeNull()
    expect(countryHalo).not.toBeNull()
    expect(selectedSubregion).not.toBeNull()
    expect(glowingNorway.style.filter).toBe('url(#' + innerGlow?.getAttribute('id') + ')')
    expect(glowingNorway.style.fill).toBe('#B5A678')

    const originalCountryStyles = ['Norway', 'Sweden'].map(id => {
      const countryPath = mount.querySelector('path#' + id) as SVGPathElement
      return {
        fill: countryPath.style.fill,
        stroke: countryPath.style.stroke,
        strokeWidth: countryPath.style.strokeWidth,
      }
    })

    await act(async () => {
      mount.querySelector('path#Norway')?.dispatchEvent(new Event('pointerenter', { bubbles: true }))
    })

    expect(onHoverGroup).toHaveBeenLastCalledWith('continent-europe')
    expect(boundary?.getAttribute('visibility')).toBe('visible')
    expect(boundary?.getAttribute('opacity')).toBe('1')
    expect((mount.querySelector('[data-svg-map-group-outline="continent-europe"]') as Element | null)).toBe(boundary)
    expect(mount.querySelector('[data-svg-map-country-inner-glow-filter]')).toBe(innerGlow)
    expect(mount.querySelector('[data-svg-map-group-outline="country-edge-outline"]')).toBe(countryOutline)
    expect(mount.querySelector('[data-svg-map-group-outline="country-edge-halo"]')).toBe(countryHalo)
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')).toBe(selectedSubregion)
    expect(glowingNorway.style.filter).toBe('url(#' + innerGlow?.getAttribute('id') + ')')
    expect(glowingNorway.style.fill).toBe('#B5A678')
    expect(['Norway', 'Sweden'].map(id => {
      const countryPath = mount.querySelector('path#' + id) as SVGPathElement
      return {
        fill: countryPath.style.fill,
        stroke: countryPath.style.stroke,
        strokeWidth: countryPath.style.strokeWidth,
      }
    })).toEqual(originalCountryStyles)

    await act(async () => {
      mount.querySelector('path#Norway')?.dispatchEvent(new Event('pointerleave', { bubbles: true }))
    })

    expect(onHoverGroup).toHaveBeenLastCalledWith(null)
    expect(boundary?.getAttribute('visibility')).toBe('hidden')
    expect(boundary?.getAttribute('opacity')).toBe('0')
    expect(['Norway', 'Sweden'].map(id => {
      const countryPath = mount.querySelector('path#' + id) as SVGPathElement
      return {
        fill: countryPath.style.fill,
        stroke: countryPath.style.stroke,
        strokeWidth: countryPath.style.strokeWidth,
      }
    })).toEqual(originalCountryStyles)
  })

  it('hides the embedded map credit without adding visible attribution', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><text id="credit-text-svg">Created with mapchart.net</text></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', ariaLabel: 'World map' })); await Promise.resolve(); await Promise.resolve() })

    expect((mount.querySelector('#credit-text-svg') as SVGTextElement | null)?.style.display).toBe('none')
    expect(mount.querySelector('a[href="https://www.mapchart.net/"]')).toBeNull()
  })

  it('keeps unselected Subregions clickable while showing the current selection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const onHoverGroup = vi.fn(); const onCountryClick = vi.fn(); const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'continent',
        continent: 'Europe',
        selectedSubregionIds: ['northern-europe'],
        onHoverGroup,
        onCountryClick,
        ariaLabel: 'Europe map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    await act(async () => { mount.querySelector('path#France')?.dispatchEvent(new Event('pointerenter', { bubbles: true })) })
    expect(onHoverGroup).toHaveBeenLastCalledWith('subregion-western-europe')
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-western-europe"]')).not.toBeNull()
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-western-europe"]')?.getAttribute('data-svg-map-group-outline-effect')).toBe('outline')
    await act(async () => { mount.querySelector('path#France')?.dispatchEvent(new Event('pointerleave', { bubbles: true })) })
    expect(onHoverGroup).toHaveBeenLastCalledWith(null)

    await act(async () => { mount.querySelector('path#France')?.dispatchEvent(new Event('click', { bubbles: true })) })
    expect(onCountryClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'FR', subregionId: 'western-europe' }))
  })

  it('keeps a selected Subregion outline after hover ends', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'continent',
        continent: 'Europe',
        selectedSubregionIds: ['northern-europe'],
        ariaLabel: 'Europe map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    const selectedOutline = () => mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')
    expect(selectedOutline()).not.toBeNull()
    expect(mount.querySelector('feFlood')?.getAttribute('flood-color')).toBe('#73CDD4')

    const norway = mount.querySelector('path#Norway')
    await act(async () => { norway?.dispatchEvent(new Event('pointerenter', { bubbles: true })) })
    expect(selectedOutline()).not.toBeNull()
    await act(async () => { norway?.dispatchEvent(new Event('pointerleave', { bubbles: true })) })
    expect(selectedOutline()).not.toBeNull()
  })

  it('renders Country Learning edge states without replacing recall fills', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="Sweden"/><text id="Sweden_label">Sweden</text></g></svg>' })))
    const norway = countries.find(country => country.id === 'NO')!
    const sweden = countries.find(country => country.id === 'SE')!
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'world',
        countryPopulation: [norway, sweden],
        countryColorsById: new Map([['NO', '#16834f'], ['SE', '#45a66b']]),
        countryEdgeTreatmentsById: new Map([
          ['NO', 'outline' as const],
          ['SE', 'halo' as const],
        ]),
        ariaLabel: 'World progress map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#16834f')
    expect((mount.querySelector('path#Sweden') as SVGPathElement | null)?.style.fill).toBe('#45a66b')
    expect(mount.querySelector('[data-svg-map-group-outline="country-edge-outline"] [data-svg-map-group-outline-source="Norway"]')).not.toBeNull()
    expect(mount.querySelector('[data-svg-map-group-outline="country-edge-halo"] [data-svg-map-group-outline-source="Sweden"]')).not.toBeNull()
    expect(mount.querySelector('[data-svg-map-group-outline="country-edge-halo"]')?.getAttribute('data-svg-map-group-outline-effect')).toBe('halo')
  })

  it('transitions from a Learning pattern to solid Recall health without a Learning edge', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const norway = countries.find(country => country.id === 'NO')!
    const mount = document.createElement('div'); document.body.append(mount)
    const diagonal = { kind: 'diagonal' as const, baseColor: '#52525b', lineColor: '#918779', lineWidth: 2, pitch: 16 }

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'world', countryPopulation: [norway], countryPatternsById: new Map([['NO', diagonal]]), ariaLabel: 'World progress map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toMatch(/^url\(#svg-map-country-pattern-/)
    expect(mount.querySelector('[data-svg-map-group-outline^="country-edge-"]')).toBeNull()

    await act(async () => {
      root?.render(createElement(GeographyOverviewMap, {
        level: 'world', countryPopulation: [norway], countryColorsById: new Map([['NO', '#16834f']]), ariaLabel: 'World progress map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#16834f')
    expect(mount.querySelector('defs[data-svg-map-country-pattern-defs]')).toBeNull()
  })

  it('uses the selected outline without persistently revealing member Country names', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="Sweden"/><text id="Sweden_label">Sweden</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe'], ariaLabel: 'Europe map' })); await Promise.resolve(); await Promise.resolve() })

    expect(mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')).not.toBeNull()
    expect((mount.querySelector('text#Norway_label') as SVGTextElement | null)?.style.display).toBe('none')
    expect((mount.querySelector('text#Sweden_label') as SVGTextElement | null)?.style.display).toBe('none')
    expect((mount.querySelector('text#France_label') as SVGTextElement | null)?.style.display).toBe('none')
  })

  it('keeps Country label semantics independent of selection count', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: [], ariaLabel: 'Europe map' })); await Promise.resolve(); await Promise.resolve() })

    const norway = mount.querySelector('text#Norway_label') as SVGTextElement | null
    const france = mount.querySelector('text#France_label') as SVGTextElement | null
    expect(norway?.style.display).toBe('none')
    expect(france?.style.display).toBe('none')

    await act(async () => { root?.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe', 'western-europe'], ariaLabel: 'Europe map' })) })
    expect(norway?.style.display).toBe('none')
    expect(france?.style.display).toBe('none')
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')).not.toBeNull()
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-western-europe"]')).not.toBeNull()
  })

  it('preserves explicit Country names independently of geographic selection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe'], namedCountryIds: ['FR'], ariaLabel: 'Europe map' })); await Promise.resolve(); await Promise.resolve() })

    const norway = mount.querySelector('text#Norway_label') as SVGTextElement | null
    const france = mount.querySelector('text#France_label') as SVGTextElement | null
    expect(norway?.style.display).toBe('none')
    expect(france?.style.display).toBe('inline')

    await act(async () => { root?.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe', 'western-europe'], namedCountryIds: ['FR'], ariaLabel: 'Europe map' })) })
    expect(norway?.style.display).toBe('none')
    expect(france?.style.display).toBe('inline')

    await act(async () => { root?.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: [], namedCountryIds: ['FR'], ariaLabel: 'Europe map' })) })
    expect(norway?.style.display).toBe('none')
    expect(france?.style.display).toBe('inline')
  })

  it('reveals a hovered Subregion temporarily and hides its names after pointer leave', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="Sweden"/><text id="Sweden_label">Sweden</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe'], ariaLabel: 'Europe map' })); await Promise.resolve(); await Promise.resolve() })

    const norway = mount.querySelector('path#Norway')
    const label = (id: string) => (mount.querySelector(`text#${id}_label`) as SVGTextElement | null)?.style.display
    expect(label('Norway')).toBe('none')
    expect(label('Sweden')).toBe('none')

    await act(async () => { norway?.dispatchEvent(new Event('pointerenter', { bubbles: true })) })
    expect(label('Norway')).toBe('inline')
    expect(label('Sweden')).toBe('inline')
    expect(label('France')).toBe('none')

    await act(async () => { norway?.dispatchEvent(new Event('pointerleave', { bubbles: true })) })
    expect(label('Norway')).toBe('none')
    expect(label('Sweden')).toBe('none')
  })

  it('uses caller-provided grouped hover for the same temporary names', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe'], hoveredGroupId: 'subregion-western-europe', ariaLabel: 'Europe map' })); await Promise.resolve(); await Promise.resolve() })

    expect((mount.querySelector('text#Norway_label') as SVGTextElement | null)?.style.display).toBe('none')
    expect((mount.querySelector('text#France_label') as SVGTextElement | null)?.style.display).toBe('inline')

    await act(async () => { root?.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe'], hoveredGroupId: null, ariaLabel: 'Europe map' })) })
    expect((mount.querySelector('text#France_label') as SVGTextElement | null)?.style.display).toBe('none')
  })

  it('temporarily unmutes an unselected hovered Subregion while preserving semantic fills', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe'], countryColorsById: new Map([['FR', '#71717a']]), ariaLabel: 'Europe map' })); await Promise.resolve(); await Promise.resolve() })

    const france = mount.querySelector('path#France') as SVGPathElement | null
    const mutedFill = france?.style.fill
    expect(mutedFill).not.toBe('#71717a')

    await act(async () => { france?.dispatchEvent(new Event('pointerenter', { bubbles: true })) })
    expect(france?.style.fill).toBe('#71717a')

    await act(async () => { france?.dispatchEvent(new Event('pointerleave', { bubbles: true })) })
    expect(france?.style.fill).toBe(mutedFill)
  })

  it('preserves every Country readiness color with outline-only geographic selection', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => europeSvg })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['northern-europe'], selectionPresentation: 'outline-only', countryColorsById: new Map([['NO', '#71717a'], ['FR', '#8b5cf6']]), countryAccessibleDescriptionsById: new Map([['NO', 'Learning Readiness: Countries learned.']]), ariaLabel: 'Europe map' })); await Promise.resolve(); await Promise.resolve() })
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#71717a')
    expect((mount.querySelector('path#France') as SVGPathElement | null)?.style.fill).toBe('#8b5cf6')
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')?.getAttribute('display')).not.toBe('none')
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-western-europe"]')).toBeNull()
    expect(mount.textContent).toContain('Learning Readiness')
    expect(mount.textContent).toContain('Countries learned')

    await act(async () => {
      root?.render(createElement(GeographyOverviewMap, {
        level: 'continent',
        continent: 'Europe',
        selectedSubregionIds: ['northern-europe'],
        hoveredGroupId: 'subregion-western-europe',
        selectionPresentation: 'outline-only',
        countryColorsById: new Map([['NO', '#71717a'], ['FR', '#8b5cf6']]),
        ariaLabel: 'Europe map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')?.getAttribute('display')).not.toBe('none')
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-western-europe"]')?.getAttribute('display')).not.toBe('none')

    await act(async () => {
      root?.render(createElement(GeographyOverviewMap, {
        level: 'continent',
        continent: 'Europe',
        selectedSubregionIds: ['northern-europe'],
        hoveredGroupId: null,
        selectionPresentation: 'outline-only',
        countryColorsById: new Map([['NO', '#71717a'], ['FR', '#8b5cf6']]),
        ariaLabel: 'Europe map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')?.getAttribute('display')).not.toBe('none')
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-western-europe"]')?.getAttribute('display')).toBe('none')

    await act(async () => {
      root?.render(createElement(GeographyOverviewMap, { level: 'continent', continent: 'Europe', selectedSubregionIds: ['western-europe'], selectionPresentation: 'outline-only', countryColorsById: new Map([['NO', '#71717a'], ['FR', '#8b5cf6']]), ariaLabel: 'Europe map' }))
      await Promise.resolve(); await Promise.resolve()
    })
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#71717a')
    expect((mount.querySelector('path#France') as SVGPathElement | null)?.style.fill).toBe('#8b5cf6')
    const northernOutline = mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')
    expect(northernOutline === null || northernOutline.getAttribute('display') === 'none').toBe(true)
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-western-europe"]')?.getAttribute('display')).not.toBe('none')
  })

  it('toggles World Continent hover without reapplying presentation to every discovered Country', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => europeSvg })))
    const mount = document.createElement('div'); document.body.append(mount)
    const updatePresentation = vi.spyOn(SvgMapController.prototype, 'updatePresentation')

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, { level: 'world', ariaLabel: 'World map' }))
      await Promise.resolve(); await Promise.resolve()
    })

    // Hovering must reach the retained Continent outline only. Returning a
    // fresh empty muted/scoped array changed `mutedIds` identity on every
    // pointer move, which reapplied the whole declarative presentation across
    // all discovered Countries - the dominant cost on the 209-path World map.
    const callsAfterLoad = updatePresentation.mock.calls.length
    await act(async () => {
      mount.querySelector('path#Norway')?.dispatchEvent(new Event('pointerenter', { bubbles: true }))
      await Promise.resolve(); await Promise.resolve()
    })
    expect(updatePresentation).toHaveBeenCalledTimes(callsAfterLoad)

    await act(async () => {
      mount.querySelector('path#Norway')?.dispatchEvent(new Event('pointerleave', { bubbles: true }))
      await Promise.resolve(); await Promise.resolve()
    })
    expect(updatePresentation).toHaveBeenCalledTimes(callsAfterLoad)
  })

  it('outlines a selected World Subregion without selecting its containing Continent or replacing progress fills', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="France"/><text id="France_label">France</text></g></svg>' })))
    const onCountryClick = vi.fn()
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'world',
        selectedSubregionIds: ['northern-europe'],
        selectionPresentation: 'outline-only',
        countryColorsById: new Map([['NO', '#71717a'], ['FR', '#8b5cf6']]),
        onCountryClick,
        ariaLabel: 'World map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    expect(mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')).not.toBeNull()
    const continentBoundary = mount.querySelector('[data-svg-map-group-outline="continent-europe"]')
    expect(continentBoundary?.getAttribute('visibility')).toBe('hidden')
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#71717a')
    expect((mount.querySelector('path#France') as SVGPathElement | null)?.style.fill).toBe('#8b5cf6')

    await act(async () => {
      root?.render(createElement(GeographyOverviewMap, {
        level: 'world',
        selectedSubregionIds: ['western-europe'],
        selectionPresentation: 'outline-only',
        countryColorsById: new Map([['NO', '#71717a'], ['FR', '#8b5cf6']]),
        onCountryClick,
        ariaLabel: 'World map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })
    const northernOutline = mount.querySelector('[data-svg-map-group-outline="subregion-northern-europe"]')
    expect(northernOutline === null || northernOutline.getAttribute('display') === 'none').toBe(true)
    expect(mount.querySelector('[data-svg-map-group-outline="subregion-western-europe"]')?.getAttribute('display')).not.toBe('none')
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#71717a')
    expect((mount.querySelector('path#France') as SVGPathElement | null)?.style.fill).toBe('#8b5cf6')

    await act(async () => { mount.querySelector('path#France')?.dispatchEvent(new Event('click', { bubbles: true })) })
    expect(onCountryClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'FR', subregionId: 'western-europe' }))
  })

  it('prioritizes caller highlights over semantic Country colors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', highlightedCountryIds: ['NO'], countryColorsById: new Map([['NO', '#71717a']]), ariaLabel: 'World map' })); await Promise.resolve(); await Promise.resolve() })
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#0891b2')
  })

  it('applies a caller-owned highlight fill without changing semantic Country colors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', highlightedCountryIds: ['NO'], highlightFill: '#8b5cf6', countryColorsById: new Map([['NO', '#71717a']]), ariaLabel: 'World map' })); await Promise.resolve(); await Promise.resolve() })
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#8b5cf6')
  })

  it('exposes non-color descriptions on individual Country maps', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(CountryLearningMap, { continent: 'Europe', scopeCountries: [{ id: 'NO', country: 'Norway', capital: 'Oslo', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' }], countryAccessibleDescriptionsById: new Map([['NO', 'Learning Readiness: Countries learned.']]), ariaLabel: 'Learning map' })); await Promise.resolve(); await Promise.resolve() })
    const map = mount.querySelector('[role="img"]'); const descriptionId = map?.getAttribute('aria-describedby')
    expect(descriptionId).toBeTruthy(); expect(mount.querySelector(`#${descriptionId}`)?.textContent).toContain('Norway: Learning Readiness: Countries learned.')
  })

  it('hides caller-selected Countries and omits their accessible descriptions', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', hiddenCountryIds: ['NO'], countryAccessibleDescriptionsById: new Map([['NO', 'Hidden answer']]), ariaLabel: 'World map' })); await Promise.resolve(); await Promise.resolve() })
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.visibility).toBe('hidden')
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.pointerEvents).toBe('none')
    expect(mount.textContent).not.toContain('Norway: Hidden answer')
  })

  it('hides discovered geometry outside an explicitly restricted Country population', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="France"/><text id="France_label">France</text></g><g><path id="MapOnly_Territory"/><text id="MapOnly_Territory_label">Map-only territory</text></g></svg>' })))
    const norway = countries.find(country => country.id === 'NO')!
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'world',
        countryPopulation: [norway],
        hideCountriesOutsidePopulation: true,
        interactive: false,
        ariaLabel: 'World map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.visibility).toBe('')
    for (const id of ['France', 'MapOnly_Territory']) {
      expect((mount.querySelector(`path#${id}`) as SVGPathElement | null)?.style.visibility).toBe('hidden')
      expect((mount.querySelector(`path#${id}`) as SVGPathElement | null)?.style.pointerEvents).toBe('none')
    }
  })

  it('fits an explicit Country zoom set even when a member Country is hidden', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="Sweden"/><text id="Sweden_label">Sweden</text></g></svg>' })))
    const svgElementPrototype = SVGElement.prototype as typeof SVGElement.prototype & { getBBox?: () => { x: number; y: number; width: number; height: number } }
    const previousGetBBox = svgElementPrototype.getBBox
    Object.defineProperty(svgElementPrototype, 'getBBox', {
      configurable: true,
      value(this: SVGElement) {
        return this.id === 'Norway'
          ? { x: 10, y: 20, width: 10, height: 10 }
          : { x: 100, y: 20, width: 10, height: 10 }
      },
    })
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', countryPopulation: [countries.find(country => country.id === 'NO')!, countries.find(country => country.id === 'SE')!], hiddenCountryIds: ['SE'], cameraIntent: { kind: 'fit-countries', countryIds: ['NO', 'SE'] }, ariaLabel: 'World map' })); await Promise.resolve(); await Promise.resolve() })
    expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('-30 -20 180 90')
    expect((mount.querySelector('path#Sweden') as SVGPathElement | null)?.style.visibility).toBe('hidden')
    Object.defineProperty(svgElementPrototype, 'getBBox', { configurable: true, value: previousGetBBox })
  })

  it('translates caller Country-ID inner glows alongside colors and patterns without reloading SVG', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="Sweden"/><text id="Sweden_label">Sweden</text></g></svg>' }))
    vi.stubGlobal('fetch', fetchMock)
    const norway = countries.find(country => country.id === 'NO')!
    const sweden = countries.find(country => country.id === 'SE')!
    const diagonal = { kind: 'diagonal' as const, baseColor: '#52525b', lineColor: '#918779', lineWidth: 2, pitch: 16 }
    const glow = { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'world',
        countryPopulation: [norway, sweden],
        countryColorsById: new Map([['NO', '#B5A678']]),
        countryPatternsById: new Map([['SE', diagonal]]),
        countryInnerGlowsById: new Map([['NO', glow]]),
        ariaLabel: 'World map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    // The Country keeps its own semantic fill and references the glow filter.
    const glowFilter = mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    expect(glowFilter).not.toBeNull()
    expect([...glowFilter?.querySelectorAll('feFlood') ?? []].map(flood => flood.getAttribute('flood-color')))
      .toEqual(['#769A70', '#769A70'])
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#B5A678')
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.filter)
      .toBe('url(#' + glowFilter?.getAttribute('id') + ')')
    expect((mount.querySelector('path#Sweden') as SVGPathElement | null)?.style.fill).toMatch(/^url\(#svg-map-country-pattern-/)
    const fetchCallsAfterLoad = fetchMock.mock.calls.length

    await act(async () => {
      root?.render(createElement(GeographyOverviewMap, {
        level: 'world',
        countryPopulation: [norway, sweden],
        countryColorsById: new Map([['NO', '#B5A678']]),
        countryPatternsById: new Map([['SE', diagonal]]),
        countryInnerGlowsById: new Map([['NO', { ...glow, color: '#B5A678' }]]),
        ariaLabel: 'World map',
      }))
      await Promise.resolve()
    })

    expect(fetchMock).toHaveBeenCalledTimes(fetchCallsAfterLoad)
    const recoloured = mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    expect([...recoloured?.querySelectorAll('feFlood') ?? []].map(flood => flood.getAttribute('flood-color')))
      .toEqual(['#B5A678', '#B5A678'])
  })

  it('does not recompute explicit zoom when only semantic Country colors change', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="Sweden"/><text id="Sweden_label">Sweden</text></g></svg>' })))
    const norway = countries.find(country => country.id === 'NO')!
    const sweden = countries.find(country => country.id === 'SE')!
    const population = [norway, sweden]
    const cameraIntent = { kind: 'fit-countries' as const, countryIds: [norway.id, sweden.id] }
    const svgElementPrototype = SVGElement.prototype as typeof SVGElement.prototype & { getBBox?: () => { x: number; y: number; width: number; height: number } }
    const previousGetBBox = svgElementPrototype.getBBox
    Object.defineProperty(svgElementPrototype, 'getBBox', {
      configurable: true,
      value(this: SVGElement) {
        return this.id === 'Norway'
          ? { x: 10, y: 20, width: 10, height: 10 }
          : { x: 100, y: 20, width: 10, height: 10 }
      },
    })
    const setZoomArea = vi.spyOn(SvgMapController.prototype, 'setZoomArea')
    const setCountryColors = vi.spyOn(SvgMapController.prototype, 'setCountryColors')
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'world',
        countryPopulation: population,
        countryColorsById: new Map([['NO', '#15803d']]),
        cameraIntent,
        ariaLabel: 'World map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })
    const callsAfterLoad = setZoomArea.mock.calls.length
    const colorCallsAfterLoad = setCountryColors.mock.calls.length
    expect(callsAfterLoad).toBeGreaterThan(0)

    await act(async () => {
      root?.render(createElement(GeographyOverviewMap, {
        level: 'world',
        countryPopulation: population,
        countryColorsById: new Map([['NO', '#15803d']]),
        cameraIntent,
        ariaLabel: 'World map',
      }))
      await Promise.resolve()
    })

    expect(setZoomArea).toHaveBeenCalledTimes(callsAfterLoad)
    expect(setCountryColors).toHaveBeenCalledTimes(colorCallsAfterLoad)
    Object.defineProperty(svgElementPrototype, 'getBBox', { configurable: true, value: previousGetBBox })
  })

  it('translates a Country-identity neighbourhood intent into a target-centric map camera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g><g><path id="Sweden"/><text id="Sweden_label">Sweden</text></g></svg>' })))
    const svgElementPrototype = SVGElement.prototype as typeof SVGElement.prototype & { getBBox?: () => { x: number; y: number; width: number; height: number } }
    const previousGetBBox = svgElementPrototype.getBBox
    Object.defineProperty(svgElementPrototype, 'getBBox', {
      configurable: true,
      value(this: SVGElement) {
        return this.id === 'Norway'
          ? { x: 80, y: 40, width: 8, height: 8 }
          : { x: -300, y: -100, width: 900, height: 500 }
      },
    })
    const norway = countries.find(country => country.id === 'NO')!
    const sweden = countries.find(country => country.id === 'SE')!
    const mount = document.createElement('div'); document.body.append(mount)

    await act(async () => {
      root = createRoot(mount)
      root.render(createElement(GeographyOverviewMap, {
        level: 'world',
        countryPopulation: [norway, sweden],
        cameraIntent: { kind: 'target-neighbourhood', targetCountryId: norway.id, contextCountryIds: [sweden.id] },
        ariaLabel: 'World map',
      }))
      await Promise.resolve(); await Promise.resolve()
    })

    const viewBox = mount.querySelector('svg')?.getAttribute('viewBox')?.split(' ').map(Number) ?? []
    expect(viewBox[2]).toBeLessThan(200)
    expect(viewBox[0]).toBeLessThanOrEqual(80)
    expect((mount.querySelector('path#Sweden') as SVGPathElement | null)?.style.visibility).toBe('')
    Object.defineProperty(svgElementPrototype, 'getBBox', { configurable: true, value: previousGetBBox })
  })

  it('can keep the map mounted as a non-interactive geographic scaffold', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const onHoverGroup = vi.fn(); const onCountryClick = vi.fn(); const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', interactive: false, onHoverGroup, onCountryClick, ariaLabel: 'Active geography map' })); await Promise.resolve(); await Promise.resolve() })
    const path = mount.querySelector('path#Norway')
    await act(async () => { path?.dispatchEvent(new Event('pointerenter', { bubbles: true })); path?.dispatchEvent(new Event('click', { bubbles: true })) })
    expect(onHoverGroup).not.toHaveBeenCalled()
    expect(onCountryClick).not.toHaveBeenCalled()
  })

  it('reports map readiness transitions to the caller', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const states: string[] = []; const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(GeographyOverviewMap, { level: 'world', onMapStateChange: state => states.push(state), ariaLabel: 'World map' })); await Promise.resolve(); await Promise.resolve() })
    expect(states).toEqual(['loading', 'ready'])
  })
  it('applies a caller-owned Country hover to the mapped SVG path', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g><path id="Norway"/><text id="Norway_label">Norway</text></g></svg>' })))
    const mount = document.createElement('div'); document.body.append(mount)
    await act(async () => { root = createRoot(mount); root.render(createElement(CountryLearningMap, { continent: 'Europe', scopeCountries: [{ id: 'NO', country: 'Norway', capital: 'Oslo', continent: 'Europe', subregionId: 'northern-europe', subregion: 'Northern Europe' }], hoveredCountryId: 'NO', ariaLabel: 'Learning map' })); await Promise.resolve(); await Promise.resolve() })
    expect((mount.querySelector('path#Norway') as SVGPathElement | null)?.style.fill).toBe('#0f766e')
  })
})
