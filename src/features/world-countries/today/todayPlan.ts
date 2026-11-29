import type { Country, CountryId } from '@/features/world-countries/data/countries'
import { continentIdFor, type ContinentId, type SubregionId } from '@/features/world-countries/data/subregions'
import type { RecallHistory } from '@/features/world-countries/learning/recallHistory'
import { deriveWorldCountriesIntroducedness, type WorldCountriesTargetIntroduction } from '@/features/world-countries/learning/todayIntroduction'
import { getSubregionDefinition } from '@/features/world-countries/data/subregions'
import type { SubregionLearningState } from '@/features/world-countries/learning/subregionLearningState'
import type { LearningPresentationTrack } from '@/features/world-countries/learning/stagedLearningPlan'
import type { WorldCountriesEstablishedCountryIds, WorldCountriesLearningReadiness } from '@/features/world-countries/learning/learningReadiness'
import {
  deriveWorldCountriesReviewSchedule,
  isValidWorldCountriesLocalDate,
  worldCountriesLocalDateForTimestamp,
  type WorldCountriesReviewSchedule,
} from '@/features/world-countries/learning/reviewSchedule'
import {
  recallTargetIdFor,
  CORE_RECALL_SKILLS,
  CURRICULUM_RECALL_SKILLS,
  type CurriculumRecallSkill,
} from '@/features/world-countries/learning/recallTargets'
import type { RecallProficiency } from '@/features/world-countries/learning/recallMastery'
import type { RecallProgress, RecallSnapshot } from '@/features/world-countries/learning/recallProgress'
import {
  summarizeWorldCountriesTodayReviewReasons,
  type WorldCountriesTodayReviewReasonSummary,
} from './reviewReason'
import { interleaveWorldCountriesTodayReviewCandidates } from './reviewInterleaving'

export const WORLD_COUNTRIES_TODAY_REVIEW_BLOCK_SIZE = 8
const WORLD_COUNTRIES_TODAY_MIN_REVIEW_OPPORTUNITY_DUE_ITEMS = 3
const WORLD_COUNTRIES_TODAY_MIN_ACTIVITY_AGE_MS = 5 * 60 * 1000
const WORLD_COUNTRIES_TODAY_HIGH_CONSOLIDATION_MIN_FRAGILE_TARGETS = 16

export interface WorldCountriesTodayReviewCandidate {
  target: { countryId: CountryId; skill: CurriculumRecallSkill }
  country: Country
  schedule: WorldCountriesReviewSchedule
  purpose?: 'review' | 'consolidation'
}

export interface WorldCountriesTodayLearningRecommendation {
  track: LearningPresentationTrack
  subregionId: SubregionId
  subregionLabel: string
  continent: Country['continent']
  countryIds: readonly CountryId[]
}

export type WorldCountriesTodayReviewOpportunity =
  | { kind: 'review'; candidates: readonly WorldCountriesTodayReviewCandidate[] }
  | { kind: 'consolidate'; candidates: readonly WorldCountriesTodayReviewCandidate[] }
  | null

export interface WorldCountriesTodayConsolidationPressure {
  establishedNonMasteredTargetCount: number
  fragileTargetCount: number
  fragileRatio: number
  eligibleFragileTargetCount: number
  isHigh: boolean
}

export interface WorldCountriesTodayPlan {
  dueCandidates: readonly WorldCountriesTodayReviewCandidate[]
  reviewQueue: readonly WorldCountriesTodayReviewCandidate[]
  consolidationCandidates: readonly WorldCountriesTodayReviewCandidate[]
  consolidationQueue: readonly WorldCountriesTodayReviewCandidate[]
  reviewReasonSummary: WorldCountriesTodayReviewReasonSummary
  dueCount: number
  dueCountryCount: number
  incompleteCountryCount: number
  incompleteSubregionLabels: readonly string[]
  scopeComplete: boolean
  curriculumComplete: boolean
  introductions: ReadonlyMap<string, WorldCountriesTargetIntroduction>
  /** The current whole-Subregion curriculum recommendation, independent of Review. */
  curriculumRecommendation: WorldCountriesTodayLearningRecommendation | null
  /** The planner-derived default Home focus; never persisted or sourced from queue position. */
  plannerFocusSubregionId: SubregionId | null
  /** The same readiness-derived curriculum action for every active Subregion. */
  curriculumRecommendationsBySubregion: ReadonlyMap<SubregionId, WorldCountriesTodayLearningRecommendation | null>
  /** Independent Review-area opportunity: sufficient scheduled review first, consolidation otherwise. */
  reviewOpportunity: WorldCountriesTodayReviewOpportunity
  /** Derived pressure from established, non-mastered recall targets in scope. */
  consolidationPressure: WorldCountriesTodayConsolidationPressure
}

export interface WorldCountriesTodayPlanInput {
  activeCountries: readonly Country[]
  recallSnapshot: RecallSnapshot
  establishedCountryIds: WorldCountriesEstablishedCountryIds
  learningStates?: readonly SubregionLearningState[]
  establishedReadinessByCountry: ReadonlyMap<CountryId, WorldCountriesLearningReadiness>
  /** Effective World -> Continent -> Subregion -> Country order. */
  effectiveCountries?: readonly Country[]
  effectiveSubregionIds?: readonly SubregionId[]
  preferredJourneyContinent?: ContinentId | null
  now?: number
  localDate?: string
}

function skillIndex(skill: CurriculumRecallSkill): number {
  return CURRICULUM_RECALL_SKILLS.indexOf(skill)
}

function orderedActiveCountries(
  activeCountries: readonly Country[],
  effectiveCountries: readonly Country[],
): Country[] {
  const activeIds = new Set(activeCountries.map(country => country.id))
  const result = effectiveCountries.filter(country => activeIds.has(country.id))
  const included = new Set(result.map(country => country.id))
  return [
    ...result,
    ...activeCountries.filter(country => !included.has(country.id)),
  ]
}

function createCandidate(
  country: Country,
  skill: CurriculumRecallSkill,
  history: RecallHistory,
  milestoneAt: number | null,
  options: Pick<WorldCountriesTodayPlanInput, 'now' | 'localDate'>,
): WorldCountriesTodayReviewCandidate {
  const itemId = recallTargetIdFor(country.id, skill)
  const schedule = deriveWorldCountriesReviewSchedule(history.get(itemId) ?? [], {
    now: options.now,
    localDate: options.localDate,
    milestoneAt,
  })
  return { target: { countryId: country.id, skill }, country, schedule }
}

function isEligibleCurriculumTarget(
  skill: CurriculumRecallSkill,
  readiness: WorldCountriesLearningReadiness,
  flagEstablished: boolean,
): boolean {
  switch (skill) {
    case 'location-to-country': return readiness !== 'NOT_LEARNED'
    case 'country-to-capital': return readiness === 'COUNTRIES_AND_CAPITALS_LEARNED'
    case 'flag-to-country': return flagEstablished
  }
}

function createsConsolidationPressure(proficiency: RecallProficiency): boolean {
  return proficiency === 'learned'
    || proficiency === 'weak'
    || proficiency === 'developing'
}

function hasMinimumActivityAge(
  schedule: WorldCountriesReviewSchedule,
  milestoneAt: number | null,
  now: number,
): boolean {
  const latestRelevantActivityAt = Math.max(
    schedule.latestAttemptAt ?? Number.NEGATIVE_INFINITY,
    milestoneAt ?? Number.NEGATIVE_INFINITY,
  )
  return latestRelevantActivityAt === Number.NEGATIVE_INFINITY
    || now - latestRelevantActivityAt >= WORLD_COUNTRIES_TODAY_MIN_ACTIVITY_AGE_MS
}

function deriveConsolidationPressure({
  eligibleCandidates,
  progressByTarget,
  consolidationCandidates,
}: {
  eligibleCandidates: readonly WorldCountriesTodayReviewCandidate[]
  progressByTarget: RecallProgress
  consolidationCandidates: readonly WorldCountriesTodayReviewCandidate[]
}): WorldCountriesTodayConsolidationPressure {
  let establishedNonMasteredTargetCount = 0
  let fragileTargetCount = 0

  for (const { target: { countryId, skill } } of eligibleCandidates) {
    const progress = progressByTarget.get(recallTargetIdFor(countryId, skill))
    if (!progress || progress.mastered) continue

    establishedNonMasteredTargetCount += 1
    if (createsConsolidationPressure(progress.proficiency)) {
      fragileTargetCount += 1
    }
  }

  const fragileRatio = establishedNonMasteredTargetCount === 0
    ? 0
    : fragileTargetCount / establishedNonMasteredTargetCount
  const eligibleFragileTargetCount = consolidationCandidates.filter(candidate => {
    const progress = progressByTarget.get(recallTargetIdFor(candidate.target.countryId, candidate.target.skill))
    return progress ? createsConsolidationPressure(progress.proficiency) : false
  }).length
  return {
    establishedNonMasteredTargetCount,
    fragileTargetCount,
    fragileRatio,
    eligibleFragileTargetCount,
    isHigh: eligibleFragileTargetCount >= WORLD_COUNTRIES_TODAY_HIGH_CONSOLIDATION_MIN_FRAGILE_TARGETS,
  }
}

function compareCandidates(
  left: WorldCountriesTodayReviewCandidate,
  right: WorldCountriesTodayReviewCandidate,
  countryOrder: ReadonlyMap<CountryId, number>,
): number {
  const leftTier = left.schedule.priorityTier ?? 4
  const rightTier = right.schedule.priorityTier ?? 4
  if (leftTier !== rightTier) return leftTier - rightTier

  if (leftTier === 1) {
    const failureOrder = (left.schedule.latestFailureAt ?? 0) - (right.schedule.latestFailureAt ?? 0)
    if (failureOrder !== 0) return failureOrder
  } else if (leftTier === 2) {
    const attemptOrder = (left.schedule.latestAttemptAt ?? 0) - (right.schedule.latestAttemptAt ?? 0)
    if (attemptOrder !== 0) return attemptOrder
  } else if (leftTier === 3) {
    const overdueOrder = right.schedule.overdueDays - left.schedule.overdueDays
    if (overdueOrder !== 0) return overdueOrder
    const dueOrder = (left.schedule.nextDueAt ?? 0) - (right.schedule.nextDueAt ?? 0)
    if (dueOrder !== 0) return dueOrder
  }

  const geographicOrder = (countryOrder.get(left.country.id) ?? Number.MAX_SAFE_INTEGER)
    - (countryOrder.get(right.country.id) ?? Number.MAX_SAFE_INTEGER)
  if (geographicOrder !== 0) return geographicOrder
  return skillIndex(left.target.skill) - skillIndex(right.target.skill)
}

function proficiencyIndex(proficiency: RecallProficiency): number {
  switch (proficiency) {
    case 'learned': return 0
    case 'weak': return 1
    case 'developing': return 2
    case 'strong': return 3
    case 'mastered': return 4
  }
}

function compareConsolidationCandidates(
  left: WorldCountriesTodayReviewCandidate,
  right: WorldCountriesTodayReviewCandidate,
  countryOrder: ReadonlyMap<CountryId, number>,
  progressByTarget: RecallProgress,
): number {
  const leftProgress = progressByTarget.get(recallTargetIdFor(left.target.countryId, left.target.skill))
  const rightProgress = progressByTarget.get(recallTargetIdFor(right.target.countryId, right.target.skill))
  const proficiencyOrder = proficiencyIndex(leftProgress?.proficiency ?? 'learned')
    - proficiencyIndex(rightProgress?.proficiency ?? 'learned')
  if (proficiencyOrder !== 0) return proficiencyOrder

  const failureOrder = (right.schedule.latestFailureAt ?? 0) - (left.schedule.latestFailureAt ?? 0)
  if (failureOrder !== 0) return failureOrder

  const geographicOrder = (countryOrder.get(left.country.id) ?? Number.MAX_SAFE_INTEGER)
    - (countryOrder.get(right.country.id) ?? Number.MAX_SAFE_INTEGER)
  if (geographicOrder !== 0) return geographicOrder
  return skillIndex(left.target.skill) - skillIndex(right.target.skill)
}

function groupCountriesBySubregion(
  countriesInOrder: readonly Country[],
): ReadonlyMap<SubregionId, readonly Country[]> {
  const bySubregion = new Map<SubregionId, Country[]>()
  for (const country of countriesInOrder) {
    const entries = bySubregion.get(country.subregionId) ?? []
    entries.push(country)
    bySubregion.set(country.subregionId, entries)
  }
  return bySubregion
}

function recommendationForSubregion({
  countriesBySubregion,
  introductions,
  subregionId,
  establishedReadinessByCountry,
  establishedCountryIds,
}: {
  countriesBySubregion: ReadonlyMap<SubregionId, readonly Country[]>
  introductions: ReadonlyMap<string, WorldCountriesTargetIntroduction>
  subregionId: SubregionId
  establishedReadinessByCountry: ReadonlyMap<CountryId, WorldCountriesLearningReadiness>
  establishedCountryIds: WorldCountriesEstablishedCountryIds
}): WorldCountriesTodayLearningRecommendation | null {
  const entries = countriesBySubregion.get(subregionId)
  if (!entries?.length) return null
  const hasUnintroducedCountries = entries.some(country => !introductions.get(
    recallTargetIdFor(country.id, 'location-to-country'),
  )?.introduced)
  const readiness = establishedReadinessByCountry.get(entries[0].id) ?? 'NOT_LEARNED'
  const countriesEstablished = readiness !== 'NOT_LEARNED'
  const capitalsEstablished = readiness === 'COUNTRIES_AND_CAPITALS_LEARNED'
  const track: LearningPresentationTrack | null = hasUnintroducedCountries || !countriesEstablished
    ? 'countries'
    : !capitalsEstablished ? 'capitals'
      : entries.every(country => establishedCountryIds.flags.has(country.id)) ? null : 'flags'
  if (!track) return null
  return {
    track,
    subregionId,
    subregionLabel: getSubregionDefinition(subregionId).label,
    continent: entries[0].continent,
    countryIds: entries.map(country => country.id),
  }
}

function deriveCurriculumRecommendations({
  countriesInOrder,
  introductions,
  subregionIds,
  establishedReadinessByCountry,
  establishedCountryIds,
  incompleteCountries,
  progressByTarget,
  preferredJourneyContinent,
}: {
  countriesInOrder: readonly Country[]
  introductions: ReadonlyMap<string, WorldCountriesTargetIntroduction>
  subregionIds: readonly SubregionId[]
  establishedReadinessByCountry: ReadonlyMap<CountryId, WorldCountriesLearningReadiness>
  establishedCountryIds: WorldCountriesEstablishedCountryIds
  incompleteCountries: ReadonlySet<CountryId>
  progressByTarget: RecallProgress
  preferredJourneyContinent?: ContinentId | null
}): {
  curriculumRecommendation: WorldCountriesTodayLearningRecommendation | null
  plannerFocusSubregionId: SubregionId | null
  curriculumRecommendationsBySubregion: ReadonlyMap<SubregionId, WorldCountriesTodayLearningRecommendation | null>
} {
  const countriesBySubregion = groupCountriesBySubregion(countriesInOrder)
  const curriculumRecommendationsBySubregion = new Map(
    subregionIds.map(subregionId => [
      subregionId,
      recommendationForSubregion({ countriesBySubregion, introductions, subregionId, establishedReadinessByCountry, establishedCountryIds }),
    ] as const),
  )
  const ordinaryCurriculumRecommendation = subregionIds
    .map(subregionId => curriculumRecommendationsBySubregion.get(subregionId) ?? null)
    .find(Boolean) ?? null
  const preferredCurriculumRecommendation = preferredJourneyContinent
    ? subregionIds
      .map(subregionId => curriculumRecommendationsBySubregion.get(subregionId) ?? null)
      .find(recommendation => recommendation
        && continentIdFor(recommendation.continent) === preferredJourneyContinent)
      ?? null
    : null
  const curriculumRecommendation = preferredCurriculumRecommendation ?? ordinaryCurriculumRecommendation
  const plannerFocusSubregionId = curriculumRecommendation?.subregionId
    ?? subregionIds.find(subregionId => countriesBySubregion.get(subregionId)?.some(country => incompleteCountries.has(country.id)))
    ?? subregionIds.find(subregionId => countriesBySubregion.get(subregionId)?.some(country =>
      !progressByTarget.get(recallTargetIdFor(country.id, 'flag-to-country'))?.mastered,
    ))
    ?? null
  return { curriculumRecommendation, plannerFocusSubregionId, curriculumRecommendationsBySubregion }
}

/** Derive independent Journey Learning and Review-area opportunities. */
export function buildWorldCountriesTodayPlan(
  input: WorldCountriesTodayPlanInput,
): WorldCountriesTodayPlan {
  const now = input.now ?? Date.now()
  const localDate = isValidWorldCountriesLocalDate(input.localDate)
    ? input.localDate
    : worldCountriesLocalDateForTimestamp(now)
  const temporalOptions = { now, localDate }
  const effectiveCountries = orderedActiveCountries(
    input.activeCountries,
    input.effectiveCountries ?? input.activeCountries,
  )
  const { history, progress: progressByTarget } = input.recallSnapshot
  const introductions = deriveWorldCountriesIntroducedness(
    effectiveCountries,
    history,
    input.learningStates,
  )
  const countryOrder = new Map(effectiveCountries.map((country, index) => [country.id, index]))
  const eligibleCandidates: WorldCountriesTodayReviewCandidate[] = []
  const dueCandidates: WorldCountriesTodayReviewCandidate[] = []
  const consolidationCandidates: WorldCountriesTodayReviewCandidate[] = []
  const incompleteCountries = new Set(
    effectiveCountries.filter(country => CORE_RECALL_SKILLS.some(skill => (
      !progressByTarget.get(recallTargetIdFor(country.id, skill))?.mastered
    ))).map(country => country.id),
  )

  const establishedReadinessByCountry = input.establishedReadinessByCountry

  for (const country of effectiveCountries) {
    const readiness = establishedReadinessByCountry.get(country.id) ?? 'NOT_LEARNED'
    const flagEstablished = input.establishedCountryIds.flags.has(country.id)
    for (const skill of CURRICULUM_RECALL_SKILLS) {
      if (!isEligibleCurriculumTarget(skill, readiness, flagEstablished)) continue
      const itemId = recallTargetIdFor(country.id, skill)
      const milestoneAt = introductions.get(itemId)?.milestoneAt ?? null
      const candidate = createCandidate(country, skill, history, milestoneAt, temporalOptions)
      eligibleCandidates.push(candidate)
      if (!hasMinimumActivityAge(candidate.schedule, milestoneAt, now)) continue
      if (candidate.schedule.due) dueCandidates.push({ ...candidate, purpose: 'review' })
      const recalledSuccessfullyToday = candidate.schedule.qualifyingRecallDates.includes(localDate)
      if (!progressByTarget.get(itemId)?.mastered && !recalledSuccessfullyToday) {
        consolidationCandidates.push({ ...candidate, purpose: 'consolidation' })
      }
    }
  }
  dueCandidates.sort((left, right) => compareCandidates(left, right, countryOrder))
  consolidationCandidates.sort((left, right) => compareConsolidationCandidates(left, right, countryOrder, progressByTarget))

  const subregionIds = [
    ...(input.effectiveSubregionIds ?? []),
    ...effectiveCountries.map(country => country.subregionId),
  ].filter((id, index, values) => values.indexOf(id) === index)

  const {
    curriculumRecommendation,
    plannerFocusSubregionId,
    curriculumRecommendationsBySubregion,
  } = deriveCurriculumRecommendations({
    countriesInOrder: effectiveCountries,
    introductions,
    subregionIds,
    establishedReadinessByCountry,
    incompleteCountries,
    progressByTarget,
    establishedCountryIds: input.establishedCountryIds,
    preferredJourneyContinent: input.preferredJourneyContinent,
  })
  const consolidationPressure = deriveConsolidationPressure({
    eligibleCandidates,
    progressByTarget,
    consolidationCandidates,
  })
  const incompleteSubregionLabels = [...new Set(effectiveCountries
    .filter(country => incompleteCountries.has(country.id))
    .map(country => getSubregionDefinition(country.subregionId).label))]
  const reviewQueue = interleaveWorldCountriesTodayReviewCandidates(
    dueCandidates,
    WORLD_COUNTRIES_TODAY_REVIEW_BLOCK_SIZE,
  )
  const consolidationQueue = interleaveWorldCountriesTodayReviewCandidates(
    consolidationCandidates,
    WORLD_COUNTRIES_TODAY_REVIEW_BLOCK_SIZE,
  )
  const reviewOpportunity: WorldCountriesTodayReviewOpportunity = dueCandidates.length >= WORLD_COUNTRIES_TODAY_MIN_REVIEW_OPPORTUNITY_DUE_ITEMS
    ? { kind: 'review', candidates: reviewQueue }
    : consolidationCandidates.length > 0
      ? { kind: 'consolidate', candidates: consolidationQueue }
      : null
  return {
    dueCandidates,
    reviewQueue,
    consolidationCandidates,
    consolidationQueue,
    reviewReasonSummary: summarizeWorldCountriesTodayReviewReasons(dueCandidates),
    dueCount: dueCandidates.length,
    dueCountryCount: new Set(dueCandidates.map(candidate => candidate.country.id)).size,
    incompleteCountryCount: incompleteCountries.size,
    incompleteSubregionLabels,
    curriculumComplete: effectiveCountries.length > 0 && curriculumRecommendation === null,
    scopeComplete: effectiveCountries.length > 0 && incompleteCountries.size === 0,
    introductions,
    curriculumRecommendation,
    plannerFocusSubregionId,
    curriculumRecommendationsBySubregion,
    reviewOpportunity,
    consolidationPressure,
  }
}
