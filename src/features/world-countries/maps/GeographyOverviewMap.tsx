import { useCallback, useId, useMemo, useState } from 'react'
import type { Continent, Country, CountryId } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import { getCountriesForContinent, getCountriesForSubregion } from '@/features/world-countries/geography/queries'
import { useWorldCountriesPopulation } from '@/features/world-countries/WorldCountriesPopulationContext'
import {
  createContinentHoverGroups,
  createCountryColors,
  createCountryColorsById,
  createCountryInnerGlowsById,
  createCountryPatternsById,
  createCountryEdgeOutlines,
  createSubregionHoverGroups,
  getCountryForSvgId,
  getSubregionHoverGroupId,
  resolveCountryIdsToSvgIds,
  resolveCountriesToSvgIds,
  resolveSvgIdsOutsideCountryPopulation,
  type SvgMapCountryEdgeTreatment,
} from './geographyMapAdapter'
import { getMapLearningAnchors } from './learningAnchors'
import { getContinentMapDefinition, WORLD_MAP_DEFINITION } from './mapDefinitions'
import { getMapSyntheticDots } from './syntheticDots'
import type { SvgMapCameraIntent, SvgMapCountryInnerGlow, SvgMapCountryPattern, SvgMapGroupOutline } from './SvgMapController'
import { SvgMapView, type SvgMapCountry, type SvgMapLoadState } from './SvgMapView'
import { getSubregionLearningFrame } from './subregionLearningFrames'
import { WORLD_COUNTRIES_MAP_COUNTRY_FILL, WORLD_COUNTRIES_MAP_SELECTION_STROKE } from './worldCountriesMapPalette'
import {
  DEFAULT_WORLD_COUNTRIES_MAP_CAMERA_INTENT,
  getWorldCountriesMapCameraIntentSignature,
  type WorldCountriesMapCameraIntent,
} from './cameraIntent'

const GEOGRAPHY_OVERVIEW_HOVER_FILL = '#0f766e'
const GEOGRAPHY_OVERVIEW_HOVER_STROKE = '#d4d4d8'
const GEOGRAPHY_OVERVIEW_SELECTION_STROKE = WORLD_COUNTRIES_MAP_SELECTION_STROKE
const GEOGRAPHY_OVERVIEW_HOVER_STROKE_WIDTH = '2px'
const EMPTY_COUNTRY_IDS: readonly CountryId[] = []

export interface GeographyOverviewMapProps {
  level: 'world' | 'continent'
  continent?: Continent
  /** A temporary geographic focus, such as a selected Subregion. */
  focusedSubregionId?: SubregionId | null
  /** When supplied, the map presents these Subregions as the current selection at World or Continent scope. */
  selectedSubregionIds?: readonly SubregionId[]
  /** How semantic geographic selection is presented; scoped selection mutes outside geometry by default. */
  selectionPresentation?: 'scope' | 'outline-only'
  /** When supplied, the map presents these Countries as the current scope. */
  selectedCountryIds?: readonly CountryId[]
  /** Generic Country emphasis owned by the caller (for example learned Countries). */
  coloredCountryIds?: ReadonlySet<CountryId> | readonly CountryId[]
  countryColor?: string
  /** Caller-resolved semantic progress colors; this map does not interpret them. */
  countryColorsById?: ReadonlyMap<CountryId, string>
  /** Caller-resolved semantic fill patterns; this map only adapts them to SVG. */
  countryPatternsById?: ReadonlyMap<CountryId, SvgMapCountryPattern>
  /** Caller-resolved inner edge treatments; this map only adapts them to SVG. */
  countryInnerGlowsById?: ReadonlyMap<CountryId, SvgMapCountryInnerGlow>
  /** Caller-resolved persistent Country edge/halo treatment; this map only adapts it to SVG. */
  countryEdgeTreatmentsById?: ReadonlyMap<CountryId, SvgMapCountryEdgeTreatment>
  countryEdgeStroke?: string
  countryEdgeStrokeWidth?: string
  /** Caller-owned Country IDs to emphasize with the map's highlight treatment. */
  highlightedCountryIds?: readonly CountryId[]
  /** Caller-controlled fill for highlighted Country geometry. */
  highlightFill?: string
  /** Caller-owned Country IDs whose labels should be visible. */
  namedCountryIds?: readonly CountryId[]
  /** One semantic camera intent; Country/Subregion identities are resolved here. */
  cameraIntent?: WorldCountriesMapCameraIntent
  /** Country identity for a task marker/representative anchor; translated to SVG at this map boundary. */
  taskTargetCountryId?: CountryId | null
  /** Optional non-color descriptions for the mapped Countries. */
  countryAccessibleDescriptionsById?: ReadonlyMap<CountryId, string>
  /** Optional caller-owned population snapshot; defaults to the active context population. */
  countryPopulation?: readonly Country[]
  /** Caller-controlled Country IDs whose geometry and interaction are hidden. */
  hiddenCountryIds?: readonly CountryId[]
  /** When enabled, hide discovered SVG geometry not represented by the active Country population. */
  hideCountriesOutsidePopulation?: boolean
  /** Disable caller-facing Country hover/click interaction while keeping the map mounted. */
  interactive?: boolean
  hoveredGroupId?: string | null
  onHoverGroup?: (groupId: string | null) => void
  onCountryClick?: (country: Country) => void
  onMapStateChange?: (state: SvgMapLoadState) => void
  ariaLabel?: string
}

/**
 * Reusable World/Continent exploration map.
 *
 * This component owns only Geography-to-SVG presentation and interaction.
 * Callers interpret a Country click as navigation, selection, or another
 * workflow action through the callbacks.
 */
export function GeographyOverviewMap({
  level,
  continent,
  focusedSubregionId = null,
  selectedSubregionIds,
  selectionPresentation = 'scope',
  selectedCountryIds,
  coloredCountryIds = EMPTY_COUNTRY_IDS,
  countryColor = '#16a34a',
  countryColorsById,
  countryPatternsById,
  countryInnerGlowsById,
  countryEdgeTreatmentsById,
  countryEdgeStroke = '#22d3ee',
  countryEdgeStrokeWidth = '2px',
  highlightedCountryIds = EMPTY_COUNTRY_IDS,
  highlightFill,
  namedCountryIds = EMPTY_COUNTRY_IDS,
  cameraIntent = DEFAULT_WORLD_COUNTRIES_MAP_CAMERA_INTENT,
  taskTargetCountryId = null,
  countryAccessibleDescriptionsById,
  countryPopulation,
  hiddenCountryIds = EMPTY_COUNTRY_IDS,
  hideCountriesOutsidePopulation = false,
  interactive = true,
  hoveredGroupId = null,
  onHoverGroup,
  onCountryClick,
  onMapStateChange,
  ariaLabel,
}: GeographyOverviewMapProps) {
  const contextCountries = useWorldCountriesPopulation()
  const activeCountries = countryPopulation ?? contextCountries
  const definition = useMemo(
    () => level === 'world' || !continent
      ? WORLD_MAP_DEFINITION
      : getContinentMapDefinition(continent),
    [continent, level],
  )
  const visibleCountries = useMemo(
    () => level === 'world' || !continent ? activeCountries : getCountriesForContinent(continent, activeCountries),
    [activeCountries, continent, level],
  )
  const focusCountries = useMemo(
    () => focusedSubregionId && continent
      ? getCountriesForSubregion(continent, focusedSubregionId, visibleCountries)
      : visibleCountries,
    [continent, focusedSubregionId, visibleCountries],
  )
  const selectedCountries = useMemo(() => {
    // An explicit Country selection is an instruction, not a Continent-level
    // affordance: the World map honours it the same way a Continent map does.
    if (selectedCountryIds !== undefined) {
      const selected = new Set(selectedCountryIds)
      return visibleCountries.filter(country => selected.has(country.id))
    }
    if (selectedSubregionIds === undefined || (level === 'continent' && !continent)) return []
    const selected = new Set(selectedSubregionIds)
    return visibleCountries.filter(country => selected.has(country.subregionId))
  }, [continent, level, selectedCountryIds, selectedSubregionIds, visibleCountries])
  const [mapCountries, setMapCountries] = useState<readonly SvgMapCountry[]>([])

  const mapCountryIds = useMemo(() => mapCountries.map(country => country.id), [mapCountries])
  const hoverGroups = useMemo(() => {
    const discoveredIds = new Set(mapCountryIds)
    return level === 'world'
      ? createContinentHoverGroups(visibleCountries, discoveredIds)
      : createSubregionHoverGroups(continent ?? '', visibleCountries, discoveredIds)
  }, [continent, level, mapCountryIds, visibleCountries])

  const visibleSvgIds = useMemo(
    () => resolveCountriesToSvgIds(visibleCountries, mapCountryIds),
    [mapCountryIds, visibleCountries],
  )
  const focusSvgIds = useMemo(
    () => resolveCountriesToSvgIds(focusCountries, mapCountryIds),
    [focusCountries, mapCountryIds],
  )
  const selectedSvgIds = useMemo(
    () => resolveCountriesToSvgIds(selectedCountries, mapCountryIds),
    [mapCountryIds, selectedCountries],
  )
  const highlightedCountryIdSet = useMemo(() => new Set(highlightedCountryIds), [highlightedCountryIds])
  const highlightedSvgIds = useMemo(
    () => resolveCountriesToSvgIds(
      visibleCountries.filter(country => highlightedCountryIdSet.has(country.id)),
      mapCountryIds,
    ),
    [highlightedCountryIdSet, mapCountryIds, visibleCountries],
  )
  const namedCountryIdSet = useMemo(() => new Set(namedCountryIds), [namedCountryIds])
  const namedSvgIds = useMemo(
    () => resolveCountriesToSvgIds(
      visibleCountries.filter(country => namedCountryIdSet.has(country.id)),
      mapCountryIds,
    ),
    [mapCountryIds, namedCountryIdSet, visibleCountries],
  )
  const hiddenCountryIdSet = useMemo(() => new Set(hiddenCountryIds), [hiddenCountryIds])
  const explicitlyHiddenSvgIds = useMemo(
    () => resolveCountriesToSvgIds(
      visibleCountries.filter(country => hiddenCountryIdSet.has(country.id)),
      mapCountryIds,
    ),
    [hiddenCountryIdSet, mapCountryIds, visibleCountries],
  )
  const hiddenOutsidePopulationSvgIds = useMemo(
    () => hideCountriesOutsidePopulation
      ? resolveSvgIdsOutsideCountryPopulation(visibleCountries, mapCountryIds)
      : [],
    [hideCountriesOutsidePopulation, mapCountryIds, visibleCountries],
  )
  const hiddenSvgIds = useMemo(
    () => [...new Set([...explicitlyHiddenSvgIds, ...hiddenOutsidePopulationSvgIds])],
    [explicitlyHiddenSvgIds, hiddenOutsidePopulationSvgIds],
  )
  const [mapHoveredGroupId, setMapHoveredGroupId] = useState<string | null>(null)
  const activeHoveredGroupId = interactive ? hoveredGroupId ?? mapHoveredGroupId : null
  const hoveredGroupSvgIds = useMemo(
    () => hoverGroups.find(group => group.id === activeHoveredGroupId)?.countryIds ?? EMPTY_COUNTRY_IDS,
    [activeHoveredGroupId, hoverGroups],
  )
  const hasContinentScope = level === 'continent'
  const hasSelectedCountries = selectedCountryIds !== undefined
  const hasSelectedSubregions = selectedSubregionIds !== undefined && selectedSubregionIds.length > 0
  const hasGeographicSelection = selectedCountryIds === undefined && selectedSubregionIds !== undefined
  const hasHoveredSubregionScope = level === 'continent' && Boolean(activeHoveredGroupId)
  const scopedSvgIds = useMemo(() => focusedSubregionId
    ? focusSvgIds
    : hasSelectedCountries
      ? selectedSvgIds
    : hasSelectedSubregions
      ? selectedSvgIds
      : hasHoveredSubregionScope
        ? hoveredGroupSvgIds
        : hasContinentScope
          ? visibleSvgIds
          : EMPTY_COUNTRY_IDS, [focusSvgIds, focusedSubregionId, hasContinentScope, hasHoveredSubregionScope, hasSelectedCountries, hasSelectedSubregions, hoveredGroupSvgIds, selectedSvgIds, visibleSvgIds])
  const hasScopedCountries = Boolean(
    focusedSubregionId || selectedCountryIds !== undefined || selectedSubregionIds !== undefined || hasHoveredSubregionScope || hasContinentScope,
  )
  // Selection controls presentation, not which Countries can be chosen next.
  // A focused Subregion is the sole intentional interaction restriction.
  const hoverableSvgIds = useMemo(
    () => interactive ? focusedSubregionId ? focusSvgIds : visibleSvgIds : EMPTY_COUNTRY_IDS,
    [focusedSubregionId, focusSvgIds, interactive, visibleSvgIds],
  )
  const selectableSvgIds = useMemo(
    () => interactive ? focusedSubregionId ? focusSvgIds : visibleSvgIds : EMPTY_COUNTRY_IDS,
    [focusedSubregionId, focusSvgIds, interactive, visibleSvgIds],
  )
  const restrictCountryClicks = Boolean(
    focusedSubregionId || (selectedSubregionIds === undefined && hasHoveredSubregionScope),
  )
  const handleCountryClick = useCallback((svgId: string) => {
    if (!interactive) return
    if (restrictCountryClicks && !scopedSvgIds.includes(svgId)) return
    const entry = getCountryForSvgId(svgId, visibleCountries)
    if (!entry) return
    onCountryClick?.(entry)
  }, [interactive, onCountryClick, restrictCountryClicks, scopedSvgIds, visibleCountries])
  // A fresh empty array here would change `mutedIds` identity on every hover
  // and re-run the whole declarative presentation over every discovered
  // Country, which is the dominant cost on the 209-path World map.
  const mutedSvgIds = useMemo(() => {
    if (!hasScopedCountries || selectionPresentation === 'outline-only') return EMPTY_COUNTRY_IDS
    const activeIds = new Set(
      hasGeographicSelection
        ? [...scopedSvgIds, ...hoveredGroupSvgIds]
        : scopedSvgIds,
    )
    return mapCountryIds.filter(id => !activeIds.has(id))
  }, [hasGeographicSelection, hasScopedCountries, hoveredGroupSvgIds, mapCountryIds, scopedSvgIds, selectionPresentation])
  const countryColors = useMemo(() => {
    const colors: Array<readonly [string, string]> = []
    const colorableCountries = highlightedCountryIdSet.size
      ? visibleCountries.filter(country => !highlightedCountryIdSet.has(country.id))
      : visibleCountries
    if (countryColorsById) colors.push(...createCountryColorsById(colorableCountries, countryColorsById, mapCountryIds))
    if (!countryColorsById) colors.push(...createCountryColors(colorableCountries, coloredCountryIds, mapCountryIds, countryColor))
    return colors
  }, [coloredCountryIds, countryColor, countryColorsById, highlightedCountryIdSet, mapCountryIds, visibleCountries])
  const countryPatterns = useMemo(
    () => countryPatternsById
      ? createCountryPatternsById(visibleCountries, countryPatternsById, mapCountryIds)
      : [],
    [countryPatternsById, mapCountryIds, visibleCountries],
  )

  const countryInnerGlows = useMemo(
    () => countryInnerGlowsById
      ? createCountryInnerGlowsById(visibleCountries, countryInnerGlowsById, mapCountryIds)
      : [],
    [countryInnerGlowsById, mapCountryIds, visibleCountries],
  )

  const hoveredCountryId = useMemo(
    () => hoveredGroupSvgIds[0] ?? null,
    [hoveredGroupSvgIds],
  )
  const selectedGroupIds = useMemo(() => {
    if (!hasContinentScope || !hasGeographicSelection) return new Set<string>()
    const selectedIds = new Set(selectedSvgIds)
    return new Set(
      hoverGroups
        .filter(group => group.countryIds.some(countryId => selectedIds.has(countryId)))
        .map(group => group.id),
    )
  }, [hasContinentScope, hasGeographicSelection, hoverGroups, selectedSvgIds])
  const selectedSubregionOutlines = useMemo<readonly SvgMapGroupOutline[]>(() => {
    if (level !== 'world' || selectedSubregionIds === undefined) return []
    return selectedSubregionIds.flatMap(subregionId => {
      const countryIds = resolveCountriesToSvgIds(
        visibleCountries.filter(country => country.subregionId === subregionId),
        mapCountryIds,
      )
      return countryIds.length > 0
        ? [{
            id: getSubregionHoverGroupId(subregionId),
            countryIds,
            stroke: GEOGRAPHY_OVERVIEW_SELECTION_STROKE,
            strokeWidth: GEOGRAPHY_OVERVIEW_HOVER_STROKE_WIDTH,
            visible: true,
          }]
        : []
    })
  }, [level, mapCountryIds, selectedSubregionIds, visibleCountries])
  const countryEdgeOutlines = useMemo(
    () => countryEdgeTreatmentsById
      ? createCountryEdgeOutlines(
        visibleCountries,
        countryEdgeTreatmentsById,
        mapCountryIds,
        countryEdgeStroke,
        countryEdgeStrokeWidth,
      )
      : [],
    [countryEdgeStroke, countryEdgeStrokeWidth, countryEdgeTreatmentsById, mapCountryIds, visibleCountries],
  )
  const groupOutlines = useMemo<readonly SvgMapGroupOutline[]>(
    () => [...countryEdgeOutlines, ...hoverGroups.map(group => {
      const selected = selectedGroupIds.has(group.id)
      return {
        id: group.id,
        countryIds: group.countryIds,
        ...(level === 'world' ? { effect: 'outer-boundary' as const } : {}),
        stroke: selected ? GEOGRAPHY_OVERVIEW_SELECTION_STROKE : GEOGRAPHY_OVERVIEW_HOVER_STROKE,
        strokeWidth: GEOGRAPHY_OVERVIEW_HOVER_STROKE_WIDTH,
        visible: selected,
      }
    }), ...selectedSubregionOutlines],
    [countryEdgeOutlines, hoverGroups, level, selectedGroupIds, selectedSubregionOutlines],
  )
  const transientGroupOutlineIds = useMemo(
    () => activeHoveredGroupId === null ? EMPTY_COUNTRY_IDS : [activeHoveredGroupId],
    [activeHoveredGroupId],
  )
  const taskAssistance = useMemo(() => {
    if (taskTargetCountryId === null) return null
    const targetCountry = visibleCountries.find(country => country.id === taskTargetCountryId)
    if (!targetCountry) return null

    const anchorDefinitions = getMapLearningAnchors(definition.id, [targetCountry.id])
    const learningAnchors = anchorDefinitions
      .filter(anchor => mapCountryIds.includes(anchor.sourceSvgId))
      .map(anchor => ({
        sourceSvgId: anchor.sourceSvgId,
        kind: anchor.kind,
        sourceFingerprint: anchor.sourceFingerprint,
        ...(anchor.point ? { point: anchor.point } : {}),
      }))
    const syntheticDots = getMapSyntheticDots(definition.id, [targetCountry.id])
      .filter(dot => mapCountryIds.includes(dot.sourceSvgId))
      .map(dot => ({
        sourceSvgId: dot.sourceSvgId,
        sourceFingerprint: dot.sourceFingerprint,
        point: dot.point,
      }))
    const targetSvgIds = resolveCountriesToSvgIds([targetCountry], mapCountryIds)
    const targetAnchor = anchorDefinitions.find(anchor => (
      anchor.countryId === targetCountry.id && mapCountryIds.includes(anchor.sourceSvgId)
    ))

    return {
      taskTargetId: targetAnchor?.sourceSvgId ?? targetSvgIds[0] ?? null,
      learningAnchors,
      ...(syntheticDots.length ? { syntheticDots } : {}),
    }
  }, [definition.id, mapCountryIds, taskTargetCountryId, visibleCountries])
  const defaultZoomIds = level === 'continent' && continent && (focusedSubregionId || definition.domainContinents.length > 1)
    ? (focusedSubregionId ? focusSvgIds : visibleSvgIds)
    : EMPTY_COUNTRY_IDS

  const cameraSignature = getWorldCountriesMapCameraIntentSignature(cameraIntent)
  const camera = useMemo<SvgMapCameraIntent>(() => {
    switch (cameraIntent.kind) {
      case 'default':
        return defaultZoomIds.length
          ? { kind: 'country-bounds', countryIds: defaultZoomIds, padding: definition.zoomPadding }
          : { kind: 'default' }
      case 'subregion-learning': {
        const frame = getSubregionLearningFrame(cameraIntent.subregionId)
        return frame?.mapDefinitionId === definition.id
          ? { kind: 'view-box', bounds: frame.bounds }
          : { kind: 'default' }
      }
      case 'fit-countries':
        return {
          kind: 'country-bounds',
          countryIds: resolveCountryIdsToSvgIds(cameraIntent.countryIds, visibleCountries, mapCountryIds),
          padding: definition.zoomPadding,
        }
      case 'target-neighbourhood':
        return {
          kind: 'target-centric-neighbourhood',
          targetIds: resolveCountryIdsToSvgIds([cameraIntent.targetCountryId], visibleCountries, mapCountryIds),
          contextIds: resolveCountryIdsToSvgIds(cameraIntent.contextCountryIds ?? [], visibleCountries, mapCountryIds),
        }
    }
  // The signature intentionally stabilizes same-semantic caller objects so
  // target feedback does not reapply a stable learning camera.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraSignature, defaultZoomIds, definition.id, definition.zoomPadding, mapCountryIds, visibleCountries])

  const title = level === 'world' ? 'World' : continent ?? 'Continent'
  const descriptionId = `geography-map-descriptions-${useId().replace(/:/g, '')}`
  const countryDescriptions = useMemo(
    () => countryAccessibleDescriptionsById
      ? visibleCountries
        .filter(country => !hiddenCountryIdSet.has(country.id))
        .map(country => `${country.country}: ${countryAccessibleDescriptionsById.get(country.id) ?? 'No mapped status description.'}`)
      : [],
    [countryAccessibleDescriptionsById, hiddenCountryIdSet, visibleCountries],
  )
  const descriptions = countryDescriptions
  const mapSettings = useMemo(() => ({
    countryFill: WORLD_COUNTRIES_MAP_COUNTRY_FILL,
    hoverHighlight: level !== 'world',
    hoverShowName: level !== 'world',
    hoverScope: 'group' as const,
    hoverFill: GEOGRAPHY_OVERVIEW_HOVER_FILL,
    showHighlightedNames: false,
    ...(highlightFill ? { highlightFill } : {}),
  }), [highlightFill, level])

  return (
    <div>
      <SvgMapView
        svgUrl={definition.svgUrl}
        ariaLabel={ariaLabel ?? `Geography map of ${title}`}
        ariaDescribedBy={descriptions.length ? descriptionId : undefined}
        settings={mapSettings}
        hoverGroups={hoverGroups}
        groupOutlines={groupOutlines}
        transientGroupOutlineIds={transientGroupOutlineIds}
        highlightedIds={highlightedSvgIds}
        hiddenIds={hiddenSvgIds}
        hoverableIds={hoverableSvgIds}
        selectableIds={selectableSvgIds}
        hoveredId={hoveredCountryId}
        mutedIds={mutedSvgIds}
        countryColors={countryColors}
        countryPatterns={countryPatterns}
        countryInnerGlows={countryInnerGlows}
        namedIds={namedSvgIds}
        camera={camera}
        taskAssistance={taskAssistance}
        onCountriesLoaded={setMapCountries}
        onLoadStateChange={onMapStateChange}
        onCountryHover={svgId => {
          const group = hoverGroups.find(candidate => candidate.countryIds.includes(svgId ?? ''))
          setMapHoveredGroupId(group?.id ?? null)
          onHoverGroup?.(group?.id ?? null)
        }}
        onCountryClick={handleCountryClick}
      />
      {descriptions.length > 0 && (
        <ul id={descriptionId} className="sr-only" aria-label={`${title} Country map descriptions`}>
          {descriptions.map(description => <li key={description}>{description}</li>)}
        </ul>
      )}
    </div>
  )
}
