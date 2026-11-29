import 'fake-indexeddb/auto'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { getAllAttemptsOrThrow } from '@/core/learning'
import { getCountryFlagUrl } from '@/features/world-countries/data/countryFlags'
import { countries } from '@/features/world-countries/data/countries'
import { loadRecallHistory } from '@/features/world-countries/learning/recallHistory'
import { recordCountryRecallAttempt } from '@/features/world-countries/learning/recallProgress'
import { getSubregionLearningState, markSubregionFlagsLearned } from '@/features/world-countries/learning/subregionLearningStore'
import { TodayReviewSession } from './TodayReviewSession'
import { useTodayActivity } from './useTodayActivity'
import { useTodayScopeData } from './useTodayScopeData'

vi.mock('@/app/layout/PageLayoutContext', () => ({
  useRails: vi.fn(),
  usePageLayoutPresentation: vi.fn(),
}))
vi.mock('@/features/world-countries/learning/recallHistory', async importOriginal => {
  const actual = await importOriginal<typeof import('@/features/world-countries/learning/recallHistory')>()
  return { ...actual, loadRecallHistory: vi.fn(actual.loadRecallHistory) }
})
vi.mock('@/features/world-countries/learning/recallProgress', async importOriginal => {
  const actual = await importOriginal<typeof import('@/features/world-countries/learning/recallProgress')>()
  return { ...actual, recordCountryRecallAttempt: vi.fn(actual.recordCountryRecallAttempt) }
})

const activeCountries = ['NO', 'SE', 'FI'].map(id => countries.find(country => country.id === id)!)
const subregionId = activeCountries[0].subregionId
const mount = document.createElement('div')
let root: ReturnType<typeof createRoot> | undefined
let scope: ReturnType<typeof useTodayScopeData>
let today: ReturnType<typeof useTodayActivity>

function TodayHarness() {
  scope = useTodayScopeData({ activeCountries, continent: null, preferredJourneyContinent: null })
  today = useTodayActivity({
    continent: null,
    scopedCountries: scope.scopedCountries,
    loadEvidence: scope.loadEvidence,
    evidenceStatus: scope.evidenceStatus,
    worldLearningComplete: scope.worldLearningComplete,
  })
  const activity = today.activity
  if (activity.kind !== 'review') return null
  return <TodayReviewSession
    candidates={activity.candidates}
    activeCountries={scope.scopedCountries}
    fuzzyMatching={false}
    mode={activity.mode}
    onDone={today.finishReview}
    onExit={today.exitReview}
  />
}

afterEach(() => {
  act(() => root?.unmount())
  mount.remove()
  localStorage.clear()
  vi.useRealTimers()
})

async function waitForReturn(reviewed: number) {
  await vi.waitFor(async () => {
    await act(async () => {})
    expect(today.reviewCompletion?.checkpoint.reviewed).toBe(reviewed)
    expect(scope.evidenceStatus).toBe('ready')
  })
}

async function waitForNextFlag(src: string | null) {
  await vi.waitFor(async () => {
    await act(async () => {})
    expect(mount.querySelector('img')?.getAttribute('src')).not.toBe(src)
  })
}

function answerFlag(correct = true) {
  const src = mount.querySelector('img')?.getAttribute('src') ?? null
  const country = activeCountries.find(entry => getCountryFlagUrl(entry.id) === src)!
  const input = mount.querySelector<HTMLInputElement>('input[aria-label="Recall answer"]')!
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, correct ? country.country : 'Atlantis')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  return src
}

async function finishAnswer(correct = true) {
  const src = answerFlag(correct)
  await act(async () => { await vi.advanceTimersByTimeAsync(correct ? 500 : 1800) })
  await waitForNextFlag(src)
}

function launch(kind: 'review' | 'consolidate') {
  const opportunity = scope.plan?.reviewOpportunity
  expect(opportunity?.kind).toBe(kind)
  expect(opportunity?.candidates).toHaveLength(3)
  expect(opportunity?.candidates.every(candidate => candidate.target.skill === 'flag-to-country')).toBe(true)
  act(() => today.launchReview(opportunity!))
}

async function advanceToDay(day: number) {
  vi.setSystemTime(new Date(2026, 7, day, 12))
  await act(async () => scope.loadEvidence())
}

it('records Flag Strengthen and spaced Review, refreshing shared Progress through mastery, lapse and recovery', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date(2026, 7, 1, 12))
  const milestone = markSubregionFlagsLearned(subregionId, Date.now() - 6 * 60 * 1000, activeCountries)
  document.body.append(mount)
  root = createRoot(mount)
  await act(async () => root!.render(<TodayHarness />))
  await vi.waitFor(async () => {
    await act(async () => {})
    expect(scope.evidenceStatus).toBe('ready')
  })

  launch('consolidate')
  await finishAnswer()
  await finishAnswer()
  let releaseWrite!: () => void
  const gate = new Promise<void>(resolve => { releaseWrite = resolve })
  const writer = vi.mocked(recordCountryRecallAttempt)
  const persist = writer.getMockImplementation()!
  writer.mockImplementationOnce(async (...args) => {
    await gate
    await persist(...args)
  })

  const readsBefore = vi.mocked(loadRecallHistory).mock.calls.length
  answerFlag()
  await act(async () => { await vi.advanceTimersByTimeAsync(500) })
  expect(today.activity.kind).toBe('review')
  expect(vi.mocked(loadRecallHistory)).toHaveBeenCalledTimes(readsBefore)
  expect(scope.progress?.flagToCountryStateCounts.developing).toBe(0)

  await act(async () => releaseWrite())
  await waitForReturn(3)
  expect(scope.progress?.flagToCountryStateCounts.developing).toBe(3)
  expect(vi.mocked(loadRecallHistory)).toHaveBeenCalledTimes(readsBefore + 1)

  for (const [day, proficiency] of [[2, 'strong'], [5, 'mastered']] as const) {
    await advanceToDay(day)
    launch('review')
    await finishAnswer()
    await finishAnswer()
    await finishAnswer()
    await waitForReturn(3)
    expect(scope.progress?.flagToCountryStateCounts[proficiency]).toBe(3)
  }
  expect(scope.plan?.consolidationCandidates).toEqual([])
  expect(scope.progress).toMatchObject({ flagToCountryMasteredCountries: 3, completeCountries: 0, coreMasteredSkills: 0 })
  expect(today.showWorldCelebration).toBe(false)

  await advanceToDay(12)
  launch('review')
  await finishAnswer(false)
  await finishAnswer(false)
  await finishAnswer(false)
  for (let retry = 0; retry < activeCountries.length; retry += 1) {
    const skip = [...mount.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Skip for now')!
    await act(async () => skip.click())
  }
  await waitForReturn(3)
  expect(scope.progress?.flagToCountryStateCounts.strong).toBe(3)
  expect(scope.establishedCountryIds.flags.size).toBe(3)
  expect(today.reviewCompletion?.checkpoint.stillNeedsWork).toBe(3)

  await advanceToDay(13)
  expect(scope.plan?.reviewReasonSummary.mistakes).toBe(3)
  launch('review')
  await finishAnswer()
  await finishAnswer()
  await finishAnswer()
  await waitForReturn(3)

  expect(scope.progress?.flagToCountryMasteredCountries).toBe(3)
  expect(today.showWorldCelebration).toBe(false)
  expect(getSubregionLearningState(subregionId, activeCountries)).toEqual(milestone)
  const evidence = await getAllAttemptsOrThrow()
  for (const { id } of activeCountries) {
    expect(evidence.filter(attempt => attempt.itemId === 'world-countries:flag-to-country:' + id)).toEqual([
      expect.objectContaining({ attemptType: 'strengthen', evidenceKind: 'recall', localDate: '2026-08-01', ok: true }),
      expect.objectContaining({ attemptType: 'review', evidenceKind: 'recall', localDate: '2026-08-02', ok: true }),
      expect.objectContaining({ attemptType: 'review', evidenceKind: 'recall', localDate: '2026-08-05', ok: true }),
      expect.objectContaining({ attemptType: 'review', evidenceKind: 'recall', localDate: '2026-08-12', ok: false }),
      expect.objectContaining({ attemptType: 'review', evidenceKind: 'recall', localDate: '2026-08-13', ok: true }),
    ])
  }
  expect(evidence).toHaveLength(15)
})
