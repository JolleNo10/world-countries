// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import europeSvg from '@/features/world-countries/maps/assets/MapChart_Map_Europe.svg?raw'
import oceaniaSvg from '@/features/world-countries/maps/assets/MapChart_Map_Oceania.svg?raw'
import {
  SVG_MAP_COUNTRY_INNER_GLOW_MAX_BAND_RATIO,
  SvgMapController,
  calculateSvgMapCountryInnerGlowFilterProfile,
  snapSvgMapCountryInnerGlowBandWidth,
  toAbsoluteLeadingMoveTo,
} from '@/features/world-countries/maps/SvgMapController'
import { getSyntheticDotSourceFingerprint } from './syntheticDots'

const TEST_MAP = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
  <g><path id="Alpha" d="M 10 10" style="fill:#737373;stroke:#252525"/><text id="Alpha_label"><tspan> ALPHA </tspan></text></g>
  <g><path id="Beta" d="M 40 20" style="fill:#737373;stroke:#252525"/><text id="Beta_label"><tspan>BETA LAND</tspan></text></g>
  <g><path id="Gamma" style="fill:#737373;stroke:#252525"/><text id="Short_label"><tspan>GAMMA</tspan></text></g>
  <g><path id="Delta" style="fill:#737373;stroke:#252525"/><text id="Delta_label"><tspan>DELTA</tspan></text></g>
  <path id="Unlabelled" style="fill:#737373"/>
</svg>`

const MULTIPART_MAP = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
  <g><path id="Single" d="M 10 10 h 5 v 5 h -5 z" style="fill:#737373;stroke:#252525"/><text id="Single_label">SINGLE</text></g>
  <g tabindex="2" role="presentation" aria-label="original multipart group"><path id="Multipart" d="M 20 10 h 5 v 5 h -5 z" style="fill:#737373;stroke:#252525"/><path id="Multipart_fragment" d="M 70 30 h 10 v 10 h -10 z" style="fill:#737373;stroke:#252525;stroke-width:1px;filter:url(#shadow);transition:opacity 1s;visibility:visible;pointer-events:all"/><text id="Multipart_label">MULTIPART</text></g>
</svg>`

const TRANSFORMED_MAP = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">
  <g id="transformed-countries" transform="matrix(3 0 0 3 10 20)">
    <g><path id="Transformed" d="M 10 10 h 5 v 5 h -5 z" transform="translate(2 4)" style="fill:#737373;stroke:#252525"/><text id="Transformed_label">TRANSFORMED</text></g>
    <g><path id="Plain" d="M 50 10 h 5 v 5 h -5 z" style="fill:#737373;stroke:#252525"/><text id="Plain_label">PLAIN</text></g>
  </g>
</svg>`

const controllers: SvgMapController[] = []

function makeController() {
  const mount = document.createElement('div')
  document.body.append(mount)
  const controller = new SvgMapController(mount)
  controllers.push(controller)
  return { mount, controller }
}

function path(mount: HTMLElement, id: string): SVGPathElement {
  const element = mount.querySelector<SVGPathElement>(`#${id}`)
  if (!element) throw new Error(`Missing test path ${id}`)
  return element
}

function label(mount: HTMLElement, id: string): SVGTextElement {
  const element = mount.querySelector<SVGTextElement>(`#${id}`)
  if (!element) throw new Error(`Missing test label ${id}`)
  return element
}

function setBBox(mount: HTMLElement, id: string, bounds: { x: number; y: number; width: number; height: number }): void {
  Object.defineProperty(path(mount, id), 'getBBox', {
    configurable: true,
    value: () => bounds,
  })
}

function setPathGeometry(mount: HTMLElement, id: string, bounds: { x: number; y: number; width: number; height: number }, points: readonly { x: number; y: number }[]): void {
  setBBox(mount, id, bounds)
  const element = path(mount, id)
  Object.defineProperty(element, 'getTotalLength', {
    configurable: true,
    value: () => Math.max(1, points.length - 1),
  })
  Object.defineProperty(element, 'getPointAtLength', {
    configurable: true,
    value: (distance: number) => points[Math.min(points.length - 1, Math.max(0, Math.round(distance)))] ?? points[0],
  })
}

function setSvgRect(mount: HTMLElement, dimensions: { width: number; height: number }): void {
  const svg = mount.querySelector<SVGSVGElement>('svg')
  if (!svg) throw new Error('Missing test map SVG')
  Object.defineProperty(svg, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      left: 0,
      top: 0,
      width: dimensions.width,
      height: dimensions.height,
      right: dimensions.width,
      bottom: dimensions.height,
    }),
  })
}

function setMountRect(mount: HTMLElement, dimensions: { width: number; height: number }): void {
  Object.defineProperty(mount, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      left: 0,
      top: 0,
      width: dimensions.width,
      height: dimensions.height,
      right: dimensions.width,
      bottom: dimensions.height,
    }),
  })
}

function readViewBox(mount: HTMLElement): { x: number; y: number; width: number; height: number } {
  const values = mount.querySelector('svg')?.getAttribute('viewBox')?.split(' ').map(Number) ?? []
  if (values.length !== 4 || values.some(value => !Number.isFinite(value))) throw new Error('Missing viewBox')
  const [x, y, width, height] = values
  return { x, y, width, height }
}

afterEach(() => {
  while (controllers.length) controllers.pop()?.destroy()
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('toAbsoluteLeadingMoveTo', () => {
  // A path's own first moveto is absolute even when authored lowercase, but
  // once that path is appended after other geometry the same lowercase command
  // becomes relative to the previous point. 158 of the 209 World map paths are
  // authored this way, so concatenating them unpromoted silently displaces
  // every member after the first.
  it('promotes only the first coordinate pair of a lowercase leading moveto', () => {
    // The trailing pairs are implicit *relative* linetos. `M`'s implicit
    // lineto is absolute, so they have to become an explicit `l`.
    expect(toAbsoluteLeadingMoveTo('m262.35 173.5-.4-.04-1 .45z')).toBe('M262.35 173.5 l-.4 -.04 -1 .45z')
  })

  it('leaves an already absolute leading moveto untouched', () => {
    expect(toAbsoluteLeadingMoveTo('M 10 10 h 10 v 10 z')).toBe('M 10 10 h 10 v 10 z')
  })

  it('keeps relative movetos that follow the first command relative', () => {
    expect(toAbsoluteLeadingMoveTo('  m1 1 l2 2 m3 3 l4 4  ')).toBe('M1 1 l2 2 m3 3 l4 4')
  })

  it('does not mistake exponent notation for a new command', () => {
    expect(toAbsoluteLeadingMoveTo('m1e2 2e-3 4 5H9')).toBe('M1e2 2e-3 l4 5H9')
  })

  it('leaves a leading moveto with a single pair as a plain absolute moveto', () => {
    expect(toAbsoluteLeadingMoveTo('m10,20c1 2 3 4 5 6')).toBe('M10 20c1 2 3 4 5 6')
  })
})

describe('calculateSvgMapCountryInnerGlowFilterProfile', () => {
  const glow = { edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }

  it('keeps the alpha terms of the layered profile it replaced', () => {
    const profile = calculateSvgMapCountryInnerGlowFilterProfile(glow)
    // 1 - exp(-111 / 55), then scaled by fadeBody for the residual body tint.
    expect(profile.edgeOpacity).toBeCloseTo(0.8669, 3)
    expect(profile.bodyOpacity).toBeCloseTo(profile.edgeOpacity * 0.31 * 0.72, 6)
    // Half of the widest layer (8 + 10 * 1.8), which was centred on the edge.
    expect(profile.bandWidth).toBeCloseTo(13, 6)
  })

  it('shrinks the band with the camera so the glow holds a constant on-screen width', () => {
    // The layered form used non-scaling-stroke; filter primitives are sized
    // in user space, so zooming in has to shrink them by the same factor.
    const zoomed = calculateSvgMapCountryInnerGlowFilterProfile(glow, 4)
    expect(zoomed.bandWidth).toBeCloseTo(13 / 4, 6)
    expect(zoomed.blur).toBeCloseTo(calculateSvgMapCountryInnerGlowFilterProfile(glow).blur / 4, 6)
    expect(zoomed.edgeOpacity).toBeCloseTo(calculateSvgMapCountryInnerGlowFilterProfile(glow).edgeOpacity, 6)
  })

  it('fits the band to small geometry so the glow cannot flood it', () => {
    // The band is drawn inward from every edge, so an uncapped 13-unit band
    // meets in the middle of anything narrower than 26 units. On the bundled
    // World map that is 161 of 209 Countries.
    const small = calculateSvgMapCountryInnerGlowFilterProfile(
      glow,
      1,
      12 * SVG_MAP_COUNTRY_INNER_GLOW_MAX_BAND_RATIO,
    )
    expect(small.bandWidth).toBeLessThan(12 / 2)
    expect(small.blur).toBeLessThan(calculateSvgMapCountryInnerGlowFilterProfile(glow).blur)
  })

  it('leaves geometry large enough to carry the full band exactly as authored', () => {
    const large = calculateSvgMapCountryInnerGlowFilterProfile(
      glow,
      1,
      170 * SVG_MAP_COUNTRY_INNER_GLOW_MAX_BAND_RATIO,
    )
    expect(large.bandWidth).toBeCloseTo(13, 6)
  })

  it('restores the full band when the camera zooms a small Country up', () => {
    // The cap is in source units while the requested width shrinks with the
    // camera, so a Country that is small on the World map carries a full
    // on-screen band once it fills the viewport.
    const cap = 12 * SVG_MAP_COUNTRY_INNER_GLOW_MAX_BAND_RATIO
    const zoomedOut = calculateSvgMapCountryInnerGlowFilterProfile(glow, 1, cap)
    const zoomedIn = calculateSvgMapCountryInnerGlowFilterProfile(glow, 20, cap)
    expect(zoomedOut.bandWidth).toBeCloseTo(snapSvgMapCountryInnerGlowBandWidth(cap), 6)
    expect(zoomedIn.bandWidth).toBeCloseTo(13 / 20, 6)
    expect(zoomedIn.bandWidth).toBeLessThan(zoomedOut.bandWidth)
  })

  it('snaps capped bands onto a short ladder so a map needs few filters', () => {
    const snapped = new Set(
      Array.from({ length: 200 }, (_, index) => snapSvgMapCountryInnerGlowBandWidth(0.05 + index * 0.12)),
    )
    expect(snapped.size).toBeLessThanOrEqual(12)
    expect(snapSvgMapCountryInnerGlowBandWidth(0)).toBeGreaterThan(0)
    expect(snapSvgMapCountryInnerGlowBandWidth(Number.NaN)).toBeGreaterThan(0)
  })

  it('falls back to an unscaled band for a degenerate camera scale', () => {
    for (const scale of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(calculateSvgMapCountryInnerGlowFilterProfile(glow, scale).bandWidth).toBeCloseTo(13, 6)
    }
  })
})

describe('SvgMapController loading and discovery', () => {
  it('loads markup and structurally pairs labels with sibling paths', async () => {
    const { mount, controller } = makeController()
    const countries = await controller.load({ markup: TEST_MAP })

    expect(countries).toEqual([
      { id: 'Alpha', name: 'ALPHA', pathId: 'Alpha', labelId: 'Alpha_label' },
      { id: 'Beta', name: 'BETA LAND', pathId: 'Beta', labelId: 'Beta_label' },
      { id: 'Gamma', name: 'GAMMA', pathId: 'Gamma', labelId: 'Short_label' },
      { id: 'Delta', name: 'DELTA', pathId: 'Delta', labelId: 'Delta_label' },
    ])
    expect(controller.discoverCountries()).toEqual(countries)
    expect(mount.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(mount.querySelector('#Unlabelled')).not.toBeNull()
  })

  it('discovers the MapChart export, including its non-matching Switzerland label ID', async () => {
    const { mount, controller } = makeController()
    const countries = await controller.load({ markup: europeSvg })

    expect(countries).toHaveLength(65)
    expect(countries.some(country => country.id === 'France')).toBe(true)
    expect(countries).toContainEqual({
      id: 'Switzerland',
      name: 'SWITZ.',
      pathId: 'Switzerland',
      labelId: 'Switz._label',
    })
    expect(countries.some(country => country.id === 'Andorra')).toBe(true)

    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    mount.querySelector<SVGPathElement>('#France')?.dispatchEvent(new MouseEvent('click'))
    expect(clicked).toEqual(['France'])
  })

  it('resolves a task click from the browser target for the real France path', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: europeSvg })

    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setSelectableCountries(['France'])
    controller.setTaskAssistance({ answerSelectionIds: ['France'] })

    // JSDOM does not perform SVG hit testing. This deliberately supplies the
    // real authored path as event.target while omitting coordinates, proving
    // the delegated task seam does not depend on a synthetic path dispatch
    // or a test-only bounding box.
    mount.querySelector<SVGPathElement>('#France')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(clicked).toEqual(['France'])
  })

  it('binds authored wrapped copies to their labelled semantic Country', async () => {
    const { mount, controller } = makeController()
    const countries = await controller.load({ markup: oceaniaSvg })

    expect(countries.filter(country => country.id === 'Australia')).toHaveLength(1)
    expect(countries.some(country => country.id === 'Australia_wrap')).toBe(false)

    const clicked: string[] = []
    const hovered: Array<string | null> = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setCountryHoverHandler(id => hovered.push(id))
    const wrappedPairs = [
      ['Australia', 'Australia_wrap'],
      ['Fiji', 'Fiji_wrap'],
      ['Samoa', 'Samoa_wrap'],
      ['Solomon_Islands', 'Solomon_Islands_wrap'],
      ['Vanuatu', 'Vanuatu_wrap'],
      ['Papua_New_Guinea', 'Papua_New_Guinea_wrap'],
      ['New_Zealand', 'New_Zealand_wrap'],
    ] as const
    controller.setSelectableCountries(wrappedPairs.map(([countryId]) => countryId))
    controller.updateSettings({ hoverHighlight: true })
    controller.setCountryColors({ Australia: '#22c55e' })

    // Wrapped copies are interaction/presentation paths, not additional
    // canonical geometry that should create a keyboard-focusable group.
    for (const [countryId] of wrappedPairs) {
      const group = mount.querySelector<SVGGElement>(`#${countryId}_group`)
      expect(group?.getAttribute('tabindex')).toBeNull()
      expect(group?.getAttribute('role')).toBeNull()
    }

    for (const [countryId, wrapperId] of wrappedPairs) {
      expect(mount.querySelector<SVGPathElement>(`#${wrapperId}`)?.style.getPropertyValue('fill')).toBe(
        countryId === 'Australia' ? '#22c55e' : 'rgb(115, 115, 115)',
      )
    }
    mount.querySelector<SVGPathElement>('#Australia_wrap')?.dispatchEvent(new Event('pointerenter'))
    expect(hovered).toEqual(['Australia'])

    for (const [countryId, wrapperId] of wrappedPairs) {
      mount.querySelector<SVGPathElement>(`#${countryId}`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      mount.querySelector<SVGPathElement>(`#${wrapperId}`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    }

    expect(clicked).toEqual(wrappedPairs.flatMap(([countryId]) => [countryId, countryId]))

    controller.setTaskAssistance({ answerSelectionIds: wrappedPairs.map(([countryId]) => countryId) })
    for (const [, wrapperId] of wrappedPairs) {
      mount.querySelector<SVGPathElement>(`#${wrapperId}`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    }
    expect(clicked).toEqual([
      ...wrappedPairs.flatMap(([countryId]) => [countryId, countryId]),
      ...wrappedPairs.map(([countryId]) => countryId),
    ])

    controller.setHiddenCountries(['Australia'])
    expect(mount.querySelector<SVGPathElement>('#Australia_wrap')?.style.visibility).toBe('hidden')
    expect(mount.querySelector<SVGPathElement>('#Australia_wrap')?.style.getPropertyValue('pointer-events')).toBe('none')
    expect(mount.querySelector<SVGGElement>('#Australia_group')?.getAttribute('tabindex')).toBeNull()
    mount.querySelector<SVGPathElement>('#Australia_wrap')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(clicked).toHaveLength(21)
  })

  it('discovers a multipart semantic country once', async () => {
    const { mount, controller } = makeController()
    const countries = await controller.load({ markup: MULTIPART_MAP })

    expect(countries).toContainEqual({
      id: 'Multipart',
      name: 'MULTIPART',
      pathId: 'Multipart',
      labelId: 'Multipart_label',
    })
    expect(countries.filter(country => country.id === 'Multipart')).toHaveLength(1)

    const fragments = [path(mount, 'Multipart'), path(mount, 'Multipart_fragment')]
    setBBox(mount, 'Multipart', { x: 20, y: 10, width: 5, height: 5 })
    setBBox(mount, 'Multipart_fragment', { x: 70, y: 30, width: 10, height: 10 })
    expect(controller.getCountryGeometry('Multipart')).toEqual({ x: 20, y: 10, width: 60, height: 30 })

    const clicked: string[] = []
    const hovered: Array<string | null> = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setCountryHoverHandler(id => hovered.push(id))
    controller.setCountryColors({ Multipart: '#22c55e' })
    controller.updateSettings({
      hoverHighlight: true,
      hoverStroke: '#d4d4d8',
      hoverStrokeWidth: '2px',
      highlightStroke: '#facc15',
      highlightStrokeWidth: '3px',
    })

    for (const fragment of fragments) {
      expect(fragment.style.getPropertyValue('fill')).toBe('#22c55e')
    }
    fragments[1].dispatchEvent(new Event('pointerenter'))
    expect(hovered).toEqual(['Multipart'])
    for (const fragment of fragments) {
      expect(fragment.style.getPropertyValue('fill')).toBe('#22c55e')
      expect(fragment.style.getPropertyValue('stroke')).toBe('#d4d4d8')
      expect(fragment.style.getPropertyValue('stroke-width')).toBe('2px')
    }
    fragments[1].dispatchEvent(new Event('pointerleave'))
    expect(hovered).toEqual(['Multipart', null])

    controller.setHighlighted(['Multipart'])
    for (const fragment of fragments) {
      expect(fragment.style.getPropertyValue('stroke')).toBe('#facc15')
      expect(fragment.style.getPropertyValue('stroke-width')).toBe('3px')
    }

    controller.setGroupOutlines([{ id: 'multipart-outline', countryIds: ['Multipart'] }])
    controller.setGroupOutlinesVisible(['multipart-outline'])
    expect(mount.querySelectorAll('[data-svg-map-group-outline="multipart-outline"] [data-svg-map-group-outline-source]')).toHaveLength(2)

    fragments[0].dispatchEvent(new MouseEvent('click', { bubbles: true }))
    fragments[1].dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(clicked).toEqual(['Multipart', 'Multipart'])

    const group = fragments[0].parentElement
    expect(group?.getAttribute('role')).toBe('button')
    expect(group?.getAttribute('tabindex')).toBe('0')
    expect(fragments.filter(fragment => fragment.hasAttribute('tabindex'))).toHaveLength(0)
    expect(mount.querySelectorAll('[tabindex="0"]')).toHaveLength(1)
    group?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    group?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }))
    expect(clicked).toEqual(['Multipart', 'Multipart', 'Multipart', 'Multipart'])

    setSvgRect(mount, { width: 100, height: 50 })
    controller.setTaskAssistance({ answerSelectionIds: ['Multipart'] })
    expect(mount.querySelectorAll('[data-svg-map-task-interaction-marker^="Multipart:"]')).toHaveLength(2)
    const svg = mount.querySelector<SVGSVGElement>('svg')
    svg?.dispatchEvent(new MouseEvent('pointermove', { clientX: 75, clientY: 35, bubbles: true }))
    for (const fragment of fragments) expect(fragment.style.getPropertyValue('fill')).toBe('#22d3ee')
    svg?.dispatchEvent(new MouseEvent('click', { clientX: 75, clientY: 35, bubbles: true }))
    expect(clicked).toEqual(['Multipart', 'Multipart', 'Multipart', 'Multipart', 'Multipart'])
    controller.setTaskAssistance(null)

    controller.setHiddenCountries(['Multipart'])
    expect(group?.getAttribute('tabindex')).toBe('-1')
    for (const fragment of fragments) {
      expect(fragment.style.getPropertyValue('visibility')).toBe('hidden')
      expect(fragment.style.getPropertyValue('pointer-events')).toBe('none')
    }
    controller.destroy()
    for (const fragment of fragments) {
      expect(fragment.style.getPropertyValue('fill')).toBe('#737373')
      expect(fragment.style.getPropertyValue('stroke')).toBe('#252525')
      fragment.dispatchEvent(new MouseEvent('click'))
    }
    expect(fragments[0].style.getPropertyValue('stroke-width')).toBe('')
    expect(fragments[0].style.getPropertyValue('filter')).toBe('')
    expect(fragments[0].style.getPropertyValue('transition')).toBe('')
    expect(fragments[0].style.getPropertyValue('visibility')).toBe('')
    expect(fragments[0].style.getPropertyValue('pointer-events')).toBe('')
    expect(fragments[1].style.getPropertyValue('stroke-width')).toBe('1px')
    expect(fragments[1].style.getPropertyValue('filter')).toBe('url(#shadow)')
    expect(fragments[1].style.getPropertyValue('transition')).toBe('opacity 1s')
    expect(fragments[1].style.getPropertyValue('visibility')).toBe('visible')
    expect(fragments[1].style.getPropertyValue('pointer-events')).toBe('all')
    expect(group?.getAttribute('role')).toBe('presentation')
    expect(group?.getAttribute('tabindex')).toBe('2')
    expect(group?.getAttribute('aria-label')).toBe('original multipart group')
    expect(clicked).toEqual(['Multipart', 'Multipart', 'Multipart', 'Multipart', 'Multipart'])
  })

  it('renders the Capital glow as one filter per distinct glow across every Country path', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: MULTIPART_MAP })
    const glow = { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }

    controller.setCountryColors({ Multipart: '#B5A678' })
    controller.setCountryInnerGlows({ Multipart: glow })

    // One filter serves every Country carrying the same glow, instead of a
    // clipPath plus 37 cloned paths per Country path.
    const filters = [...mount.querySelectorAll('[data-svg-map-country-inner-glow-filter]')]
    expect(filters).toHaveLength(1)
    expect(filters[0].querySelector('feMorphology')?.getAttribute('operator')).toBe('erode')
    expect(filters[0].querySelectorAll('feFlood')).toHaveLength(2)
    for (const flood of filters[0].querySelectorAll('feFlood')) {
      expect(flood.getAttribute('flood-color')).toBe('#769A70')
    }
    expect(mount.querySelectorAll('path[data-svg-map-country-inner-glow-source]')).toHaveLength(0)
    expect(mount.querySelectorAll('clipPath')).toHaveLength(0)

    // The glow composites with the Country's own graphic, so the Country keeps
    // its semantic fill and authored border rather than being made
    // transparent behind a generated base-fill copy.
    const filterId = filters[0].getAttribute('id')
    for (const source of [path(mount, 'Multipart'), path(mount, 'Multipart_fragment')]) {
      expect(source.style.getPropertyValue('fill')).toBe('#B5A678')
      expect(source.style.getPropertyValue('stroke')).toBe('#252525')
      expect(source.style.getPropertyValue('filter')).toBe('url(#' + filterId + ')')
    }

    controller.setCountryInnerGlows({ Multipart: glow })
    expect(mount.querySelectorAll('[data-svg-map-country-inner-glow-defs]')).toHaveLength(1)

    controller.setGroupOutlines([{ id: 'multipart-outline', countryIds: ['Multipart'], visible: true }])
    controller.setGroupOutlinesVisible(['multipart-outline'])
    expect(mount.querySelector('[data-svg-map-group-outline="multipart-outline"]')).not.toBeNull()
    expect(path(mount, 'Multipart').style.getPropertyValue('filter')).toBe('url(#' + filterId + ')')

    path(mount, 'Multipart').dispatchEvent(new Event('pointerenter'))
    expect(path(mount, 'Multipart').style.getPropertyValue('filter')).toBe('url(#' + filterId + ')')

    controller.setMutedCountries(['Multipart'])
    expect(path(mount, 'Multipart').style.getPropertyValue('filter')).toBe('')
    expect(path(mount, 'Multipart_fragment').style.getPropertyValue('filter')).toBe('url(#shadow)')
    controller.clearMutedCountries()
    expect(path(mount, 'Multipart').style.getPropertyValue('filter')).toBe('url(#' + filterId + ')')
    controller.setHiddenCountries(['Multipart'])
    expect(path(mount, 'Multipart').style.getPropertyValue('filter')).toBe('')
    expect(path(mount, 'Multipart_fragment').style.getPropertyValue('filter')).toBe('url(#shadow)')
    controller.clearHiddenCountries()
    expect(path(mount, 'Multipart').style.getPropertyValue('filter')).toBe('url(#' + filterId + ')')

    const outlineFilter = mount.querySelector('[data-svg-map-group-outline-filter]')
    expect(outlineFilter).not.toBeNull()
    expect(controller.clearCountryInnerGlows().activeIds).toEqual([])
    expect(mount.querySelector('[data-svg-map-group-outline-filter]')).toBe(outlineFilter)
    expect(path(mount, 'Multipart_fragment').style.getPropertyValue('filter')).toBe('url(#shadow)')
    expect(mount.querySelector('[data-svg-map-country-inner-glow-defs]')).toBeNull()
    expect(path(mount, 'Multipart').style.getPropertyValue('filter')).toBe('')
    expect(path(mount, 'Multipart').style.getPropertyValue('fill')).toBe('#B5A678')
    expect(path(mount, 'Multipart_fragment').style.getPropertyValue('fill')).toBe('#B5A678')

    controller.setCountryInnerGlows({ Multipart: glow })
    const previousSvg = mount.querySelector('svg')
    await controller.load({ markup: TEST_MAP })
    expect(mount.querySelector('svg')).not.toBe(previousSvg)
    expect(previousSvg?.querySelector('[data-svg-map-country-inner-glow-defs]')).toBeNull()
    expect(previousSvg?.querySelector<SVGPathElement>('#Multipart_fragment')?.style.getPropertyValue('filter')).toBe('url(#shadow)')
    expect(mount.querySelector('[data-svg-map-country-inner-glow-defs]')).toBeNull()
  })

  it('updates the Country fill without rebuilding unchanged Capital glow filters', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: MULTIPART_MAP })
    const glow = { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }
    controller.setCountryColors({ Multipart: '#B5A678' })
    controller.setCountryInnerGlows({ Multipart: glow })
    const filterNodes = [...mount.querySelectorAll('[data-svg-map-country-inner-glow-filter]')]

    controller.setCountryColors({ Multipart: '#769A70' })

    // The Country carries its own fill now, so a fill change is a plain style
    // write and never touches the glow definitions.
    expect(path(mount, 'Multipart').style.getPropertyValue('fill')).toBe('#769A70')
    expect(filterNodes).toHaveLength(1)
    expect(mount.querySelector('[data-svg-map-country-inner-glow-filter]')).toBe(filterNodes[0])
  })

  it('keeps hover and explicit highlight precedence while restoring the persistent base/glow', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: MULTIPART_MAP })
    const glow = { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }
    controller.updateSettings({ countryFill: '#B5A678', hoverHighlight: true, hoverFill: '#22d3ee' })
    controller.setCountryInnerGlows({ Multipart: glow })
    const source = path(mount, 'Multipart')
    const filterNodes = [...mount.querySelectorAll('[data-svg-map-country-inner-glow-filter]')]
    const glowFilter = 'url(#' + filterNodes[0].getAttribute('id') + ')'

    expect(source.style.getPropertyValue('fill')).toBe('#B5A678')
    source.dispatchEvent(new Event('pointerenter'))
    expect(source.style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(source.style.getPropertyValue('filter')).toBe(glowFilter)
    source.dispatchEvent(new Event('pointerleave'))
    expect(source.style.getPropertyValue('fill')).toBe('#B5A678')

    controller.setHighlighted(['Multipart'])
    expect(source.style.getPropertyValue('fill')).toBe('#0891b2')
    controller.clearHighlights()
    expect(source.style.getPropertyValue('fill')).toBe('#B5A678')
    expect(source.style.getPropertyValue('filter')).toBe(glowFilter)
    expect([...mount.querySelectorAll('[data-svg-map-country-inner-glow-filter]')]).toEqual(filterNodes)
  })

  it('applies one Capital glow filter to transformed and wrapped semantic copies alike', async () => {
    // The filter is applied to the authored paths themselves, so transformed
    // and wrapped copies need no projected clone to carry the treatment.
    const transformed = makeController()
    await transformed.controller.load({ markup: TRANSFORMED_MAP })
    transformed.controller.setCountryInnerGlows({ Transformed: { color: '#B5A678', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 } })
    const transformedFilter = transformed.mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    expect(transformedFilter).not.toBeNull()
    expect(path(transformed.mount, 'Transformed').style.getPropertyValue('filter'))
      .toBe('url(#' + transformedFilter?.getAttribute('id') + ')')

    const oceania = makeController()
    await oceania.controller.load({ markup: oceaniaSvg })
    oceania.controller.setCountryInnerGlows({ Australia: { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 } })
    const oceaniaFilters = [...oceania.mount.querySelectorAll('[data-svg-map-country-inner-glow-filter]')]
    expect(oceaniaFilters).toHaveLength(1)
    const expected = 'url(#' + oceaniaFilters[0].getAttribute('id') + ')'
    expect(path(oceania.mount, 'Australia').style.getPropertyValue('filter')).toBe(expected)
    expect(path(oceania.mount, 'Australia_wrap').style.getPropertyValue('filter')).toBe(expected)
  })

  it('loads a URL and rejects invalid or embedded content', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      text: async () => TEST_MAP,
    } as Response)
    const { controller } = makeController()

    await controller.load({ url: '/map.svg' })
    expect(fetchMock).toHaveBeenCalledWith('/map.svg', expect.objectContaining({ signal: expect.any(AbortSignal) }))

    await expect(controller.load({ markup: '<div>not svg</div>' })).rejects.toThrow('valid SVG root')
    await expect(controller.load({
      markup: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    })).rejects.toThrow('unsupported')
  })
})

describe('SvgMapController persistent state', () => {
  it('updates glow assignments incrementally and replaces them through declarative presentation', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: MULTIPART_MAP })
    const glow = { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }
    const single = path(mount, 'Single')
    const fragment = path(mount, 'Multipart_fragment')
    controller.setCountryInnerGlows({ Multipart: glow })

    expect(controller.setCountryInnerGlows([[' Single ', glow], ['Missing', glow], [' Missing ', null], [' ', glow]])).toEqual({
      activeIds: ['Multipart', 'Single'],
      unknownIds: ['Missing'],
    })
    const filter = mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    expect(filter).not.toBeNull()
    expect(single.style.getPropertyValue('filter')).toBe(`url(#${filter?.id})`)
    expect(fragment.style.getPropertyValue('filter')).toBe(`url(#${filter?.id})`)

    expect(controller.setCountryInnerGlows({ Multipart: null }).activeIds).toEqual(['Single'])
    expect(fragment.style.getPropertyValue('filter')).toBe('url(#shadow)')
    expect(single.style.getPropertyValue('filter')).toBe(`url(#${filter?.id})`)

    const retainedFilter = mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    const presentation = {
      presentation: 'standard',
      settings: {},
      groupOutlines: [],
      hiddenIds: [],
      taskAssistance: null,
      highlightedIds: [],
      mutedIds: [],
      countryColors: {},
      countryLabels: {},
      namedIds: [],
    } as const
    controller.updatePresentation({ ...presentation, countryInnerGlows: { Single: { ...glow } } })
    expect(mount.querySelector('[data-svg-map-country-inner-glow-filter]')).toBe(retainedFilter)

    controller.updatePresentation({ ...presentation, countryInnerGlows: { Multipart: glow } })
    expect(single.style.getPropertyValue('filter')).toBe('')
    expect(fragment.style.getPropertyValue('filter')).toBe(`url(#${filter?.id})`)
  })

  it('prepares camera-scaled glows with fresh geometry after reload and removes them on destroy', async () => {
    const { mount, controller } = makeController()
    const glow = { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }
    const getFilter = () => mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    const getBand = () => getFilter()?.querySelector('feMorphology')?.getAttribute('radius')
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 0, y: 0, width: 200, height: 200 })
    controller.setCountryInnerGlows({ Alpha: glow })
    const originalFilter = getFilter()
    expect(getBand()).toBe('13')

    controller.setViewBoxRect({ x: 0, y: 0, width: 25, height: 12.5 })
    expect(getBand()).toBe('3.25')
    expect(getFilter()).not.toBe(originalFilter)
    expect(path(mount, 'Alpha').style.getPropertyValue('filter')).toBe(`url(#${getFilter()?.id})`)

    controller.resetZoom()
    expect(getBand()).toBe('13')
    expect(getFilter()?.id).toBe(originalFilter?.id)

    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 0, y: 0, width: 10, height: 10 })
    controller.setCountryInnerGlows({ Alpha: glow })
    expect(getBand()).toBe('1')
    const finalSvg = mount.querySelector('svg')
    const finalPath = path(mount, 'Alpha')
    expect(finalPath.style.getPropertyValue('filter')).toBe(`url(#${getFilter()?.id})`)

    controller.destroy()
    expect(finalSvg?.querySelector('[data-svg-map-country-inner-glow-defs]')).toBeNull()
    expect(finalPath.style.getPropertyValue('filter')).toBe('')
    expect(mount.querySelector('svg')).toBeNull()
  })

  it('batches a declarative presentation update into one full-map render', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    const renderNow = vi.spyOn(controller as unknown as { renderNow: () => void }, 'renderNow')
    const glow = { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }

    controller.updatePresentation({
      presentation: 'expanded',
      settings: { highlightFill: '#8b5cf6' },
      hoverGroups: [],
      groupOutlines: [],
      hiddenIds: ['Alpha'],
      hoverableIds: [],
      selectableIds: [],
      taskAssistance: null,
      highlightedIds: ['Beta'],
      mutedIds: ['Gamma'],
      countryColors: new Map([['Delta', '#22c55e']]),
      countryInnerGlows: [['Delta', glow]],
      countryLabels: {},
      namedIds: ['Beta'],
      hoveredId: null,
    })

    expect(renderNow).toHaveBeenCalledTimes(1)
    expect(mount.querySelector<SVGSVGElement>('svg')?.style.aspectRatio).toBe('')
    expect(mount.querySelector<SVGSVGElement>('svg')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
    expect(readViewBox(mount)).toEqual({ x: 0, y: 0, width: 100, height: 50 })
    const glowFilter = mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    expect(glowFilter).not.toBeNull()

    controller.updatePresentation({
      presentation: 'standard',
      settings: {},
      hoverGroups: [],
      groupOutlines: [],
      hiddenIds: ['Alpha'],
      taskAssistance: null,
      highlightedIds: [],
      mutedIds: ['Gamma'],
      countryColors: [],
      countryInnerGlows: [['Delta', glow]],
      countryLabels: {},
      namedIds: [],
      hoveredId: 'Delta',
    })
    expect(mount.querySelector('[data-svg-map-country-inner-glow-filter]') === glowFilter).toBe(true)
    expect(mount.querySelector<SVGSVGElement>('svg')?.style.aspectRatio).toBe('100 / 50')
    expect(mount.querySelector<SVGSVGElement>('svg')?.getAttribute('preserveAspectRatio')).toBeNull()
  })

  it('renders diagonal and crosshatch patterns declaratively and restores them after hover', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: MULTIPART_MAP })
    const diagonal = { kind: 'diagonal' as const, baseColor: '#5A5E66', lineColor: '#3E3719', lineOpacity: 0.46, lineWidth: 1.8, pitch: 11 }
    const crosshatch = { kind: 'crosshatch' as const, baseColor: '#5A5E66', lineColor: '#3E3719', lineOpacity: 0.46, lineWidth: 1.8, pitch: 11 }

    controller.updatePresentation({
      presentation: 'standard', settings: {}, groupOutlines: [], hiddenIds: [], taskAssistance: null,
      highlightedIds: [], mutedIds: [], countryColors: [], countryPatterns: [['Multipart', diagonal]],
      countryLabels: {}, namedIds: [], hoveredId: null,
    })
    expect(path(mount, 'Multipart').style.fill).toMatch(/^url\(#svg-map-country-pattern-/)
    expect(mount.querySelector('pattern[data-svg-map-country-pattern="diagonal"]')).not.toBeNull()
    expect(mount.querySelector('pattern[data-svg-map-country-pattern="diagonal"] path')?.getAttribute('stroke-opacity')).toBe('0.46')
    expect(path(mount, 'Multipart_fragment').style.fill).toBe(path(mount, 'Multipart').style.fill)

    controller.updatePresentation({
      presentation: 'standard', settings: {}, groupOutlines: [], hiddenIds: [], taskAssistance: null,
      highlightedIds: [], mutedIds: [], countryColors: [], countryPatterns: [['Multipart', crosshatch]],
      countryLabels: {}, namedIds: [], hoveredId: 'Multipart',
    })
    expect(path(mount, 'Multipart').style.fill).toMatch(/^url\(#svg-map-country-pattern-/)
    expect(mount.querySelector('pattern[data-svg-map-country-pattern="crosshatch"] path:nth-of-type(2)')).not.toBeNull()
  })

  it('updates pattern definitions when only line opacity changes', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    const translucent = { kind: 'diagonal' as const, baseColor: '#5A5E66', lineColor: '#3E3719', lineOpacity: 0.46, lineWidth: 1.8, pitch: 11 }
    const opaque = { ...translucent, lineOpacity: 1 }
    const update = (pattern: typeof translucent) => controller.updatePresentation({
      presentation: 'standard', settings: {}, groupOutlines: [], hiddenIds: [], taskAssistance: null,
      highlightedIds: [], mutedIds: [], countryColors: [], countryPatterns: [['Alpha', pattern]],
      countryLabels: {}, namedIds: [], hoveredId: null,
    })

    update(translucent)
    const translucentFill = path(mount, 'Alpha').style.fill
    expect(mount.querySelector('pattern[data-svg-map-country-pattern="diagonal"] path')?.getAttribute('stroke-opacity')).toBe('0.46')
    update(opaque)
    expect(path(mount, 'Alpha').style.fill).not.toBe(translucentFill)
    expect(mount.querySelector('pattern[data-svg-map-country-pattern="diagonal"] path')?.getAttribute('stroke-opacity')).toBe('1')
  })

  it('keeps the source layout aspect ratio while zooming and restoring the camera viewBox', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    Object.defineProperty(path(mount, 'Alpha'), 'getBBox', {
      configurable: true,
      value: () => ({ x: 10, y: 10, width: 10, height: 10 }),
    })
    Object.defineProperty(path(mount, 'Beta'), 'getBBox', {
      configurable: true,
      value: () => ({ x: 40, y: 20, width: 5, height: 15 }),
    })

    expect(controller.setZoomArea(['Alpha', 'Beta'], 5)).toEqual({
      activeIds: ['Alpha', 'Beta'],
      unknownIds: [],
    })
    expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('-7.5 5 70 35')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('100 / 50')

    controller.resetZoom()
    expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 100 50')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('100 / 50')
  })

  it('does not resize the map surface when an authored camera frame changes', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500">
        <g><path id="Large" d="M 40 40 h 400 v 400 h -400 z"/><text id="Large_label">LARGE</text></g>
        <g><path id="Tiny" d="M 800 240 h 2 v 2 h -2 z"/><text id="Tiny_label">TINY</text></g>
      </svg>` })
    controller.setCamera({ kind: 'view-box', bounds: { x: 40, y: 40, width: 400, height: 400 } })
    const largeFrame = mount.querySelector('svg')?.getAttribute('viewBox')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('1000 / 500')

    controller.setPresentation('expanded')
    expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe(largeFrame)
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('')
    expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')

    controller.setCamera({ kind: 'view-box', bounds: { x: 800, y: 240, width: 2, height: 2 } })
    const tinyFrame = mount.querySelector('svg')?.getAttribute('viewBox')
    expect(tinyFrame).not.toBe(largeFrame)
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('')
  })

  it('preserves zoom padding beyond the source viewBox at an edge', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    Object.defineProperty(path(mount, 'Alpha'), 'getBBox', {
      configurable: true,
      value: () => ({ x: 20, y: 85, width: 10, height: 15 }),
    })

    expect(controller.setZoomArea(['Alpha'], 10)).toEqual({
      activeIds: ['Alpha'],
      unknownIds: [],
    })
    expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('-10 75 70 35')
  })

  it('keeps generic country zoom unchanged for zero-area geometry', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 20, y: 20, width: 0, height: 0 })

    controller.setZoomArea(['Alpha'], 10)

    expect(readViewBox(mount)).toEqual({ x: 0, y: 0, width: 100, height: 50 })
  })

  it('keeps a dramatically larger neighbour from controlling a target-centric neighbourhood', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 42, y: 20, width: 4, height: 4 })
    setBBox(mount, 'Beta', { x: -400, y: -200, width: 900, height: 700 })

    expect(controller.setTargetCentricZoom(['Alpha'], ['Beta'])).toEqual({
      activeIds: ['Alpha', 'Beta'],
      unknownIds: [],
    })

    const viewBox = readViewBox(mount)
    expect(viewBox.width).toBeLessThan(200)
    expect(viewBox.height).toBeLessThan(100)
    expect(viewBox.x).toBeLessThanOrEqual(42)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(46)
  })

  it('clears the previous target-centric camera when the next target is unknown', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 42, y: 20, width: 4, height: 4 })

    controller.setTargetCentricZoom(['Alpha'])
    expect(readViewBox(mount)).not.toEqual({ x: 0, y: 0, width: 100, height: 50 })

    expect(controller.setTargetCentricZoom(['Missing'])).toEqual({
      activeIds: [],
      unknownIds: ['Missing'],
    })
    expect(readViewBox(mount)).toEqual({ x: 0, y: 0, width: 100, height: 50 })
  })

  it('clears the previous target-centric camera when the target bbox is unusable', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 42, y: 20, width: 4, height: 4 })

    controller.setTargetCentricZoom(['Alpha'])
    setBBox(mount, 'Alpha', { x: 42, y: 20, width: 0, height: 0 })

    expect(controller.setTargetCentricZoom(['Alpha'])).toEqual({
      activeIds: ['Alpha'],
      unknownIds: [],
    })
    expect(readViewBox(mount)).toEqual({ x: 0, y: 0, width: 100, height: 50 })
  })

  it('clears the target camera when required neighbour geometry is unavailable', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 42, y: 20, width: 4, height: 4 })

    controller.setTargetCentricZoom(['Alpha'])
    expect(readViewBox(mount)).not.toEqual({ x: 0, y: 0, width: 100, height: 50 })

    expect(controller.setTargetCentricZoom(['Alpha'], ['Beta'])).toEqual({
      activeIds: ['Alpha', 'Beta'],
      unknownIds: [],
    })
    expect(readViewBox(mount)).toEqual({ x: 0, y: 0, width: 100, height: 50 })
  })

  it('retains ordinary compact neighbour context in the target-centric frame', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 30, y: 20, width: 5, height: 5 })
    setBBox(mount, 'Beta', { x: 45, y: 23, width: 6, height: 6 })

    controller.setTargetCentricZoom(['Alpha'], ['Beta'])

    const viewBox = readViewBox(mount)
    expect(viewBox.x).toBeLessThanOrEqual(45)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(51)
    expect(viewBox.y).toBeLessThanOrEqual(23)
    expect(viewBox.y + viewBox.height).toBeGreaterThanOrEqual(29)
  })

  it('frames an asymmetric cluster around actual local path points instead of the target center', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 50, y: 24, width: 4, height: 4 })
    setPathGeometry(mount, 'Beta', { x: 20, y: 24, width: 4, height: 4 }, [{ x: 22, y: 26 }])
    setPathGeometry(mount, 'Gamma', { x: 50, y: 8, width: 4, height: 4 }, [{ x: 52, y: 10 }])
    setPathGeometry(mount, 'Delta', { x: 64, y: 24, width: 4, height: 4 }, [{ x: 66, y: 26 }])

    controller.setTargetCentricZoom(['Alpha'], ['Beta', 'Gamma', 'Delta'])

    const viewBox = readViewBox(mount)
    expect(viewBox.x).toBeLessThanOrEqual(22)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(66)
    expect(viewBox.y).toBeLessThanOrEqual(10)
    expect(viewBox.y + viewBox.height).toBeGreaterThanOrEqual(28)
    expect(viewBox.width).toBeLessThan(50)
    expect(viewBox.x + viewBox.width / 2).toBeLessThan(52)
  })

  it('keeps a Sudan-like asymmetric local cluster tight while retaining the target', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60">
        <g><path id="Sudan" d="M 50 25 h 5 v 5 h -5 z"/><text id="Sudan_label">SUDAN</text></g>
        <g><path id="Libya" d="M 30 10 h 4 v 4 h -4 z"/><text id="Libya_label">LIBYA</text></g>
        <g><path id="Egypt" d="M 65 11 h 4 v 4 h -4 z"/><text id="Egypt_label">EGYPT</text></g>
        <g><path id="Chad" d="M 20 28 h 4 v 4 h -4 z"/><text id="Chad_label">CHAD</text></g>
        <g><path id="Ethiopia" d="M 70 32 h 4 v 4 h -4 z"/><text id="Ethiopia_label">ETHIOPIA</text></g>
        <g><path id="SouthSudan" d="M 56 42 h 4 v 4 h -4 z"/><text id="SouthSudan_label">SOUTH SUDAN</text></g>
      </svg>` })
    setBBox(mount, 'Sudan', { x: 50, y: 25, width: 5, height: 5 })
    setPathGeometry(mount, 'Libya', { x: -300, y: -200, width: 800, height: 500 }, [{ x: 31, y: 12 }])
    setPathGeometry(mount, 'Egypt', { x: -200, y: -100, width: 500, height: 350 }, [{ x: 66, y: 13 }])
    setPathGeometry(mount, 'Chad', { x: -250, y: -100, width: 600, height: 300 }, [{ x: 21, y: 30 }])
    setPathGeometry(mount, 'Ethiopia', { x: -100, y: -100, width: 500, height: 400 }, [{ x: 71, y: 34 }])
    setPathGeometry(mount, 'SouthSudan', { x: -100, y: -100, width: 500, height: 400 }, [{ x: 57, y: 44 }])

    controller.setTargetCentricZoom(['Sudan'], ['Libya', 'Egypt', 'Chad', 'Ethiopia', 'SouthSudan'])

    const viewBox = readViewBox(mount)
    expect(viewBox.x).toBeLessThanOrEqual(21)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(71)
    expect(viewBox.y).toBeLessThanOrEqual(12)
    expect(viewBox.y + viewBox.height).toBeGreaterThanOrEqual(44)
    expect(viewBox.width).toBeLessThan(60)
    expect(viewBox.height).toBeLessThan(45)
    expect(viewBox.x + viewBox.width / 2).toBeLessThan(52.5)
  })

  it('gives a tiny target a minimum local window', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 0.2, height: 0.2 })

    controller.setTargetCentricZoom(['Alpha'])

    const viewBox = readViewBox(mount)
    expect(viewBox.width).toBeGreaterThanOrEqual(16)
    expect(viewBox.height).toBeGreaterThanOrEqual(8)
    expect(viewBox.x).toBeLessThanOrEqual(10)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(10.2)
  })

  it('frames only the fragmented target components relevant to its neighbours', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g><path id="Alpha" d="M 10 10 h 4 v 4 h -4 z M 70 30 h 4 v 8 h -4 z"/><text id="Alpha_label">ALPHA</text></g>
        <g><path id="Beta" d="M 16 11 h 4 v 4 h -4 z"/><text id="Beta_label">BETA</text></g>
        <g><path id="Gamma" d="M 24 11 h 4 v 4 h -4 z"/><text id="Gamma_label">GAMMA</text></g>
      </svg>` })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 64, height: 28 })
    setBBox(mount, 'Beta', { x: 16, y: 11, width: 4, height: 4 })
    setBBox(mount, 'Gamma', { x: 24, y: 11, width: 4, height: 4 })

    controller.setTargetCentricZoom(['Alpha'], ['Beta', 'Gamma'])

    const viewBox = readViewBox(mount)
    expect(viewBox.x).toBeLessThanOrEqual(10)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(28)
    expect(viewBox.y).toBeLessThanOrEqual(10)
    expect(viewBox.y + viewBox.height).toBeGreaterThanOrEqual(15)
    expect(viewBox.x + viewBox.width).toBeLessThan(50)
  })

  it('retains separate target components when different neighbours require each one', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g><path id="Alpha" d="M 10 10 h 10 v 6 h -10 z M 60 30 h 10 v 6 h -10 z"/><text id="Alpha_label">ALPHA</text></g>
        <g><path id="Beta" d="M 16 12 h 4 v 4 h -4 z"/><text id="Beta_label">BETA</text></g>
        <g><path id="Gamma" d="M 66 32 h 4 v 4 h -4 z"/><text id="Gamma_label">GAMMA</text></g>
        <g><path id="Delta" d="M 70 34 h 4 v 4 h -4 z"/><text id="Delta_label">DELTA</text></g>
      </svg>` })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 60, height: 26 })
    setBBox(mount, 'Beta', { x: 16, y: 12, width: 4, height: 4 })
    setBBox(mount, 'Gamma', { x: 66, y: 32, width: 4, height: 4 })
    setBBox(mount, 'Delta', { x: 70, y: 34, width: 4, height: 4 })

    controller.setTargetCentricZoom(['Alpha'], ['Beta', 'Gamma', 'Delta'])

    const viewBox = readViewBox(mount)
    expect(viewBox.x).toBeLessThanOrEqual(10)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(74)
    expect(viewBox.y).toBeLessThanOrEqual(10)
    expect(viewBox.y + viewBox.height).toBeGreaterThanOrEqual(38)
  })

  it('does not select a redundant remote target component on a stable proximity tie', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g><path id="Alpha" d="M 10 10 h 20 v 6 h -20 z M 70 30 h 4 v 4 h -4 z"/><text id="Alpha_label">ALPHA</text></g>
        <g><path id="Beta" d="M 26 13 L 71 32"/><text id="Beta_label">BETA</text></g>
      </svg>` })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 64, height: 24 })
    setPathGeometry(mount, 'Beta', { x: 26, y: 13, width: 45, height: 19 }, [{ x: 26, y: 13 }, { x: 71, y: 32 }])

    controller.setTargetCentricZoom(['Alpha'], ['Beta'])

    const viewBox = readViewBox(mount)
    expect(viewBox.x).toBeLessThanOrEqual(10)
    expect(viewBox.x + viewBox.width).toBeLessThan(50)
  })

  it('retains a remote target component when it is the only useful relationship location', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g><path id="Alpha" d="M 10 10 h 4 v 4 h -4 z M 70 30 h 4 v 4 h -4 z"/><text id="Alpha_label">ALPHA</text></g>
        <g><path id="Beta" d="M 72 32 h 4 v 4 h -4 z"/><text id="Beta_label">BETA</text></g>
      </svg>` })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 64, height: 24 })
    setBBox(mount, 'Beta', { x: 72, y: 32, width: 4, height: 4 })

    controller.setTargetCentricZoom(['Alpha'], ['Beta'])

    const viewBox = readViewBox(mount)
    expect(viewBox.x).toBeGreaterThan(50)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(74)
  })

  it('applies authored target and neighbour transforms before selecting components', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g transform="translate(10 5) scale(2)">
          <g><path id="Alpha" d="M 10 10 h 4 v 4 h -4 z"/><text id="Alpha_label">ALPHA</text></g>
          <g><path id="Beta" d="M 18 11 h 4 v 4 h -4 z"/><text id="Beta_label">BETA</text></g>
        </g>
      </svg>` })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 4, height: 4 })
    setBBox(mount, 'Beta', { x: 18, y: 11, width: 4, height: 4 })

    controller.setTargetCentricZoom(['Alpha'], ['Beta'])

    const viewBox = readViewBox(mount)
    expect(viewBox.x).toBeLessThanOrEqual(30)
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(54)
    expect(viewBox.y).toBeLessThanOrEqual(25)
    expect(viewBox.y + viewBox.height).toBeGreaterThanOrEqual(35)
  })

  it('clears a retained target camera when fragmented geometry cannot be fully read', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g><path id="Alpha" d="M 10 10 h 4 v 4 h -4 z"/><text id="Alpha_label">ALPHA</text></g>
      </svg>` })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 4, height: 4 })
    controller.setTargetCentricZoom(['Alpha'])
    expect(readViewBox(mount)).not.toEqual({ x: 0, y: 0, width: 100, height: 50 })

    path(mount, 'Alpha').setAttribute('d', 'M 10 10 h 4 v 4 h -4 z M 70 30 r 4 4')
    expect(controller.setTargetCentricZoom(['Alpha'])).toEqual({
      activeIds: ['Alpha'],
      unknownIds: [],
    })
    expect(readViewBox(mount)).toEqual({ x: 0, y: 0, width: 100, height: 50 })
  })

  it('preserves a target-centric frame when entering expanded presentation', async () => {
    const viewport = document.createElement('div')
    const mount = document.createElement('div')
    viewport.append(mount)
    document.body.append(viewport)
    const controller = new SvgMapController(mount, {}, viewport)
    controllers.push(controller)
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 30, y: 10, width: 10, height: 10 })
    setMountRect(viewport, { width: 200, height: 100 })

    controller.setTargetCentricZoom(['Alpha'])
    const beforeExpand = readViewBox(mount)
    controller.setPresentation('expanded')

    expect(readViewBox(mount)).toEqual(beforeExpand)
  })

  it('preserves one target-centric frame across presentation and slot changes', async () => {
    const viewport = document.createElement('div')
    const mount = document.createElement('div')
    viewport.append(mount)
    document.body.append(viewport)
    const controller = new SvgMapController(mount, {}, viewport)
    controllers.push(controller)
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 30, y: 10, width: 10, height: 10 })
    setBBox(mount, 'Beta', { x: 45, y: 13, width: 6, height: 6 })
    setMountRect(viewport, { width: 200, height: 100 })

    controller.setTargetCentricZoom(['Alpha'], ['Beta'])
    const standard = readViewBox(mount)
    controller.setPresentation('expanded')
    expect(readViewBox(mount)).toEqual(standard)

    setMountRect(viewport, { width: 100, height: 200 })
    controller.setPresentation('expanded')
    expect(readViewBox(mount)).toEqual(standard)
    controller.setPresentation('standard')
    expect(readViewBox(mount)).toEqual(standard)
  })

  it('preserves the applied Country-fit frame while the expanded slot changes', async () => {
    const viewport = document.createElement('div')
    const mount = document.createElement('div')
    viewport.append(mount)
    document.body.append(viewport)
    const controller = new SvgMapController(mount, {}, viewport)
    controllers.push(controller)
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 10, height: 10 })
    setMountRect(viewport, { width: 200, height: 100 })

    controller.setZoomArea(['Alpha'], 5)
    const beforeExpand = readViewBox(mount)
    controller.setPresentation('expanded')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('')
    expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
    expect(readViewBox(mount)).toEqual(beforeExpand)

    setMountRect(viewport, { width: 100, height: 200 })
    controller.setPresentation('expanded')
    expect(readViewBox(mount)).toEqual(beforeExpand)

    controller.setPresentation('standard')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('100 / 50')
    expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBeNull()
    expect(readViewBox(mount)).toEqual(beforeExpand)
  })

  it('preserves an explicit viewBox across expanded sizing changes', async () => {
    const viewport = document.createElement('div')
    const mount = document.createElement('div')
    viewport.append(mount)
    document.body.append(viewport)
    const controller = new SvgMapController(mount, {}, viewport)
    controllers.push(controller)
    await controller.load({ markup: TEST_MAP })
    setMountRect(viewport, { width: 100, height: 50 })

    controller.setCamera({ kind: 'view-box', bounds: { x: 30, y: 10, width: 10, height: 10 } })
    const standard = readViewBox(mount)
    expect(standard).toEqual({ x: 25, y: 10, width: 20, height: 10 })

    setMountRect(viewport, { width: 100, height: 200 })
    controller.setPresentation('expanded')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('')
    expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
    expect(readViewBox(mount)).toEqual(standard)

    controller.setPresentation('standard')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('100 / 50')
    expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBeNull()
    expect(readViewBox(mount)).toEqual(standard)
  })

  it('preserves the original source viewBox when expanded without an explicit zoom target', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setMountRect(mount, { width: 100, height: 100 })

    const sourceViewBox = readViewBox(mount)
    controller.setPresentation('expanded')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('')
    expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
    expect(readViewBox(mount)).toEqual(sourceViewBox)
    controller.setPresentation('expanded')
    expect(readViewBox(mount)).toEqual(sourceViewBox)
    controller.setPresentation('standard')
    expect(mount.querySelector('svg')?.style.aspectRatio).toBe('100 / 50')
    expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBeNull()
    expect(readViewBox(mount)).toEqual(sourceViewBox)
  })

  it('sizes the expanded map box to the live camera without moving the camera', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    const sourceViewBox = readViewBox(mount)
    expect(mount.style.aspectRatio).toBe('')

    controller.setPresentation('expanded')
    expect(mount.style.aspectRatio).toBe('100 / 50')
    expect(readViewBox(mount)).toEqual(sourceViewBox)

    // A camera change while expanded re-shapes the box, still without the box
    // being allowed to re-shape the camera.
    controller.setViewBoxRect({ x: 10, y: 5, width: 30, height: 20 })
    const zoomed = readViewBox(mount)
    expect(mount.style.aspectRatio).toBe(`${zoomed.width} / ${zoomed.height}`)

    controller.setPresentation('standard')
    expect(mount.style.aspectRatio).toBe('')
  })

  it('centers source SVG content only while expanded and restores authored alignment', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" preserveAspectRatio="xMinYMin">
        <g><path id="Alpha" d="M 10 10 h 10 v 10 h -10 z"/><text id="Alpha_label">ALPHA</text></g>
      </svg>` })

    const svg = mount.querySelector<SVGSVGElement>('svg')
    expect(svg?.getAttribute('preserveAspectRatio')).toBe('xMinYMin')
    expect(svg?.style.aspectRatio).toBe('100 / 50')

    controller.setPresentation('expanded')
    expect(svg?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
    expect(svg?.style.aspectRatio).toBe('')

    controller.setPresentation('standard')
    expect(svg?.getAttribute('preserveAspectRatio')).toBe('xMinYMin')
    expect(svg?.style.aspectRatio).toBe('100 / 50')
  })

  it('preserves applied frames through camera requests, resize, collapse, and reset', async () => {
    const originalResizeObserver = globalThis.ResizeObserver
    const resizeState: { callback: ResizeObserverCallback | null } = { callback: null }
    class TestResizeObserver {
      constructor(callback: ResizeObserverCallback) { resizeState.callback = callback }
      observe() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = TestResizeObserver as unknown as typeof ResizeObserver

    try {
      const { mount, controller } = makeController()
      await controller.load({ markup: `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">
          <g><path id="Alpha" d="M 20 30 h 10 v 10 h -10 z"/><text id="Alpha_label">ALPHA</text></g>
        </svg>` })
      const camera = { x: 10, y: 20, width: 300, height: 200 }
      controller.setCamera({ kind: 'view-box', bounds: camera })
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('10 20 300 200')

      controller.setPresentation('expanded')
      expect(mount.querySelector('svg')?.style.aspectRatio).toBe('')
      expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('10 20 300 200')
      const triggerResize = resizeState.callback
      if (!triggerResize) throw new Error('Missing resize observer callback')

      setMountRect(mount, { width: 800, height: 300 })
      triggerResize([], {} as ResizeObserver)
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('10 20 300 200')

      setMountRect(mount, { width: 300, height: 800 })
      triggerResize([], {} as ResizeObserver)
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('10 20 300 200')

      controller.setPresentation('standard')
      expect(mount.querySelector('svg')?.style.aspectRatio).toBe('300 / 200')
      expect(mount.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBeNull()
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('10 20 300 200')

      setBBox(mount, 'Alpha', { x: 20, y: 30, width: 10, height: 10 })
      expect(controller.setZoomArea(['Alpha'], 5)).toEqual({ activeIds: ['Alpha'], unknownIds: [] })
      const countryFrame = readViewBox(mount)
      expect(countryFrame.width).toBeCloseTo(30)

      expect(controller.setTargetCentricZoom(['Alpha'])).toEqual({ activeIds: ['Alpha'], unknownIds: [] })
      const localFrame = readViewBox(mount)
      expect(localFrame.width).toBeCloseTo(48)
      const appliedViewBox = mount.querySelector('svg')?.getAttribute('viewBox')
      controller.setPresentation('expanded')
      setMountRect(mount, { width: 450, height: 620 })
      triggerResize([], {} as ResizeObserver)
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe(appliedViewBox)
      controller.setPresentation('standard')
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe(appliedViewBox)

      controller.resetZoom()
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 300 200')
      controller.setViewBoxRect({ x: 15, y: 25, width: 150, height: 100 })
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('15 25 150 100')
    } finally {
      globalThis.ResizeObserver = originalResizeObserver
    }
  })

  it('sets, toggles, clears, and reports listed or complement highlights', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    expect(controller.setHighlighted(['Alpha', 'Missing'])).toEqual({
      activeIds: ['Alpha'],
      unknownIds: ['Missing'],
    })
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#0891b2')
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('inline')

    expect(controller.toggleHighlighted(['Beta']).activeIds).toEqual(['Alpha', 'Beta'])
    expect(controller.setHighlighted(['Alpha'], 'all-except').activeIds).toEqual(['Beta', 'Gamma', 'Delta'])
    expect(controller.toggleHighlighted(['Alpha'], 'all-except').activeIds).toEqual([])
    expect(controller.clearHighlights().activeIds).toEqual([])
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#737373')
  })

  it('combines explicit, global, and highlighted label visibility', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('none')
    expect(controller.setNamesVisible(['Beta', 'Unknown']).unknownIds).toEqual(['Unknown'])
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('inline')
    expect(controller.toggleNames(['Beta']).activeIds).toEqual([])

    controller.setAllNamesVisible(true)
    expect(label(mount, 'Delta_label').style.getPropertyValue('display')).toBe('inline')
    controller.setAllNamesVisible(false)
    expect(label(mount, 'Delta_label').style.getPropertyValue('display')).toBe('none')

    controller.updateSettings({ showHighlightedNames: false })
    controller.setHighlighted(['Alpha'])
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('none')
  })

  it('sets, replaces, and clears temporary country labels without changing metadata', async () => {
    const { mount, controller } = makeController()
    const countries = await controller.load({ markup: TEST_MAP })

    expect(controller.setCountryLabels({
      Beta: '1 Beta Land',
      Missing: '2 Missing',
    })).toEqual({
      activeIds: ['Beta'],
      unknownIds: ['Missing'],
    })
    expect(label(mount, 'Beta_label').textContent).toBe('1 Beta Land')
    expect(controller.discoverCountries()).toEqual(countries)

    controller.setCountryLabels({ Beta: '2 BETA LAND' })
    expect(label(mount, 'Beta_label').textContent).toBe('2 BETA LAND')

    expect(controller.clearCountryLabels()).toEqual({ activeIds: [], unknownIds: [] })
    expect(label(mount, 'Beta_label').textContent).toBe('BETA LAND')
    expect(controller.discoverCountries()).toEqual(countries)
  })

  it('supports independent country colors, border styles, and clearing both layers', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    expect(controller.setCountryColors(new Map([
      ['Alpha', '#ef4444'],
      ['Beta', '#22c55e'],
      ['Missing', '#000000'],
    ]))).toEqual({
      activeIds: ['Alpha', 'Beta'],
      unknownIds: ['Missing'],
    })
    expect(controller.getCountryColors()).toEqual({ Alpha: '#ef4444', Beta: '#22c55e' })
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#ef4444')

    controller.updateSettings({
      highlightStroke: '#0e7490',
      highlightStrokeWidth: '3px',
      hoverStroke: '#67e8f9',
      hoverStrokeWidth: '4px',
    })
    expect(path(mount, 'Alpha').style.getPropertyValue('stroke')).toBe('#0e7490')
    expect(path(mount, 'Alpha').style.getPropertyValue('stroke-width')).toBe('3px')

    controller.setHighlighted(['Beta'])
    expect(path(mount, 'Beta').style.getPropertyValue('stroke')).toBe('#0e7490')
    expect(controller.clearColors().activeIds).toEqual([])
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#737373')
    expect(controller.clearHighlightsAndColors().activeIds).toEqual([])
    expect(controller.getHighlightedIds()).toEqual([])
  })

  it('renders a filtered outer outline for a configured country group', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    expect(controller.setGroupOutlines([{
      id: 'alpha-beta',
      countryIds: ['Alpha', 'Beta', 'Missing'],
      stroke: '#facc15',
      strokeWidth: '4px',
    }])).toEqual({
      outlines: [{
        id: 'alpha-beta',
        countryIds: ['Alpha', 'Beta'],
        stroke: '#facc15',
        strokeWidth: '4px',
      }],
      unknownIds: ['Missing'],
    })
    expect(mount.querySelector('[data-svg-map-group-outline="alpha-beta"]')).toBeNull()

    expect(controller.setGroupOutlinesVisible(['alpha-beta']).activeIds).toEqual(['alpha-beta'])
    const outline = mount.querySelector('[data-svg-map-group-outline="alpha-beta"]')
    expect(outline).not.toBeNull()
    expect(outline?.querySelectorAll('[data-svg-map-group-outline-source]')).toHaveLength(2)
    expect(outline?.querySelector('[data-svg-map-group-outline-source="Alpha"]')?.getAttribute('transform')).toBeNull()
    expect(outline?.querySelector('[data-svg-map-group-outline-source="Alpha"]')?.getAttribute('pointer-events')).toBe('none')
    expect(outline?.getAttribute('filter')).toMatch(/^url\(#svg-map-group-outline-/)
    expect(mount.querySelector('feMorphology')?.getAttribute('operator')).toBe('dilate')

    const filterId = outline?.getAttribute('filter')?.match(/^url\(#(.+)\)$/)?.[1]
    const filter = filterId ? mount.querySelector('#' + filterId) : null
    controller.setGroupOutlinesVisible(['alpha-beta'], false)
    expect(mount.querySelector('[data-svg-map-group-outline="alpha-beta"]') === outline).toBe(true)
    expect(outline?.getAttribute('display')).toBe('none')
    expect((filterId ? mount.querySelector('#' + filterId) : null) === filter).toBe(true)
  })

  it('pre-materializes concatenated masked outer boundaries and retains them across visibility toggles', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    path(mount, 'Alpha').setAttribute('d', 'M 10 10 h 10 v 10 h -10 z')
    path(mount, 'Beta').setAttribute('d', 'M 40 20 h 10 v 10 h -10 z')

    expect(controller.setGroupOutlines([{
      id: 'continent-africa',
      countryIds: ['Alpha', 'Beta'],
      effect: 'outer-boundary',
      stroke: '#d4d4d8',
      strokeWidth: '2px',
    }]).outlines).toEqual([{
      id: 'continent-africa',
      countryIds: ['Alpha', 'Beta'],
      effect: 'outer-boundary',
      stroke: '#d4d4d8',
      strokeWidth: '2px',
    }])

    const outline = mount.querySelector('[data-svg-map-group-outline="continent-africa"]')
    expect(outline).not.toBeNull()
    expect(outline?.getAttribute('data-svg-map-group-outline-effect')).toBe('outer-boundary')
    expect(outline?.getAttribute('visibility')).toBe('hidden')
    expect(outline?.getAttribute('opacity')).toBe('0')
    expect(outline?.hasAttribute('filter')).toBe(false)

    const maskId = outline?.getAttribute('mask')?.match(/^url\(#(.+)\)$/)?.[1]
    const mask = maskId ? mount.querySelector('mask#' + maskId) : null
    expect(mask).not.toBeNull()
    expect(mask?.getAttribute('maskUnits')).toBe('userSpaceOnUse')
    expect(mask?.getAttribute('maskContentUnits')).toBe('userSpaceOnUse')
    expect(mask?.getAttribute('mask-type')).toBe('luminance')
    expect(mask?.querySelector('rect')?.getAttribute('fill')).toBe('white')

    // Member geometry is concatenated into one path per transform rather than
    // cloned per Country: cloning pre-materialized ~418 extra paths on the
    // World map before a single hover.
    const combined = path(mount, 'Alpha').getAttribute('d') + ' ' + path(mount, 'Beta').getAttribute('d')
    const maskPaths = [...(mask?.querySelectorAll<SVGPathElement>('[data-svg-map-group-outline-mask-source]') ?? [])]
    expect(maskPaths).toHaveLength(1)
    expect(maskPaths[0].getAttribute('d')).toBe(combined)
    expect(maskPaths[0].getAttribute('fill')).toBe('black')

    const boundaryPaths = [...(outline?.querySelectorAll<SVGPathElement>('[data-svg-map-group-outline-source]') ?? [])]
    expect(boundaryPaths).toHaveLength(1)
    expect(boundaryPaths[0].getAttribute('d')).toBe(combined)
    for (const boundaryPath of boundaryPaths) {
      expect(boundaryPath.getAttribute('fill')).toBe('none')
      expect(boundaryPath.getAttribute('stroke')).toBe('#d4d4d8')
      expect(boundaryPath.getAttribute('stroke-width')).toBe('4px')
      expect(boundaryPath.getAttribute('stroke-linecap')).toBe('round')
      expect(boundaryPath.getAttribute('stroke-linejoin')).toBe('round')
    }
    const outlineDefs = mount.querySelector('defs[data-svg-map-group-outline-defs]')
    expect(outlineDefs?.querySelector('filter, feMorphology, feGaussianBlur')).toBeNull()

    const maskNode = mask
    const boundaryPathNodes = boundaryPaths
    const renderNow = vi.spyOn(controller as unknown as { renderNow: () => void }, 'renderNow')
    const renderCallsBeforeToggle = renderNow.mock.calls.length

    controller.setTransientGroupOutlines(['continent-africa'])
    expect(outline?.getAttribute('visibility')).toBe('visible')
    expect(outline?.getAttribute('opacity')).toBe('1')
    controller.setTransientGroupOutlines([])
    expect(outline?.getAttribute('visibility')).toBe('hidden')
    controller.setTransientGroupOutlines(['continent-africa'])

    expect(mount.querySelector('[data-svg-map-group-outline="continent-africa"]')).toBe(outline)
    expect(maskId ? mount.querySelector('mask#' + maskId) : null).toBe(maskNode)
    const retainedPaths = [...(outline?.querySelectorAll<SVGPathElement>('[data-svg-map-group-outline-source]') ?? [])]
    expect(retainedPaths).toHaveLength(boundaryPathNodes.length)
    retainedPaths.forEach((node, index) => expect(node).toBe(boundaryPathNodes[index]))
    expect(renderNow).toHaveBeenCalledTimes(renderCallsBeforeToggle)
  })

  it('sizes the outer-boundary mask to the group rather than the whole source map', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    path(mount, 'Alpha').setAttribute('d', 'M 10 10 h 10 v 10 h -10 z')
    path(mount, 'Beta').setAttribute('d', 'M 40 20 h 10 v 10 h -10 z')

    // Everything outside a mask region is masked out, so the region only has
    // to cover the group plus a stroke width. Using the full source viewBox
    // made a Continent-sized effect pay a world-sized offscreen raster.
    const boxes: Record<string, DOMRect> = {
      Alpha: { x: 10, y: 10, width: 10, height: 10 } as DOMRect,
      Beta: { x: 40, y: 20, width: 10, height: 10 } as DOMRect,
    }
    // jsdom has no getBBox at all, so it is defined here rather than spied on.
    const prototype = SVGElement.prototype as unknown as { getBBox?: () => DOMRect }
    prototype.getBBox = function (this: SVGElement) {
      return boxes[this.id] ?? ({ x: 0, y: 0, width: 0, height: 0 } as DOMRect)
    }
    try {

      controller.setGroupOutlines([{
        id: 'continent-africa',
        countryIds: ['Alpha', 'Beta'],
        effect: 'outer-boundary',
        stroke: '#d4d4d8',
        strokeWidth: '2px',
      }])

      const outline = mount.querySelector('[data-svg-map-group-outline="continent-africa"]')
      const maskId = outline?.getAttribute('mask')?.match(/^url\(#(.+)\)$/)?.[1]
      const mask = maskId ? mount.querySelector('mask#' + maskId) : null

      // Union of the members is (10,10)-(50,30); the 4px stroke is centred on
      // the boundary, so the region carries 5 units of overscan on each side.
      const region = ['x', 'y', 'width', 'height'].map(name => mask?.getAttribute(name))
      expect(region).toEqual(['5', '5', '50', '30'])
      expect(mount.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 100 50')
    } finally {
      delete prototype.getBBox
    }
  })

  it('updates old and new grouped hover Countries without replacing unrelated persistent presentation', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    path(mount, 'Gamma').setAttribute('d', 'M 20 20 h 10 v 10 h -10 z')
    controller.updateSettings({ hoverHighlight: true, hoverShowName: true, hoverScope: 'group', hoverFill: '#22d3ee' })
    controller.setHoverGroups([
      { id: 'alpha-beta', countryIds: ['Alpha', 'Beta'] },
      { id: 'gamma-delta', countryIds: ['Gamma', 'Delta'] },
    ])
    controller.setGroupOutlines([{ id: 'persistent-gamma', countryIds: ['Gamma'], visible: true }])

    const persistentOutline = mount.querySelector('[data-svg-map-group-outline="persistent-gamma"]')
    const unrelatedFill = path(mount, 'Gamma').style.fill
    const alphaBaseFill = path(mount, 'Alpha').style.fill
    const betaBaseFill = path(mount, 'Beta').style.fill
    const deltaBaseFill = path(mount, 'Delta').style.fill
    expect(persistentOutline).not.toBeNull()

    controller.hoverCountry('Alpha')

    expect(path(mount, 'Alpha').style.fill).toBe('#22d3ee')
    expect(path(mount, 'Beta').style.fill).toBe('#22d3ee')
    expect(label(mount, 'Alpha_label').style.display).toBe('inline')
    expect(label(mount, 'Beta_label').style.display).toBe('inline')
    expect(path(mount, 'Gamma').style.fill).toBe(unrelatedFill)
    expect(mount.querySelector('[data-svg-map-group-outline="persistent-gamma"]') === persistentOutline).toBe(true)

    controller.hoverCountry('Gamma')

    expect(path(mount, 'Alpha').style.fill).toBe(alphaBaseFill)
    expect(path(mount, 'Beta').style.fill).toBe(betaBaseFill)
    expect(label(mount, 'Alpha_label').style.display).toBe('none')
    expect(label(mount, 'Beta_label').style.display).toBe('none')
    expect(path(mount, 'Gamma').style.fill).toBe('#22d3ee')
    expect(path(mount, 'Delta').style.fill).toBe('#22d3ee')
    expect(label(mount, 'Short_label').style.display).toBe('inline')
    expect(label(mount, 'Delta_label').style.display).toBe('inline')
    expect(mount.querySelector('[data-svg-map-group-outline="persistent-gamma"]') === persistentOutline).toBe(true)

    controller.hoverCountry(null)

    expect(path(mount, 'Gamma').style.fill).toBe(unrelatedFill)
    expect(path(mount, 'Delta').style.fill).toBe(deltaBaseFill)
    expect(label(mount, 'Short_label').style.display).toBe('none')
    expect(label(mount, 'Delta_label').style.display).toBe('none')
    expect(mount.querySelector('[data-svg-map-group-outline="persistent-gamma"]') === persistentOutline).toBe(true)
  })

  it('does not reconstruct persistent presentation for an identical controlled hover', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    path(mount, 'Gamma').setAttribute('d', 'M 20 20 h 10 v 10 h -10 z')
    controller.updateSettings({ hoverHighlight: true, hoverScope: 'group' })
    controller.setGroupOutlines([{ id: 'persistent-gamma', countryIds: ['Gamma'], visible: true }])

    controller.hoverCountry('Alpha')
    const persistentOutline = mount.querySelector('[data-svg-map-group-outline="persistent-gamma"]')
    controller.hoverCountry('Alpha')

    expect(mount.querySelector('[data-svg-map-group-outline="persistent-gamma"]') === persistentOutline).toBe(true)
  })

  it('keeps Capital inner-glow geometry connected across ordinary hover and clear', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: MULTIPART_MAP })
    controller.updateSettings({ hoverHighlight: true, hoverFill: '#22d3ee' })
    controller.setCountryInnerGlows({
      Multipart: { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 },
    })
    const filter = mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    const glowFilter = 'url(#' + filter?.getAttribute('id') + ')'
    const source = path(mount, 'Multipart')

    source.dispatchEvent(new Event('pointerenter'))

    // Transient hover fill takes precedence, but the Country keeps carrying
    // its glow filter rather than losing generated geometry.
    expect(source.style.fill).toBe('#22d3ee')
    expect(source.style.getPropertyValue('filter')).toBe(glowFilter)
    expect(filter?.isConnected).toBe(true)

    source.dispatchEvent(new Event('pointerleave'))

    expect(mount.querySelector('[data-svg-map-country-inner-glow-filter]') === filter).toBe(true)
    expect(source.style.getPropertyValue('filter')).toBe(glowFilter)
    expect(filter?.isConnected).toBe(true)
  })

  it('retains outline structure while persistent and transient visibility changes independently', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setGroupOutlines([
      { id: 'selected-alpha', countryIds: ['Alpha'], visible: true, stroke: '#22d3ee' },
      { id: 'hover-beta', countryIds: ['Beta'], stroke: '#facc15' },
    ])

    const selected = mount.querySelector('[data-svg-map-group-outline="selected-alpha"]')
    const selectedFilterId = selected?.getAttribute('filter')?.match(/^url\(#(.+)\)$/)?.[1]
    const selectedFilter = selectedFilterId ? mount.querySelector('#' + selectedFilterId) : null

    controller.setTransientGroupOutlines(['hover-beta'])
    const transient = mount.querySelector('[data-svg-map-group-outline="hover-beta"]')
    const transientFilterId = transient?.getAttribute('filter')?.match(/^url\(#(.+)\)$/)?.[1]
    const transientFilter = transientFilterId ? mount.querySelector('#' + transientFilterId) : null

    expect(transient).not.toBeNull()
    expect(transient?.getAttribute('display')).not.toBe('none')
    expect(selected).not.toBeNull()
    expect(selected?.getAttribute('display')).not.toBe('none')

    controller.setTransientGroupOutlines([])

    expect(mount.querySelector('[data-svg-map-group-outline="hover-beta"]') === transient).toBe(true)
    expect(transient?.getAttribute('display')).toBe('none')
    expect((transientFilterId ? mount.querySelector('#' + transientFilterId) : null) === transientFilter).toBe(true)
    expect(mount.querySelector('[data-svg-map-group-outline="selected-alpha"]') === selected).toBe(true)
    expect(selected?.getAttribute('display')).not.toBe('none')
    expect((selectedFilterId ? mount.querySelector('#' + selectedFilterId) : null) === selectedFilter).toBe(true)

    controller.setTransientGroupOutlines(['hover-beta'])
    expect(mount.querySelector('[data-svg-map-group-outline="hover-beta"]') === transient).toBe(true)
    expect(transient?.getAttribute('display')).not.toBe('none')
  })

  it('applies pending transient visibility when a matching outline is first defined', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    expect(controller.setTransientGroupOutlines([' hover-alpha '])).toEqual({
      activeIds: [],
      unknownIds: ['hover-alpha'],
    })
    controller.setGroupOutlines([{ id: 'hover-alpha', countryIds: ['Alpha'] }])

    const outline = mount.querySelector('[data-svg-map-group-outline="hover-alpha"]')
    expect(outline).not.toBeNull()
    expect(outline?.hasAttribute('display')).toBe(false)
    expect(controller.getVisibleGroupOutlineIds()).toEqual([])
    controller.setTransientGroupOutlines([])
    expect(outline?.getAttribute('display')).toBe('none')
  })

  it('keeps pending transient visibility but drops active visibility on map reload', async () => {
    const { mount, controller } = makeController()
    const definitions = [
      { id: 'hover-alpha', countryIds: ['Alpha'] },
      { id: 'hover-beta', countryIds: ['Beta'] },
    ]
    await controller.load({ markup: TEST_MAP })
    controller.setGroupOutlines(definitions.slice(0, 1))
    expect(controller.setTransientGroupOutlines(['hover-alpha', 'hover-beta'])).toEqual({
      activeIds: ['hover-alpha'],
      unknownIds: ['hover-beta'],
    })

    await controller.load({ markup: TEST_MAP })
    expect(controller.getGroupOutlines()).toEqual([])
    controller.setGroupOutlines(definitions)

    expect(mount.querySelector('[data-svg-map-group-outline="hover-alpha"]')).toBeNull()
    const pendingOutline = mount.querySelector('[data-svg-map-group-outline="hover-beta"]')
    expect(pendingOutline).not.toBeNull()
    expect(pendingOutline?.hasAttribute('display')).toBe(false)
  })

  it('clears pending transient visibility and generated resources when outlines are cleared', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setGroupOutlines([{ id: 'alpha', countryIds: ['Alpha'], visible: true }])
    controller.setTransientGroupOutlines(['hover-beta'])

    expect(controller.clearGroupOutlines()).toEqual({ outlines: [], unknownIds: [] })
    expect(mount.querySelector('[data-svg-map-group-outlines], [data-svg-map-group-outline-defs]')).toBeNull()

    controller.setGroupOutlines([{ id: 'hover-beta', countryIds: ['Beta'] }])
    expect(mount.querySelector('[data-svg-map-group-outline="hover-beta"]')).toBeNull()
  })

  it('releases generated outline layers, filters, and masks on reload and destroy', async () => {
    const { mount, controller } = makeController()
    const definitions = [
      { id: 'alpha', countryIds: ['Alpha'], placement: 'underlay', visible: true },
      { id: 'beta', countryIds: ['Beta'], effect: 'outer-boundary' },
    ] as const
    const selectors = '[data-svg-map-group-outlines], [data-svg-map-group-outline-defs]'
    await controller.load({ markup: TEST_MAP })
    controller.setGroupOutlines(definitions)
    const originalSvg = mount.querySelector('svg')
    expect(originalSvg?.querySelectorAll(selectors)).toHaveLength(3)
    const originalResources = [...mount.querySelectorAll('defs[data-svg-map-group-outline-defs] > [id]')]
    expect(originalResources.map(resource => resource.localName)).toEqual(['filter', 'mask'])

    await controller.load({ markup: TEST_MAP })
    expect(originalSvg?.isConnected).toBe(false)
    expect(originalSvg?.querySelector(selectors)).toBeNull()
    expect(controller.getVisibleGroupOutlineIds()).toEqual([])
    expect(mount.querySelector(selectors)).toBeNull()

    controller.setGroupOutlines(definitions)
    const reloadedSvg = mount.querySelector('svg')
    const reloadedResources = [...mount.querySelectorAll('defs[data-svg-map-group-outline-defs] > [id]')]
    expect(reloadedResources.map(resource => resource.localName)).toEqual(['filter', 'mask'])
    expect(reloadedResources.some(resource => originalResources.some(original => original.id === resource.id))).toBe(false)

    controller.destroy()
    expect(mount.querySelector('svg')).toBeNull()
    expect(reloadedSvg?.querySelector(selectors)).toBeNull()
    expect(reloadedResources.every(resource => resource.parentNode === null)).toBe(true)
  })

  it('rebuilds affected outlines after hidden and muted changes and retains unrelated nodes', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setGroupOutlines([
      { id: 'alpha-beta', countryIds: ['Alpha', 'Beta'], visible: true },
      { id: 'alpha-beta-boundary', countryIds: ['Alpha', 'Beta'], effect: 'outer-boundary' },
      { id: 'gamma', countryIds: ['Gamma'], visible: true },
    ])
    const getAffectedOutline = () => mount.querySelector('[data-svg-map-group-outline="alpha-beta"]')
    const getUnaffectedOutline = () => mount.querySelector('[data-svg-map-group-outline="gamma"]')
    const getBoundaryPath = () => mount.querySelector('[data-svg-map-group-outline="alpha-beta-boundary"] path')
    const unaffected = getUnaffectedOutline()
    const fullBoundary = getBoundaryPath()?.getAttribute('d')
    expect(unaffected).not.toBeNull()
    expect(fullBoundary).toBe('M 10 10 M 40 20')

    const changes = [
      { update: () => controller.setMutedCountries(['Alpha']), includesAlpha: false, boundary: fullBoundary },
      { update: () => controller.clearMutedCountries(), includesAlpha: true, boundary: fullBoundary },
      { update: () => controller.setHiddenCountries(['Alpha']), includesAlpha: false, boundary: 'M 40 20' },
      { update: () => controller.clearHiddenCountries(), includesAlpha: true, boundary: fullBoundary },
    ]
    for (const { update, includesAlpha, boundary } of changes) {
      const before = getAffectedOutline()
      expect(before).not.toBeNull()
      update()

      const after = getAffectedOutline()
      expect(after).not.toBeNull()
      expect(after).not.toBe(before)
      expect(after?.querySelectorAll('[data-svg-map-group-outline-source="Alpha"]')).toHaveLength(includesAlpha ? 1 : 0)
      expect(after?.querySelector('[data-svg-map-group-outline-source="Beta"]')).not.toBeNull()
      expect(getBoundaryPath()?.getAttribute('d')).toBe(boundary)
      expect(getUnaffectedOutline()).toBe(unaffected)
    }
  })

  it('keeps cached outline filters separate from replaceable Country pattern definitions', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setCountryPatterns({
      Alpha: { kind: 'diagonal', baseColor: '#52525b', lineColor: '#27272a' },
    })
    path(mount, 'Gamma').setAttribute('d', 'M 20 20 h 10 v 10 h -10 z')
    controller.setGroupOutlines([{ id: 'persistent-gamma', countryIds: ['Gamma'], visible: true }])

    const outline = mount.querySelector('[data-svg-map-group-outline="persistent-gamma"]')
    const filterId = outline?.getAttribute('filter')?.match(/^url\(#(.+)\)$/)?.[1]
    const filter = filterId ? mount.querySelector('#' + filterId) : null
    expect(filter?.closest('defs')?.hasAttribute('data-svg-map-group-outline-defs')).toBe(true)

    controller.setHighlighted(['Beta'])

    expect(mount.querySelector('[data-svg-map-group-outline="persistent-gamma"]') === outline).toBe(true)
    expect((filterId ? mount.querySelector('#' + filterId) : null) === filter).toBe(true)
    expect(filter?.isConnected).toBe(true)
    expect(mount.querySelector('defs[data-svg-map-country-pattern-defs]')).not.toBeNull()
  })

  it('rebuilds only a structurally changed outline definition', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    const definition = { id: 'selected-alpha', countryIds: ['Alpha'], visible: true, stroke: '#22d3ee', strokeWidth: '2px' }
    controller.setGroupOutlines([definition])
    const before = mount.querySelector('[data-svg-map-group-outline="selected-alpha"]')
    const beforeFilterId = before?.getAttribute('filter')?.match(/^url\(#(.+)\)$/)?.[1]
    const beforeFilter = beforeFilterId ? mount.querySelector('#' + beforeFilterId) : null

    controller.setGroupOutlines([{ ...definition, stroke: '#facc15', strokeWidth: '5px' }])

    const after = mount.querySelector('[data-svg-map-group-outline="selected-alpha"]')
    const afterFilterId = after?.getAttribute('filter')?.match(/^url\(#(.+)\)$/)?.[1]
    const afterFilter = afterFilterId ? mount.querySelector('#' + afterFilterId) : null
    expect(after === before).toBe(false)
    expect(afterFilter === beforeFilter).toBe(false)
    expect(afterFilter?.querySelector('feFlood')?.getAttribute('flood-color')).toBe('#facc15')
    expect(afterFilter?.querySelector('feMorphology')?.getAttribute('radius')).toBe('2.5')
  })

  it('keeps real France outline copies pointer-transparent above authored pointer-events', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: europeSvg })

    controller.setGroupOutlines([{
      id: 'western-europe',
      countryIds: ['France', 'Belgium', 'Netherlands', 'Luxembourg'],
      visible: true,
    }])
    controller.setGroupOutlinesVisible(['western-europe'])

    // JSDOM cannot perform SVG hit testing; this reproduces the browser
    // stacking condition and asserts the generated geometry cannot be a hit.
    expect(path(mount, 'France').getAttribute('pointer-events')).toBe('auto')
    expect(path(mount, 'Belgium').getAttribute('pointer-events')).toBeNull()
    const franceOutline = mount.querySelector<SVGPathElement>('[data-svg-map-group-outline="western-europe"] [data-svg-map-group-outline-source="France"]')
    const belgiumOutline = mount.querySelector<SVGPathElement>('[data-svg-map-group-outline="western-europe"] [data-svg-map-group-outline-source="Belgium"]')
    expect(franceOutline?.getAttribute('pointer-events')).toBe('none')
    expect(franceOutline?.style.getPropertyValue('pointer-events')).toBe('none')
    expect(belgiumOutline?.getAttribute('pointer-events')).toBe('none')
  })

  it('keeps persistent Country edges below transient hover styling and restores them after interaction', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    controller.setGroupOutlines([
      {
        id: 'learning-outline',
        countryIds: ['Alpha'],
        stroke: '#22d3ee',
        strokeWidth: '2px',
        effect: 'outline',
        placement: 'underlay',
        visible: true,
      },
      {
        id: 'learning-halo',
        countryIds: ['Beta'],
        stroke: '#22d3ee',
        strokeWidth: '3px',
        effect: 'halo',
        placement: 'underlay',
        visible: true,
      },
    ])
    controller.updateSettings({
      hoverHighlight: true,
      hoverStroke: '#f4f4f5',
      hoverStrokeWidth: '4px',
    })

    expect(mount.querySelector('[data-svg-map-group-outline="learning-outline"]')).not.toBeNull()
    expect(mount.querySelector('[data-svg-map-group-outline="learning-halo"]')?.getAttribute('data-svg-map-group-outline-effect')).toBe('halo')
    expect(mount.querySelector('feGaussianBlur')).not.toBeNull()
    expect(mount.querySelector('[data-svg-map-group-outlines]')?.compareDocumentPosition(path(mount, 'Alpha'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )

    path(mount, 'Alpha').dispatchEvent(new Event('pointerenter'))
    expect(path(mount, 'Alpha').style.getPropertyValue('stroke')).toBe('#f4f4f5')
    expect(path(mount, 'Alpha').style.getPropertyValue('stroke-width')).toBe('4px')
    expect(mount.querySelector('[data-svg-map-group-outline="learning-outline"]')).not.toBeNull()

    path(mount, 'Alpha').dispatchEvent(new Event('pointerleave'))
    expect(path(mount, 'Alpha').style.getPropertyValue('stroke')).toBe('#252525')
    expect(mount.querySelector('[data-svg-map-group-outline="learning-outline"]')).not.toBeNull()

    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 10, height: 10 })
    enableTaskAssistance(controller, ['Alpha'], [alphaAnchor])
    const taskHit = mount.querySelector<SVGCircleElement>('[data-svg-map-task-hit-target="Alpha"]')
    if (!taskHit) throw new Error('Missing task hit target')
    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointermove', { clientX: 11, clientY: 11 }))
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(mount.querySelector('[data-svg-map-group-outline="learning-outline"]')).not.toBeNull()
    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointerleave'))
    controller.setTaskAssistance(null)
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#737373')
    expect(mount.querySelector('[data-svg-map-group-outline="learning-outline"]')).not.toBeNull()

    controller.setMutedCountries(['Alpha'])
    expect(mount.querySelector('[data-svg-map-group-outline="learning-outline"] [data-svg-map-group-outline-source="Alpha"]')).toBeNull()
    controller.clearMutedCountries()
    expect(mount.querySelector('[data-svg-map-group-outline="learning-outline"] [data-svg-map-group-outline-source="Alpha"]')).not.toBeNull()
  })

  it('projects outline copies through authored ancestor transforms without double-applying path transforms', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TRANSFORMED_MAP })

    controller.setGroupOutlines([{
      id: 'transformed-outline',
      countryIds: ['Transformed', 'Plain'],
      visible: true,
    }])
    controller.setGroupOutlinesVisible(['transformed-outline'])

    const outline = mount.querySelector('[data-svg-map-group-outline="transformed-outline"]')
    const transformed = outline?.querySelector<SVGPathElement>('[data-svg-map-group-outline-source="Transformed"]')
    const plain = outline?.querySelector<SVGPathElement>('[data-svg-map-group-outline-source="Plain"]')
    expect(transformed?.getAttribute('transform')).toBe('matrix(3 0 0 3 16 32)')
    expect(plain?.getAttribute('transform')).toBe('matrix(3 0 0 3 10 20)')
    expect(transformed?.getAttribute('pointer-events')).toBe('none')
    expect(plain?.getAttribute('pointer-events')).toBe('none')
    expect(mount.querySelector('[data-svg-map-group-outlines]')?.getAttribute('pointer-events')).toBe('none')
  })

  it('projects real Oceania outlines through the authored country transform', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: oceaniaSvg })

    controller.setGroupOutlines([{
      id: 'australia-new-zealand',
      countryIds: ['Australia', 'New_Zealand'],
      stroke: '#22d3ee',
      strokeWidth: '2px',
      visible: true,
    }])
    controller.setGroupOutlinesVisible(['australia-new-zealand'])

    const outline = mount.querySelector('[data-svg-map-group-outline="australia-new-zealand"]')
    expect(outline?.querySelector('[data-svg-map-group-outline-source="Australia"]')?.getAttribute('transform'))
      .toBe('matrix(3.15 0 0 3.15 -2103.5 -733.25)')
    expect(outline?.querySelector('[data-svg-map-group-outline-source="New_Zealand"]')?.getAttribute('transform'))
      .toBe('matrix(3.15 0 0 3.15 -2103.5 -733.25)')
    expect(outline?.querySelector('[data-svg-map-group-outline-source="Australia_wrap"]')?.getAttribute('transform'))
      .toBe('matrix(3.15 0 0 3.15 718.648 -733.25)')
    expect(outline?.querySelectorAll('[data-svg-map-group-outline-source]')).toHaveLength(4)
    expect([...outline?.querySelectorAll<SVGPathElement>('[data-svg-map-group-outline-source]') ?? []]
      .every(element => element.getAttribute('pointer-events') === 'none'))
      .toBe(true)
  })
})

function taskAnchor(sourceSvgId: string, sourceFingerprint: string, point?: { x: number; y: number }) {
  return {
    sourceSvgId,
    kind: point ? 'multi-dot-representative' as const : 'single-dot' as const,
    sourceFingerprint,
    ...(point ? { point } : {}),
  }
}

const alphaAnchor = taskAnchor('Alpha', 'M 10 10')
const betaAnchor = taskAnchor('Beta', 'M 40 20')

function enableTaskAssistance(
  controller: SvgMapController,
  answerSelectionIds: readonly string[] = ['Alpha'],
  learningAnchors = [alphaAnchor],
  taskTargetId: string | null = null,
): void {
  controller.setCountryClickHandler(() => undefined)
  controller.setTaskAssistance({ answerSelectionIds, taskTargetId, learningAnchors })
}

describe('SvgMapController task assistance', () => {
  it('does not augment ordinary selectable or highlighted maps', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    controller.setSelectableCountries(['Alpha'])
    controller.setHighlighted(['Alpha'])

    expect(mount.querySelector('[data-svg-map-task-target]')).toBeNull()
    expect(mount.querySelector('[data-svg-map-tiny-marker]')).toBeNull()
  })

  it('uses explicit task candidates with visible rest markers and screen-space sizing', async () => {
    const first = makeController()
    await first.controller.load({ markup: TEST_MAP })
    setBBox(first.mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    setSvgRect(first.mount, { width: 100, height: 50 })
    enableTaskAssistance(first.controller)

    const scaledMarkup = TEST_MAP.replace('viewBox="0 0 100 50"', 'viewBox="0 0 1000 500"')
    const second = makeController()
    await second.controller.load({ markup: scaledMarkup })
    setBBox(second.mount, 'Alpha', { x: 100, y: 100, width: 2, height: 2 })
    setSvgRect(second.mount, { width: 100, height: 50 })
    enableTaskAssistance(second.controller)

    const firstMarker = first.mount.querySelector<SVGCircleElement>('[data-svg-map-task-marker="Alpha"]')
    const firstHit = first.mount.querySelector<SVGCircleElement>('[data-svg-map-task-hit-target="Alpha"]')
    const secondMarker = second.mount.querySelector<SVGCircleElement>('[data-svg-map-task-marker="Alpha"]')
    const secondHit = second.mount.querySelector<SVGCircleElement>('[data-svg-map-task-hit-target="Alpha"]')
    if (!firstMarker || !firstHit || !secondMarker || !secondHit) throw new Error('Missing task assistance geometry')

    expect(first.mount.querySelector('[data-svg-map-task-interaction-point="Alpha:0"]')?.getAttribute('visibility')).toBe('visible')
    expect(Number(firstMarker.getAttribute('r'))).toBeCloseTo(5.5)
    expect(Number(firstHit.getAttribute('r'))).toBeCloseTo(12)
    expect(Number(secondMarker.getAttribute('r')) * 0.1).toBeCloseTo(Number(firstMarker.getAttribute('r')))
    expect(Number(secondHit.getAttribute('r')) * 0.1).toBeCloseTo(Number(firstHit.getAttribute('r')))
  })

  it('derives compact task candidates without per-Country anchor metadata', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    setBBox(mount, 'Beta', { x: 40, y: 20, width: 2, height: 2 })
    controller.setCountryClickHandler(() => undefined)
    controller.setTaskAssistance({ answerSelectionIds: ['Alpha', 'Beta'] })

    expect(mount.querySelectorAll('[data-svg-map-tiny-hit-target]')).toHaveLength(2)
    expect(mount.querySelectorAll('[data-svg-map-tiny-marker]')).toHaveLength(2)
  })

  it('uses one authored synthetic point through the native task-point pipeline', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 30, height: 20 })
    setBBox(mount, 'Beta', { x: 40, y: 20, width: 2, height: 2 })
    setSvgRect(mount, { width: 100, height: 50 })
    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setTaskAssistance({
      answerSelectionIds: ['Alpha', 'Beta'],
      syntheticDots: [{
        sourceSvgId: 'Alpha',
        sourceFingerprint: getSyntheticDotSourceFingerprint('M 10 10'),
        point: { x: 20, y: 20 },
      }],
    })

    const synthetic = mount.querySelector<SVGCircleElement>('[data-svg-map-task-interaction-marker="Alpha:0"]')
    const native = mount.querySelector<SVGCircleElement>('[data-svg-map-task-interaction-marker="Beta:0"]')
    const svg = mount.querySelector<SVGSVGElement>('svg')
    if (!synthetic || !native || !svg) throw new Error('Missing synthetic/native task point')
    expect(synthetic.getAttribute('cx')).toBe('20')
    expect(synthetic.parentElement?.getAttribute('data-svg-map-task-interaction-source')).toBe('synthetic')
    expect(synthetic.parentElement?.getAttribute('visibility')).toBe('visible')
    expect(Number(synthetic.getAttribute('r'))).toBe(Number(native.getAttribute('r')))

    svg.dispatchEvent(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true }))
    expect(Number(synthetic.getAttribute('r'))).toBeGreaterThan(Number(native.getAttribute('r')))
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#22d3ee')
    svg.dispatchEvent(new MouseEvent('click', { clientX: 20, clientY: 20, bubbles: true }))
    expect(clicked).toEqual(['Alpha'])

    svg.dispatchEvent(new MouseEvent('pointerleave', { bubbles: true }))
    expect(Number(synthetic.getAttribute('r'))).toBe(Number(native.getAttribute('r')))
    controller.setTaskAssistance(null)
    expect(mount.querySelector('[data-svg-map-task-interaction-marker="Alpha:0"]')).toBeNull()
  })

  it('does not derive extra component points when a synthetic dot is configured', async () => {
    const { mount, controller } = makeController()
    const distributedMap = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g><path id="Alpha" d="M 10 10 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0 M 40 20 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0"/><text id="Alpha_label">ALPHA</text></g>
      </svg>`
    await controller.load({ markup: distributedMap })
    setBBox(mount, 'Alpha', { x: 9, y: 9, width: 33, height: 13 })
    controller.setCountryClickHandler(() => undefined)
    controller.setTaskAssistance({
      answerSelectionIds: ['Alpha'],
      syntheticDots: [{
        sourceSvgId: 'Alpha',
        sourceFingerprint: getSyntheticDotSourceFingerprint('M 10 10 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0 M 40 20 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0'),
        point: { x: 40, y: 20 },
      }],
    })

    expect(mount.querySelectorAll('[data-svg-map-task-interaction-marker="Alpha:0"]')).toHaveLength(1)
    expect(mount.querySelector('[data-svg-map-task-interaction-marker="Alpha:1"]')).toBeNull()
  })

  it('removes synthetic task points when a Country is hidden or leaves the candidate scope', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    controller.setCountryClickHandler(() => undefined)
    const syntheticDot = {
      sourceSvgId: 'Alpha',
      sourceFingerprint: getSyntheticDotSourceFingerprint('M 10 10'),
      point: { x: 20, y: 20 },
    }
    controller.setTaskAssistance({ answerSelectionIds: ['Alpha'], syntheticDots: [syntheticDot] })
    expect(mount.querySelector('[data-svg-map-task-interaction-marker="Alpha:0"]')).not.toBeNull()

    controller.setHiddenCountries(['Alpha'])
    expect(mount.querySelector('[data-svg-map-task-interaction-marker="Alpha:0"]')).toBeNull()
    controller.clearHiddenCountries()
    expect(mount.querySelector('[data-svg-map-task-interaction-marker="Alpha:0"]')).not.toBeNull()

    controller.setTaskAssistance({ answerSelectionIds: ['Beta'], syntheticDots: [syntheticDot] })
    expect(mount.querySelector('[data-svg-map-task-interaction-marker="Alpha:0"]')).toBeNull()
  })

  it('uses a synthetic point as the singular representative task target', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setTaskAssistance({
      taskTargetId: 'Alpha',
      syntheticDots: [{
        sourceSvgId: 'Alpha',
        sourceFingerprint: getSyntheticDotSourceFingerprint('M 10 10'),
        point: { x: 20, y: 20 },
      }],
    })

    const target = mount.querySelector<SVGCircleElement>('[data-svg-map-task-representative-target="Alpha"] [data-svg-map-task-marker="Alpha"]')
    expect(target?.getAttribute('cx')).toBe('20')
    expect(mount.querySelectorAll('[data-svg-map-task-representative-target="Alpha"]')).toHaveLength(1)
    expect(mount.querySelector('[data-svg-map-task-interaction-marker="Alpha:0"]')).toBeNull()
  })

  it('uses transformed source geometry for generated placement and real pointer hover', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    const alpha = path(mount, 'Alpha')
    const sourceToMap = { a: 2, b: 0, c: 0, d: 2, e: 20, f: 5 }
    Object.defineProperty(alpha, 'getCTM', { configurable: true, value: () => sourceToMap })
    Object.defineProperty(alpha, 'getScreenCTM', { configurable: true, value: () => sourceToMap })
    controller.setCountryClickHandler(() => undefined)
    controller.setTaskAssistance({ answerSelectionIds: ['Alpha'] })

    const marker = mount.querySelector<SVGCircleElement>('[data-svg-map-tiny-marker="Alpha"]')
    const hit = mount.querySelector<SVGCircleElement>('[data-svg-map-tiny-hit-target="Alpha"]')
    if (!marker || !hit) throw new Error('Missing transformed task geometry')
    expect(marker.getAttribute('cx')).toBe('42')
    expect(marker.getAttribute('cy')).toBe('27')

    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointermove', { clientX: 42, clientY: 27 }))
    expect(Number(marker.getAttribute('r'))).toBeCloseTo(6.875)
    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointerleave'))
    expect(Number(marker.getAttribute('r'))).toBeCloseTo(5.5)
  })

  it('keeps task targets through zoom and resize without remounting the SVG', async () => {
    const originalResizeObserver = globalThis.ResizeObserver
    const resizeState: { callback: ResizeObserverCallback | null } = { callback: null }
    class TestResizeObserver {
      constructor(callback: ResizeObserverCallback) { resizeState.callback = callback }
      observe() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = TestResizeObserver as unknown as typeof ResizeObserver

    try {
      const { mount, controller } = makeController()
      await controller.load({ markup: TEST_MAP })
      setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
      setSvgRect(mount, { width: 100, height: 50 })
      enableTaskAssistance(controller)
      const svg = mount.querySelector('svg')
      const marker = mount.querySelector<SVGCircleElement>('[data-svg-map-task-marker="Alpha"]')
      const hit = mount.querySelector<SVGCircleElement>('[data-svg-map-task-hit-target="Alpha"]')
      const triggerResize = resizeState.callback
      if (!svg || !marker || !hit || !triggerResize) throw new Error('Missing resize test geometry')

      controller.setZoomArea(['Alpha'], 0)
      controller.resetZoom()
      setSvgRect(mount, { width: 200, height: 100 })
      triggerResize([], {} as ResizeObserver)

      expect(mount.querySelector('svg')).toBe(svg)
      expect(Number(marker.getAttribute('r'))).toBeCloseTo(2.75)
      expect(Number(hit.getAttribute('r'))).toBeCloseTo(6)
    } finally {
      globalThis.ResizeObserver = originalResizeObserver
    }
  })

  it('keeps persistent target emphasis separate from generic highlight and task hover', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    setBBox(mount, 'Beta', { x: 40, y: 20, width: 2, height: 2 })
    setSvgRect(mount, { width: 100, height: 50 })
    enableTaskAssistance(controller, ['Alpha', 'Beta'], [alphaAnchor, betaAnchor], 'Alpha')

    const alphaMarker = mount.querySelector<SVGCircleElement>('[data-svg-map-task-marker="Alpha"]')
    const alphaHit = mount.querySelector<SVGCircleElement>('[data-svg-map-task-hit-target="Alpha"]')
    const betaMarker = mount.querySelector<SVGCircleElement>('[data-svg-map-task-marker="Beta"]')
    if (!alphaMarker || !alphaHit || !betaMarker) throw new Error('Missing task target geometry')
    expect(Number(alphaMarker.getAttribute('r'))).toBeCloseTo(5.5)
    expect(mount.querySelector('[data-svg-map-task-representative-target="Alpha"]')?.getAttribute('visibility')).toBe('visible')

    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointermove', { clientX: 11, clientY: 11 }))
    expect(Number(alphaMarker.getAttribute('r'))).toBeCloseTo(6.875)
    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointerleave'))
    expect(Number(alphaMarker.getAttribute('r'))).toBeCloseTo(5.5)

    controller.setTaskAssistance({ answerSelectionIds: ['Alpha', 'Beta'], taskTargetId: 'Beta', learningAnchors: [alphaAnchor, betaAnchor] })
    expect(mount.querySelector('[data-svg-map-task-representative-target="Alpha"]')).toBeNull()
    expect(Number(betaMarker.getAttribute('r'))).toBeCloseTo(5.5)
  })

  it('grows on task hover even when generic hover styling is disabled and honors reduced motion', async () => {
    const matchMediaDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia')
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true }) })
    try {
      const { mount, controller } = makeController()
      await controller.load({ markup: TEST_MAP })
      setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
      enableTaskAssistance(controller)
      const marker = mount.querySelector<SVGCircleElement>('[data-svg-map-task-marker="Alpha"]')
      const hit = mount.querySelector<SVGCircleElement>('[data-svg-map-task-hit-target="Alpha"]')
      if (!marker || !hit) throw new Error('Missing reduced-motion task geometry')

      mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointermove', { clientX: 11, clientY: 11 }))
      expect(Number(marker.getAttribute('r'))).toBeCloseTo(6.875)
      expect(marker.style.getPropertyValue('transition')).toBe('none')
    } finally {
      if (matchMediaDescriptor) Object.defineProperty(window, 'matchMedia', matchMediaDescriptor)
      else Reflect.deleteProperty(window, 'matchMedia')
    }
  })

  it('routes task hover and forgiving clicks once without changing generic hover state', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    controller.setCountryHoverHandler(() => undefined)
    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setCountryColors({ Alpha: '#B5A678' })
    controller.setCountryInnerGlows({ Alpha: { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 } })
    controller.setTaskAssistance({ answerSelectionIds: ['Alpha'], learningAnchors: [alphaAnchor] })
    const persistentGlow = mount.querySelector('[data-svg-map-country-inner-glow-filter]')
    const marker = mount.querySelector<SVGCircleElement>('[data-svg-map-task-marker="Alpha"]')
    const hit = mount.querySelector<SVGCircleElement>('[data-svg-map-task-hit-target="Alpha"]')
    if (!marker || !hit) throw new Error('Missing task target geometry')

    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointermove', { clientX: 11, clientY: 11 }))
    expect(Number(marker.getAttribute('r'))).toBeCloseTo(6.875)
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(mount.querySelector('[data-svg-map-country-inner-glow-filter]')).toBe(persistentGlow)
    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('click', { clientX: 11, clientY: 11 }))
    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('click', { clientX: 11, clientY: 11 }))
    expect(clicked).toEqual(['Alpha', 'Alpha'])
    mount.querySelector('svg')?.dispatchEvent(new MouseEvent('pointerleave'))
    expect(mount.querySelector('[data-svg-map-task-representative-target="Alpha"]')).toBeNull()
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#B5A678')
    expect(mount.querySelector('[data-svg-map-country-inner-glow-filter]')).toBe(persistentGlow)
  })

  it('uses a bounded tiny halo locally and leaves ordinary source geometry selectable outside it', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    setBBox(mount, 'Beta', { x: 14, y: 10, width: 20, height: 15 })
    Object.defineProperty(mount.querySelector('svg'), 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 0, top: 0, width: 100, height: 50, right: 100, bottom: 50 }),
    })
    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setTaskAssistance({ answerSelectionIds: ['Alpha', 'Beta'], learningAnchors: [alphaAnchor] })
    const svg = mount.querySelector<SVGSVGElement>('svg')
    if (!svg) throw new Error('Missing task map SVG')

    svg.dispatchEvent(new MouseEvent('click', { clientX: 20, clientY: 18 }))
    expect(clicked).toEqual(['Alpha'])
    svg.dispatchEvent(new MouseEvent('click', { clientX: 32, clientY: 20 }))
    expect(clicked).toEqual(['Alpha', 'Beta'])
  })

  it('lets a bounded tiny interaction region win over overlapping source geometry and keeps hover equal to click', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    setBBox(mount, 'Beta', { x: 14, y: 10, width: 20, height: 15 })
    setSvgRect(mount, { width: 100, height: 50 })
    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setTaskAssistance({ answerSelectionIds: ['Alpha', 'Beta'] })
    const svg = mount.querySelector<SVGSVGElement>('svg')
    if (!svg) throw new Error('Missing task map SVG')

    svg.dispatchEvent(new MouseEvent('pointermove', { clientX: 20, clientY: 18, bubbles: true }))
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#737373')

    svg.dispatchEvent(new MouseEvent('click', { clientX: 20, clientY: 18, bubbles: true }))
    expect(clicked).toEqual(['Alpha'])

    svg.dispatchEvent(new MouseEvent('pointermove', { clientX: 30, clientY: 20, bubbles: true }))
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#737373')
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#22d3ee')
    svg.dispatchEvent(new MouseEvent('click', { clientX: 30, clientY: 20, bubbles: true }))
    expect(clicked).toEqual(['Alpha', 'Beta'])
  })

  it('derives multiple local interaction points for one distributed Country', async () => {
    const { mount, controller } = makeController()
    const distributedMap = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g><path id="Micronesia" d="M 10 10 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0 M 40 20 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0"/><text id="Micronesia_label">MICRONESIA</text></g>
      </svg>`
    await controller.load({ markup: distributedMap })
    setBBox(mount, 'Micronesia', { x: 9, y: 9, width: 33, height: 13 })
    setSvgRect(mount, { width: 100, height: 50 })
    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setTaskAssistance({ answerSelectionIds: ['Micronesia'] })
    const svg = mount.querySelector<SVGSVGElement>('svg')
    const markers = [...mount.querySelectorAll<SVGCircleElement>('[data-svg-map-tiny-marker="Micronesia"]')]
    if (!svg || markers.length !== 2) throw new Error('Missing distributed Country interaction points')

    const rings = [...mount.querySelectorAll<SVGCircleElement>('[data-svg-map-task-interaction-ring="Micronesia:0"], [data-svg-map-task-interaction-ring="Micronesia:1"]')]
    svg.dispatchEvent(new MouseEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true }))
    expect(markers.map(marker => marker.parentElement?.getAttribute('visibility'))).toEqual(['visible', 'visible'])
    expect(rings.map(ring => ring.getAttribute('opacity'))).toEqual(['0.85', '0'])
    expect(Number(markers[0].getAttribute('r'))).toBeGreaterThan(0)
    svg.dispatchEvent(new MouseEvent('click', { clientX: 10, clientY: 10, bubbles: true }))
    expect(clicked).toEqual(['Micronesia'])

    svg.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 20, bubbles: true }))
    expect(markers.map(marker => marker.parentElement?.getAttribute('visibility'))).toEqual(['visible', 'visible'])
    expect(rings.map(ring => ring.getAttribute('opacity'))).toEqual(['0', '0.85'])
    svg.dispatchEvent(new MouseEvent('click', { clientX: 40, clientY: 20, bubbles: true }))
    expect(clicked).toEqual(['Micronesia', 'Micronesia'])
  })

  it('keeps a distributed Country task target on one representative learning anchor', async () => {
    const { mount, controller } = makeController()
    const distributedMap = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <g><path id="Micronesia" d="M 10 10 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0 M 40 20 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0"/><text id="Micronesia_label">MICRONESIA</text></g>
      </svg>`
    await controller.load({ markup: distributedMap })
    const fingerprint = 'M 10 10 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0 M 40 20 m -1 0 a 1 1 0 1 0 2 0 a 1 1 0 1 0 -2 0'
    setBBox(mount, 'Micronesia', { x: 9, y: 9, width: 33, height: 13 })
    controller.setTaskAssistance({
      taskTargetId: 'Micronesia',
      learningAnchors: [{
        sourceSvgId: 'Micronesia',
        kind: 'multi-dot-representative',
        sourceFingerprint: fingerprint,
        point: { x: 40, y: 20 },
      }],
    })

    expect(mount.querySelectorAll('[data-svg-map-task-target="Micronesia"]')).toHaveLength(1)
    expect(mount.querySelectorAll('[data-svg-map-tiny-marker="Micronesia"]')).toHaveLength(1)
    expect(mount.querySelector<SVGCircleElement>('[data-svg-map-task-marker="Micronesia"]')?.getAttribute('cx')).toBe('40')
  })

  it('uses the nearest eligible anchor, respects hidden countries, and removes task state', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    setBBox(mount, 'Alpha', { x: 10, y: 10, width: 2, height: 2 })
    setBBox(mount, 'Beta', { x: 14, y: 10, width: 2, height: 2 })
    Object.defineProperty(mount.querySelector('svg'), 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 0, top: 0, width: 100, height: 50, right: 100, bottom: 50 }),
    })
    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setTaskAssistance({ answerSelectionIds: ['Alpha', 'Beta'], learningAnchors: [alphaAnchor, betaAnchor] })
    const svg = mount.querySelector<SVGSVGElement>('svg')
    if (!svg) throw new Error('Missing task map SVG')
    svg.dispatchEvent(new MouseEvent('click', { clientX: 16, clientY: 11 }))
    expect(clicked).toEqual(['Beta'])

    controller.setHiddenCountries(['Alpha'])
    expect(mount.querySelector('[data-svg-map-task-target="Alpha"]')).toBeNull()
    controller.setTaskAssistance(null)
    expect(mount.querySelector('[data-svg-map-task-target]')).toBeNull()
  })

  it('hides Countries and suppresses their hover and click interaction', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.updateSettings({ hoverHighlight: true, hoverShowName: true })
    const clicked: string[] = []
    const hovered: Array<string | null> = []
    controller.setCountryClickHandler(id => clicked.push(id))
    controller.setCountryHoverHandler(id => hovered.push(id))

    expect(controller.setHiddenCountries(['Alpha', 'Missing'])).toEqual({
      activeIds: ['Alpha'],
      unknownIds: ['Missing'],
    })
    expect(controller.getHiddenCountryIds()).toEqual(['Alpha'])
    expect(path(mount, 'Alpha').style.getPropertyValue('visibility')).toBe('hidden')
    expect(path(mount, 'Alpha').style.getPropertyValue('pointer-events')).toBe('none')
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('none')

    path(mount, 'Alpha').dispatchEvent(new Event('pointerenter'))
    path(mount, 'Alpha').dispatchEvent(new MouseEvent('click'))
    controller.hoverCountry('Alpha', true)
    expect(clicked).toEqual([])
    expect(hovered).toEqual([])
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('none')

    controller.clearHiddenCountries()
    expect(path(mount, 'Alpha').style.getPropertyValue('visibility')).toBe('')
    path(mount, 'Alpha').dispatchEvent(new MouseEvent('click'))
    expect(clicked).toEqual(['Alpha'])
  })

  it('dispatches generic country clicks and supports removing the handler', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    const clicked: string[] = []
    controller.setCountryClickHandler(id => clicked.push(id))
    path(mount, 'Alpha').dispatchEvent(new MouseEvent('click'))
    expect(clicked).toEqual(['Alpha'])

    controller.setCountryClickHandler(null)
    path(mount, 'Beta').dispatchEvent(new MouseEvent('click'))
    expect(clicked).toEqual(['Alpha'])
  })

  it('keeps pointer and group hover identity when Country hover styling is disabled', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setCountryColors({ Alpha: '#16a34a' })
    controller.setHoverGroups([{ id: 'alpha-beta', countryIds: ['Alpha', 'Beta'] }])
    controller.updateSettings({
      hoverHighlight: false,
      hoverShowName: false,
      hoverScope: 'group',
      hoverFill: '#22d3ee',
      hoverStroke: '#d4d4d8',
      hoverStrokeWidth: '4px',
    })
    const originalStyles = ['Alpha', 'Beta'].map(id => ({
      fill: path(mount, id).style.getPropertyValue('fill'),
      stroke: path(mount, id).style.getPropertyValue('stroke'),
      strokeWidth: path(mount, id).style.getPropertyValue('stroke-width'),
    }))
    const hoverState = controller as unknown as {
      hoveredCountryId: string | null
      hoveredIds: Set<string>
    }
    const hovered: Array<string | null> = []
    controller.setCountryHoverHandler(id => hovered.push(id))

    path(mount, 'Alpha').dispatchEvent(new Event('pointerenter'))

    expect(hoverState.hoveredCountryId).toBe('Alpha')
    expect([...hoverState.hoveredIds]).toEqual(['Alpha', 'Beta'])
    expect(hovered).toEqual(['Alpha'])
    expect(['Alpha', 'Beta'].map(id => ({
      fill: path(mount, id).style.getPropertyValue('fill'),
      stroke: path(mount, id).style.getPropertyValue('stroke'),
      strokeWidth: path(mount, id).style.getPropertyValue('stroke-width'),
    }))).toEqual(originalStyles)

    path(mount, 'Alpha').dispatchEvent(new Event('pointerleave'))
    expect(hoverState.hoveredCountryId).toBeNull()
    expect(hoverState.hoveredIds.size).toBe(0)
    expect(hovered).toEqual(['Alpha', null])
  })

  it('is disabled by default and supports independent single hover effects', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    const alpha = path(mount, 'Alpha')

    alpha.dispatchEvent(new Event('pointerenter'))
    expect(alpha.style.getPropertyValue('fill')).toBe('#737373')

    controller.updateSettings({ hoverHighlight: true, hoverShowName: true })
    alpha.dispatchEvent(new Event('pointerenter'))
    expect(alpha.style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('inline')
    const beta = path(mount, 'Beta')
    beta.dispatchEvent(new Event('pointerenter'))
    expect(beta.style.getPropertyValue('fill')).toBe('#22d3ee')
    alpha.dispatchEvent(new Event('pointerleave'))
    expect(alpha.style.getPropertyValue('fill')).toBe('#737373')
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('none')
  })

  it('reports pointer hover changes without coupling them to controller-driven hover', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.updateSettings({ hoverHighlight: true })

    const hovered: Array<string | null> = []
    controller.setCountryHoverHandler(id => hovered.push(id))

    path(mount, 'Alpha').dispatchEvent(new Event('pointerenter'))
    controller.hoverCountry('Beta')
    path(mount, 'Alpha').dispatchEvent(new Event('pointerleave'))
    path(mount, 'Beta').dispatchEvent(new Event('pointerleave'))

    expect(hovered).toEqual(['Alpha', null])
  })

  it('uses unions for overlapping groups and falls back for ungrouped countries', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    const result = controller.setHoverGroups([
      { id: 'first', countryIds: ['Alpha', 'Beta', 'Unknown'] },
      { id: 'second', countryIds: ['Alpha', 'Gamma'] },
    ])
    expect(result.unknownIds).toEqual(['Unknown'])
    expect(controller.getHoverGroups()).toEqual([
      { id: 'first', countryIds: ['Alpha', 'Beta'] },
      { id: 'second', countryIds: ['Alpha', 'Gamma'] },
    ])

    controller.updateSettings({ hoverHighlight: true, hoverShowName: true, hoverScope: 'group' })
    path(mount, 'Alpha').dispatchEvent(new Event('pointerenter'))
    for (const id of ['Alpha', 'Beta', 'Gamma']) {
      expect(path(mount, id).style.getPropertyValue('fill')).toBe('#22d3ee')
    }
    expect(path(mount, 'Delta').style.getPropertyValue('fill')).toBe('#737373')
    expect(label(mount, 'Short_label').style.getPropertyValue('display')).toBe('inline')

    path(mount, 'Alpha').dispatchEvent(new Event('pointerleave'))
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#737373')
    path(mount, 'Delta').dispatchEvent(new Event('pointerenter'))
    expect(path(mount, 'Delta').style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#737373')
  })

  it('restricts hover effects and group activation to an allowlist', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setHoverGroups([{ id: 'pair', countryIds: ['Alpha', 'Beta'] }])
    controller.updateSettings({ hoverHighlight: true, hoverShowName: true, hoverScope: 'group' })
    const hovered: Array<string | null> = []
    controller.setCountryHoverHandler(id => hovered.push(id))

    expect(controller.setHoverableCountries(['Alpha', 'Missing'])).toEqual({
      activeIds: ['Alpha'],
      unknownIds: ['Missing'],
    })

    path(mount, 'Alpha').dispatchEvent(new Event('pointerenter'))
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('inline')
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#737373')
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('none')

    path(mount, 'Beta').dispatchEvent(new Event('pointerenter'))
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#737373')
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('none')
    expect(hovered).toEqual(['Alpha', null])

    controller.hoverCountry('Beta', true)
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('none')

    controller.resetHoverableCountries()
    path(mount, 'Beta').dispatchEvent(new Event('pointerenter'))
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#22d3ee')
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('inline')
  })

  it('de-emphasizes muted countries without overwriting semantic colors', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    expect(controller.setMutedCountries(['Beta', 'Missing'])).toEqual({
      activeIds: ['Beta'],
      unknownIds: ['Missing'],
    })
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#303036')

    controller.setCountryColors({ Beta: '#22c55e' })
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#303036')
    expect(path(mount, 'Beta').style.getPropertyValue('filter')).toBe('')

    controller.clearMutedCountries()
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#22c55e')
    expect(path(mount, 'Beta').style.getPropertyValue('filter')).toBe('')
  })

  it('allows controller-driven hover with an explicit name-visibility choice', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })

    controller.hoverCountry('Alpha', true)
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('inline')
    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#737373')

    controller.hoverCountry('Alpha', false)
    expect(label(mount, 'Alpha_label').style.getPropertyValue('display')).toBe('none')

    controller.setHoverGroups([{ id: 'pair', countryIds: ['Alpha', 'Beta'] }])
    controller.updateSettings({ hoverScope: 'group' })
    controller.hoverCountry('Alpha', true)
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('inline')
    controller.hoverCountry(null)
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('none')
  })

  it('uses configured hover name visibility when controller-driven hover does not override it', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setHoverGroups([{ id: 'pair', countryIds: ['Alpha', 'Beta'] }])
    controller.updateSettings({ hoverHighlight: true, hoverShowName: true, hoverScope: 'group' })

    controller.hoverCountry('Alpha')
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('inline')

    controller.updateSettings({ hoverShowName: false })
    controller.hoverCountry('Alpha')
    expect(label(mount, 'Beta_label').style.getPropertyValue('display')).toBe('none')
  })

  it('preserves semantic fills and applies a neutral outline during hover', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setCountryColors({ Alpha: '#d97706' })
    controller.updateSettings({
      hoverHighlight: true,
      hoverStroke: '#d4d4d8',
      hoverStrokeWidth: '2px',
    })

    path(mount, 'Alpha').dispatchEvent(new Event('pointerenter'))

    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#d97706')
    expect(path(mount, 'Alpha').style.getPropertyValue('stroke')).toBe('#d4d4d8')
    expect(path(mount, 'Alpha').style.getPropertyValue('stroke-width')).toBe('2px')
  })

  it('preserves each semantic fill and outlines every Country in grouped hover', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.setCountryColors({ Alpha: '#92400e', Beta: '#22c55e' })
    controller.setHoverGroups([{ id: 'pair', countryIds: ['Alpha', 'Beta'] }])
    controller.updateSettings({
      hoverHighlight: true,
      hoverScope: 'group',
      hoverStroke: '#d4d4d8',
      hoverStrokeWidth: '2px',
    })

    path(mount, 'Alpha').dispatchEvent(new Event('pointerenter'))

    for (const [id, fill] of [['Alpha', '#92400e'], ['Beta', '#22c55e']] as const) {
      expect(path(mount, id).style.getPropertyValue('fill')).toBe(fill)
      expect(path(mount, id).style.getPropertyValue('stroke')).toBe('#d4d4d8')
      expect(path(mount, id).style.getPropertyValue('stroke-width')).toBe('2px')
    }
  })

  it('applies visual overrides immediately and cleans up on destroy', async () => {
    const { mount, controller } = makeController()
    await controller.load({ markup: TEST_MAP })
    controller.updateSettings({
      countryFill: '#111111',
      countryStroke: '#eeeeee',
      countryStrokeWidth: '1.05px',
      labelFill: '#ffffff',
      highlightFill: '#ff0000',
      transitionMs: -10,
    })
    controller.setHighlighted(['Alpha'])

    expect(path(mount, 'Alpha').style.getPropertyValue('fill')).toBe('#ff0000')
    expect(path(mount, 'Beta').style.getPropertyValue('fill')).toBe('#111111')
    expect(path(mount, 'Beta').style.getPropertyValue('stroke')).toBe('#eeeeee')
    expect(path(mount, 'Beta').style.getPropertyValue('stroke-width')).toBe('1.05px')
    expect(path(mount, 'Alpha').style.getPropertyValue('stroke-width')).toBe('')
    expect(label(mount, 'Alpha_label').querySelector('tspan')?.style.getPropertyValue('fill')).toBe('#ffffff')

    controller.destroy()
    expect(mount.children).toHaveLength(0)
    expect(() => controller.clearHighlights()).toThrow('destroyed')
  })
})
