import { act, type ComponentProps, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { countries, type Country } from '@/features/world-countries/data/countries'
import { getSubregionMetadata } from '@/features/world-countries/geography/subregionMetadataStore'
import {
  getAllRetainedSubregionLearningSnapshots,
  getSubregionLearningState,
  getWorldCountriesSubregionLearningRevision,
  markSubregionCountriesLearned,
} from '@/features/world-countries/learning/subregionLearningStore'
import { CapitalLearningFlow } from './CapitalLearningFlow'
import { CountryLearningFlow } from './CountryLearningFlow'
import type { FinalRecallSkipDialog } from './FinalRecallSkipDialog'
import type { LearningMapOverride } from './LearningMapSurface'
import type { StagedFinalRecallStep } from './StagedFinalRecallStep'

const useRailsMock = vi.hoisted(() => vi.fn<(rails: { left?: ReactNode; right?: ReactNode }) => void>())
const mapMock = vi.hoisted(() => vi.fn<(presentation: LearningMapOverride) => void>())
const finalStepMock = vi.hoisted(() => vi.fn<(props: ComponentProps<typeof StagedFinalRecallStep>) => void>())
const skipDialogMock = vi.hoisted(() => vi.fn<(props: ComponentProps<typeof FinalRecallSkipDialog>) => void>())
const recordAttemptMock = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('@/app/layout/PageLayoutContext', () => ({ useRails: useRailsMock }))
vi.mock('@/features/world-countries/learning/recallProgress', async importOriginal => ({
  ...await importOriginal<typeof import('@/features/world-countries/learning/recallProgress')>(),
  recordCountryRecallAttempt: recordAttemptMock,
}))
vi.mock('./LearningMapSurface', () => ({
  LearningMapSurface: ({ context, presentation, children }: { context: ReactNode; presentation: LearningMapOverride; children: ReactNode }) => {
    mapMock(presentation)
    return <div>{context}{children}</div>
  },
}))
vi.mock('./StagedWalkthroughStep', () => ({ StagedWalkthroughStep: () => null }))
vi.mock('./SchedulerLocationPracticeStep', () => ({ SchedulerLocationPracticeStep: () => null }))
vi.mock('./SchedulerPracticeStep', () => ({
  SchedulerPracticeStep: ({ onSubmit }: { onSubmit: (correct: boolean, latencyMs: number) => void }) =>
    <button type="button" onClick={() => onSubmit(true, 250)}>Answer practice</button>,
}))
vi.mock('./StagedFinalRecallStep', () => ({
  StagedFinalRecallStep: (props: ComponentProps<typeof StagedFinalRecallStep>) => {
    finalStepMock(props)
    const country = props.entries.find(entry => entry.id === props.ordered.order[props.ordered.currentIndex])!
    return <button type="button" onClick={() => {
      props.onRecordAnswer?.(country, true, 250)
      props.onSubmit(true)
    }}>Recall {country.country}</button>
  },
}))
vi.mock('./FinalRecallSkipDialog', async importOriginal => {
  const actual = await importOriginal<typeof import('./FinalRecallSkipDialog')>()
  return {
    FinalRecallSkipDialog: (props: ComponentProps<typeof FinalRecallSkipDialog>) => {
      skipDialogMock(props)
      return <actual.FinalRecallSkipDialog {...props} />
    },
  }
})
vi.mock('@/features/world-countries/mnemonics/GeographyMnemonicView', () => ({ GeographyMnemonicView: () => null }))
vi.mock('@/features/world-countries/mnemonics/GeographyMnemonicEditor', () => ({ GeographyMnemonicEditor: () => null }))
vi.mock('@/features/world-countries/mnemonics/CountryCapitalMnemonicPanel', () => ({ CountryCapitalMnemonicPanel: () => null }))

const norway = countries.find(country => country.id === 'NO')!
const sweden = countries.find(country => country.id === 'SE')!
const finland = countries.find(country => country.id === 'FI')!
const spain = countries.find(country => country.id === 'ES')!
const entries = [norway, sweden]
const launchedPopulation = [...entries, spain]
const expandedPopulation = [...launchedPopulation, finland]
const subregion = norway.subregionId
const roots: Root[] = []

function mountRoot() {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  return { container, root }
}

afterEach(() => {
  act(() => roots.splice(0).forEach(root => root.unmount()))
  document.body.replaceChildren()
  localStorage.clear()
  vi.clearAllMocks()
})

function click(container: HTMLElement, label: string) {
  const button = [...container.querySelectorAll('button')].find(button =>
    button.textContent?.trim() === label || button.getAttribute('aria-label') === label,
  )
  expect(button, label).toBeDefined()
  act(() => button!.click())
}

const tracks = [
  { name: 'countries', Component: CountryLearningFlow, field: 'countriesLearnedAt', skill: 'location-to-country' },
  { name: 'capitals', Component: CapitalLearningFlow, field: 'capitalsLearnedAt', skill: 'country-to-capital' },
] as const

describe.each(tracks)('staged Learning lifecycle for $name', ({ name, Component, field, skill }) => {
  function mountFlow(options: Partial<ComponentProps<typeof CountryLearningFlow>> = {}) {
    const center = mountRoot()
    const rails = mountRoot()
    const render = (activeCountries: readonly Country[], key = 0) => act(() => center.root.render(
      <Component
        key={key} continent={norway.continent} subregion={subregion} entries={entries} activeCountries={activeCountries}
        newItemsPerSet={3} schedulerSettings={{ sessionUnmasteredShare: 0.5 }} fuzzyMatching={false}
        onPhaseChange={() => undefined} onExit={() => undefined} {...options}
      />,
    ))
    const showRail = () => {
      const current = useRailsMock.mock.lastCall?.[0]
      act(() => rails.root.render(<>{current?.left}{current?.right}</>))
      return rails.container
    }
    render(launchedPopulation)
    return { center: center.container, render, showRail }
  }

  function startFinalRecall(flow: ReturnType<typeof mountFlow>) {
    click(flow.showRail(), 'Jump to final recall')
    act(() => flow.center.querySelector<HTMLButtonElement>('[data-primary-action]')!.click())
  }

  function holdEvidenceWrite() {
    let resolve!: () => void
    let reject!: (reason: Error) => void
    recordAttemptMock.mockImplementationOnce(() => new Promise<void>((done, fail) => {
      resolve = done
      reject = fail
    }))
    return { resolve: () => resolve(), reject: () => reject(new Error('Best-effort write failed')) }
  }

  it('records repeated answers once each and rejects earlier callbacks at the same repair index', () => {
    const flow = mountFlow()
    startFinalRecall(flow)
    const submitWrongAnswer = (prompt: ComponentProps<typeof StagedFinalRecallStep>) => {
      prompt.onRecordAnswer?.(norway, false, 250)
      prompt.onRecordAnswer?.(norway, false, 250)
      prompt.onSubmit(false)
      prompt.onSubmit(false)
    }
    const clean = finalStepMock.mock.lastCall![0]
    act(() => submitWrongAnswer(clean))
    const repair = finalStepMock.mock.lastCall![0]
    act(() => {
      submitWrongAnswer(clean)
      submitWrongAnswer(repair)
    })
    const repeated = finalStepMock.mock.lastCall![0]
    expect(repeated.ordered).toMatchObject({ currentIndex: 0, mode: 'repair', promptSequence: 2 })
    expect(recordAttemptMock).toHaveBeenCalledTimes(2)
    expect(recordAttemptMock).toHaveBeenLastCalledWith('NO', skill, expect.objectContaining({ ok: false }))
    act(() => submitWrongAnswer(repair))
    expect(finalStepMock.mock.lastCall![0].ordered).toBe(repeated.ordered)
    expect(recordAttemptMock).toHaveBeenCalledTimes(2)
  })

  it('locks the run during an exit and waits for accepted evidence even when a write fails', async () => {
    const write = holdEvidenceWrite()
    const onExit = vi.fn()
    const flow = mountFlow({ onExit })
    startFinalRecall(flow)
    click(flow.center, 'Recall Norway')
    const next = finalStepMock.mock.lastCall![0]
    click(flow.showRail(), 'Exit')
    click(flow.showRail(), 'Exit')
    click(flow.showRail(), 'Back to Final recall')
    act(() => {
      next.onRecordAnswer?.(sweden, true, 250)
      next.onSubmit(true)
    })
    expect(onExit).not.toHaveBeenCalled()
    expect(finalStepMock.mock.lastCall![0].ordered).toBe(next.ordered)
    expect(recordAttemptMock).toHaveBeenCalledTimes(1)
    expect(getSubregionLearningState(subregion, launchedPopulation)).toBeNull()

    await act(async () => write.reject())
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it.each(['done', 'continue', 'stop', 'drill'] as const)('waits for every accepted write before %s', async destination => {
    const first = holdEvidenceWrite()
    const last = holdEvidenceWrite()
    const onReturn = vi.fn()
    const onDone = destination === 'done' ? onReturn : vi.fn()
    const flow = mountFlow({
      onDone,
      completionHandoff: destination === 'done' ? undefined : {
        description: 'Next learning',
        label: 'Continue journey',
        onContinue: destination === 'continue' ? onReturn : vi.fn(),
        stopLabel: 'Stop journey',
        onStop: destination === 'stop' ? onReturn : vi.fn(),
      },
      completedRegionAction: { label: 'Drill this region', onAction: onReturn },
      regionCompletion: { masteryStatus: 'building' },
    })
    startFinalRecall(flow)
    click(flow.center, 'Recall Norway')
    click(flow.center, 'Recall Sweden')
    const label = { done: 'Back to Learning↵', continue: 'Continue journey↵', stop: 'Stop journey', drill: 'Drill this region' }[destination]
    click(flow.center, label)
    click(flow.center, label)

    await act(async () => last.resolve())
    expect(onReturn).not.toHaveBeenCalled()
    await act(async () => first.resolve())
    expect(onReturn).toHaveBeenCalledTimes(1)
    expect(recordAttemptMock).toHaveBeenCalledTimes(2)
  })

  it('drops a pending return when another run replaces the workflow', async () => {
    const write = holdEvidenceWrite()
    const onExit = vi.fn()
    const flow = mountFlow({ onExit })
    startFinalRecall(flow)
    click(flow.center, 'Recall Norway')
    click(flow.showRail(), 'Exit')

    flow.render(launchedPopulation, 1)
    await act(async () => write.resolve())
    expect(onExit).not.toHaveBeenCalled()
    click(flow.showRail(), 'Exit')
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('attributes a completed run to its launched membership after the active population grows', () => {
    markSubregionCountriesLearned(spain.subregionId, 1, launchedPopulation)
    const flow = mountFlow()
    flow.render(expandedPopulation)
    click(flow.showRail(), 'Jump to final recall')
    click(flow.showRail(), 'Skip final recall')
    click(flow.center, 'Skip as completed')

    expect(getSubregionLearningState(subregion, expandedPopulation)).toBeNull()
    expect(getAllRetainedSubregionLearningSnapshots()).toContainEqual(expect.objectContaining({
      subregionId: subregion, countryIds: ['NO', 'SE'], [field]: expect.any(Number),
    }))
    expect(getSubregionLearningState(subregion, launchedPopulation)).toMatchObject({ [field]: expect.any(Number) })
    expect(getSubregionLearningState(spain.subregionId, launchedPopulation)).toMatchObject({ countriesLearnedAt: 1 })
    expect(recordAttemptMock).toHaveBeenCalledTimes(2)
    expect(recordAttemptMock).toHaveBeenCalledWith('NO', skill, expect.objectContaining({ ms: Number.NaN, ok: true, attemptType: 'learning', evidenceKind: 'recall' }))
  })

  it('keeps saved rail, map, and Final recall order after clearing the draft and restarting', () => {
    const flow = mountFlow()
    const expectOrder = (first: Country, second: Country) => {
      const order = [...flow.showRail().querySelectorAll('[data-learning-order-entry]')]
      expect(order).toHaveLength(2)
      expect(order[0]?.getAttribute('aria-label')).toContain(`Sequence 1: ${first.country}`)
      expect(order[1]?.getAttribute('aria-label')).toContain(`Sequence 2: ${second.country}`)
      expect([...mapMock.mock.lastCall![0].countryLabelsById!]).toEqual([
        [first.id, `1. ${first.country}`], [second.id, `2. ${second.country}`],
      ])
    }

    click(flow.showRail(), 'Edit order')
    click(flow.showRail(), 'Click order')
    click(flow.showRail(), 'Add Sweden to click order')
    click(flow.showRail(), 'Add Norway to click order')
    click(flow.showRail(), 'Save')
    const savedOrder = getSubregionMetadata(subregion)?.countryOrder
    expect(savedOrder?.filter(id => id === 'NO' || id === 'SE')).toEqual(['SE', 'NO'])
    expect(savedOrder).toContain(finland.id)
    click(flow.showRail(), 'Jump to final recall')
    click(flow.showRail(), 'Back to learning')
    expectOrder(sweden, norway)

    flow.render(expandedPopulation)
    click(flow.showRail(), 'Edit order')
    click(flow.showRail(), 'Reset canonical order')
    expect(flow.showRail().querySelector('[aria-label="Reorder Finland"]')).toBeNull()
    click(flow.showRail(), 'Cancel')
    expectOrder(sweden, norway)

    click(flow.showRail(), 'Jump to final recall')
    act(() => flow.center.querySelector<HTMLButtonElement>('[data-primary-action]')!.click())
    expect(finalStepMock.mock.lastCall![0].ordered.order).toEqual(['SE', 'NO'])
    expect(finalStepMock.mock.lastCall![0].entries.map(country => country.id)).toEqual(['SE', 'NO'])
    click(flow.center, 'Recall Sweden')
    const answeredPrompt = finalStepMock.mock.lastCall![0]
    const revision = getWorldCountriesSubregionLearningRevision()
    click(flow.center, 'Recall Norway')
    act(() => {
      answeredPrompt.onRecordAnswer?.(norway, true, 250)
      answeredPrompt.onSubmit(true)
    })
    expect(getWorldCountriesSubregionLearningRevision()).toBe(revision + 1)
    expect(recordAttemptMock).toHaveBeenCalledTimes(2)
    expect(recordAttemptMock).toHaveBeenLastCalledWith('NO', skill, expect.objectContaining({
      ok: true, ms: 250, evidenceKind: 'recall', attemptType: 'learning',
    }))
    expect(mapMock.mock.lastCall![0].countryLabelsById?.get('SE')).toBe('1. Sweden')
    click(flow.center, 'Learn again')
    expectOrder(sweden, norway)
  })

  it('consumes a curriculum skip once and accepts a new completion after Learn again', () => {
    const flow = mountFlow({ recordFinalRecallEvidence: false })
    const openSkip = () => {
      click(flow.showRail(), 'Jump to final recall')
      click(flow.showRail(), 'Skip final recall')
      return skipDialogMock.mock.lastCall![0].onConfirm
    }
    const revision = getWorldCountriesSubregionLearningRevision()
    const dismissed = openSkip()
    click(flow.center, 'Dismiss')
    expect(flow.center.querySelector('[data-primary-action]')).not.toBeNull()
    act(dismissed)
    expect(recordAttemptMock).not.toHaveBeenCalled()
    expect(getWorldCountriesSubregionLearningRevision()).toBe(revision)

    click(flow.showRail(), 'Skip final recall')
    const first = skipDialogMock.mock.lastCall![0].onConfirm
    act(() => {
      dismissed()
      first()
      first()
    })
    expect(recordAttemptMock).toHaveBeenCalledTimes(2)
    expect(getWorldCountriesSubregionLearningRevision()).toBe(revision + 1)
    expect(getSubregionLearningState(subregion, launchedPopulation)).toMatchObject({ [field]: expect.any(Number) })

    flow.render(expandedPopulation)
    click(flow.center, 'Learn again')
    const second = openSkip()
    act(first)
    expect(recordAttemptMock).toHaveBeenCalledTimes(2)
    expect(getWorldCountriesSubregionLearningRevision()).toBe(revision + 1)
    act(second)
    expect(recordAttemptMock).toHaveBeenCalledTimes(4)
    expect(getWorldCountriesSubregionLearningRevision()).toBe(revision + 2)
    expect(getSubregionLearningState(subregion, expandedPopulation)).toBeNull()
    expect(getSubregionLearningState(subregion, launchedPopulation)).toMatchObject({ [field]: expect.any(Number) })
  })

  it('writes neither evidence nor a milestone for temporary practice or its confirmed skip', () => {
    const flow = mountFlow({ subregion: undefined, recordCompletion: false, recordFinalRecallEvidence: false })
    click(flow.showRail(), name === 'countries' ? 'Skip to Find' : 'Skip to Recall')
    if (name === 'countries') click(flow.showRail(), 'Next: Recall')
    click(flow.center, 'Answer practice')
    expect(recordAttemptMock).not.toHaveBeenCalled()
    expect(getSubregionLearningState(subregion, launchedPopulation)).toBeNull()
    click(flow.showRail(), 'Skip practice')
    click(flow.showRail(), 'Skip final recall')
    click(flow.center, 'Skip as completed')
    expect(recordAttemptMock).not.toHaveBeenCalled()
    expect(getSubregionLearningState(subregion, launchedPopulation)).toBeNull()
  })

  it('keeps answered-evidence permission independent of completion for Relearn', () => {
    const flow = mountFlow({ recordCompletion: false, recordFinalRecallEvidence: true })
    click(flow.showRail(), 'Jump to final recall')
    click(flow.showRail(), 'Skip final recall')
    click(flow.center, 'Skip as completed')
    expect(recordAttemptMock).not.toHaveBeenCalled()
    expect(getSubregionLearningState(subregion, launchedPopulation)).toBeNull()

    // A separately launched Relearn run retains its real Final recall answers.
    const relearn = mountFlow({ recordCompletion: false, recordFinalRecallEvidence: true })
    click(relearn.showRail(), 'Jump to final recall')
    act(() => relearn.center.querySelector<HTMLButtonElement>('[data-primary-action]')!.click())
    click(relearn.center, 'Recall Norway')
    click(relearn.center, 'Recall Sweden')
    expect(recordAttemptMock).toHaveBeenCalledTimes(2)
    expect(recordAttemptMock).toHaveBeenLastCalledWith('SE', skill, expect.objectContaining({ ms: 250, attemptType: 'learning' }))
    expect(getSubregionLearningState(subregion, launchedPopulation)).toBeNull()
  })

})
