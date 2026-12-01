import type { Continent, Country, CountryId } from '@/features/world-countries/data/countries'
import { getAllSubregionMetadata } from '@/features/world-countries/geography/subregionMetadataStore'
import { getAllContinentMetadata } from '@/features/world-countries/geography/continentMetadataStore'
import { getWorldMetadata } from '@/features/world-countries/geography/worldMetadataStore'
import { loadRecallProgress } from '@/features/world-countries/learning/recallProgress'
import { CORE_RECALL_SKILLS } from '@/features/world-countries/learning/recallTargets'
import { createWorldCountriesEstablishedLearningReadinessByCountry, getWorldCountriesLearningStateList, type WorldCountriesLearningStates } from '@/features/world-countries/learning/learningReadiness'
import type { RecallSkill } from '@/features/world-countries/learning/recallTargets'
import { getPracticeModeInteraction, getPracticeModeSkill, type WorldCountriesPracticeMode } from '@/features/world-countries/practice/practiceModes'
import { createDrillCountryOrder, getWorldCountriesSessionOrder } from './drillOrder'
import { getSkillsForDrillMode } from './drillModes'
import { getCountriesForDrillSelectionInEffectiveOrder, getDrillSelectionScopeLabel, normalizeDrillSelection, type DrillSelectionMetadata, type WorldCountriesDrillSelection } from './drillSelection'
import { resolveDrillProficiencyScope, type WorldCountriesProficiencySelection } from './drillProficiencyScope'
import type { PracticeSessionInteraction } from '@/features/world-countries/practice/PracticeSession'
import type { WorldCountriesDrillPreferences } from './drillPreferences'
import { resolvePracticeCountryEligibility } from '@/features/world-countries/practice/practiceEligibility'

export interface ResolveDrillSessionLaunchOptions {
  startPreferences: WorldCountriesDrillPreferences
  activeCountries: readonly Country[]
  proficiencySelection: WorldCountriesProficiencySelection
  interaction?: PracticeSessionInteraction
  activity?: 'drill' | 'practice'
  skills?: readonly RecallSkill[]
  practiceMode?: WorldCountriesPracticeMode
  /** A transient Country subset for a retry; it never changes preferences. */
  countryIds?: readonly CountryId[]
  /** The open setup Continent, or null when proficiency searches the whole World. */
  proficiencyContinent?: Continent | null
  /** Effective geography metadata captured by the setup coordinator. */
  selectionMetadata?: DrillSelectionMetadata
  learningStates?: WorldCountriesLearningStates
}

export interface WorldCountriesDrillSessionLaunch {
  selection: WorldCountriesDrillSelection
  scopeLabel: string
  entries: readonly Country[]
  countryIds: readonly CountryId[]
  countryOrder: readonly CountryId[]
  skills?: readonly RecallSkill[]
  interaction: PracticeSessionInteraction
  activity: 'drill' | 'practice'
  practiceMode?: WorldCountriesPracticeMode
}

/** Resolve the complete, session-scoped launch snapshot without React state. */
export function resolveDrillSessionLaunch({
  startPreferences,
  activeCountries,
  proficiencySelection,
  interaction = 'recall',
  activity = 'drill',
  skills,
  practiceMode,
  countryIds,
  proficiencyContinent = null,
  selectionMetadata = {
    world: getWorldMetadata(),
    continents: getAllContinentMetadata(),
    subregions: getAllSubregionMetadata(),
  },
  learningStates = [],
}: ResolveDrillSessionLaunchOptions): WorldCountriesDrillSessionLaunch | null | Promise<WorldCountriesDrillSessionLaunch | null> {
  const selectedPracticeMode = practiceMode
  if (activity === 'practice' && !selectedPracticeMode) return null
  const resolvedInteraction = activity === 'practice' ? getPracticeModeInteraction(selectedPracticeMode!) : interaction
  const resolvedSkills = activity === 'practice' ? [getPracticeModeSkill(selectedPracticeMode!)] : skills

  const normalizedStartSelection = normalizeDrillSelection(startPreferences, activeCountries, selectionMetadata)
  const selection: WorldCountriesDrillSelection = normalizedStartSelection

  let entries = countryIds
    ? [...new Set(countryIds)]
      .map(countryId => activeCountries.find(country => country.id === countryId))
      .filter((country): country is Country => country !== undefined)
    : getCountriesForDrillSelectionInEffectiveOrder(
      startPreferences,
      activeCountries,
      selectionMetadata,
    )

  const finish = (resolvedEntries: readonly Country[]): WorldCountriesDrillSessionLaunch | null => {
    const eligibleEntries = activity === 'practice'
      ? resolvePracticeCountryEligibility(selectedPracticeMode!, resolvedEntries).countries
      : resolvedEntries
    if (eligibleEntries.length === 0) return null

    const resolvedCountryIds = eligibleEntries.map(entry => entry.id)
    return {
      selection,
      scopeLabel: proficiencySelection.length > 0
        ? proficiencyContinent ?? 'World'
        : getDrillSelectionScopeLabel(selection, activeCountries),
      entries: eligibleEntries,
      countryIds: resolvedCountryIds,
      countryOrder: createDrillCountryOrder(
        resolvedCountryIds,
        getWorldCountriesSessionOrder(activity, startPreferences.order),
      ),
      ...(resolvedSkills ? { skills: [...resolvedSkills] } : {}),
      interaction: resolvedInteraction,
      activity,
      ...(practiceMode ? { practiceMode } : {}),
    }
  }

  if (!countryIds && proficiencySelection.length > 0) {
    const proficiencySkills: RecallSkill[] = [...new Set<RecallSkill>([...CORE_RECALL_SKILLS, ...(resolvedSkills ?? getSkillsForDrillMode(startPreferences.mode)), 'flag-to-country'])]
    return loadRecallProgress({
      countryIds: activeCountries.map(country => country.id),
      skills: proficiencySkills,
    }).then(progress => {
      const readinessByCountry = createWorldCountriesEstablishedLearningReadinessByCountry(
        activeCountries,
        getWorldCountriesLearningStateList(learningStates),
        progress,
      )
      const proficiencyScope = resolveDrillProficiencyScope({
        continent: proficiencyContinent,
        selection: proficiencySelection,
        recallProgress: progress,
        activity: activity === 'practice'
          ? { kind: 'practice', mode: selectedPracticeMode! }
          : { kind: 'drill', mode: startPreferences.mode },
        entries: activeCountries,
        selectionMetadata,
        readinessByCountry,
        learningStates,
      })
      return finish(proficiencyScope.countries)
    })
  }

  return finish(entries)
}
