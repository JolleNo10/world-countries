import {
  countDrawnPathComponents,
  getBoundsUnion,
  getCountryBox,
  readSvgPathGeometryComponents,
  transformSourcePointToLayer,
  type SvgPoint,
} from './svgGeometry'
import type { SvgViewBoxRect } from './viewBoxFit'

interface TargetNeighbourhoodInput {
  svg: SVGSVGElement
  sourceBounds: SvgViewBoxRect | null
  targetIds: readonly string[]
  contextIds: readonly string[]
  countries: ReadonlyMap<string, { readonly geometryPaths: readonly SVGPathElement[] }>
  getTaskTargetPoint: (id: string) => SvgPoint | null
}

interface TargetGeometryComponent {
  key: string
  bounds: SvgViewBoxRect
}

interface TargetContextAssociation {
  path: SVGPathElement
  component: TargetGeometryComponent
}

interface TargetComponentSelection {
  targetBounds: SvgViewBoxRect
  contextAssociations: readonly TargetContextAssociation[]
}

const TARGET_CENTRIC_CONTEXT_SAMPLE_COUNT = 32
const TARGET_CENTRIC_PADDING_RATIO = 0.3
const TARGET_CENTRIC_MIN_WINDOW_RATIO = 0.16
const TARGET_CENTRIC_MAX_WINDOW_RATIO = 0.85
const TASK_TARGET_ANCHOR_PADDING_RATIO = 0.01

/** Derive one stable, padded frame around the target and local context points. */
export function calculateTargetNeighbourhoodBounds(input: TargetNeighbourhoodInput): SvgViewBoxRect | null {
  const selection = selectTargetGeometryComponents(input)
  return selection
    ? getTargetCentricCountryBoundsFromSelection(input, selection)
    : null
}

function getTargetCentricCountryBoundsFromSelection(
  { svg, sourceBounds }: TargetNeighbourhoodInput,
  selection: TargetComponentSelection,
): SvgViewBoxRect {
  const fallbackSourceSize = Math.max(selection.targetBounds.width, selection.targetBounds.height)
  const sourceWidth = sourceBounds?.width ?? fallbackSourceSize
  const sourceHeight = sourceBounds?.height ?? fallbackSourceSize
  const contextBounds = selection.contextAssociations.flatMap(({ path, component }) => {
    const bounds = getLocalContextBounds(svg, path, component.bounds, sourceWidth, sourceHeight)
    return bounds ? [bounds] : []
  })
  const targetBounds = selection.targetBounds
  const cluster = getBoundsAroundRects(targetBounds, contextBounds)
  const minimumPadding = Math.min(sourceWidth, sourceHeight) * 0.02
  const paddingX = Math.max(targetBounds.width * TARGET_CENTRIC_PADDING_RATIO, minimumPadding)
  const paddingY = Math.max(targetBounds.height * TARGET_CENTRIC_PADDING_RATIO, minimumPadding)
  const horizontal = fitTargetClusterAxis(
    cluster.x,
    cluster.x + cluster.width,
    targetBounds.x,
    targetBounds.x + targetBounds.width,
    paddingX,
    sourceWidth * TARGET_CENTRIC_MIN_WINDOW_RATIO,
    sourceWidth * TARGET_CENTRIC_MAX_WINDOW_RATIO,
  )
  const vertical = fitTargetClusterAxis(
    cluster.y,
    cluster.y + cluster.height,
    targetBounds.y,
    targetBounds.y + targetBounds.height,
    paddingY,
    sourceHeight * TARGET_CENTRIC_MIN_WINDOW_RATIO,
    sourceHeight * TARGET_CENTRIC_MAX_WINDOW_RATIO,
  )
  return {
    x: horizontal.center - horizontal.size / 2,
    y: vertical.center - vertical.size / 2,
    width: horizontal.size,
    height: vertical.size,
  }
}

function selectTargetGeometryComponents(input: TargetNeighbourhoodInput): TargetComponentSelection | null {
  const { contextIds, svg, countries } = input
  const targetComponents = getTargetGeometryComponents(input)
  if (targetComponents.length === 0) return null

  const contextAssociations = contextIds.flatMap(id => {
    const country = countries.get(id)
    if (!country) return []
    const closest = country.geometryPaths.reduce((current, geometryPath) => {
      const candidate = findClosestTargetComponent(svg, targetComponents, geometryPath)
      if (!candidate || (current && candidate.distance >= current.distance)) return current
      return { path: geometryPath, component: candidate.component, distance: candidate.distance }
    }, null as (TargetContextAssociation & { distance: number }) | null)
    return closest ? [{ path: closest.path, component: closest.component }] : []
  })
  // One closest component is the deterministic representative for each
  // required neighbour ID, including multipart neighbour Countries.
  const selectedKeys = new Set(contextAssociations.map(association => association.component.key))
  for (const point of getTaskTargetPoints(input)) {
    const closest = targetComponents.reduce((current, candidate) => {
      const distance = distanceToBounds(point, candidate.bounds)
      if (!current || distance < current.distance) return { component: candidate, distance }
      return current
    }, null as { component: TargetGeometryComponent; distance: number } | null)
    if (closest) selectedKeys.add(closest.component.key)
  }
  if (selectedKeys.size === 0) {
    if (contextIds.length > 0) return null
    const largest = targetComponents.reduce((current, candidate) => {
      const currentArea = current.bounds.width * current.bounds.height
      const candidateArea = candidate.bounds.width * candidate.bounds.height
      return candidateArea > currentArea ? candidate : current
    })
    selectedKeys.add(largest.key)
  }
  const selectedComponents = targetComponents.filter(component => selectedKeys.has(component.key))
  const targetBounds = includeTaskTargetPoints(
    getBoundsUnion(selectedComponents.map(component => component.bounds)),
    input,
  )
  return targetBounds ? { targetBounds, contextAssociations } : null
}

function getTaskTargetPoints({ targetIds, getTaskTargetPoint }: TargetNeighbourhoodInput): SvgPoint[] {
  return targetIds.flatMap(id => {
    const point = getTaskTargetPoint(id)
    return point ? [point] : []
  })
}

function includeTaskTargetPoints(
  bounds: SvgViewBoxRect | null,
  input: TargetNeighbourhoodInput,
): SvgViewBoxRect | null {
  const points = getTaskTargetPoints(input)
  if (points.length === 0) return bounds

  const { sourceBounds } = input
  const fallbackSize = Math.max(bounds?.width ?? 0, bounds?.height ?? 0)
  const sourceSize = sourceBounds ? Math.min(sourceBounds.width, sourceBounds.height) : fallbackSize
  const padding = Math.max(sourceSize * TASK_TARGET_ANCHOR_PADDING_RATIO, Number.EPSILON)
  const pointBounds = points.map(point => ({
    x: point.x - padding,
    y: point.y - padding,
    width: padding * 2,
    height: padding * 2,
  }))
  return getBoundsUnion(bounds ? [bounds, ...pointBounds] : pointBounds)
}

function getTargetGeometryComponents({ targetIds, countries, svg }: TargetNeighbourhoodInput): TargetGeometryComponent[] {
  return targetIds.flatMap(countryId => {
    const country = countries.get(countryId)
    if (!country) return []
    return country.geometryPaths.flatMap((geometryPath, pathIndex) => {
      const pathData = geometryPath.getAttribute('d') ?? ''
      const sourceComponents = readSvgPathGeometryComponents(pathData)
      const expectedComponents = countDrawnPathComponents(pathData)
      if (expectedComponents > sourceComponents.length) return []
      const components = sourceComponents.flatMap((component, componentIndex) => {
        const bounds = transformBoundsToMap(svg, geometryPath, component.bounds)
        if (!bounds) return []
        return [{
          key: `${countryId}:${pathIndex}:${componentIndex}`,
          bounds,
        }]
      })
      if (components.length > 0) return components

      const bounds = getCountryBoxInLayer(svg, geometryPath)
      return bounds
        ? [{ key: `${countryId}:${pathIndex}:fallback`, bounds }]
        : []
    })
  })
}

function findClosestTargetComponent(
  svg: SVGSVGElement,
  components: readonly TargetGeometryComponent[],
  contextPath: SVGPathElement,
): { component: TargetGeometryComponent; distance: number } | null {
  const samples = samplePathPoints(svg, contextPath)
  const contextBounds = getCountryBoxInLayer(svg, contextPath)
  if (samples.length === 0 && !contextBounds) return null

  return components.reduce((closest, candidate) => {
    const candidateDistance = samples.length > 0
      ? Math.min(...samples.map(point => distanceToBounds(point, candidate.bounds)))
      : distanceBetweenBounds(contextBounds!, candidate.bounds)
    if (!closest) return { component: candidate, distance: candidateDistance }
    return candidateDistance < closest.distance
      ? { component: candidate, distance: candidateDistance }
      : closest
  }, null as { component: TargetGeometryComponent; distance: number } | null)
}

function getLocalContextBounds(
  svg: SVGSVGElement,
  path: SVGPathElement,
  targetBounds: SvgViewBoxRect,
  sourceWidth: number,
  sourceHeight: number,
): SvgViewBoxRect | null {
  const samples = samplePathPoints(svg, path)
  if (samples.length > 0) {
    const point = samples.reduce((nearest, candidate) => distanceToBounds(candidate, targetBounds) < distanceToBounds(nearest, targetBounds) ? candidate : nearest)
    return { x: point.x, y: point.y, width: 0, height: 0 }
  }
  const box = getCountryBoxInLayer(svg, path)
  if (!box) return null
  const maximumFallbackContextSize = Math.min(sourceWidth, sourceHeight) * 0.2
  if (box.width <= maximumFallbackContextSize && box.height <= maximumFallbackContextSize) return box
  const targetCenterX = targetBounds.x + targetBounds.width / 2
  const targetCenterY = targetBounds.y + targetBounds.height / 2
  return {
    x: Math.min(Math.max(targetCenterX, box.x), box.x + box.width),
    y: Math.min(Math.max(targetCenterY, box.y), box.y + box.height),
    width: 0,
    height: 0,
  }
}

function samplePathPoints(svg: SVGSVGElement, path: SVGPathElement): SvgPoint[] {
  const geometry = path as SVGPathElement & {
    getTotalLength?: () => number
    getPointAtLength?: (distance: number) => { x: number; y: number }
  }
  if (typeof geometry.getTotalLength !== 'function' || typeof geometry.getPointAtLength !== 'function') return []
  let totalLength: number
  try {
    totalLength = geometry.getTotalLength()
  } catch {
    return []
  }
  if (!Number.isFinite(totalLength) || totalLength <= 0) return []

  const points: SvgPoint[] = []
  for (let index = 0; index < TARGET_CENTRIC_CONTEXT_SAMPLE_COUNT; index += 1) {
    try {
      const point = geometry.getPointAtLength(totalLength * index / (TARGET_CENTRIC_CONTEXT_SAMPLE_COUNT - 1))
      if (Number.isFinite(point.x) && Number.isFinite(point.y)) points.push(transformPointToMap(svg, path, { x: point.x, y: point.y }))
    } catch {
      return []
    }
  }
  return points
}

function distanceToBounds(point: SvgPoint, bounds: SvgViewBoxRect): number {
  const dx = Math.max(bounds.x - point.x, 0, point.x - (bounds.x + bounds.width))
  const dy = Math.max(bounds.y - point.y, 0, point.y - (bounds.y + bounds.height))
  return dx * dx + dy * dy
}

function distanceBetweenBounds(left: SvgViewBoxRect, right: SvgViewBoxRect): number {
  const dx = Math.max(left.x - (right.x + right.width), 0, right.x - (left.x + left.width))
  const dy = Math.max(left.y - (right.y + right.height), 0, right.y - (left.y + left.height))
  return dx * dx + dy * dy
}

function transformPointToMap(svg: SVGSVGElement, path: SVGPathElement, point: SvgPoint): SvgPoint {
  return transformSourcePointToLayer(path, point, svg) ?? point
}

function transformBoundsToMap(svg: SVGSVGElement, path: SVGPathElement, bounds: SvgViewBoxRect): SvgViewBoxRect | null {
  const corners = [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x, y: bounds.y + bounds.height },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
  ].map(point => transformPointToMap(svg, path, point))
  return getBoundsAroundPoints(corners)
}

function getBoundsAroundPoints(points: readonly SvgPoint[]): SvgViewBoxRect | null {
  if (points.length === 0) return null
  const minX = Math.min(...points.map(point => point.x))
  const minY = Math.min(...points.map(point => point.y))
  const maxX = Math.max(...points.map(point => point.x))
  const maxY = Math.max(...points.map(point => point.y))
  if (![minX, minY, maxX, maxY].every(Number.isFinite) || maxX <= minX || maxY <= minY) return null
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

function getCountryBoxInLayer(svg: SVGSVGElement, path: SVGPathElement): SvgViewBoxRect | null {
  const box = getCountryBox(path)[0]
  return box ? transformBoundsToMap(svg, path, box) ?? box : null
}

function getBoundsAroundRects(targetBounds: SvgViewBoxRect, rects: readonly SvgViewBoxRect[]): SvgViewBoxRect {
  let minX = targetBounds.x
  let minY = targetBounds.y
  let maxX = targetBounds.x + targetBounds.width
  let maxY = targetBounds.y + targetBounds.height
  for (const rect of rects) {
    minX = Math.min(minX, rect.x)
    minY = Math.min(minY, rect.y)
    maxX = Math.max(maxX, rect.x + rect.width)
    maxY = Math.max(maxY, rect.y + rect.height)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

function fitTargetClusterAxis(
  clusterMin: number,
  clusterMax: number,
  targetMin: number,
  targetMax: number,
  padding: number,
  minimumSize: number,
  maximumSize: number,
): { center: number; size: number } {
  const targetSize = targetMax - targetMin
  const size = Math.max(clusterMax - clusterMin + padding * 2, targetSize, minimumSize)
  const cappedSize = Math.max(targetSize, Math.min(size, maximumSize))
  const clusterCenter = (clusterMin + clusterMax) / 2
  const targetCenterMin = targetMax - cappedSize / 2
  const targetCenterMax = targetMin + cappedSize / 2
  return {
    center: Math.min(targetCenterMax, Math.max(targetCenterMin, clusterCenter)),
    size: cappedSize,
  }
}
