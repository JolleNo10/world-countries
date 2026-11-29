import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import type { ContinentId } from '@/features/world-countries/data/subregions'
import { getWorldCountriesInEffectiveOrder } from '@/features/world-countries/geography/effectiveOrder'
import { loadRecallHistory } from '@/features/world-countries/learning/recallHistory'
import { deriveRecallSnapshot } from '@/features/world-countries/learning/recallProgress'
import { deriveWorldCountriesReadinessByCountryFromEstablishment, getWorldCountriesEstablishedCountryIds } from '@/features/world-countries/learning/learningReadiness'
import { CURRICULUM_RECALL_SKILLS } from '@/features/world-countries/learning/recallTargets'
import type { SubregionLearningState } from '@/features/world-countries/learning/subregionLearningState'
import { buildWorldCountriesTodayPlan } from './todayPlan'

interface ContinentCompletionCelebration {
  continent: Continent
  /** Absent once the World Journey has no remaining Continent to hand off to. */
  nextContinent?: Continent
}

interface ContinentCompletionLookup {
  continent: Continent
  activeCountries: readonly Country[]
  learningStates: readonly SubregionLearningState[]
  preferredJourneyContinent: ContinentId | null
}

type ContinentCompletionState =
  | ({ kind: 'pending' } & ContinentCompletionLookup)
  | ({ kind: 'resolved'; activeCountries: readonly Country[] } & ContinentCompletionCelebration)

export function useTodayContinentCompletion({
  continent,
  activeCountries,
  learningStates,
  preferredJourneyContinent,
  evidenceStatus,
  continentLearningComplete,
}: {
  continent: Continent | null
  activeCountries: readonly Country[]
  learningStates: readonly SubregionLearningState[]
  preferredJourneyContinent: ContinentId | null
  evidenceStatus: 'loading' | 'ready' | 'error'
  continentLearningComplete: boolean
}) {
  const completionObserved = useRef<boolean | null>(null)
  const [completion, setCompletion] = useState<ContinentCompletionState | null>(null)
  const currentCompletion = completion?.continent === continent && completion.activeCountries === activeCountries
    ? completion
    : null
  const pending = currentCompletion?.kind === 'pending' ? currentCompletion : null
  const celebration: ContinentCompletionCelebration | null = currentCompletion?.kind === 'resolved'
    ? currentCompletion
    : null

  useLayoutEffect(() => {
    completionObserved.current = null
    setCompletion(null)
  }, [continent, activeCountries])

  const requestContinentCompletionHandoff = useCallback((completedContinent: Continent) => {
    if (completedContinent !== continent) return
    setCompletion({
      kind: 'pending',
      continent: completedContinent,
      activeCountries,
      learningStates,
      preferredJourneyContinent,
    })
  }, [activeCountries, continent, learningStates, preferredJourneyContinent])

  useEffect(() => {
    if (!continent || evidenceStatus !== 'ready') return
    const wasComplete = completionObserved.current
    completionObserved.current = continentLearningComplete
    if (wasComplete === false && continentLearningComplete) requestContinentCompletionHandoff(continent)
  }, [continent, continentLearningComplete, evidenceStatus, requestContinentCompletionHandoff])

  useLayoutEffect(() => {
    if (!pending) return
    let cancelled = false
    const resolveNextContinent = async () => {
      try {
        const worldRecallConfig = {
          countryIds: pending.activeCountries.map(country => country.id),
          skills: CURRICULUM_RECALL_SKILLS,
        }
        const history = await loadRecallHistory(worldRecallConfig)
        if (cancelled) return
        const worldOrder = getWorldCountriesInEffectiveOrder(pending.activeCountries)
        const recallSnapshot = deriveRecallSnapshot(worldRecallConfig, history)
        const establishedCountryIds = getWorldCountriesEstablishedCountryIds(
          pending.activeCountries, pending.learningStates, recallSnapshot.progress,
        )
        const worldPlan = buildWorldCountriesTodayPlan({
          activeCountries: pending.activeCountries,
          recallSnapshot,
          establishedCountryIds,
          establishedReadinessByCountry: deriveWorldCountriesReadinessByCountryFromEstablishment(pending.activeCountries, establishedCountryIds),
          learningStates: pending.learningStates,
          effectiveCountries: worldOrder.countries,
          effectiveSubregionIds: worldOrder.subregionIds,
          preferredJourneyContinent: pending.preferredJourneyContinent,
        })
        const nextRecommendation = worldPlan.curriculumRecommendation
        const localRecommendation = nextRecommendation?.continent === pending.continent ? nextRecommendation : null
        // Flags can remain after the primary completion that earned this celebration.
        const localCoreWork = localRecommendation && localRecommendation.track !== 'flags'
        const resolved: ContinentCompletionState | null = localCoreWork
          ? null
          : {
              kind: 'resolved',
              continent: pending.continent,
              activeCountries: pending.activeCountries,
              ...(nextRecommendation && !localRecommendation ? { nextContinent: nextRecommendation.continent } : {}),
            }
        setCompletion(current => current === pending ? resolved : current)
      } catch {
        // This optional handoff must not block the completed Continent hub.
        if (!cancelled) setCompletion(current => current === pending ? null : current)
      }
    }
    void resolveNextContinent()
    return () => { cancelled = true }
  }, [pending])

  const dismissContinentCompletion = useCallback(() => setCompletion(null), [])

  return { celebration, requestContinentCompletionHandoff, dismissContinentCompletion }
}
