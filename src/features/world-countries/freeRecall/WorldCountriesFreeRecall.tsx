import { useCallback, useMemo, useState } from 'react'
import type { AnswerMode } from '@/core/types'
import { useSettings } from '@/app/settings/SettingsContext'
import type { Continent } from '@/features/world-countries/data/countries'
import { useCountryPopulation } from '@/features/world-countries/CountryPopulationContext'
import { useWorldCountriesGeographyRevision } from '@/features/world-countries/geography/geographyRefresh'
import { getContinentMetadata } from '@/features/world-countries/geography/continentMetadataStore'
import { getSubregionsForContinentInEffectiveOrder } from '@/features/world-countries/geography/queries'
import { readWorldCountriesGeography } from '@/features/world-countries/geography/worldScope'
import { getCountriesForSubregionScopeInEffectiveOrder, getSubregionScopeLabel, normalizeSubregionScope, toggleContinentInScope, toggleSubregionInScope, toggleWorldScope } from '@/features/world-countries/geography/subregionScope'
import type { SvgMapLoadState } from '@/features/world-countries/maps/SvgMapView'
import { FreeRecallResultsRails, FreeRecallSessionRails } from './FreeRecallSessionRails'
import { FreeRecallResultsView, FreeRecallSessionView } from './FreeRecallSessionView'
import { FreeRecallSetup } from './FreeRecallSetup'
import { createFreeRecallSession, type FreeRecallMode, type FreeRecallRun, type FreeRecallSessionState } from './freeRecallSession'
import type { SubregionId } from '@/features/world-countries/data/subregions'


type FreeRecallPhase = 'setup' | 'session' | 'results'

export function WorldCountriesFreeRecall({ answerMode: _answerMode, onExit, returnLabel = 'Back to Playground' }: { answerMode: AnswerMode; onExit?: () => void; returnLabel?: string }) {
  const { settings } = useSettings()
  const activeCountries = useCountryPopulation()
  const geographyRevision = useWorldCountriesGeographyRevision()
  const [phase, setPhase] = useState<FreeRecallPhase>('setup')
  const [selectedContinent, setSelectedContinent] = useState<Continent | null>(null)
  const [selectedSubregionIds, setSelectedSubregionIds] = useState<readonly SubregionId[]>([])
  const [mode, setMode] = useState<FreeRecallMode>('countries')
  const [hoveredGroupId, setHoveredGroupId] = useState<string | null>(null)
  const [mapState, setMapState] = useState<SvgMapLoadState>('loading')
  const [readyMapKey, setReadyMapKey] = useState<string | null>(null)
  const [run, setRun] = useState<FreeRecallRun | null>(null)

  const geography = useMemo(() => {
    void geographyRevision
    return readWorldCountriesGeography(activeCountries)
  }, [activeCountries, geographyRevision])
  const { worldOrder, metadata: selectionMetadata } = geography
  const normalizedSelection = useMemo(
    () => normalizeSubregionScope({ subregionIds: selectedSubregionIds }, activeCountries, selectionMetadata),
    [activeCountries, selectedSubregionIds, selectionMetadata],
  )
  const selectedScopeSubregionIds = normalizedSelection.subregionIds
  const continentMetadata = useMemo(() => {
    void geographyRevision
    return selectedContinent ? getContinentMetadata(selectedContinent) : null
  }, [geographyRevision, selectedContinent])
  const subregions = useMemo(
    () => selectedContinent
      ? getSubregionsForContinentInEffectiveOrder(selectedContinent, activeCountries, continentMetadata)
      : [],
    [activeCountries, continentMetadata, geographyRevision, selectedContinent],
  )
  const setupScopeCountries = useMemo(
    () => getCountriesForSubregionScopeInEffectiveOrder(normalizedSelection, activeCountries, selectionMetadata),
    [activeCountries, normalizedSelection, selectionMetadata],
  )
  const mapKey = selectedContinent ?? 'world'
  const mapReady = readyMapKey === mapKey && mapState === 'ready'

  const handleMapStateChange = useCallback((nextState: SvgMapLoadState) => {
    setMapState(nextState)
    if (nextState === 'ready') setReadyMapKey(mapKey)
    else setReadyMapKey(current => current === mapKey ? null : current)
  }, [mapKey])
  const selectContinent = useCallback((continent: Continent) => {
    setSelectedContinent(continent)
    setHoveredGroupId(null)
  }, [])
  const goToWorld = useCallback(() => {
    setSelectedContinent(null)
    setHoveredGroupId(null)
  }, [])
  const toggleSubregion = useCallback((subregionId: SubregionId) => {
    if (!selectedContinent) return
    setSelectedSubregionIds(toggleSubregionInScope(normalizedSelection, subregionId, activeCountries, selectionMetadata).subregionIds)
  }, [activeCountries, normalizedSelection, selectedContinent, selectionMetadata])
  const toggleEntireContinent = useCallback(() => {
    if (!selectedContinent) return
    setSelectedSubregionIds(toggleContinentInScope(normalizedSelection, selectedContinent, activeCountries, selectionMetadata).subregionIds)
  }, [activeCountries, normalizedSelection, selectedContinent, selectionMetadata])
  const toggleWorldContinent = useCallback((continent: Continent) => {
    setSelectedSubregionIds(toggleContinentInScope(normalizedSelection, continent, activeCountries, selectionMetadata).subregionIds)
  }, [activeCountries, normalizedSelection, selectionMetadata])
  const toggleWorld = useCallback(() => {
    setSelectedSubregionIds(toggleWorldScope(normalizedSelection, activeCountries, selectionMetadata).subregionIds)
  }, [activeCountries, normalizedSelection, selectionMetadata])

  const startRun = useCallback((nextMode: FreeRecallMode = mode) => {
    if (setupScopeCountries.length === 0 || !mapReady) return
    const sessionCountries = setupScopeCountries.map(country => ({ id: country.id, country: country.country, capital: country.capital }))
    const nextRun: FreeRecallRun = {
      subregionIds: [...selectedScopeSubregionIds],
      scopeLabel: getSubregionScopeLabel(normalizedSelection, activeCountries, selectionMetadata),
      mode: nextMode,
      fuzzyMatching: settings.worldCountriesFuzzyAnswerMatching,
      population: [...activeCountries],
      scopeCountries: [...setupScopeCountries],
      session: createFreeRecallSession(nextMode, sessionCountries),
    }
    setRun(nextRun)
    setPhase('session')
    setHoveredGroupId(null)
  }, [activeCountries, mapReady, mode, normalizedSelection, selectedScopeSubregionIds, selectionMetadata, settings.worldCountriesFuzzyAnswerMatching, setupScopeCountries])

  const updateSession = useCallback((session: FreeRecallSessionState) => {
    setRun(current => current ? { ...current, session } : current)
    if (session.phase === 'complete') setPhase('results')
  }, [])
  const backToSetup = useCallback(() => {
    setRun(null)
    setPhase('setup')
  }, [])
  const recallAgain = useCallback(() => {
    if (!run) return
    startRun(run.mode)
  }, [run, startRun])
  const changeSetup = useCallback(() => {
    setRun(null)
    setPhase('setup')
  }, [])

  if (phase === 'setup') {
    return (
      <FreeRecallSetup
        activeCountries={activeCountries}
        selectedContinent={selectedContinent}
        selectedScopeSubregionIds={selectedScopeSubregionIds}
        setupScopeCountries={setupScopeCountries}
        selection={normalizedSelection}
        selectionMetadata={selectionMetadata}
        worldOrder={worldOrder}
        subregions={subregions}
        hoveredGroupId={hoveredGroupId}
        onHoverGroup={setHoveredGroupId}
        onWorld={goToWorld}
        onSelectContinent={selectContinent}
        onToggleContinent={toggleWorldContinent}
        onToggleWorld={toggleWorld}
        onToggleSubregion={toggleSubregion}
        onSelectEntireContinent={toggleEntireContinent}
        onMapStateChange={handleMapStateChange}
        mode={mode}
        onModeChange={setMode}
        canStart={Boolean(setupScopeCountries.length > 0 && mapReady)}
        mapState={mapState}
        onStart={() => startRun()}
        onExit={onExit}
        returnLabel={returnLabel}
      />
    )
  }

  if (!run) return null
  if (phase === 'results') {
    return (
      <>
        <FreeRecallResultsRails run={run} onRecallAgain={recallAgain} onChangeSetup={changeSetup} onExit={onExit ?? (() => undefined)} />
        <FreeRecallResultsView run={run} />
      </>
    )
  }

  return (
    <>
      <FreeRecallSessionRails run={run} onBackToSetup={backToSetup} onFinish={() => updateSession({ ...run.session, phase: 'complete', pendingCapitalCountryId: null })} />
      <FreeRecallSessionView run={run} onSessionChange={updateSession} onFinish={() => setPhase('results')} />
    </>
  )
}
