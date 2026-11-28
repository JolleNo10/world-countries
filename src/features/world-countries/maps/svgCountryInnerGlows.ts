import type { SvgMapMutationResult } from './SvgMapController'
import { readSvgGeometryBounds } from './svgGeometry'
import { parseViewBox, type SvgViewBoxRect } from './viewBoxFit'

const SLOW_MAP_OPERATION_THRESHOLD_MS = 16

/** Generic caller-owned inward edge treatment for one semantic Country. */
export interface SvgMapCountryInnerGlow {
  color: string
  edgeIntensity: number
  fadeLength: number
  fadeBody: number
  edgeConcentration: number
}

export type SvgMapCountryInnerGlows =
  | Readonly<Record<string, SvgMapCountryInnerGlow | null>>
  | Iterable<readonly [string, SvgMapCountryInnerGlow | null]>

/**
 * Largest share of a geometry's short side the inward glow band may take.
 *
 * The band is drawn inward from every edge, so at 0.5 it would meet in the
 * middle and flood the shape. On the bundled World map 161 of 209 Countries
 * have a short side under twice the requested band, so without this cap the
 * treatment only reads correctly on the ten or so largest Countries.
 *
 * Only geometry with a short side of roughly 130 source units or more still
 * carries the full authored band, so the largest Countries are unaffected.
 */
export const SVG_MAP_COUNTRY_INNER_GLOW_MAX_BAND_RATIO = 0.1

/**
 * Band widths are snapped to this geometric ladder so a map needs a handful
 * of filters rather than one per Country. The ~1.5x steps are imperceptible
 * on a soft glow.
 */
const SVG_MAP_COUNTRY_INNER_GLOW_BAND_STEPS = [0.3, 0.45, 0.7, 1, 1.5, 2.2, 3.3, 5, 7.5, 11, 16, 24] as const

export function snapSvgMapCountryInnerGlowBandWidth(bandWidth: number): number {
  if (!Number.isFinite(bandWidth) || bandWidth <= 0) return SVG_MAP_COUNTRY_INNER_GLOW_BAND_STEPS[0]
  return SVG_MAP_COUNTRY_INNER_GLOW_BAND_STEPS.reduce((closest, step) => (
    Math.abs(Math.log(step / bandWidth)) < Math.abs(Math.log(closest / bandWidth)) ? step : closest
  ))
}

/** Filter-primitive form of one inward edge treatment, in source user units. */
export interface SvgMapCountryInnerGlowFilterProfile {
  /** Inward extent of the glow band. */
  bandWidth: number
  /** Gaussian softness applied to the inner edge of the band. */
  blur: number
  /** Peak alpha at the Country edge. */
  edgeOpacity: number
  /** Residual alpha carried across the Country body. */
  bodyOpacity: number
}

/**
 * Express one inner glow as filter primitives instead of stacked strokes.
 *
 * The layered form this replaced drew 36 clipped stroke copies of every
 * Country path, so a fully learned World map materialized thousands of
 * clones. The alpha terms are carried over from that form unchanged; the
 * geometry terms are its equivalent band, since the widest layer was centred
 * on the edge and only its inner half was ever visible through the clip.
 *
 * `scale` is rendered source units per authored unit. The layered form used
 * `vector-effect: non-scaling-stroke`, so the band held a constant on-screen
 * width as the camera zoomed; dividing by the current camera scale keeps that
 * behaviour, because filter primitives are sized in user space.
 */
export function calculateSvgMapCountryInnerGlowFilterProfile(
  glow: Pick<SvgMapCountryInnerGlow, 'edgeIntensity' | 'fadeLength' | 'fadeBody' | 'edgeConcentration'>,
  scale = 1,
  maxBandWidth = Number.POSITIVE_INFINITY,
): SvgMapCountryInnerGlowFilterProfile {
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1
  const requested = (8 + glow.fadeLength * 1.8) / 2 / safeScale
  // Only the cap is snapped. Geometry large enough to carry the full band
  // keeps its exact width, so the largest Countries are left as authored.
  const cap = Number.isFinite(maxBandWidth)
    ? snapSvgMapCountryInnerGlowBandWidth(Math.max(0, maxBandWidth))
    : Number.POSITIVE_INFINITY
  const bandWidth = Math.min(requested, cap)
  const edgeOpacity = 1 - Math.exp(-glow.edgeIntensity / 55)
  const bodyOpacity = edgeOpacity * (glow.fadeBody / 100) * 0.72
  const concentrationExponent = 0.45 + (glow.edgeConcentration / 100) * 4.2
  return {
    bandWidth,
    blur: Math.max(0.05, bandWidth / (2 * concentrationExponent)),
    edgeOpacity,
    bodyOpacity,
  }
}

interface InnerGlowCountryGeometry {
  readonly pathStates: readonly { readonly path: SVGPathElement }[]
}

interface SvgCountryInnerGlowRuntimeOptions {
  getSvg: () => SVGSVGElement | null
  getOriginalViewBox: () => string | null
  getCountries: () => ReadonlyMap<string, InnerGlowCountryGeometry>
  requestRender: () => void
}

function sameSvgMapCountryInnerGlow(
  left: SvgMapCountryInnerGlow | undefined,
  right: SvgMapCountryInnerGlow | undefined,
): boolean {
  return left?.color === right?.color
    && left?.edgeIntensity === right?.edgeIntensity
    && left?.fadeLength === right?.fadeLength
    && left?.fadeBody === right?.fadeBody
    && left?.edgeConcentration === right?.edgeConcentration
}

function uniqueStrings(values: Iterable<string>): string[] {
  return [...new Set(Array.from(values, value => value.trim()).filter(Boolean))]
}

export class SvgCountryInnerGlowRuntime {
  private readonly options: SvgCountryInnerGlowRuntimeOptions
  private countryInnerGlows = new Map<string, SvgMapCountryInnerGlow>()
  private countryInnerGlowDirty = false
  /** Source-space bounds never change while one SVG is loaded. */
  private geometryBoundsCache = new Map<SVGPathElement, SvgViewBoxRect | null>()
  private countryInnerGlowFilterIds = new Map<SVGPathElement, string>()

  constructor(options: SvgCountryInnerGlowRuntimeOptions) {
    this.options = options
  }

  setCountryInnerGlows(glows: SvgMapCountryInnerGlows): SvgMapMutationResult {
    const unknownIds: string[] = []
    let changed = false
    const countries = this.options.getCountries()
    for (const [rawId, glow] of this.toInnerGlowEntries(glows)) {
      const id = rawId.trim()
      if (!id) continue
      if (!countries.has(id)) {
        unknownIds.push(id)
        continue
      }
      if (glow === null) {
        if (this.countryInnerGlows.delete(id)) changed = true
      } else {
        const nextGlow = { ...glow }
        if (!sameSvgMapCountryInnerGlow(this.countryInnerGlows.get(id), nextGlow)) {
          this.countryInnerGlows.set(id, nextGlow)
          changed = true
        }
      }
    }
    if (changed) this.countryInnerGlowDirty = true
    this.options.requestRender()
    return { activeIds: [...this.countryInnerGlows.keys()], unknownIds: uniqueStrings(unknownIds) }
  }

  clearCountryInnerGlows(): SvgMapMutationResult {
    if (this.countryInnerGlows.size > 0) {
      this.countryInnerGlows.clear()
      this.countryInnerGlowDirty = true
    }
    this.options.requestRender()
    return { activeIds: [], unknownIds: [] }
  }

  replaceCountryInnerGlows(glows: SvgMapCountryInnerGlows): void {
    const next = new Map<string, SvgMapCountryInnerGlow>()
    const countries = this.options.getCountries()
    for (const [rawId, glow] of this.toInnerGlowEntries(glows)) {
      const id = rawId.trim()
      if (!id || glow === null || !countries.has(id)) continue
      next.set(id, { ...glow })
    }
    if (next.size === this.countryInnerGlows.size
      && [...next].every(([id, glow]) => sameSvgMapCountryInnerGlow(this.countryInnerGlows.get(id), glow))) {
      return
    }
    this.countryInnerGlows = next
    this.countryInnerGlowDirty = true
  }

  markDirty(): void {
    this.countryInnerGlowDirty = true
  }

  cameraChanged(): void {
    // The camera scale keeps the user-space filter band constant on screen.
    if (this.countryInnerGlows.size > 0) this.markDirty()
  }

  /** Prepare filters before Country styling and return the development timing. */
  prepare(): number {
    if (!this.countryInnerGlowDirty) return 0
    const perfEnabled = import.meta.env.DEV
    const startedAt = perfEnabled ? performance.now() : 0
    this.renderCountryInnerGlows()
    const elapsed = perfEnabled ? performance.now() - startedAt : 0
    this.countryInnerGlowDirty = false
    return elapsed
  }

  getFilterId(countryId: string, path: SVGPathElement): string | undefined {
    if (!this.countryInnerGlows.has(countryId)) return undefined
    return this.countryInnerGlowFilterIds.get(path)
  }

  reset(): void {
    this.countryInnerGlows.clear()
    this.removeCountryInnerGlowPresentation()
    this.geometryBoundsCache.clear()
    this.countryInnerGlowDirty = false
  }

  /** Rendered source units per authored unit for the live camera. */
  private getCameraScale(): number {
    const originalViewBox = this.options.getOriginalViewBox()
    const mapSvg = this.options.getSvg()
    const source = originalViewBox ? parseViewBox(originalViewBox) : null
    const current = mapSvg ? parseViewBox(mapSvg.getAttribute('viewBox') ?? '') : null
    if (!source || !current || !(current.width > 0) || !(source.width > 0)) return 1
    return source.width / current.width
  }

  private getCountryInnerGlowFilterId(glow: SvgMapCountryInnerGlow, bandWidth: number): string {
    const key = `${glow.color}|${glow.edgeIntensity}|${glow.fadeLength}|${glow.fadeBody}|${glow.edgeConcentration}|${bandWidth}`
    const encoded = [...key].map(char => char.codePointAt(0)?.toString(16) ?? '').join('')
    return `svg-map-country-inner-glow-${encoded}`
  }

  private getCachedGeometryBounds(path: SVGPathElement): SvgViewBoxRect | null {
    const cached = this.geometryBoundsCache.get(path)
    if (cached !== undefined) return cached
    const bounds = readSvgGeometryBounds(path)
    this.geometryBoundsCache.set(path, bounds)
    return bounds
  }

  /**
   * Fit the band to the geometry it sits inside.
   *
   * The cap is in source units and the requested width shrinks with the
   * camera, so zooming into a small Country restores the full on-screen band
   * once it is large enough on screen to carry one.
   */
  private getCountryInnerGlowProfile(
    path: SVGPathElement,
    glow: SvgMapCountryInnerGlow,
    scale: number,
  ): SvgMapCountryInnerGlowFilterProfile {
    const bounds = this.getCachedGeometryBounds(path)
    const shortSide = bounds ? Math.min(bounds.width, bounds.height) : Number.POSITIVE_INFINITY
    return calculateSvgMapCountryInnerGlowFilterProfile(
      glow,
      scale,
      shortSide * SVG_MAP_COUNTRY_INNER_GLOW_MAX_BAND_RATIO,
    )
  }

  /**
   * Materialize one filter per distinct glow and band width, rather than
   * geometry per Country.
   *
   * Glow colors come from a small status palette and band widths are snapped
   * to a short ladder, so a whole map needs a handful of filters no matter
   * how many Countries carry a glow. The stacked-stroke form this replaced
   * built a clipPath, a base fill copy and 36 stroked copies of every Country
   * path, which grew with progress until a fully learned World map held
   * thousands of cloned complex paths.
   *
   * The band is sized per authored path rather than per Country, so each part
   * of a multipart Country is fitted to its own geometry instead of to the
   * bounding box spanning all of them.
   */
  private renderCountryInnerGlows(): void {
    const perfEnabled = import.meta.env.DEV
    const startedAt = perfEnabled ? performance.now() : 0
    this.removeCountryInnerGlowPresentation()
    const mapSvg = this.options.getSvg()
    if (!mapSvg || this.countryInnerGlows.size === 0) return

    const document = mapSvg.ownerDocument
    const scale = this.getCameraScale()
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs')
    defs.setAttribute('data-svg-map-country-inner-glow-defs', '')

    const created = new Set<string>()
    const countries = this.options.getCountries()
    for (const [countryId, glow] of this.countryInnerGlows) {
      const country = countries.get(countryId)
      if (!country) continue
      for (const pathState of country.pathStates) {
        const profile = this.getCountryInnerGlowProfile(pathState.path, glow, scale)
        const id = this.getCountryInnerGlowFilterId(glow, profile.bandWidth)
        this.countryInnerGlowFilterIds.set(pathState.path, id)
        if (created.has(id)) continue
        created.add(id)
        defs.append(this.createCountryInnerGlowFilter(id, glow, profile, document))
      }
    }
    if (defs.childElementCount === 0) return

    mapSvg.insertBefore(defs, mapSvg.firstChild)
    if (perfEnabled) {
      const ms = performance.now() - startedAt
      if (ms >= SLOW_MAP_OPERATION_THRESHOLD_MS) {
        console.log('[WC perf] map-inner-glow', {
          ms,
          countriesWithGlow: this.countryInnerGlows.size,
          filters: created.size,
        })
      }
    }
  }

  private createCountryInnerGlowFilter(
    id: string,
    glow: SvgMapCountryInnerGlow,
    profile: SvgMapCountryInnerGlowFilterProfile,
    document: Document,
  ): SVGFilterElement {
    const create = (name: string, attributes: Record<string, string>): SVGElement => {
      const element = document.createElementNS('http://www.w3.org/2000/svg', name)
      for (const [attribute, value] of Object.entries(attributes)) element.setAttribute(attribute, value)
      return element
    }

    const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter') as SVGFilterElement
    filter.setAttribute('id', id)
    filter.setAttribute('data-svg-map-country-inner-glow-filter', '')
    filter.setAttribute('color-interpolation-filters', 'sRGB')
    filter.append(
      // Everything further inward than the band, softened so the band fades
      // instead of ending on a hard step.
      create('feMorphology', {
        in: 'SourceAlpha', operator: 'erode', radius: String(profile.bandWidth), result: 'core',
      }),
      create('feGaussianBlur', { in: 'core', stdDeviation: String(profile.blur), result: 'soft-core' }),
      // The inward band is the Country minus that softened core.
      create('feComposite', { in: 'SourceAlpha', in2: 'soft-core', operator: 'out', result: 'band' }),
      create('feFlood', {
        'flood-color': glow.color, 'flood-opacity': String(profile.edgeOpacity), result: 'edge-tint',
      }),
      create('feComposite', { in: 'edge-tint', in2: 'band', operator: 'in', result: 'edge-glow' }),
      // The body keeps a residual tint, which the layered form carried as its
      // minimum per-layer alpha.
      create('feFlood', {
        'flood-color': glow.color, 'flood-opacity': String(profile.bodyOpacity), result: 'body-tint',
      }),
      create('feComposite', { in: 'body-tint', in2: 'SourceAlpha', operator: 'in', result: 'body-glow' }),
    )
    const merge = document.createElementNS('http://www.w3.org/2000/svg', 'feMerge')
    for (const source of ['SourceGraphic', 'body-glow', 'edge-glow']) {
      merge.append(create('feMergeNode', { in: source }))
    }
    filter.append(merge)
    return filter
  }

  private removeCountryInnerGlowPresentation(): void {
    this.countryInnerGlowFilterIds.clear()
    this.options.getSvg()?.querySelectorAll('defs[data-svg-map-country-inner-glow-defs]').forEach(defs => defs.remove())
  }

  private toInnerGlowEntries(glows: SvgMapCountryInnerGlows): Iterable<readonly [string, SvgMapCountryInnerGlow | null]> {
    if (Symbol.iterator in Object(glows)) return glows as Iterable<readonly [string, SvgMapCountryInnerGlow | null]>
    return Object.entries(glows)
  }
}
