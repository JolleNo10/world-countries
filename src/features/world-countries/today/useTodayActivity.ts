import { useLayoutEffect, useRef, useState } from 'react'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import type { WorldCountriesTodayReviewCheckpoint, WorldCountriesTodayReviewCompletion } from './TodayReviewSession'
import type { WorldCountriesGuidedRecallMode } from './TodayRails'
import type { WorldCountriesTodayLearningRecommendation, WorldCountriesTodayPlan, WorldCountriesTodayReviewOpportunity } from './todayPlan'

export interface JourneyLearningRun {
  kind: 'curriculum' | 'relearn'
  recommendation: WorldCountriesTodayLearningRecommendation
  countryEntries: readonly Country[]
}

type LearningRun = JourneyLearningRun | {
  kind: 'flags'
  subregionId: SubregionId
  continent: Continent
  countryEntries: readonly Country[]
  recordCompletion: boolean
}

type TodayActivity =
  | { kind: 'hub' }
  | { kind: 'progress' }
  | {
      kind: 'review'
      mode: WorldCountriesGuidedRecallMode
      candidates: WorldCountriesTodayPlan['reviewQueue']
    }
  | { kind: 'learning'; run: LearningRun }

interface ReviewFeedback {
  completion: WorldCountriesTodayReviewCompletion
  dialogOpen: boolean
}

export function useTodayActivity({
  continent,
  scopedCountries,
  loadEvidence,
}: {
  continent: Continent | null
  scopedCountries: readonly Country[]
  loadEvidence: () => Promise<void>
}) {
  const [activity, setActivity] = useState<TodayActivity>({ kind: 'hub' })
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
    setActivity({ kind: 'learning', run })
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
