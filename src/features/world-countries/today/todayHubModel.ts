import type { Country } from '@/features/world-countries/data/countries'
import { getSubregionDefinition, type SubregionId } from '@/features/world-countries/data/subregions'
import type { TodayHubAction } from './TodayActionHub'
import type { WorldCountriesTodayLearningRecommendation, WorldCountriesTodayPlan } from './todayPlan'

function formatCountedAction(prefix: string, count: number, singular: string): string {
  const plural = singular.endsWith('y') ? `${singular.slice(0, -1)}ies` : `${singular}s`
  return `${prefix} ${count} ${count === 1 ? singular : plural}`
}

export function getJourneyActionLabel(
  recommendation: WorldCountriesTodayLearningRecommendation,
): string | null {
  if (recommendation.track === 'learn-capitals') return 'Add the capitals'
  return formatCountedAction('Learn', recommendation.countryIds.length, 'country')
}

function getCurriculumRecommendationForSubregion(
  plan: WorldCountriesTodayPlan | null,
  subregionId: SubregionId | null,
): WorldCountriesTodayLearningRecommendation | null {
  if (!plan || !subregionId) return null
  return plan.curriculumRecommendationsBySubregion?.get(subregionId)
    ?? (plan.curriculumRecommendation?.subregionId === subregionId ? plan.curriculumRecommendation : null)
}

export function deriveTodayFocus({
  plan,
  scopedCountries,
  selectedSubregionId,
}: {
  plan: WorldCountriesTodayPlan | null
  scopedCountries: readonly Country[]
  selectedSubregionId: SubregionId | null
}) {
  const plannerFocusSubregionId = plan?.plannerFocusSubregionId
    ?? plan?.curriculumRecommendation?.subregionId
    ?? null
  const validSelectedSubregionId = selectedSubregionId && scopedCountries.some(country => country.subregionId === selectedSubregionId)
    ? selectedSubregionId
    : null
  const activeSubregionId = validSelectedSubregionId ?? plannerFocusSubregionId
  const selectedLearningRecommendation = getCurriculumRecommendationForSubregion(plan, activeSubregionId)
  const activeLearningRecommendation = validSelectedSubregionId
    ? selectedLearningRecommendation
    : plan?.curriculumRecommendation ?? null
  const hubJourneyRecommendation = activeLearningRecommendation ?? plan?.curriculumRecommendation ?? null
  return {
    plannerFocusSubregionId,
    validSelectedSubregionId,
    activeSubregionId,
    selectedLearningRecommendation,
    activeLearningRecommendation,
    hubJourneyRecommendation,
  }
}

export type TodayHubActionDescriptor = Omit<TodayHubAction, 'onAction'>

export function deriveTodayHubActions({
  evidenceStatus,
  activeCountryCount,
  plan,
  hubJourneyRecommendation,
  selectedCompletedSubregionId,
  flagLearning,
}: {
  evidenceStatus: 'loading' | 'ready' | 'error'
  activeCountryCount: number
  plan: WorldCountriesTodayPlan | null
  hubJourneyRecommendation: WorldCountriesTodayLearningRecommendation | null
  selectedCompletedSubregionId: SubregionId | null
  flagLearning?: { subregionId: SubregionId; established: boolean }
}): { recommended: TodayHubActionDescriptor; otherActions: readonly TodayHubActionDescriptor[] } | null {
  if (evidenceStatus !== 'ready' || activeCountryCount === 0 || !plan) return null

  const reviewSessionCount = plan.reviewOpportunity?.candidates.length ?? 0
  const journeyActionLabel = hubJourneyRecommendation
  ? getJourneyActionLabel(hubJourneyRecommendation)
  : null

  const freeformAction: TodayHubActionDescriptor = selectedCompletedSubregionId
    ? {
        id: 'drill',
        title: `Drill ${getSubregionDefinition(selectedCompletedSubregionId).label}`,
        detail: 'Focus your drill on this region',
        tone: 'playground',
      }
    : {
        id: 'playground',
        title: 'Playground',
        detail: 'Choose Drill, Quiz, Recite or Practice',
        tone: 'playground',
      }
  const journeyAction: TodayHubActionDescriptor | null = hubJourneyRecommendation && journeyActionLabel
    ? {
        id: 'journey',
        title: 'Continue your journey',
        detail: `${journeyActionLabel} · ${hubJourneyRecommendation.subregionLabel}`,
        tone: 'journey',
      }
    : null
  const reviewAction: TodayHubActionDescriptor | null = plan.reviewOpportunity?.kind === 'review'
    ? {
        id: 'review',
        title: `Review ${reviewSessionCount} now`,
        detail: plan.dueCount === reviewSessionCount
          ? `${reviewSessionCount} ${reviewSessionCount === 1 ? 'item is' : 'items are'} due for recall`
          : `${plan.dueCount} items due · next review ${reviewSessionCount}`,
        tone: 'review',
      }
    : null
  const strengthenAction: TodayHubActionDescriptor | null = plan.reviewOpportunity?.kind === 'consolidate'
    ? {
        id: 'strengthen',
        title: `Strengthen ${reviewSessionCount}`,
        detail: plan.consolidationCandidates.length === reviewSessionCount
          ? `${reviewSessionCount} ${reviewSessionCount === 1 ? 'item' : 'items'} ready to strengthen now`
          : `${plan.consolidationCandidates.length} items available to strengthen · next practice ${reviewSessionCount}`,
        tone: 'strengthen',
      }
    : null

  const flagAction: TodayHubActionDescriptor | null = flagLearning ? {
    id: 'flags',
    title: flagLearning.established ? 'Relearn flags' : 'Learn flags',
    detail: getSubregionDefinition(flagLearning.subregionId).label,
    tone: 'journey',
  } : null
  const otherOptions = (...actions: (TodayHubActionDescriptor | null)[]) =>
    [...actions, flagAction].filter((action): action is TodayHubActionDescriptor => action !== null)

  if (reviewAction) return { recommended: reviewAction, otherActions: otherOptions(journeyAction, freeformAction) }
  if (strengthenAction && plan.consolidationPressure.isHigh) {
    return {
      recommended: strengthenAction,
      otherActions: otherOptions(journeyAction, freeformAction),
    }
  }
  if (journeyAction) return { recommended: journeyAction, otherActions: otherOptions(strengthenAction, freeformAction) }
  if (strengthenAction) return { recommended: strengthenAction, otherActions: otherOptions(freeformAction) }
  return {
    recommended: freeformAction.id === 'playground'
      ? { ...freeformAction, detail: 'Learning complete · You\'re caught up for now' }
      : freeformAction,
    otherActions: otherOptions(),
  }
}
