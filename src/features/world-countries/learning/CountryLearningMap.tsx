import { useId, useMemo, useState } from 'react'
import { countriesToSvgIds } from '@/features/world-countries/maps/countryMapIds'
import { SvgMapView, type SvgMapCountry } from '@/features/world-countries/maps/SvgMapView'
import type { Continent, Country, CountryId } from '@/features/world-countries/data/countries'
import { createCountryColorsById, createCountryEdgeOutlines, createCountryInnerGlowsById, createCountryOrderLabels, createCountryPatternsById, getCountryForSvgId, resolveCountriesToSvgIds, type SvgMapCountryEdgeTreatment } from '@/features/world-countries/maps/geographyMapAdapter'
import { getContinentMapDefinition } from '@/features/world-countries/maps/mapDefinitions'
import { getMapLearningAnchors } from '@/features/world-countries/maps/learningAnchors'
import { getMapSyntheticDots } from '@/features/world-countries/maps/syntheticDots'
import type { SvgMapCameraIntent, SvgMapCountryInnerGlow, SvgMapCountryPattern, SvgMapLearningAnchor, SvgMapSyntheticDot } from '@/features/world-countries/maps/SvgMapController'
import {
  DEFAULT_WORLD_COUNTRIES_MAP_CAMERA_INTENT,
  getWorldCountriesMapCameraIntentSignature,
  type WorldCountriesMapCameraIntent,
} from '@/features/world-countries/maps/cameraIntent'
import { getSubregionLearningFrame } from '@/features/world-countries/maps/subregionLearningFrames'

export interface CountryLearningMapProps {
  continent: Continent
  scopeCountries: readonly Country[]
  /** Optional wider Country collection used for the temporary order-edit overview. */
  overviewCountries?: readonly Country[]
  showNames?: boolean
  showHoverNames?: boolean
  showOrderNumbers?: boolean
  namedCountryId?: string | null
  highlightedCountryId?: string | null
  hoveredCountryId?: string | null
  showHighlightedNames?: boolean
  mapClassName?: string
  /** Optional caller-owned result/overview progress colors. */
  countryColorsById?: ReadonlyMap<string, string>
  /** Optional caller-owned neutral Learning patterns. */
  countryPatternsById?: ReadonlyMap<CountryId, SvgMapCountryPattern>
  /** Optional caller-owned inner-edge treatments, used for Capital recall status. */
  countryInnerGlowsById?: ReadonlyMap<CountryId, SvgMapCountryInnerGlow>
  /** Optional persistent Country Learning edge/halo treatments. */
  countryEdgeTreatmentsById?: ReadonlyMap<CountryId, SvgMapCountryEdgeTreatment>
  countryEdgeStroke?: string
  countryEdgeStrokeWidth?: string
  /** Optional semantic labels for the currently presented Country collection. */
  countryLabelsById?: ReadonlyMap<CountryId, string>
  /** Optional non-color descriptions for mapped Countries. */
  countryAccessibleDescriptionsById?: ReadonlyMap<string, string>
  /** Explicit map-answer candidates; generic clickability does not imply assistance. */
  answerSelectionCountryIds?: readonly CountryId[]
  /** Country location intentionally presented as the current task target. */
  taskTargetCountryId?: CountryId | null
  /** Caller-controlled concrete fill for the active task highlight. */
  highlightFill?: string
  /** Restrict rendered geometry to these canonical Countries when provided. */
  visibleCountryIds?: readonly CountryId[]
  /** One semantic camera intent; Country/Subregion identities are resolved here. */
  cameraIntent?: WorldCountriesMapCameraIntent
  onCountryClick?: (countryId: string) => void
  ariaLabel: string
}

/** Keep the default/overview camera broad for Oceania's scattered microstates. */
export function getCountryLearningMapDefaultZoomIds(
  continent: Continent,
  scopeSvgIds: readonly string[],
): readonly string[] {
  return continent === 'Oceania' ? [] : scopeSvgIds
}

/** Reusable map presentation for World Countries learning workflows. */
export function CountryLearningMap({
  continent,
  scopeCountries,
  overviewCountries,
  showNames = false,
  showHoverNames = false,
  showOrderNumbers = false,
  namedCountryId = null,
  highlightedCountryId = null,
  hoveredCountryId = null,
  showHighlightedNames = true,
  mapClassName,
  countryColorsById,
  countryPatternsById,
  countryInnerGlowsById,
  countryEdgeTreatmentsById,
  countryEdgeStroke = '#22d3ee',
  countryEdgeStrokeWidth = '2px',
  countryLabelsById,
  countryAccessibleDescriptionsById,
  answerSelectionCountryIds,
  taskTargetCountryId = null,
  highlightFill,
  visibleCountryIds,
  cameraIntent = DEFAULT_WORLD_COUNTRIES_MAP_CAMERA_INTENT,
  onCountryClick,
  ariaLabel,
}: CountryLearningMapProps) {
  const definition = useMemo(() => getContinentMapDefinition(continent), [continent])
  const [discovered, setDiscovered] = useState<readonly SvgMapCountry[]>([])
  const discoveredIds = useMemo(() => discovered.map(country => country.id), [discovered])
  const scopeSvgIds = useMemo(
    () => resolveCountriesToSvgIds(scopeCountries, discoveredIds),
    [discoveredIds, scopeCountries],
  )
  const zoomScopeSvgIds = useMemo(
    () => resolveCountriesToSvgIds(overviewCountries ?? scopeCountries, discoveredIds),
    [discoveredIds, overviewCountries, scopeCountries],
  )
  const interactionCountries = overviewCountries ?? scopeCountries
  const interactionSvgIds = useMemo(
    () => resolveCountriesToSvgIds(interactionCountries, discoveredIds),
    [discoveredIds, interactionCountries],
  )
  const highlightedSvgIds = useMemo(() => {
    if (overviewCountries) return []
    if (!highlightedCountryId) return []
    const country = scopeCountries.find(entry => entry.id === highlightedCountryId)
    return country ? countriesToSvgIds([country]).filter(id => discoveredIds.includes(id)) : []
  }, [discoveredIds, highlightedCountryId, overviewCountries, scopeCountries])
  const hoveredSvgId = useMemo(() => {
    if (!hoveredCountryId) return null
    const country = (overviewCountries ?? scopeCountries).find(entry => entry.id === hoveredCountryId)
    return country ? resolveCountriesToSvgIds([country], discoveredIds)[0] ?? null : null
  }, [discoveredIds, hoveredCountryId, overviewCountries, scopeCountries])
  const namedSvgIds = useMemo(() => {
    if (overviewCountries) return zoomScopeSvgIds
    if (showNames || showOrderNumbers) return scopeSvgIds
    if (!namedCountryId) return []
    const country = scopeCountries.find(entry => entry.id === namedCountryId)
    return country ? countriesToSvgIds([country]).filter(id => discoveredIds.includes(id)) : []
  }, [discoveredIds, namedCountryId, overviewCountries, scopeCountries, scopeSvgIds, showNames, showOrderNumbers, zoomScopeSvgIds])
  const countryLabels = useMemo(
    () => {
      if (countryLabelsById) {
        return Object.fromEntries([...countryLabelsById].flatMap(([countryId, label]) => {
          const country = interactionCountries.find(entry => entry.id === countryId)
          return country ? resolveCountriesToSvgIds([country], discoveredIds).map(svgId => [svgId, label] as const) : []
        }))
      }
      return showOrderNumbers ? createCountryOrderLabels(overviewCountries ?? scopeCountries, discoveredIds) : {}
    },
    [countryLabelsById, discoveredIds, interactionCountries, overviewCountries, scopeCountries, showOrderNumbers],
  )
  const defaultZoomIds = getCountryLearningMapDefaultZoomIds(continent, zoomScopeSvgIds)
  const cameraSignature = getWorldCountriesMapCameraIntentSignature(cameraIntent)
  const defaultCamera = useMemo<SvgMapCameraIntent>(
    () => defaultZoomIds.length
      ? { kind: 'country-bounds', countryIds: defaultZoomIds, padding: definition.zoomPadding }
      : { kind: 'default' },
    [defaultZoomIds, definition.zoomPadding],
  )
  const subregionCamera = useMemo<SvgMapCameraIntent>(() => {
    if (cameraIntent.kind !== 'subregion-learning') return { kind: 'default' }
    const frame = getSubregionLearningFrame(cameraIntent.subregionId)
    return frame?.mapDefinitionId === definition.id
      ? { kind: 'view-box', bounds: frame.bounds }
      : { kind: 'default' }
  // The signature intentionally keeps a stable frame object when only target
  // presentation changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraSignature, definition.id])
  const fitCountryCamera = useMemo<SvgMapCameraIntent>(() => cameraIntent.kind === 'fit-countries'
    ? {
      kind: 'country-bounds',
      countryIds: resolveCountriesToSvgIds(
        interactionCountries.filter(country => cameraIntent.countryIds.includes(country.id)),
        discoveredIds,
      ),
      padding: definition.zoomPadding,
    }
    : { kind: 'default' },
  // cameraSignature is the intentional semantic dependency for inline ID arrays.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [cameraSignature, definition.zoomPadding, discoveredIds, interactionCountries])
  const neighbourhoodCamera = useMemo<SvgMapCameraIntent>(() => cameraIntent.kind === 'target-neighbourhood'
    ? {
      kind: 'target-centric-neighbourhood',
      targetIds: resolveCountriesToSvgIds(
        interactionCountries.filter(country => country.id === cameraIntent.targetCountryId),
        discoveredIds,
      ),
      contextIds: resolveCountriesToSvgIds(
        interactionCountries.filter(country => (cameraIntent.contextCountryIds ?? []).includes(country.id)),
        discoveredIds,
      ),
    }
    : { kind: 'default' },
  // cameraSignature is the intentional semantic dependency for inline ID arrays.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [cameraSignature, discoveredIds, interactionCountries])
  const camera = cameraIntent.kind === 'subregion-learning'
    ? subregionCamera
    : cameraIntent.kind === 'fit-countries'
      ? fitCountryCamera
      : cameraIntent.kind === 'target-neighbourhood'
        ? neighbourhoodCamera
        : defaultCamera
  const visibleSvgIds = useMemo(
    () => visibleCountryIds === undefined
      ? undefined
      : resolveCountriesToSvgIds(
        (overviewCountries ?? scopeCountries).filter(country => visibleCountryIds.includes(country.id)),
        discoveredIds,
      ),
    [discoveredIds, overviewCountries, scopeCountries, visibleCountryIds],
  )
  const hiddenIds = useMemo(() => {
    if (visibleSvgIds === undefined) return []
    const visibleSet = new Set(visibleSvgIds)
    return discoveredIds.filter(id => !visibleSet.has(id))
  }, [discoveredIds, visibleSvgIds])
  const taskAssistance = useMemo(() => {
    if (answerSelectionCountryIds === undefined && taskTargetCountryId === null) return null

    const countryById = new Map(interactionCountries.map(country => [country.id, country]))
    const targetCountry = taskTargetCountryId ? countryById.get(taskTargetCountryId) : undefined
    const answerCountries = answerSelectionCountryIds === undefined
      ? []
      : answerSelectionCountryIds
        .map(id => countryById.get(id))
        .filter((country): country is Country => country !== undefined)
    const anchorDefinitions = getMapLearningAnchors(
      definition.id,
      [...answerCountries.map(country => country.id), ...(targetCountry ? [targetCountry.id] : [])],
    )
    const learningAnchors: SvgMapLearningAnchor[] = anchorDefinitions
      .filter(anchor => discoveredIds.includes(anchor.sourceSvgId))
      .map(anchor => ({
        sourceSvgId: anchor.sourceSvgId,
        kind: anchor.kind,
        sourceFingerprint: anchor.sourceFingerprint,
        ...(anchor.point ? { point: anchor.point } : {}),
      }))
    const syntheticDots: SvgMapSyntheticDot[] = getMapSyntheticDots(
      definition.id,
      [...answerCountries.map(country => country.id), ...(targetCountry ? [targetCountry.id] : [])],
    )
      .filter(dot => discoveredIds.includes(dot.sourceSvgId))
      .map(dot => ({
        sourceSvgId: dot.sourceSvgId,
        sourceFingerprint: dot.sourceFingerprint,
        point: dot.point,
      }))
    const targetSvgIds = targetCountry
      ? resolveCountriesToSvgIds([targetCountry], discoveredIds)
      : []
    const targetAnchor = anchorDefinitions.find(anchor => anchor.countryId === taskTargetCountryId)
    const taskTargetId = taskTargetCountryId === null
      ? null
      : targetAnchor?.sourceSvgId ?? targetSvgIds[0] ?? null

    return {
      answerSelectionIds: answerSelectionCountryIds === undefined
        ? undefined
        : countriesToSvgIds(answerCountries).filter(id => discoveredIds.includes(id)),
      taskTargetId,
      learningAnchors,
      ...(syntheticDots.length ? { syntheticDots } : {}),
    }
  }, [answerSelectionCountryIds, definition.id, discoveredIds, interactionCountries, taskTargetCountryId])
  const countryColors = useMemo(
    () => countryColorsById
      ? createCountryColorsById(scopeCountries, countryColorsById, discoveredIds)
      : [],
    [countryColorsById, discoveredIds, scopeCountries],
  )
  const countryPatterns = useMemo(
    () => countryPatternsById
      ? createCountryPatternsById(scopeCountries, countryPatternsById, discoveredIds)
      : [],
    [countryPatternsById, discoveredIds, scopeCountries],
  )
  const countryInnerGlows = useMemo(
    () => countryInnerGlowsById
      ? createCountryInnerGlowsById(scopeCountries, countryInnerGlowsById, discoveredIds)
      : [],
    [countryInnerGlowsById, discoveredIds, scopeCountries],
  )
  const countryEdgeOutlines = useMemo(
    () => countryEdgeTreatmentsById
      ? createCountryEdgeOutlines(
        interactionCountries,
        countryEdgeTreatmentsById,
        discoveredIds,
        countryEdgeStroke,
        countryEdgeStrokeWidth,
      )
      : [],
    [countryEdgeStroke, countryEdgeStrokeWidth, countryEdgeTreatmentsById, discoveredIds, interactionCountries],
  )
  const descriptionId = `country-learning-map-descriptions-${useId().replace(/:/g, '')}`
  const countryDescriptions = useMemo(
    () => countryAccessibleDescriptionsById
      ? scopeCountries.map(country => `${country.country}: ${countryAccessibleDescriptionsById.get(country.id) ?? 'No mapped status description.'}`)
      : [],
    [countryAccessibleDescriptionsById, scopeCountries],
  )
  const unmutedSvgIds = overviewCountries ? zoomScopeSvgIds : scopeSvgIds
  const mutedIds = useMemo(() => {
    const unmutedSet = new Set(unmutedSvgIds)
    return discoveredIds.filter(id => !unmutedSet.has(id))
  }, [discoveredIds, unmutedSvgIds])
  return (
    <div>
      <SvgMapView
        svgUrl={definition.svgUrl}
        ariaLabel={ariaLabel}
        ariaDescribedBy={countryDescriptions.length ? descriptionId : undefined}
        highlightedIds={highlightedSvgIds}
        hoveredId={hoveredSvgId}
        hoverableIds={onCountryClick ? interactionSvgIds : undefined}
        mutedIds={mutedIds}
        hiddenIds={hiddenIds}
        namedIds={namedSvgIds}
        selectableIds={onCountryClick ? interactionSvgIds : []}
        countryLabels={countryLabels}
        countryColors={countryColors}
        countryPatterns={countryPatterns}
        countryInnerGlows={countryInnerGlows}
        groupOutlines={countryEdgeOutlines}
        taskAssistance={taskAssistance}
        camera={camera}
        className={mapClassName}
        settings={{ showHighlightedNames, hoverHighlight: hoveredCountryId !== null, hoverShowName: showHoverNames, hoverFill: '#0f766e', hoverStroke: '#d4d4d8', hoverStrokeWidth: '2px', ...(highlightFill ? { highlightFill } : {}) }}
        onCountriesLoaded={setDiscovered}
        onCountryClick={svgId => {
          const country = getCountryForSvgId(svgId, interactionCountries)
          if (country) onCountryClick?.(country.id)
        }}
      />
      {countryDescriptions.length > 0 && (
        <ul id={descriptionId} className="sr-only" aria-label="Country map descriptions">
          {countryDescriptions.map(description => <li key={description}>{description}</li>)}
        </ul>
      )}
    </div>
  )
}
