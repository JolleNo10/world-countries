import { useLayoutEffect, useRef, useState } from 'react'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import type { LearningPresentationTrack } from '@/features/world-countries/learning/stagedLearningPlan'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import type { WorldCountriesTodayReviewCheckpoint, WorldCountriesTodayReviewCompletion } from './TodayReviewSession'
import type { WorldCountriesGuidedRecallMode } from './TodayRails'
import type { WorldCountriesTodayPlan, WorldCountriesTodayReviewOpportunity } from './todayPlan'

export interface LearningRun {
  track: LearningPresentationTrack
  purpose: 'curriculum' | 'relearn'
  subregionId: SubregionId
  continent: Continent
  countryEntries: readonly Country[]
}

type TodayActivity =
  | { kind: 'hub' }
  | { kind: 'progress' }
  | {
      kind: 'review'
      mode: WorldCountriesGuidedRecallMode
      candidates: WorldCountriesTodayPlan['reviewQueue']
    }
  | { kind: 'learning'; run: LearningRun; launchId: number }

interface ReviewFeedback {
  completion: WorldCountriesTodayReviewCompletion
  dialogOpen: boolean
}

type WorldCelebration = 'incomplete' | 'pending' | 'displayed' | 'consumed'

export function useTodayActivity({
  continent,
  scopedCountries,
  loadEvidence,
  evidenceStatus,
  worldLearningComplete,
}: {
  continent: Continent | null
  scopedCountries: readonly Country[]
  loadEvidence: () => Promise<void>
  evidenceStatus: 'loading' | 'ready' | 'error'
  worldLearningComplete: boolean
}) {
  const [activity, setActivity] = useState<TodayActivity>({ kind: 'hub' })
  const [worldCelebration, setWorldCelebration] = useState<WorldCelebration>('incomplete')
  const learningLaunchId = useRef(0)
  const [reviewFeedback, setReviewFeedback] = useState<ReviewFeedback | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [hubFocusRequest, setHubFocusRequest] = useState(0)
  const committedLoader = useRef<typeof loadEvidence | null>(null)
  const pendingRefresh = useRef<object | null>(null)

  // A child can retain a return callback while waiting for its last evidence write.
  useLayoutEffect(() => {
    committedLoader.current = loadEvidence
    return () => { committedLoader.current = null }
  }, [loadEvidence])

  // Invalidate pending returns at scope commit, before they can publish in the new hub.
  useLayoutEffect(() => {
    setReviewFeedback(null)
    setRefreshing(false)
    return () => { pendingRefresh.current = null }
  }, [continent, scopedCountries])

  // Only a ready snapshot can change primary completion. Leaving the hub consumes
  // its displayed event, while completion earned elsewhere waits for the next hub.
  useLayoutEffect(() => {
    setWorldCelebration(current => {
      if (continent || (evidenceStatus === 'ready' && !worldLearningComplete)) return 'incomplete'
      if (current === 'displayed' && activity.kind !== 'hub') return 'consumed'
      if (evidenceStatus !== 'ready') return current
      if (current === 'incomplete' || current === 'pending') {
        return activity.kind === 'hub' ? 'displayed' : 'pending'
      }
      return current
    })
  }, [activity.kind, continent, evidenceStatus, worldLearningComplete])

  const requestHubFocus = () => setHubFocusRequest(request => request + 1)

  const returnToHubAndRefresh = async (afterRefresh?: () => void) => {
    const reload = committedLoader.current
    if (!reload) return
    const request = {}
    pendingRefresh.current = request
    setActivity({ kind: 'hub' })
    setReviewFeedback(null)
    setRefreshing(true)
    await reload()
    if (pendingRefresh.current !== request) return
    pendingRefresh.current = null
    setRefreshing(false)
    afterRefresh?.()
  }

  const launchReview = (opportunity: NonNullable<WorldCountriesTodayReviewOpportunity>) => {
    setReviewFeedback(null)
    setActivity({
      kind: 'review',
      mode: opportunity.kind === 'consolidate' ? 'consolidation' : 'review',
      candidates: opportunity.candidates,
    })
  }

  const launchLearning = (run: LearningRun) => {
    setReviewFeedback(null)
    setActivity({ kind: 'learning', run, launchId: ++learningLaunchId.current })
  }

  const openProgress = () => setActivity({ kind: 'progress' })
  const closeProgress = () => setActivity({ kind: 'hub' })

  const finishReview = (checkpoint: WorldCountriesTodayReviewCheckpoint) => {
    if (activity.kind !== 'review') return
    const { mode } = activity
    return returnToHubAndRefresh(() => {
      setReviewFeedback({ completion: { checkpoint, mode }, dialogOpen: true })
    })
  }

  const exitReview = () => returnToHubAndRefresh(requestHubFocus)
  const returnFromLearning = () => returnToHubAndRefresh()

  const dismissReviewCompletion = () => {
    setReviewFeedback(current => current && { ...current, dialogOpen: false })
    requestHubFocus()
  }

  return {
    activity,
    showWorldCelebration: !continent && activity.kind === 'hub' && worldCelebration === 'displayed',
    reviewCompletion: reviewFeedback?.completion ?? null,
    reviewCompletionDialogOpen: reviewFeedback?.dialogOpen ?? false,
    refreshing,
    hubFocusRequest,
    launchReview,
    launchLearning,
    openProgress,
    closeProgress,
    finishReview,
    exitReview,
    returnFromLearning,
    dismissReviewCompletion,
  }
}
