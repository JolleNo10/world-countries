import type { Country } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import { deriveWorldCountriesReadinessByCountryFromEstablishment, type WorldCountriesEstablishedCountryIds } from '@/features/world-countries/learning/learningReadiness'
import { isSubregionCapitalsLearned, isSubregionCountriesLearned, type SubregionLearningState } from '@/features/world-countries/learning/subregionLearningState'
import { deriveCountryProgress, type RecallProgress } from '@/features/world-countries/learning/recallProgress'
import { deriveWorldCountriesScopeProgress } from '@/features/world-countries/learning/scopeProgress'
import { deriveWorldCountriesScopeStatus } from '@/features/world-countries/learning/scopeStatus'
import type { LearningPresentationTrack } from '@/features/world-countries/learning/stagedLearningPlan'

export const WORLD_COUNTRIES_JOURNEY_STAGES = [
  { id: 'countries', label: 'Countries' },
  { id: 'capitals', label: 'Capitals' },
  { id: 'flags', label: 'Flags' },
] as const

export type WorldCountriesJourneyStageId = typeof WORLD_COUNTRIES_JOURNEY_STAGES[number]['id']
export type WorldCountriesJourneyStageStatus = 'complete' | 'current' | 'upcoming'
export type WorldCountriesJourneyMasteryStatus = 'building' | 'mastered' | 'mastered_plus'

export interface WorldCountriesJourneyStage {
  id: WorldCountriesJourneyStageId
  label: string
  status: WorldCountriesJourneyStageStatus
  detail: string
  established: boolean
}

export interface WorldCountriesJourneyPresentation {
  subregionId: SubregionId
  currentStageId: WorldCountriesJourneyStageId | null
  stages: readonly WorldCountriesJourneyStage[]
  regionLearned: boolean
  curriculumComplete: boolean
  flagsEstablished: boolean
  flagMasteredCountries: number
  totalCountries: number
  masteryStatus: WorldCountriesJourneyMasteryStatus
  hasCountryPractice: boolean
  hasCapitalPractice: boolean
  countriesLearned: boolean
  countriesEstablished: boolean
  capitalsLearned: boolean
  capitalsEstablished: boolean
  coreRecallComplete: boolean
}

/**
 * Derive the learner-facing journey from existing milestones and recall.
 * Journey stages are presentation only; the whole-Subregion milestones remain
 * the durable Learning authority.
 */
export function deriveWorldCountriesJourneyPresentation({
  subregionId,
  entries,
  learningState,
  establishedCountryIds,
  recallProgress,
  recommendedTrack,
}: {
  subregionId: SubregionId
  entries: readonly Country[]
  learningState?: SubregionLearningState | null
  establishedCountryIds: WorldCountriesEstablishedCountryIds
  recallProgress: RecallProgress
  recommendedTrack: LearningPresentationTrack | null
}): WorldCountriesJourneyPresentation {
  const countryProgress = entries
    .filter(country => country.subregionId === subregionId)
    .map(country => deriveCountryProgress(country.id, recallProgress))
  const countriesLearned = isSubregionCountriesLearned(learningState)
  const capitalsLearned = isSubregionCapitalsLearned(learningState)
  const countryIds = countryProgress.map(progress => progress.countryId)
  const establishedFor = (ids: ReadonlySet<Country['id']>) => countryIds.length > 0 && countryIds.every(id => ids.has(id))
  const countriesEstablished = establishedFor(establishedCountryIds.countries)
  const capitalsEstablished = establishedFor(establishedCountryIds.capitals)
  const coreRecallComplete = countryProgress.length > 0 && countryProgress.every(progress => progress.complete)
  const hasCountryPractice = countryProgress.some(progress => (progress.skills.get('location-to-country')?.attempts ?? 0) > 0)
  const hasCapitalPractice = countryProgress.some(progress => (progress.skills.get('country-to-capital')?.attempts ?? 0) > 0)
  const regionLearned = countriesEstablished && capitalsEstablished
  const readinessByCountry = deriveWorldCountriesReadinessByCountryFromEstablishment(
    entries.filter(country => country.subregionId === subregionId),
    establishedCountryIds,
  )
  const combinedStatus = deriveWorldCountriesScopeStatus(
    countryIds,
    readinessByCountry,
    new Map(countryProgress.map(progress => [progress.countryId, progress])),
  )
  const masteryStatus: WorldCountriesJourneyMasteryStatus = combinedStatus.status === 'mastered_plus'
    ? 'mastered_plus'
    : coreRecallComplete ? 'mastered' : 'building'

  const flagsEstablished = establishedFor(establishedCountryIds.flags)
  const curriculumComplete = regionLearned && flagsEstablished
  const scopeProgress = deriveWorldCountriesScopeProgress(
    subregionId,
    countryIds,
    new Map(countryProgress.map(progress => [progress.countryId, progress])),
  )
  const established = { countries: countriesEstablished, capitals: capitalsEstablished, flags: flagsEstablished }
  const stages: WorldCountriesJourneyStage[] = WORLD_COUNTRIES_JOURNEY_STAGES.map(stage => ({
    ...stage,
    established: established[stage.id],
    status: recommendedTrack === stage.id ? 'current' : established[stage.id] ? 'complete' : 'upcoming',
    detail: detailFor(stage.id, {
      hasCountryPractice,
      hasCapitalPractice,
      countriesLearned,
      countriesEstablished,
      capitalsLearned,
      capitalsEstablished,
      flagsEstablished,
    }),
  }))

  return {
    subregionId,
    currentStageId: recommendedTrack,
    stages,
    regionLearned,
    curriculumComplete,
    flagsEstablished,
    flagMasteredCountries: scopeProgress.flagToCountryMasteredCountries,
    totalCountries: scopeProgress.totalCountries,
    masteryStatus,
    hasCountryPractice,
    hasCapitalPractice,
    countriesLearned,
    countriesEstablished,
    capitalsLearned,
    capitalsEstablished,
    coreRecallComplete,
  }
}

export function getJourneyTrackLaunchPurpose(journey: WorldCountriesJourneyPresentation, stage: WorldCountriesJourneyStage) {
  if (stage.established && (stage.id !== 'countries' || stage.status !== 'current')) return 'relearn'
  if (stage.id === 'flags' || (stage.status === 'current' && (stage.id === 'countries' || journey.countriesEstablished))) {
    return 'curriculum'
  }
  return null
}

function detailFor(
  stage: WorldCountriesJourneyStageId,
  state: Pick<WorldCountriesJourneyPresentation, 'countriesLearned' | 'countriesEstablished' | 'capitalsLearned' | 'capitalsEstablished' | 'flagsEstablished' | 'hasCountryPractice' | 'hasCapitalPractice'>,
): string {
  switch (stage) {
    case 'countries':
      return state.countriesLearned
        ? "You've met the countries and their locations."
        : state.countriesEstablished
          ? 'Country recall is ready for the next step.'
        : state.hasCountryPractice
          ? "You've started recalling the countries."
          : 'Get familiar with their names and locations.'
    case 'capitals':
      return state.capitalsLearned
        ? 'The capitals are learned; recall can keep strengthening.'
        : state.capitalsEstablished
          ? 'Capital recall is strong enough for the next step.'
        : state.hasCapitalPractice
          ? "You've started recalling the capitals."
          : state.countriesEstablished
            ? 'Learn the capital for each country.'
            : 'Learn the countries before adding capitals.'
    case 'flags':
      return state.flagsEstablished ? 'The flags are learned.' : 'Recognize the flags and recall their countries.'
  }
}
