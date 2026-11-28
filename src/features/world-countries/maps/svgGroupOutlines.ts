import type { SvgMapMutationResult } from './SvgMapController'
import {
  getBoundsUnion,
  getCountryBox,
  readSvgElementTransformToLayer,
  type SvgAffineTransform,
} from './svgGeometry'
import { parseViewBox, type SvgViewBoxRect } from './viewBoxFit'

const SLOW_MAP_OPERATION_THRESHOLD_MS = 16

export type SvgMapGroupOutlineEffect = 'outline' | 'halo' | 'outer-boundary'

export interface SvgMapGroupOutline {
  id: string
  countryIds: readonly string[]
  effect?: SvgMapGroupOutlineEffect
  /** Underlays are for persistent decoration; the default preserves transient overlays. */
  placement?: 'underlay' | 'overlay'
  stroke?: string
  strokeWidth?: string
  visible?: boolean
}

export interface SvgMapGroupOutlineResult {
  outlines: readonly SvgMapGroupOutline[]
  unknownIds: readonly string[]
}

interface GroupOutlineCountryGeometry {
  readonly path: SVGPathElement
  readonly pathStates: readonly { readonly path: SVGPathElement }[]
}

interface SvgGroupOutlineRuntimeOptions {
  getSvg: () => SVGSVGElement | null
  getOriginalViewBox: () => string | null
  getCountries: () => ReadonlyMap<string, GroupOutlineCountryGeometry>
  isHidden: (countryId: string) => boolean
  isMuted: (countryId: string) => boolean
  requestRender: () => void
}

interface GeneratedGroupOutline {
  definition: SvgMapGroupOutline
  group: SVGGElement
  resources: readonly SVGElement[]
}

function sameGroupOutlineStructure(left: SvgMapGroupOutline, right: SvgMapGroupOutline): boolean {
  return left.id === right.id
    && left.countryIds.length === right.countryIds.length
    && left.countryIds.every((id, index) => id === right.countryIds[index])
    && left.effect === right.effect
    && left.placement === right.placement
    && left.stroke === right.stroke
    && left.strokeWidth === right.strokeWidth
}

function copyOutline(outline: SvgMapGroupOutline): SvgMapGroupOutline {
  return {
    id: outline.id,
    countryIds: [...outline.countryIds],
    ...(outline.effect === undefined ? {} : { effect: outline.effect }),
    ...(outline.placement === undefined ? {} : { placement: outline.placement }),
    ...(outline.stroke === undefined ? {} : { stroke: outline.stroke }),
    ...(outline.strokeWidth === undefined ? {} : { strokeWidth: outline.strokeWidth }),
    ...(outline.visible === undefined ? {} : { visible: outline.visible }),
  }
}

function formatSvgMatrix(transform: SvgAffineTransform): string {
  const values = [transform.a, transform.b, transform.c, transform.d, transform.e, transform.f]
    .map(value => Number(value.toFixed(6)))
  return `matrix(${values.join(' ')})`
}

function createOutlineGeometry(
  path: SVGPathElement,
  mapSvg: SVGSVGElement,
  document: Document,
  sourceAttribute = 'data-svg-map-group-outline-source',
): SVGPathElement {
  const clone = path.cloneNode(true) as SVGPathElement
  clone.removeAttribute('id')
  clone.setAttribute(sourceAttribute, path.id.trim())
  clone.setAttribute('pointer-events', 'none')
  clone.style.setProperty('pointer-events', 'none', 'important')

  const transform = readSvgElementTransformToLayer(path, mapSvg)
  if (transform) {
    clone.setAttribute('transform', formatSvgMatrix(transform))
    clone.style.removeProperty('transform')
  }
  return clone
}

function getOuterBoundaryStrokeWidth(strokeWidth: string | undefined): string {
  const requested = strokeWidth?.trim() || '2.5'
  const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*([a-z%]*)$/i.exec(requested)
  if (!match) return '5'
  return String(Math.max(0, Number(match[1]) * 2)) + match[2]
}

/**
 * Promote a path's leading `m` so the data can be concatenated after other
 * geometry.
 *
 * A path's own first moveto is absolute even when authored lowercase, but the
 * same command following other geometry is relative, so each member of a
 * concatenation has to be promoted or it lands at an offset.
 *
 * Only the *first coordinate pair* of a leading `m` is absolute. Any further
 * pairs in that command are implicit relative linetos, and `M`'s implicit
 * lineto is absolute, so they have to move into an explicit `l` rather than
 * inherit the promoted command.
 */
export function toAbsoluteLeadingMoveTo(pathData: string): string {
  const trimmed = pathData.trim()
  if (!trimmed.startsWith('m')) return trimmed

  const scanner = /[\s,]*([+-]?(?:\d*\.\d+|\d+\.?)(?:[eE][+-]?\d+)?)/y
  scanner.lastIndex = 1
  const numbers: string[] = []
  let consumed = 1
  for (let match = scanner.exec(trimmed); match; match = scanner.exec(trimmed)) {
    numbers.push(match[1])
    consumed = scanner.lastIndex
  }
  if (numbers.length < 2) return trimmed

  return 'M' + numbers[0] + ' ' + numbers[1]
    + (numbers.length > 2 ? ' l' + numbers.slice(2).join(' ') : '')
    + trimmed.slice(consumed)
}

function uniqueStrings(values: Iterable<string>): string[] {
  return [...new Set(Array.from(values, value => value.trim()).filter(Boolean))]
}

export class SvgGroupOutlineRuntime {
  private readonly options: SvgGroupOutlineRuntimeOptions
  private groupOutlines: SvgMapGroupOutline[] = []
  private visibleGroupOutlines = new Set<string>()
  private transientVisibleGroupOutlines = new Set<string>()
  private pendingTransientGroupOutlineIds = new Set<string>()
  private outlinePresentations = new Map<string, GeneratedGroupOutline>()
  private underlayGroupOutlineLayer: SVGGElement | null = null
  private overlayGroupOutlineLayer: SVGGElement | null = null
  private dirtyGroupOutlineCountryIds = new Set<string>()
  private outlineSequence = 0

  constructor(options: SvgGroupOutlineRuntimeOptions) {
    this.options = options
  }

  setGroupOutlines(groups: readonly SvgMapGroupOutline[]): SvgMapGroupOutlineResult {
    const unknownIds = new Set<string>()
    const normalized = new Map<string, SvgMapGroupOutline>()
    const countries = this.options.getCountries()

    for (const outline of groups) {
      const groupId = outline.id.trim()
      if (!groupId) continue
      const countryIds = uniqueStrings(outline.countryIds).filter(id => {
        const known = countries.has(id)
        if (!known) unknownIds.add(id)
        return known
      })
      normalized.set(groupId, {
        id: groupId,
        countryIds,
        ...(outline.effect === undefined ? {} : { effect: outline.effect }),
        ...(outline.placement === undefined ? {} : { placement: outline.placement }),
        ...(outline.stroke === undefined ? {} : { stroke: outline.stroke }),
        ...(outline.strokeWidth === undefined ? {} : { strokeWidth: outline.strokeWidth }),
        ...(outline.visible === undefined ? {} : { visible: outline.visible }),
      })
      if (outline.visible) this.visibleGroupOutlines.add(groupId)
      else this.visibleGroupOutlines.delete(groupId)
    }

    this.groupOutlines = [...normalized.values()]
    this.visibleGroupOutlines.forEach(id => {
      if (!normalized.has(id)) this.visibleGroupOutlines.delete(id)
    })
    const retainedTransientIds = new Set(
      [...this.transientVisibleGroupOutlines].filter(id => normalized.has(id)),
    )
    for (const id of this.pendingTransientGroupOutlineIds) {
      if (normalized.has(id)) retainedTransientIds.add(id)
    }
    this.transientVisibleGroupOutlines = retainedTransientIds
    this.pendingTransientGroupOutlineIds.clear()
    this.options.requestRender()
    return { outlines: this.getGroupOutlines(), unknownIds: [...unknownIds] }
  }

  getGroupOutlines(): readonly SvgMapGroupOutline[] {
    return this.groupOutlines.map(copyOutline)
  }

  getVisibleGroupOutlineIds(): readonly string[] {
    return [...this.visibleGroupOutlines]
  }

  setGroupOutlinesVisible(ids: Iterable<string>, visible = true): SvgMapMutationResult {
    const { knownIds, unknownIds } = this.resolveOutlineIds(ids)
    for (const id of knownIds) {
      if (visible) this.visibleGroupOutlines.add(id)
      else this.visibleGroupOutlines.delete(id)
    }
    this.options.requestRender()
    return { activeIds: this.getVisibleGroupOutlineIds(), unknownIds }
  }

  setTransientGroupOutlines(ids: Iterable<string>): SvgMapMutationResult {
    const { knownIds, unknownIds } = this.resolveOutlineIds(ids)
    const next = new Set(knownIds)
    this.pendingTransientGroupOutlineIds = new Set(unknownIds)
    const changedIds = new Set([...this.transientVisibleGroupOutlines, ...next])
    for (const id of changedIds) {
      if (this.transientVisibleGroupOutlines.has(id) === next.has(id)) changedIds.delete(id)
    }
    if (changedIds.size === 0) return { activeIds: [...this.transientVisibleGroupOutlines], unknownIds }

    this.transientVisibleGroupOutlines = next
    const perfEnabled = import.meta.env.DEV
    const startedAt = perfEnabled ? performance.now() : 0
    for (const id of changedIds) this.syncGroupOutlineVisibility(id)
    if (perfEnabled) {
      const ms = performance.now() - startedAt
      if (ms >= SLOW_MAP_OPERATION_THRESHOLD_MS) {
        console.log('[WC perf] map-group-outlines', {
          ms,
          activeOutlines: this.getEffectiveGroupOutlineCount(),
        })
      }
    }
    return { activeIds: [...this.transientVisibleGroupOutlines], unknownIds }
  }

  clearGroupOutlines(): SvgMapGroupOutlineResult {
    this.groupOutlines = []
    this.visibleGroupOutlines.clear()
    this.transientVisibleGroupOutlines.clear()
    this.pendingTransientGroupOutlineIds.clear()
    this.options.requestRender()
    return { outlines: [], unknownIds: [] }
  }

  reset(): void {
    // Pending transient IDs and the resource sequence survive map replacement.
    this.groupOutlines = []
    this.visibleGroupOutlines.clear()
    this.transientVisibleGroupOutlines.clear()
    for (const presentation of this.outlinePresentations.values()) {
      this.removeGroupOutlinePresentation(presentation)
    }
    this.outlinePresentations.clear()
    this.underlayGroupOutlineLayer?.remove()
    this.overlayGroupOutlineLayer?.remove()
    this.underlayGroupOutlineLayer = null
    this.overlayGroupOutlineLayer = null
    this.dirtyGroupOutlineCountryIds.clear()
  }

  markCountriesDirty(previous: ReadonlySet<string>, next: ReadonlySet<string>): void {
    for (const countryId of new Set([...previous, ...next])) {
      if (previous.has(countryId) !== next.has(countryId)) this.dirtyGroupOutlineCountryIds.add(countryId)
    }
  }

  render(): void {
    const perfEnabled = import.meta.env.DEV
    const startedAt = perfEnabled ? performance.now() : 0
    const mapSvg = this.options.getSvg()
    if (!mapSvg) {
      this.logGroupOutlineRenderIfSlow(perfEnabled, startedAt)
      return
    }

    const definitions = new Map(this.groupOutlines.map(outline => [outline.id, outline]))
    for (const [id, presentation] of this.outlinePresentations) {
      const next = definitions.get(id)
      const countryGeometryChanged = next?.countryIds.some(countryId => this.dirtyGroupOutlineCountryIds.has(countryId)) ?? false
      if (!next || !sameGroupOutlineStructure(presentation.definition, next) || countryGeometryChanged) {
        this.removeGroupOutlinePresentation(presentation)
        this.outlinePresentations.delete(id)
      }
    }
    this.dirtyGroupOutlineCountryIds.clear()

    for (const outline of this.groupOutlines) this.syncGroupOutlineVisibility(outline.id)
    this.removeEmptyGroupOutlineLayers()
    this.logGroupOutlineRenderIfSlow(perfEnabled, startedAt)
  }

  private resolveOutlineIds(ids: Iterable<string>): { knownIds: string[]; unknownIds: string[] } {
    const knownIds: string[] = []
    const unknownIds: string[] = []
    const outlineIds = new Set(this.groupOutlines.map(outline => outline.id))
    for (const id of uniqueStrings(ids)) {
      if (outlineIds.has(id)) knownIds.push(id)
      else unknownIds.push(id)
    }
    return { knownIds, unknownIds }
  }

  private logGroupOutlineRenderIfSlow(perfEnabled: boolean, startedAt: number): void {
    if (!perfEnabled) return
    const ms = performance.now() - startedAt
    if (ms >= SLOW_MAP_OPERATION_THRESHOLD_MS) {
      console.log('[WC perf] map-group-outlines', {
        ms,
        activeOutlines: this.getEffectiveGroupOutlineCount(),
      })
    }
  }

  private getEffectiveGroupOutlineCount(): number {
    let count = 0
    for (const outline of this.groupOutlines) {
      if (this.visibleGroupOutlines.has(outline.id) || this.transientVisibleGroupOutlines.has(outline.id)) count += 1
    }
    return count
  }

  private syncGroupOutlineVisibility(id: string): void {
    const outline = this.groupOutlines.find(candidate => candidate.id === id)
    if (!outline) return
    const visible = this.visibleGroupOutlines.has(id) || this.transientVisibleGroupOutlines.has(id)
    let presentation = this.outlinePresentations.get(id)
    if (!presentation && (visible || outline.effect === 'outer-boundary')) {
      presentation = this.createGroupOutlinePresentation(outline) ?? undefined
      if (presentation) this.outlinePresentations.set(id, presentation)
    }
    if (!presentation) return

    if (outline.effect === 'outer-boundary') {
      const perfEnabled = import.meta.env.DEV
      const startedAt = perfEnabled ? performance.now() : 0
      presentation.group.setAttribute('opacity', visible ? '1' : '0')
      presentation.group.setAttribute('visibility', visible ? 'visible' : 'hidden')
      if (perfEnabled) {
        const ms = performance.now() - startedAt
        if (ms >= SLOW_MAP_OPERATION_THRESHOLD_MS) {
          console.log('[WC perf] map-outer-boundary-toggle', {
            id,
            visible,
            ms,
          })
        }
      }
      return
    }

    if (visible) presentation.group.removeAttribute('display')
    else presentation.group.setAttribute('display', 'none')
  }

  private getGroupOutlineDefs(mapSvg: SVGSVGElement): SVGDefsElement {
    const document = mapSvg.ownerDocument
    return mapSvg.querySelector<SVGDefsElement>('defs[data-svg-map-group-outline-defs]') ?? (() => {
      const created = document.createElementNS('http://www.w3.org/2000/svg', 'defs')
      created.setAttribute('data-svg-map-group-outline-defs', '')
      mapSvg.insertBefore(created, mapSvg.firstChild)
      return created
    })()
  }

  private createGroupOutlinePresentation(outline: SvgMapGroupOutline): GeneratedGroupOutline | null {
    const mapSvg = this.options.getSvg()
    if (!mapSvg) return null
    const effect = outline.effect ?? 'outline'
    const countries = this.options.getCountries()
    const hasVisibleGeometry = outline.countryIds.some(countryId => {
      const country = countries.get(countryId)
      return country !== undefined
        && !this.options.isHidden(countryId)
        && (effect === 'outer-boundary' || !this.options.isMuted(countryId))
    })
    if (!hasVisibleGeometry) return null

    const document = mapSvg.ownerDocument
    if (effect === 'outer-boundary') {
      return this.createOuterBoundaryGroupOutlinePresentation(outline, mapSvg, document)
    }

    const filterId = 'svg-map-group-outline-' + this.outlineSequence++
    const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter')
    filter.setAttribute('id', filterId)
    filter.setAttribute('data-svg-map-group-outline-filter', '')
    filter.setAttribute('x', '-20%')
    filter.setAttribute('y', '-20%')
    filter.setAttribute('width', '140%')
    filter.setAttribute('height', '140%')

    const radius = Math.max(0.5, (Number.parseFloat(outline.strokeWidth ?? '2.5') || 2.5) / 2)
    const dilated = document.createElementNS('http://www.w3.org/2000/svg', 'feMorphology')
    dilated.setAttribute('in', 'SourceAlpha')
    dilated.setAttribute('operator', 'dilate')
    dilated.setAttribute('radius', String(radius))
    dilated.setAttribute('result', 'dilated')

    const flood = document.createElementNS('http://www.w3.org/2000/svg', 'feFlood')
    flood.setAttribute('flood-color', outline.stroke ?? '#22d3ee')
    flood.setAttribute('result', 'outline-color')

    const color = document.createElementNS('http://www.w3.org/2000/svg', 'feComposite')
    color.setAttribute('in', 'outline-color')
    color.setAttribute('in2', 'dilated')
    color.setAttribute('operator', 'in')
    color.setAttribute('result', 'outline')

    const outside = document.createElementNS('http://www.w3.org/2000/svg', 'feComposite')
    outside.setAttribute('in', 'outline')
    outside.setAttribute('in2', 'SourceAlpha')
    outside.setAttribute('operator', 'out')
    outside.setAttribute('result', 'outside')

    if (effect === 'halo') {
      const blur = document.createElementNS('http://www.w3.org/2000/svg', 'feGaussianBlur')
      blur.setAttribute('in', 'outside')
      blur.setAttribute('stdDeviation', String(Math.max(1, radius * 1.5)))
      blur.setAttribute('result', 'halo')
      const merge = document.createElementNS('http://www.w3.org/2000/svg', 'feMerge')
      const haloNode = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode')
      haloNode.setAttribute('in', 'halo')
      const outlineNode = document.createElementNS('http://www.w3.org/2000/svg', 'feMergeNode')
      outlineNode.setAttribute('in', 'outside')
      merge.append(haloNode, outlineNode)
      filter.append(dilated, flood, color, outside, blur, merge)
    } else {
      filter.append(dilated, flood, color, outside)
    }
    this.getGroupOutlineDefs(mapSvg).append(filter)

    const effectGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    effectGroup.setAttribute('data-svg-map-group-outline', outline.id)
    effectGroup.setAttribute('data-svg-map-group-outline-effect', effect)
    effectGroup.setAttribute('data-svg-map-group-outline-placement', outline.placement ?? 'overlay')
    effectGroup.setAttribute('filter', 'url(#' + filterId + ')')
    for (const countryId of outline.countryIds) {
      const country = countries.get(countryId)
      if (!country || this.options.isHidden(countryId) || this.options.isMuted(countryId)) continue
      for (const pathState of country.pathStates) {
        effectGroup.append(createOutlineGeometry(pathState.path, mapSvg, document))
      }
    }
    this.getGroupOutlineLayer(outline.placement ?? 'overlay').append(effectGroup)
    return { definition: copyOutline(outline), group: effectGroup, resources: [filter] }
  }

  /**
   * Collect member geometry as concatenated path data, one entry per distinct
   * transform. Members of a single authored map almost always share one
   * transform, so a Continent normally collapses to a single path.
   */
  private collectOuterBoundaryGeometry(
    outline: SvgMapGroupOutline,
    mapSvg: SVGSVGElement,
  ): {
    buckets: Array<{ transform: string | null; data: string[]; countries: number }>
    eligiblePaths: number
  } {
    const buckets = new Map<string, { transform: string | null; data: string[]; countries: number }>()
    const countries = this.options.getCountries()
    let eligiblePaths = 0
    for (const countryId of outline.countryIds) {
      const country = countries.get(countryId)
      if (!country || this.options.isHidden(countryId)) continue
      const countryBuckets = new Set<string>()
      for (const pathState of country.pathStates) {
        eligiblePaths += 1
        const data = pathState.path.getAttribute('d')?.trim()
        if (!data) continue
        const matrix = readSvgElementTransformToLayer(pathState.path, mapSvg)
        const transform = matrix ? formatSvgMatrix(matrix) : null
        const key = transform ?? ''
        const bucket = buckets.get(key) ?? { transform, data: [], countries: 0 }
        bucket.data.push(toAbsoluteLeadingMoveTo(data))
        if (!countryBuckets.has(key)) {
          bucket.countries += 1
          countryBuckets.add(key)
        }
        buckets.set(key, bucket)
      }
    }
    return { buckets: [...buckets.values()], eligiblePaths }
  }

  /**
   * Size the mask region to the group's own geometry.
   *
   * Everything outside a mask region is masked out, so the region only has to
   * cover the group plus one stroke width of overscan. Covering the whole
   * source viewBox instead made every Continent pay a world-sized offscreen
   * raster for a Continent-sized effect.
   */
  private getOuterBoundaryMaskBounds(
    outline: SvgMapGroupOutline,
    hasTransformedGeometry: boolean,
    strokeWidth: string,
  ): SvgViewBoxRect | null {
    const fallback = parseViewBox(this.options.getOriginalViewBox() ?? this.options.getSvg()?.getAttribute('viewBox') ?? '')
    // Member bounds are read in each path's own space, so a transformed member
    // cannot be unioned with the rest without re-projecting it.
    if (hasTransformedGeometry) return fallback

    const boxes: SvgViewBoxRect[] = []
    const countries = this.options.getCountries()
    for (const countryId of outline.countryIds) {
      const country = countries.get(countryId)
      if (!country || this.options.isHidden(countryId)) continue
      for (const pathState of country.pathStates) boxes.push(...getCountryBox(pathState.path))
    }
    const union = getBoundsUnion(boxes)
    if (!union) return fallback

    const overscan = (Number.parseFloat(strokeWidth) || 0) + 1
    return {
      x: union.x - overscan,
      y: union.y - overscan,
      width: union.width + overscan * 2,
      height: union.height + overscan * 2,
    }
  }

  /**
   * Render the group's exterior edge as a masked stroke over concatenated
   * member geometry.
   *
   * The stroke has to be an overlay: along a land border with a non-member
   * Country the outer half of the stroke falls inside that neighbour, so an
   * underlay would be covered by the neighbour's opaque fill and the boundary
   * would vanish across, for example, Russia's southern frontier. The mask
   * removes the inner half instead, which works over neighbours and ocean
   * alike.
   *
   * Both the mask content and the stroke are one concatenated path per
   * distinct transform rather than one clone per member Country. Cloning every
   * member twice pre-materialized ~418 extra paths on the World map before a
   * single hover; concatenating collapses that to a handful while drawing the
   * same geometry. `feMorphology` was rejected earlier because large Continent
   * groups rendered poorly, and runtime polygon-boolean union stays rejected:
   * only 2.5% of authored border segments are vertex-shared between
   * neighbours, so a union needs tolerance snapping to avoid sliver artefacts.
   */
  private createOuterBoundaryGroupOutlinePresentation(
    outline: SvgMapGroupOutline,
    mapSvg: SVGSVGElement,
    document: Document,
  ): GeneratedGroupOutline | null {
    const perfEnabled = import.meta.env.DEV
    const startedAt = perfEnabled ? performance.now() : 0
    const { buckets, eligiblePaths } = this.collectOuterBoundaryGeometry(outline, mapSvg)
    if (eligiblePaths === 0) return null

    const stroke = outline.stroke ?? '#22d3ee'
    const rawStrokeWidth = getOuterBoundaryStrokeWidth(outline.strokeWidth)
    const bounds = this.getOuterBoundaryMaskBounds(
      outline,
      buckets.some(bucket => bucket.transform !== null),
      rawStrokeWidth,
    )
    if (!bounds) return null

    const maskId = 'svg-map-group-outline-' + this.outlineSequence++
    const mask = document.createElementNS('http://www.w3.org/2000/svg', 'mask') as SVGMaskElement
    mask.setAttribute('id', maskId)
    mask.setAttribute('data-svg-map-group-outline-mask', outline.id)
    mask.setAttribute('maskUnits', 'userSpaceOnUse')
    mask.setAttribute('maskContentUnits', 'userSpaceOnUse')
    mask.setAttribute('mask-type', 'luminance')
    mask.style.setProperty('mask-type', 'luminance')
    mask.setAttribute('x', String(bounds.x))
    mask.setAttribute('y', String(bounds.y))
    mask.setAttribute('width', String(bounds.width))
    mask.setAttribute('height', String(bounds.height))

    const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    background.setAttribute('x', String(bounds.x))
    background.setAttribute('y', String(bounds.y))
    background.setAttribute('width', String(bounds.width))
    background.setAttribute('height', String(bounds.height))
    background.setAttribute('fill', 'white')
    background.setAttribute('stroke', 'none')
    mask.append(background)

    const effectGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    effectGroup.setAttribute('data-svg-map-group-outline', outline.id)
    effectGroup.setAttribute('data-svg-map-group-outline-effect', 'outer-boundary')
    effectGroup.setAttribute('data-svg-map-group-outline-placement', outline.placement ?? 'overlay')
    effectGroup.setAttribute('pointer-events', 'none')
    effectGroup.setAttribute('mask', 'url(#' + maskId + ')')
    effectGroup.setAttribute('opacity', '0')
    effectGroup.setAttribute('visibility', 'hidden')

    for (const bucket of buckets) {
      const data = bucket.data.join(' ')

      const maskGeometry = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      maskGeometry.setAttribute('data-svg-map-group-outline-mask-source', outline.id)
      maskGeometry.setAttribute('d', data)
      if (bucket.transform) maskGeometry.setAttribute('transform', bucket.transform)
      maskGeometry.setAttribute('fill', 'black')
      maskGeometry.setAttribute('stroke', 'none')
      mask.append(maskGeometry)

      const boundary = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      boundary.setAttribute('data-svg-map-group-outline-source', outline.id)
      boundary.setAttribute('d', data)
      if (bucket.transform) boundary.setAttribute('transform', bucket.transform)
      boundary.setAttribute('fill', 'none')
      boundary.setAttribute('stroke', stroke)
      boundary.setAttribute('stroke-width', rawStrokeWidth)
      boundary.setAttribute('stroke-linecap', 'round')
      boundary.setAttribute('stroke-linejoin', 'round')
      boundary.setAttribute('pointer-events', 'none')
      effectGroup.append(boundary)
    }

    this.getGroupOutlineDefs(mapSvg).append(mask)
    this.getGroupOutlineLayer(outline.placement ?? 'overlay').append(effectGroup)
    if (perfEnabled) {
      console.log('[WC perf] map-outer-boundary-build', {
        id: outline.id,
        ms: performance.now() - startedAt,
        countries: buckets.reduce((total, bucket) => total + bucket.countries, 0),
        paths: buckets.length,
        maskArea: Math.round(bounds.width * bounds.height),
      })
    }
    return { definition: copyOutline(outline), group: effectGroup, resources: [mask] }
  }

  private getGroupOutlineLayer(placement: 'underlay' | 'overlay'): SVGGElement {
    const mapSvg = this.options.getSvg()
    if (!mapSvg) throw new Error('Cannot render an outline without a loaded map')

    const existing = placement === 'underlay' ? this.underlayGroupOutlineLayer : this.overlayGroupOutlineLayer
    if (existing) return existing

    const layer = mapSvg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g')
    layer.setAttribute('data-svg-map-group-outlines', '')
    layer.setAttribute('data-svg-map-group-outline-placement', placement)
    layer.setAttribute('pointer-events', 'none')
    if (placement === 'underlay') {
      const firstPath = this.options.getCountries().values().next().value?.path
      if (firstPath) {
        let firstCountryElement: Element = firstPath
        while (firstCountryElement.parentNode && firstCountryElement.parentNode !== mapSvg) {
          firstCountryElement = firstCountryElement.parentNode as Element
        }
        mapSvg.insertBefore(layer, firstCountryElement)
      } else {
        mapSvg.insertBefore(layer, mapSvg.firstChild)
      }
      this.underlayGroupOutlineLayer = layer
    } else {
      mapSvg.append(layer)
      this.overlayGroupOutlineLayer = layer
    }
    return layer
  }

  private removeGroupOutlinePresentation(presentation: GeneratedGroupOutline): void {
    presentation.group.remove()
    for (const resource of presentation.resources) {
      const defs = resource.parentElement
      resource.remove()
      if (defs?.matches('defs[data-svg-map-group-outline-defs]') && defs.childElementCount === 0) defs.remove()
    }
  }

  private removeEmptyGroupOutlineLayers(): void {
    if (this.underlayGroupOutlineLayer?.childElementCount === 0) {
      this.underlayGroupOutlineLayer.remove()
      this.underlayGroupOutlineLayer = null
    }
    if (this.overlayGroupOutlineLayer?.childElementCount === 0) {
      this.overlayGroupOutlineLayer.remove()
      this.overlayGroupOutlineLayer = null
    }
  }
}
