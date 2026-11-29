import { describe, expect, it } from 'vitest'
import type { AttemptEntry } from '@/core/learning'
import { countries, type Country } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import { deriveRecallHistory } from '@/features/world-countries/learning/recallHistory'
import { deriveRecallSnapshot } from '@/features/world-countries/learning/recallProgress'
import { deriveWorldCountriesReadinessByCountryFromEstablishment, getWorldCountriesEstablishedCountryIds } from '@/features/world-countries/learning/learningReadiness'
import { CURRICULUM_RECALL_SKILLS, recallTargetIdFor } from '@/features/world-countries/learning/recallTargets'
import { deriveTodayFocus, deriveTodayHubActions } from './todayHubModel'
import { buildWorldCountriesTodayPlan, type WorldCountriesTodayPlan } from './todayPlan'

const now = Date.UTC(2026, 7, 19, 12)
const norway = countries.find(country => country.id === 'NO')!
const italy = countries.find(country => country.id === 'IT')!

function planFor(
  entries: readonly Country[],
  learningStates: NonNullable<Parameters<typeof buildWorldCountriesTodayPlan>[0]['learningStates']> = [],
  attempts: readonly AttemptEntry[] = [],
) {
  const config = { countryIds: entries.map(country => country.id), skills: CURRICULUM_RECALL_SKILLS }
  const recallSnapshot = deriveRecallSnapshot(config, deriveRecallHistory(config, attempts))
  const establishedCountryIds = getWorldCountriesEstablishedCountryIds(entries, learningStates, recallSnapshot.progress)
  const establishedReadinessByCountry = deriveWorldCountriesReadinessByCountryFromEstablishment(entries, establishedCountryIds)
  return buildWorldCountriesTodayPlan({
    activeCountries: entries,
    effectiveCountries: entries,
    effectiveSubregionIds: [...new Set(entries.map(country => country.subregionId))],
    recallSnapshot,
    establishedCountryIds,
    establishedReadinessByCountry,
    learningStates,
    now,
    localDate: '2026-08-19',
  })
}

function actionsFor(plan: WorldCountriesTodayPlan, selectedCompletedSubregionId: SubregionId | null = null) {
  return deriveTodayHubActions({
    evidenceStatus: 'ready',
    activeCountryCount: 1,
    plan,
    hubJourneyRecommendation: plan.curriculumRecommendation,
    selectedCompletedSubregionId,
  })!
}

describe('Today Hub focus', () => {
  const scopedCountries = [norway, italy]

  it.each([
    { selected: null, valid: null, active: norway.subregionId },
    { selected: italy.subregionId, valid: italy.subregionId, active: italy.subregionId },
    { selected: 'western-europe' as const, valid: null, active: norway.subregionId },
  ])('resolves focus for explicit selection $selected', ({ selected, valid, active }) => {
    const plan = planFor(scopedCountries)
    const focus = deriveTodayFocus({ plan, scopedCountries, selectedSubregionId: selected })
    expect(focus.plannerFocusSubregionId).toBe(norway.subregionId)
    expect(focus.validSelectedSubregionId).toBe(valid)
    expect(focus.activeSubregionId).toBe(active)
    expect(focus.activeLearningRecommendation?.subregionId).toBe(active)
    expect(focus.hubJourneyRecommendation?.subregionId).toBe(active)
  })

  it('keeps a selected completed region visible while offering Journey elsewhere', () => {
    const plan = planFor(scopedCountries, [{ subregionId: italy.subregionId, countriesLearnedAt: 1, capitalsLearnedAt: 1, flagsLearnedAt: 1 }])
    expect(deriveTodayFocus({ plan, scopedCountries, selectedSubregionId: italy.subregionId })).toMatchObject({
      activeSubregionId: italy.subregionId,
      selectedLearningRecommendation: null,
      activeLearningRecommendation: null,
      hubJourneyRecommendation: { subregionId: norway.subregionId },
    })
  })
})

describe('Today Hub action priority', () => {
  function withRecallWork(fragileCount: number, dueCount: number) {
    const established = countries.slice(0, fragileCount + dueCount)
    const subregions = new Set(established.map(country => country.subregionId))
    const journeyCountry = countries.find(country => !subregions.has(country.subregionId))!
    const attempts = established.slice(0, dueCount).flatMap((country): AttemptEntry[] => {
      const itemId = recallTargetIdFor(country.id, 'location-to-country')
      return [
        { itemId, at: now - 86_400_000, ok: true, ms: 100, evidenceKind: 'recall', attemptType: 'review', localDate: '2026-08-18' },
        { itemId, at: now - 600_000, ok: false, ms: 100, evidenceKind: 'recall', attemptType: 'review', localDate: '2026-08-19' },
      ]
    })
    const learningStates = [...subregions].map(subregionId => ({ subregionId, countriesLearnedAt: now - 5 * 60_000 }))
    return planFor([journeyCountry, ...established], learningStates, attempts)
  }

  it('puts scheduled Review ahead of high consolidation pressure and uses the bounded block size', () => {
    const plan = withRecallWork(16, 10)
    expect(plan.consolidationPressure.isHigh).toBe(true)
    const actions = actionsFor(plan)
    expect(actions.recommended).toEqual({
      id: 'review',
      title: 'Review 8 now',
      detail: '10 items due \u00b7 next review 8',
      tone: 'review',
    })
    expect(actions.otherActions.map(action => action.id)).toEqual(['journey', 'playground'])
  })

  it('puts high consolidation pressure ahead of Journey and uses the full available count in the detail', () => {
    const actions = actionsFor(withRecallWork(16, 0))
    expect(actions.recommended).toEqual({
      id: 'strengthen',
      title: 'Strengthen 8',
      detail: '16 items available to strengthen \u00b7 next practice 8',
      tone: 'strengthen',
    })
    expect(actions.otherActions.map(action => action.id)).toEqual(['journey', 'playground'])
  })

  it('puts Journey ahead of ordinary consolidation', () => {
    const actions = actionsFor(withRecallWork(2, 0))
    expect(actions.recommended.id).toBe('journey')
    expect(actions.otherActions.map(action => action.id)).toEqual(['strengthen', 'playground'])
  })

  it('offers Strengthen when Journey is absent and fewer than three targets are due', () => {
    const plan = planFor([norway], [{
      subregionId: norway.subregionId,
      countriesLearnedAt: 1,
      capitalsLearnedAt: 1,
      flagsLearnedAt: now - 5 * 60_000,
    }])
    expect(plan.dueCount).toBe(2)
    expect(plan.consolidationCandidates).toHaveLength(3)
    const actions = actionsFor(plan)
    expect(actions.recommended.id).toBe('strengthen')
    expect(actions.otherActions.map(action => action.id)).toEqual(['playground'])
  })

  it('offers scheduled Review when Flag recall is the third due target', () => {
    const plan = planFor([norway], [{ subregionId: norway.subregionId, countriesLearnedAt: 1, capitalsLearnedAt: 1, flagsLearnedAt: 1 }])
    expect(actionsFor(plan).recommended).toMatchObject({ id: 'review', title: 'Review 3 now' })
    expect(plan.dueCountryCount).toBe(1)
  })

  it('offers scoped Drill for a selected completed region and caught-up Playground otherwise', () => {
    const plan = planFor([norway], [{ subregionId: norway.subregionId, countriesLearnedAt: now, capitalsLearnedAt: now, flagsLearnedAt: now }])
    expect(actionsFor(plan, norway.subregionId)).toEqual({
      recommended: { id: 'drill', title: 'Drill Northern Europe', detail: 'Focus your drill on this region', tone: 'playground' },
      otherActions: [],
    })
    expect(actionsFor(plan)).toEqual({
      recommended: { id: 'playground', title: 'Playground', detail: "Learning complete \u00b7 You're caught up for now", tone: 'playground' },
      otherActions: [],
    })
  })

  it.each([
    { evidenceStatus: 'loading' as const, activeCountryCount: 1 },
    { evidenceStatus: 'error' as const, activeCountryCount: 1 },
    { evidenceStatus: 'ready' as const, activeCountryCount: 0 },
  ])('hides actions for $evidenceStatus evidence and $activeCountryCount active Countries', input => {
    const plan = planFor([norway])
    expect(deriveTodayHubActions({
      ...input,
      plan,
      hubJourneyRecommendation: plan.curriculumRecommendation,
      selectedCompletedSubregionId: null,
    })).toBeNull()
  })
})
