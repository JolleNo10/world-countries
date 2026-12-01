import { useEffect, useMemo, useState } from 'react'
import { countries, type Continent, type Country } from '@/features/world-countries/data/countries'
import { continentIdFor, type SubregionDefinition, type SubregionId } from '@/features/world-countries/data/subregions'
import { getContinentsInEffectiveOrder, getSubregionsForContinentInEffectiveOrder } from '@/features/world-countries/geography/queries'
import { getContinentMetadata } from '@/features/world-countries/geography/continentMetadataStore'
import { saveContinentSubregionOrder, saveWorldContinentOrder } from '@/features/world-countries/geography/orderAuthoring'
import { getWorldMetadata } from '@/features/world-countries/geography/worldMetadataStore'
import { loadRecallProgress, type RecallProgress } from '@/features/world-countries/learning/recallProgress'
import { RECALL_SKILLS } from '@/features/world-countries/learning/recallTargets'
import { createWorldCountriesEstablishedLearningReadinessByCountry, getWorldCountriesLearningStateList, isWorldCountriesLearningComplete } from '@/features/world-countries/learning/learningReadiness'
import { createWorldCountriesStatusMapPresentation } from '@/features/world-countries/learning/countryStatusMap'
import type { LearningStates } from '@/features/world-countries/learning/learningProgress'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { WorldCountriesMapHeader } from '@/features/world-countries/ui/WorldCountriesMapHeader'
import { MapSurface } from '@/features/world-countries/ui/MapSurface'
import { TaskDockMessage } from '@/features/world-countries/ui/TaskDockMessage'
import { getCountriesForDrillSelectionInEffectiveOrder, getDrillSelectionCounts, getDrillSubregions, toggleEntireContinentSelection, toggleDrillSubregion, type DrillSelectionMetadata, type WorldCountriesDrillSelection } from './drillSelection'
import { useWorldCountriesGeographyRevision } from '@/features/world-countries/geography/geographyRefresh'
import { getDrillModeDefinition, type WorldCountriesDrillMode } from './drillModes'
import type { WorldCountriesDrillOrder } from './drillOrder'
import { DrillSetupRails } from './DrillSetupRails'
import type { WorldCountriesSetupActivity } from './setupActivity'
import { getPracticeModeInteraction, getPracticeModeSkill, type WorldCountriesPracticeMode } from '@/features/world-countries/practice/practiceModes'
import { describePracticeEligibilityExclusions, resolvePracticeCountryEligibility } from '@/features/world-countries/practice/practiceEligibility'
import { deriveDrillSetupLaunchState, describeDrillSetupRun } from './drillSetupScope'
import { resolveDrillProficiencyScope, WORLD_COUNTRIES_PROFICIENCY_FILTERS, type WorldCountriesDrillScopeSource, type WorldCountriesProficiencyActivity, type WorldCountriesProficiencyScope, type WorldCountriesProficiencySelection } from './drillProficiencyScope'

const EMPTY_PROFICIENCY_SCOPE: WorldCountriesProficiencyScope = {
  counts: { weak: 0, developing: 0 },
  countryIds: [],
  countries: [],
}

export function DrillSetup({
  level, setupContinent, selection, selectionMetadata, mode, order, activity, onPracticeModeChange, scopeSource = 'geography', onScopeSourceChange = () => undefined, proficiencySelection = [], learningStates, hoveredGroupId, onHoverGroup, onSelectionChange, onProficiencySelectionChange = () => undefined, onModeChange, onOrderChange, onStart, onWorld, onSelectContinent, onToggleWorld, onExit, returnLabel = 'Back to guided home', entries = countries,
}: {
  level: 'world' | 'continent'
  setupContinent: Continent | null
  selection: WorldCountriesDrillSelection
  selectionMetadata: DrillSelectionMetadata
  mode: WorldCountriesDrillMode
  order: WorldCountriesDrillOrder
  activity: WorldCountriesSetupActivity
  onPracticeModeChange?: (mode: WorldCountriesPracticeMode) => void
  scopeSource?: WorldCountriesDrillScopeSource
  onScopeSourceChange?: (source: WorldCountriesDrillScopeSource) => void
  proficiencySelection: WorldCountriesProficiencySelection
  learningStates: LearningStates
  hoveredGroupId: string | null
  onHoverGroup: (groupId: string | null) => void
  onSelectionChange: (selection: WorldCountriesDrillSelection) => void
  onProficiencySelectionChange: (selection: WorldCountriesProficiencySelection) => void
  onModeChange: (mode: WorldCountriesDrillMode) => void
  onOrderChange: (order: WorldCountriesDrillOrder) => void
  onStart: () => void
  onWorld: () => void
  onSelectContinent: (continent: Continent) => void
  onToggleWorld: () => void
  onExit?: () => void
  returnLabel?: string
  entries?: readonly Country[]
}) {
  const geographyRevision = useWorldCountriesGeographyRevision()
  const subregions = setupContinent ? getDrillSubregions(setupContinent, entries, selectionMetadata) : []
  const [recallProgress, setRecallProgress] = useState<RecallProgress | null>(null)
  // Sort-join produces a content-stable string: the same set of IDs in any order
  // gives the same key, so activeCountryIds only changes when the set of IDs changes.
  const activeCountryKey = useMemo(
    () => [...new Set(entries.map(country => country.id))].sort().join('|'),
    [entries],
  )
  const activeCountryIds = useMemo(() => activeCountryKey.split('|').filter(Boolean), [activeCountryKey])
  const [loadedCountryKey, setLoadedCountryKey] = useState<string | null>(null)
  const currentRecallProgress = loadedCountryKey === activeCountryKey ? recallProgress : null
  const allLearningStates = useMemo(() => getWorldCountriesLearningStateList(learningStates), [learningStates])
  const readinessByCountry = useMemo(
    () => createWorldCountriesEstablishedLearningReadinessByCountry(entries, allLearningStates, currentRecallProgress ?? new Map()),
    [allLearningStates, currentRecallProgress, entries],
  )
  const isDrill = activity.kind === 'drill'
  const proficiencyActivity = useMemo<WorldCountriesProficiencyActivity>(() => activity.kind === 'practice'
    ? { kind: 'practice', mode: activity.mode }
    : { kind: 'drill', mode }, [activity, mode])
  const usesProficiencyScope = scopeSource === 'proficiency'
  const proficiencyScope = useMemo<WorldCountriesProficiencyScope>(() => usesProficiencyScope
    ? resolveDrillProficiencyScope({
      continent: setupContinent,
      selection: proficiencySelection,
      recallProgress: currentRecallProgress ?? new Map(),
      activity: proficiencyActivity,
      entries,
      selectionMetadata,
      readinessByCountry,
      learningStates: allLearningStates,
    })
    : EMPTY_PROFICIENCY_SCOPE, [allLearningStates, currentRecallProgress, entries, proficiencyActivity, proficiencySelection, readinessByCountry, selectionMetadata, setupContinent, usesProficiencyScope])
  const hasProficiencyScope = usesProficiencyScope && proficiencySelection.length > 0
  const geographyCountries = useMemo(
    () => getCountriesForDrillSelectionInEffectiveOrder(selection, entries, selectionMetadata),
    [entries, selection, selectionMetadata],
  )
  const geographyEligibility = useMemo(() => activity.kind === 'practice'
    ? resolvePracticeCountryEligibility(activity.mode, geographyCountries)
    : { countries: geographyCountries, unavailableFlagCount: 0, ambiguousFlagCount: 0 }, [activity, geographyCountries])
  const proficiencyEligibility = useMemo(() => activity.kind === 'practice'
    ? resolvePracticeCountryEligibility(activity.mode, proficiencyScope.countries)
    : { countries: proficiencyScope.countries, unavailableFlagCount: 0, ambiguousFlagCount: 0 }, [activity, proficiencyScope.countries])
  const eligibleProficiencyScope = useMemo(() => {
    const counts = { ...proficiencyScope.counts }
    if (activity.kind === 'practice' && getPracticeModeSkill(activity.mode) === 'flag-to-country') {
      for (const filter of WORLD_COUNTRIES_PROFICIENCY_FILTERS) {
        const filterScope = resolveDrillProficiencyScope({
          continent: setupContinent,
          selection: [filter],
          recallProgress: currentRecallProgress ?? new Map(),
          activity: proficiencyActivity,
          entries,
          selectionMetadata,
          readinessByCountry,
          learningStates: allLearningStates,
        })
        counts[filter] = resolvePracticeCountryEligibility(activity.mode, filterScope.countries).countries.length
      }
    }
    return {
      ...proficiencyScope,
      counts,
      countryIds: proficiencyEligibility.countries.map(country => country.id),
      countries: proficiencyEligibility.countries,
    }
  }, [activity, allLearningStates, currentRecallProgress, entries, proficiencyActivity, proficiencyEligibility.countries, proficiencyScope, readinessByCountry, selectionMetadata, setupContinent])
  const geographyEligibilityMessage = describePracticeEligibilityExclusions(geographyEligibility)
  const proficiencyEligibilityMessage = describePracticeEligibilityExclusions(proficiencyEligibility)
  const [editingOrder, setEditingOrder] = useState<'world' | 'continent' | null>(null)
  const [draftWorldOrder, setDraftWorldOrder] = useState<readonly Continent[] | null>(null)
  const [draftSubregionOrder, setDraftSubregionOrder] = useState<readonly SubregionDefinition[] | null>(null)
  const worldOrder = useMemo(
    () => {
      void geographyRevision
      return draftWorldOrder ?? getContinentsInEffectiveOrder(entries, getWorldMetadata())
    },
    [draftWorldOrder, entries, geographyRevision],
  )
  const subregionOrder = useMemo(
    () => {
      void geographyRevision
      return draftSubregionOrder ?? (setupContinent ? getSubregionsForContinentInEffectiveOrder(setupContinent, entries, getContinentMetadata(setupContinent)) : [])
    },
    [draftSubregionOrder, entries, geographyRevision, setupContinent],
  )

  const beginOrderEdit = (target: 'world' | 'continent') => {
    setEditingOrder(target)
    if (target === 'world') setDraftWorldOrder([...worldOrder])
    else setDraftSubregionOrder([...subregionOrder])
  }
  const cancelOrderEdit = () => {
    setEditingOrder(null)
    setDraftWorldOrder(null)
    setDraftSubregionOrder(null)
  }
  const saveWorldOrder = (draft: readonly Continent[]) => {
    const ids = draft.map(continent => continentIdFor(continent)).filter((id): id is NonNullable<typeof id> => id !== undefined)
    saveWorldContinentOrder(ids)
    cancelOrderEdit()
  }
  const saveSubregionOrder = (draft: readonly SubregionDefinition[]) => {
    if (!setupContinent) return
    saveContinentSubregionOrder(setupContinent, draft.map(subregion => subregion.id as SubregionId))
    cancelOrderEdit()
  }

  useEffect(() => {
    let active = true
    setRecallProgress(null)
    setLoadedCountryKey(null)
    void loadRecallProgress({ countryIds: activeCountryIds, skills: [...RECALL_SKILLS] }).then(progress => {
      if (!active) return
      setRecallProgress(progress)
      setLoadedCountryKey(activeCountryKey)
    })
    return () => { active = false }
  }, [activeCountryIds, activeCountryKey])

  const statusMap = useMemo(() => createWorldCountriesStatusMapPresentation({
    countries: entries,
    readinessByCountry,
    recallProgress: currentRecallProgress ?? new Map(),
  }), [currentRecallProgress, entries, readinessByCountry])
  const launchState = deriveDrillSetupLaunchState({
    scopeSource,
    selection,
    selectionCounts: getDrillSelectionCounts(selection, entries, selectionMetadata),
    proficiencySelection,
    proficiencyScope: eligibleProficiencyScope,
    proficiencyLoading: currentRecallProgress === null,
    entries,
    selectionMetadata,
    worldOrder,
    eligibleGeographyCountryCount: geographyEligibility.countries.length,
    eligibilityMessage: scopeSource === 'proficiency' ? proficiencyEligibilityMessage : geographyEligibilityMessage,
  })
  const activityLabel = isDrill
    ? `Drill · ${getDrillModeDefinition(mode).label}`
    : activity.mode === 'country-from-shape' ? 'Country Shapes' : 'Map Challenge'
  const startLabel = isDrill ? 'Start Drill' : activity.mode === 'country-from-shape' ? 'Start Country Shapes' : 'Start Map Challenge'
  const runDescription = describeDrillSetupRun({ activity, mode, order })
  const selectGeography = (nextSelection: WorldCountriesDrillSelection) => onSelectionChange(nextSelection)
  const toggleEntireContinent = () => {
    if (!setupContinent) return
    selectGeography(toggleEntireContinentSelection(selection, setupContinent, entries, selectionMetadata))
  }
  const toggleWorldContinent = (continent: Continent) => selectGeography(toggleEntireContinentSelection(selection, continent, entries, selectionMetadata))
  const toggleSubregion = (subregionId: Parameters<typeof toggleDrillSubregion>[1]) => selectGeography(toggleDrillSubregion(selection, subregionId, entries, selectionMetadata))
  const selectProficiency = (nextSelection: WorldCountriesProficiencySelection) => onProficiencySelectionChange(nextSelection)
  return <>
    <DrillSetupRails level={level} setupContinent={setupContinent} selection={selection} selectionMetadata={selectionMetadata} mode={mode} order={order} activity={activity} onPracticeModeChange={onPracticeModeChange} scopeSource={scopeSource} onScopeSourceChange={onScopeSourceChange} proficiencySelection={proficiencySelection} proficiencyScope={eligibleProficiencyScope} proficiencyLoading={currentRecallProgress === null} geographyEligibilityMessage={geographyEligibilityMessage} proficiencyEligibilityMessage={proficiencyEligibilityMessage} eligibleGeographyCountryCount={geographyEligibility.countries.length} hoveredGroupId={hoveredGroupId} onHoverGroup={onHoverGroup} onWorld={onWorld} onSelectContinent={onSelectContinent} onToggleContinent={continent => toggleWorldContinent(continent)} onToggleWorld={onToggleWorld} onToggleSubregion={toggleSubregion} onSelectEntireContinent={toggleEntireContinent} onProficiencySelectionChange={selectProficiency} onModeChange={onModeChange} onOrderChange={onOrderChange} onExit={onExit} returnLabel={returnLabel} entries={entries} worldOrder={worldOrder} subregionOrder={subregionOrder} editingOrder={editingOrder} onBeginOrderEdit={beginOrderEdit} onCancelOrderEdit={cancelOrderEdit} onDraftWorldOrder={setDraftWorldOrder} onDraftSubregionOrder={setDraftSubregionOrder} onSaveWorldOrder={saveWorldOrder} onSaveSubregionOrder={saveSubregionOrder} />
    <MapSurface
      className="animate-fade-in"
      context={(
        <WorldCountriesMapHeader
          headingId="world-countries-drill-heading"
          title={setupContinent ?? 'World'}
          qualifier={activityLabel}
          learningComplete={currentRecallProgress !== null && isWorldCountriesLearningComplete(readinessByCountry, entries.length)}
        />
      )}
      map={(
        <GeographyOverviewMap level={level} continent={level === 'continent' ? setupContinent ?? undefined : undefined} selectedSubregionIds={level === 'continent' ? subregions.map(subregion => subregion.id).filter(id => selection.subregionIds.includes(id)) : undefined} selectedCountryIds={hasProficiencyScope ? proficiencyScope.countryIds : undefined} countryColorsById={statusMap.countryColorsById} countryPatternsById={statusMap.countryPatternsById} countryInnerGlowsById={statusMap.countryInnerGlowsById} countryAccessibleDescriptionsById={statusMap.countryDescriptionsById} hoveredGroupId={hoveredGroupId} onHoverGroup={onHoverGroup} onCountryClick={country => { if (editingOrder) return; if (level === 'world') onSelectContinent(country.continent); else toggleSubregion(country.subregionId) }} ariaLabel={level === 'world' ? 'World map for choosing a Continent' : `${setupContinent ?? 'Continent'} map for choosing Subregions`} />
      )}
      dock={(
        <TaskDockMessage
          enableEnterPrimary
          header={launchState.canStart ? (isDrill ? 'Ready to drill' : 'Ready to practise') : 'Not ready yet'}
          description={(
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className={`text-base font-bold ${launchState.noMatching ? 'text-amber-300' : 'text-zinc-100'}`} {...(launchState.noMatching ? { role: 'alert' } : {})}>
                {launchState.noMatching
                  ? scopeSource === 'proficiency' ? 'No Countries currently match the selected proficiency.' : 'No Countries remain eligible for this Flag cue.'
                  : launchState.scopeSummary ?? launchState.disabledButtonLabel}
              </span>
              <span data-drill-setup-run className="text-xs text-zinc-400">{runDescription}</span>
            </div>
          )}
          actions={<button type="button" data-primary-action disabled={!launchState.canStart} onClick={onStart} className="rounded-[9px] border border-cyan-500 bg-cyan-600 px-3.5 py-2.5 text-sm font-bold text-white hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-40">{startLabel}</button>}
        />
      )}
      dockPlacement="attached"
    />
  </>
}
