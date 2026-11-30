import { useId, useMemo } from 'react'
import { useRails } from '@/app/layout/PageLayoutContext'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import type { SubregionDefinition, SubregionId } from '@/features/world-countries/data/subregions'
import type { WorldCountriesSubregionScope, WorldCountriesSubregionScopeMetadata } from '@/features/world-countries/geography/subregionScope'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import type { SvgMapLoadState } from '@/features/world-countries/maps/SvgMapView'
import { GeographySelectionRail } from '@/features/world-countries/ui/GeographySelectionRail'
import { MapSurface } from '@/features/world-countries/ui/MapSurface'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'
import { FREE_RECALL_MODE_DEFINITIONS, getFreeRecallModeDescription, getFreeRecallModeLabel } from './freeRecallPresentation'
import type { FreeRecallMode } from './freeRecallSession'

export interface FreeRecallSetupProps {
  activeCountries: readonly Country[]
  selectedContinent: Continent | null
  selectedScopeSubregionIds: readonly SubregionId[]
  setupScopeCountries: readonly Country[]
  selection: WorldCountriesSubregionScope
  selectionMetadata: WorldCountriesSubregionScopeMetadata
  worldOrder: readonly Continent[]
  subregions: readonly SubregionDefinition[]
  hoveredGroupId: string | null
  onHoverGroup: (groupId: string | null) => void
  onWorld: () => void
  onSelectContinent: (continent: Continent) => void
  onToggleContinent: (continent: Continent) => void
  onToggleWorld: () => void
  onToggleSubregion: (subregionId: SubregionId) => void
  onSelectEntireContinent: () => void
  onMapStateChange: (state: SvgMapLoadState) => void
  mode: FreeRecallMode
  onModeChange: (mode: FreeRecallMode) => void
  canStart: boolean
  mapState: SvgMapLoadState
  onStart: () => void
  onExit?: () => void
  returnLabel: string
}

export function FreeRecallSetup({
  activeCountries,
  selectedContinent,
  selectedScopeSubregionIds,
  setupScopeCountries,
  selection,
  selectionMetadata,
  worldOrder,
  subregions,
  hoveredGroupId,
  onHoverGroup,
  onWorld,
  onSelectContinent,
  onToggleContinent,
  onToggleWorld,
  onToggleSubregion,
  onSelectEntireContinent,
  onMapStateChange,
  mode,
  onModeChange,
  canStart,
  mapState,
  onStart,
  onExit,
  returnLabel,
}: FreeRecallSetupProps) {
  const rails = useMemo(() => ({
    left: (
      <GeographySelectionRail
        level={selectedContinent ? 'continent' : 'world'}
        setupContinent={selectedContinent}
        selection={selection}
        selectionMetadata={selectionMetadata}
        worldOrder={worldOrder}
        subregionOrder={subregions}
        entries={activeCountries}
        hoveredGroupId={hoveredGroupId}
        onHoverGroup={onHoverGroup}
        onWorld={onWorld}
        onSelectContinent={onSelectContinent}
        onToggleContinent={onToggleContinent}
        onToggleWorld={onToggleWorld}
        onToggleSubregion={onToggleSubregion}
        onSelectEntireContinent={onSelectEntireContinent}
        headingId="world-countries-free-recall-geography-heading"
      />
    ),
    right: (
      <FreeRecallSetupControls
        mode={mode}
        onModeChange={onModeChange}
        canStart={canStart}
        mapState={mapState}
        selectedCount={selectedScopeSubregionIds.length}
        onStart={onStart}
        onExit={onExit}
        returnLabel={returnLabel}
      />
    ),
    leftLabel: 'Geography',
    rightLabel: 'Free Recall',
  }), [
    activeCountries,
    canStart,
    hoveredGroupId,
    mapState,
    mode,
    onExit,
    onHoverGroup,
    onModeChange,
    onSelectContinent,
    onSelectEntireContinent,
    onStart,
    onToggleContinent,
    onToggleSubregion,
    onToggleWorld,
    onWorld,
    returnLabel,
    selectedContinent,
    selectedScopeSubregionIds.length,
    selection,
    selectionMetadata,
    subregions,
    worldOrder,
  ])
  useRails(rails)

  return (
    <section className="space-y-3 animate-fade-in" aria-labelledby="world-countries-free-recall-heading">
      <MapSurface
        context={(
          <div className="px-1 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">World Countries · Free Recall</p>
            <h1 id="world-countries-free-recall-heading" className="mt-1 text-2xl font-black text-zinc-100">Free Recall</h1>
            <p className="mt-1 text-sm text-zinc-500">Recall the countries in any order. The map reveals each country as you remember it.</p>
          </div>
        )}
        map={(
          <GeographyOverviewMap
            level={selectedContinent ? 'continent' : 'world'}
            continent={selectedContinent ?? undefined}
            selectedSubregionIds={selectedContinent ? selectedScopeSubregionIds : undefined}
            hoveredGroupId={hoveredGroupId}
            onHoverGroup={onHoverGroup}
            onCountryClick={country => selectedContinent ? onToggleSubregion(country.subregionId) : onSelectContinent(country.continent)}
            onMapStateChange={onMapStateChange}
            ariaLabel={selectedContinent ? `${selectedContinent} map for Free Recall setup` : 'World map for Free Recall setup'}
          />
        )}
        mapMeta={<span>{setupScopeCountries.length > 0 ? `${setupScopeCountries.length} Countries in current scope` : 'Select a Subregion to begin'}</span>}
      />
    </section>
  )
}

function FreeRecallSetupControls({ mode, onModeChange, canStart, mapState, selectedCount, onStart, onExit, returnLabel }: {
  mode: FreeRecallMode
  onModeChange: (mode: FreeRecallMode) => void
  canStart: boolean
  mapState: SvgMapLoadState
  selectedCount: number
  onStart: () => void
  onExit?: () => void
  returnLabel: string
}) {
  const modeGroup = `world-countries-free-recall-mode-${useId()}`
  return (
    <WorldCountriesPanel className="space-y-4" aria-labelledby="world-countries-free-recall-controls-heading">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Free Recall</p>
        <h2 id="world-countries-free-recall-controls-heading" className="mt-1 text-lg font-bold text-zinc-100">Reconstruct from memory</h2>
        <p className="mt-1 text-sm leading-relaxed text-zinc-400">Recall the countries in any order. The map reveals each country as you remember it.</p>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Mode</legend>
        {FREE_RECALL_MODE_DEFINITIONS.map(candidate => (
          <label key={candidate.id} className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${mode === candidate.id ? 'border-cyan-500 bg-cyan-500/10 text-cyan-100' : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-cyan-600'}`}>
            <input type="radio" name={modeGroup} value={candidate.id} checked={mode === candidate.id} onChange={() => onModeChange(candidate.id)} className="mt-1 accent-cyan-500" />
            <span><span className="block font-semibold">{candidate.label}</span><span className="mt-0.5 block text-xs text-zinc-500">{getFreeRecallModeDescription(candidate.id)}</span></span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs leading-relaxed text-zinc-500">{mode === 'countries-capitals' ? 'After each Country, recall its Capital before continuing.' : 'The map reveals each Country as you remember it.'}</p>
      {selectedCount === 0 && <p className="text-sm text-amber-300" role="alert">Select at least one Subregion.</p>}
      {mapState === 'loading' && <p className="text-xs text-zinc-500" role="status">Loading map…</p>}
      {mapState === 'error' && <p className="text-sm text-red-300" role="alert">Free Recall will be available when the map loads successfully.</p>}
      <button type="button" disabled={!canStart} onClick={onStart} className="w-full rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40">Start Free Recall</button>
      {onExit && <button type="button" onClick={onExit} className="w-full rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">{returnLabel}</button>}
    </WorldCountriesPanel>
  )
}
