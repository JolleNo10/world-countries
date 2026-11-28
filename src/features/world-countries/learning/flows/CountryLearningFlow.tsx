import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import { getSubregionDefinition, type SubregionId } from '@/features/world-countries/data/subregions'
import {
  deriveLearningStagePresentation,
  getLearningSetCompletionLabel,
  getLearningSetContextLabel,
  getNextLearningStageDescription,
  getNextLearningStageLabel,
  rebuildLearningPlanAfterCountryOrderSave,
  type LearningSetMaximum,
} from '@/features/world-countries/learning/stagedLearningPlan'
import { deriveLearningPracticeProgress } from '@/features/world-countries/learning/learningPracticeProgress'
import type { LearningSchedulerSettings } from '@/features/world-countries/learning/schedulerLearningSession'
import type { RecallProgress } from '@/features/world-countries/learning/recallProgress'
import { createWorldCountriesRecallColorsByCountry } from '@/features/world-countries/learning/progressPresentation'
import {
  backStagedCountry,
  createStagedCountryLearningFlow,
  currentStagedCountryIds,
  keepStagedCountryPractising,
  jumpStagedCountryToFinalRecall,
  moveStagedCountryWalkthrough,
  skipStagedCountry,
  skipStagedCountryFinalRecall,
  startStagedCountryFinalRecall,
  startStagedCountryLocation,
  startStagedCountryPractice,
  submitStagedCountryFinalAnswer,
  submitStagedCountryLocation,
  submitStagedCountryPractice,
  submitStagedCountryCombined,
  advanceStagedCountryPlan,
  type StagedCountryLearningFlowState,
  type StagedCountryLearningPhase,
} from '@/features/world-countries/learning/stagedCountryLearningFlow'
import { markSubregionCountriesLearned } from '@/features/world-countries/learning/subregionLearningStore'
import {
  recordWorldCountriesFinalRecallAnswer,
  recordWorldCountriesFinalRecallPass,
} from '@/features/world-countries/learning/finalRecallEvidence'
import { classifyRecallAnswer } from '@/features/world-countries/learning/recallAnswerMatching'
import { CountryLearningComplete } from './CountryLearningComplete'
import type { LearningCompletedRegionAction, LearningCompletionCelebration, LearningCompletionHandoff, LearningRegionCompletion } from './LearningComplete'
import { GuidedLearningRails } from './GuidedLearningRails'
import { LearningMapSurface } from './LearningMapSurface'
import { SchedulerLocationPracticeStep } from './SchedulerLocationPracticeStep'
import { SchedulerPracticeStep } from './SchedulerPracticeStep'
import { StagedWalkthroughStep } from './StagedWalkthroughStep'
import { StagedFinalRecallStep } from './StagedFinalRecallStep'
import { FinalRecallGate, StagedLearningReadyStep } from './StagedLearningReadyStep'
import { FinalRecallSkipDialog } from './FinalRecallSkipDialog'
import { LearningHeader } from './MemoryPreviewStep'
import type { SchedulerAnswerEvaluation } from './SchedulerPracticeStep'
import type { WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import { useLearningCountryOrderAuthoring } from './useLearningCountryOrderAuthoring'
import { deriveLearningMapPresentation } from './learningMapPresentation'
import { LearningMapMetadata } from './LearningMapMetadata'

function evaluateCountryAnswer(answer: string, country: Country, fuzzyMatching: boolean, candidates: readonly Country[]): SchedulerAnswerEvaluation {
  const match = classifyRecallAnswer('capital-to-country', answer, country, {
    fuzzy: fuzzyMatching,
    countryCandidates: candidates,
    capitalCandidates: candidates.map(candidate => candidate.capital),
  })
  return {
    correct: match === 'exact' || match === 'fuzzy',
    fuzzyMatch: match === 'fuzzy',
    wrongAnswerKind: match === 'wrong-kind',
    canonicalAnswer: country.country,
  }
}

function formatCountryFeedback(evaluation: SchedulerAnswerEvaluation): string {
  return evaluation.correct
    ? evaluation.fuzzyMatch ? `Correct. The canonical answer is ${evaluation.canonicalAnswer}.` : 'Correct.'
    : `The correct answer is ${evaluation.canonicalAnswer}.`
}

export function CountryLearningFlow({
  continent,
  subregion,
  scopeLabel,
  entries,
  activeCountries,
  newItemsPerSet,
  schedulerSettings,
  fuzzyMatching,
  onPhaseChange,
  onExit,
  onDone,
  doneLabel = 'Back to Learning',
  completionHandoff,
  regionCompletion,
  completedRegionAction,
  completionCelebration,
  countriesEstablished = false,
  capitalsEstablished = false,
  recallProgress,
  recordCompletion = true,
  recordFinalRecallEvidence = recordCompletion,
  allowIncorrectSpellingPractice = false,
}: {
  continent: Continent
  subregion?: SubregionId
  scopeLabel?: string
  entries: readonly Country[]
  activeCountries?: readonly Country[]
  newItemsPerSet: LearningSetMaximum
  schedulerSettings: LearningSchedulerSettings
  fuzzyMatching: boolean
  onPhaseChange: (phase: StagedCountryLearningPhase) => void
  onExit: () => void
  onDone?: () => void
  doneLabel?: string
  completionHandoff?: LearningCompletionHandoff
  regionCompletion?: LearningRegionCompletion
  completedRegionAction?: LearningCompletedRegionAction
  completionCelebration?: LearningCompletionCelebration
  countriesEstablished?: boolean
  capitalsEstablished?: boolean
  recallProgress?: RecallProgress
  recordCompletion?: boolean
  recordFinalRecallEvidence?: boolean
  allowIncorrectSpellingPractice?: boolean
}) {
  const learningScopeLabel = scopeLabel ?? (subregion ? getSubregionDefinition(subregion).label : 'Learning scope')
  const ids = useMemo(() => entries.map(country => country.id), [entries])
  const [flow, setFlow] = useState<StagedCountryLearningFlowState>(() => createStagedCountryLearningFlow({ countryIds: ids, maximum: newItemsPerSet, schedulerSettings }))
  const completionReported = useRef(false)
  const [finalRecallSkipDialogOpen, setFinalRecallSkipDialogOpen] = useState(false)
  const [orderDraft, setOrderDraft] = useState<readonly Country[] | null>(null)
  const [editingOrder, setEditingOrder] = useState(false)
  const [hoveredCountryId, setHoveredCountryId] = useState<string | null>(null)
  const { allPresentationEntries, mapPresentation: orderMapPresentation, onClickOrderStateChange, onClickOrderToggle } = useLearningCountryOrderAuthoring({ entries, orderDraft, editingOrder })
  const stageIds = currentStagedCountryIds(flow)
  const stageEntries = useMemo(() => stageIds.map(id => entries.find(entry => entry.id === id)).filter((entry): entry is Country => Boolean(entry)), [entries, stageIds])
  const currentPlanStage = flow.plan[flow.stageIndex]
  const stagePresentation = deriveLearningStagePresentation(flow.plan, flow.stageIndex)
  const recallColorsById = useMemo(
    () => capitalsEstablished && recallProgress && (countriesEstablished || (recordCompletion && flow.phase === 'complete'))
      ? createWorldCountriesRecallColorsByCountry(allPresentationEntries, recallProgress)
      : undefined,
    [allPresentationEntries, capitalsEstablished, countriesEstablished, flow.phase, recallProgress, recordCompletion],
  )

  const transition = (next: StagedCountryLearningFlowState) => {
    if (next.phase !== flow.phase) onPhaseChange(next.phase)
    setFlow(next)
  }
  const run = (action: (state: StagedCountryLearningFlowState) => StagedCountryLearningFlowState) => transition(action(flow))
  const updateLocation = (correct: boolean, latencyMs: number) => transition(submitStagedCountryLocation(flow, correct, latencyMs).state)
  const updatePractice = (correct: boolean, latencyMs: number) => {
    const result = flow.phase === 'combined-practice'
      ? submitStagedCountryCombined(flow, correct, latencyMs)
      : submitStagedCountryPractice(flow, correct, latencyMs)
    transition(result.state)
  }
  const reportCompletion = (completedNow: boolean) => {
    if (!completedNow || completionReported.current) return
    completionReported.current = true
    if (recordCompletion && subregion) markSubregionCountriesLearned(subregion, Date.now(), activeCountries)
  }
  const updateFinal = (correct: boolean) => {
    const result = submitStagedCountryFinalAnswer(flow, correct)
    transition(result.state)
    reportCompletion(result.result.completedNow)
  }
  /**
   * Final recall is one typed free-recall pass over the whole scope, so it uses
   * the same evidence seam as guided review. Evidence retention is independent
   * from whether this run persists the durable Learning milestone.
   */
  const recordFinalAnswer = recordFinalRecallEvidence
    ? (country: Country, correct: boolean, latencyMs: number) => {
      void recordWorldCountriesFinalRecallAnswer(country.id, 'location-to-country', correct, latencyMs)
    }
    : undefined
  /**
   * The one condition under which `Skip as completed` is a durable learner
   * assertion. Evidence and milestone stay together here: a skip that changes
   * no Learning milestone asserts nothing new to retain.
   */
  const persistsSkipAsCompleted = Boolean(recordCompletion && subregion)
  const confirmFinalRecallSkip = () => {
    setFinalRecallSkipDialogOpen(false)
    const next = skipStagedCountryFinalRecall(flow)
    transition(next)
    if (next.phase !== 'complete') return
    // `Skip as completed` asserts the same thing a clean pass demonstrates, so
    // it writes the same evidence.
    if (persistsSkipAsCompleted) void recordWorldCountriesFinalRecallPass(flow.countryIds, 'location-to-country')
    reportCompletion(true)
  }
  const onOrderSaved = (draft: readonly Country[]) => {
    setOrderDraft(draft)
    const nextIds = draft.map(country => country.id)
    setFlow(previous => ({
      ...previous,
      ...rebuildLearningPlanAfterCountryOrderSave(nextIds, previous.maximum, previous.stageIndex),
    }))
  }
  const skip = () => run(state => skipStagedCountry(state))
  const backAvailable = flow.phase === 'location-practice'
    || flow.phase === 'location-ready'
    || flow.phase === 'practice'
    || flow.phase === 'set-ready'
    || flow.phase === 'final-recall'
    || flow.phase === 'final-gate'
    || ((flow.phase === 'combined-practice' || flow.phase === 'combined-ready') && flow.stageIndex > 0)
  const backLabel = flow.phase === 'location-practice' ? 'Back to Meet countries'
    : flow.finalRecallOrigin === 'initial-walkthrough' && (flow.phase === 'final-gate' || flow.phase === 'final-recall') ? 'Back to learning'
      : flow.phase === 'final-recall' ? 'Back to Final recall'
        : 'Back'
  const canJumpToFinalRecall = Boolean(subregion && flow.phase === 'walkthrough' && flow.stageIndex === 0 && flow.walkthroughIndex === 0)

  const walkthroughCountry = stageEntries[flow.walkthroughIndex]
  const { mapEntries, presentation: mapPresentation, presentationKey } = deriveLearningMapPresentation({
    phase: flow.phase,
    fullEntries: allPresentationEntries,
    stageEntries,
    fallbackEntries: allPresentationEntries,
    walkthroughIndex: flow.walkthroughIndex,
    ordered: flow.ordered,
    practice: flow.practice,
    hoveredCountryId,
    orderPresentation: orderMapPresentation,
    completionPatternKind: capitalsEstablished && recordCompletion ? undefined : 'diagonal',
    activeLearningPatternKind: countriesEstablished && !capitalsEstablished ? 'diagonal' : undefined,
    countryColorsById: recallColorsById,
  })
  const mapMeta = <LearningMapMetadata scopeLabel={learningScopeLabel} fullEntries={allPresentationEntries} activeEntries={mapEntries} activeScopeLabel={currentPlanStage?.kind === 'set' ? 'Current Set' : currentPlanStage?.kind === 'combined' ? 'Introduced scope' : 'Full Subregion'} />

  const context = (() => {
    switch (flow.phase) {
      case 'walkthrough': return <LearningHeader label="Meet the countries" title={walkthroughCountry?.country ?? 'Country'} meta={`${flow.walkthroughIndex + 1} / ${stageEntries.length}`} onExit={onExit} />
      case 'location-practice': return <LearningHeader label="Find the countries" title={`Find ${flow.location ? stageEntries.find(entry => entry.id === flow.location?.currentKey)?.country ?? 'the Country' : 'the Country'}`} meta={learningSetContext(flow, stageEntries.length)} onExit={onExit} />
      case 'location-ready': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={learningSetContext(flow, stageEntries.length)} onExit={onExit} />
      case 'practice': return <LearningHeader label="Recall the countries" title="Name the country" meta={learningSetContext(flow, stageEntries.length)} onExit={onExit} />
      case 'set-ready': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={learningSetContext(flow, stageEntries.length)} onExit={onExit} />
      case 'combined-practice': return <LearningHeader label="Mix what you've learned" title="Name the country" meta={`${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'}`} onExit={onExit} />
      case 'combined-ready': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={`${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'} introduced`} onExit={onExit} />
      case 'final-gate': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={`All ${entries.length} ${entries.length === 1 ? 'country' : 'countries'}`} onExit={onExit} />
      case 'final-recall': return <LearningHeader label="Final recall" title={`${(flow.ordered?.currentIndex ?? 0) + 1} / ${flow.ordered?.order.length ?? entries.length}`} onExit={onExit} />
      case 'complete': return <LearningHeader label="Learning context" title={learningScopeLabel} onExit={onExit} />
    }
  })()

  const activeSchedulerSession = flow.phase === 'location-practice' ? flow.location
    : flow.phase === 'practice' || flow.phase === 'combined-practice' ? flow.practice
      : null
  const practiceProgress = activeSchedulerSession ? deriveLearningPracticeProgress(activeSchedulerSession, schedulerSettings) : null
  const activeTask: WorldCountriesActivityTask | undefined = (() => {
    switch (flow.phase) {
      case 'walkthrough':
        return { direction: 'Meet the countries', cue: walkthroughCountry?.country ?? 'Country', sessionContext: `Meet the countries · ${learningSetContext(flow, stageEntries.length)}`, progress: { label: 'Country', current: flow.walkthroughIndex + 1, total: stageEntries.length } }
      case 'location-practice': {
        const current = flow.location ? stageEntries.find(entry => entry.id === flow.location?.currentKey) : undefined
        return { direction: 'Find the countries', cue: current ? `Find ${current.country}` : 'Find the Country', sessionContext: learningSetContext(flow, stageEntries.length), answerKind: 'country', progress: practiceProgress ? { label: 'Find', current: practiceProgress.atTarget, total: practiceProgress.total, percent: practiceProgress.pct * 100 } : undefined }
      }
      case 'practice':
      case 'combined-practice':
        return { direction: flow.phase === 'combined-practice' ? 'Mix what you\'ve learned' : 'Recall the countries', cue: 'Name the country', sessionContext: flow.phase === 'combined-practice' ? `${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'}` : learningSetContext(flow, stageEntries.length), answerKind: 'country', progress: practiceProgress ? { label: 'Recall', current: practiceProgress.atTarget, total: practiceProgress.total, percent: practiceProgress.pct * 100 } : undefined }
      case 'final-recall':
        return { direction: 'Final recall', cue: 'Name the country', sessionContext: flow.ordered?.mode === 'repair' ? 'Repair traversal' : 'Final recall', answerKind: 'country', progress: { label: 'Country', current: (flow.ordered?.currentIndex ?? 0) + 1, total: flow.ordered?.order.length ?? entries.length } }
      default:
        return undefined
    }
  })()

  const rails = <GuidedLearningRails
    continent={continent}
    subregion={subregion}
    scopeLabel={learningScopeLabel}
    entries={allPresentationEntries}
    activeCountries={activeCountries ?? entries}
    phase={flow.phase}
    track="countries"
    stagePresentation={stagePresentation}
    onCountryHover={setHoveredCountryId}
    onOrderDraftChanged={setOrderDraft}
    onOrderEditingChange={setEditingOrder}
    onOrderSaved={onOrderSaved}
    onClickOrderStateChange={onClickOrderStateChange}
    onClickOrderToggle={onClickOrderToggle}
    onBack={backAvailable ? () => run(backStagedCountry) : undefined}
    backLabel={backLabel}
    onExit={onExit}
    onJumpToFinalRecall={canJumpToFinalRecall ? () => run(jumpStagedCountryToFinalRecall) : undefined}
    onSkip={flow.phase === 'final-gate' ? () => setFinalRecallSkipDialogOpen(true) : ['walkthrough', 'location-practice', 'location-ready', 'practice', 'set-ready', 'combined-practice', 'combined-ready'].includes(flow.phase) ? skip : undefined}
    skipLabel={flow.phase === 'final-gate' ? 'Skip final recall' : flow.phase === 'walkthrough' ? 'Skip to Find' : flow.phase === 'location-practice' || flow.phase === 'location-ready' ? 'Next: Recall' : flow.phase === 'practice' || flow.phase === 'combined-practice' ? 'Skip practice' : 'Next'}
    practiceProgress={practiceProgress}
  />

  let content: ReactNode
  switch (flow.phase) {
    case 'walkthrough':
      content = <StagedWalkthroughStep entries={stageEntries} index={flow.walkthroughIndex} onMove={offset => run(state => moveStagedCountryWalkthrough(state, offset))} onContinue={() => run(startStagedCountryLocation)} continueLabel="Continue to Find" />
      break
    case 'location-practice':
       content = flow.location ? <SchedulerLocationPracticeStep continent={continent} entries={stageEntries} session={flow.location} label={learningSetContext(flow, stageEntries.length)} onSelect={updateLocation} onBack={() => run(backStagedCountry)} onExit={onExit} surface /> : null
      break
    case 'location-ready':
       content = <StagedLearningReadyStep title="Find complete" summary={stagePresentation?.setCount === 1 ? `You found all ${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'}.` : 'You can now find the countries in this Set.'} nextDescription="Next: recall their names." nextLabel="Continue to Recall" onNext={() => run(startStagedCountryPractice)} onKeepPractising={() => run(startStagedCountryLocation)} onBack={() => run(backStagedCountry)} onExit={onExit} surface />
      break
    case 'practice':
    case 'combined-practice':
       content = flow.practice ? <SchedulerPracticeStep continent={continent} entries={stageEntries.length ? stageEntries : allPresentationEntries} session={flow.practice} stepLabel={flow.phase === 'combined-practice' ? `${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'}` : learningSetContext(flow, stageEntries.length)} questionLabel={flow.phase === 'combined-practice' ? 'Mix what you\'ve learned' : 'Recall the countries'} questionTitle="Name the country" answerLabel="Type the country name" placeholder="Type the country…" showCountryName={false} answerKind="country" showMap={flow.phase !== 'combined-practice'} promptText="Name the country" evaluateAnswer={(answer, country) => evaluateCountryAnswer(answer, country, fuzzyMatching, allPresentationEntries)} formatFeedback={formatCountryFeedback} onSubmit={updatePractice} onBack={() => run(backStagedCountry)} onExit={onExit} allowIncorrectSpellingPractice={allowIncorrectSpellingPractice} surface /> : null
      break
    case 'set-ready':
      content = <StagedLearningReadyStep title={getLearningSetCompletionLabel(stagePresentation)} summary={`You recalled all ${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'} in this practice.`} nextDescription={getNextLearningStageDescription(flow.plan, flow.stageIndex, 'countries')} nextLabel={getNextLearningStageLabel(flow.plan, flow.stageIndex)} onNext={() => run(advanceStagedCountryPlan)} onKeepPractising={() => run(keepStagedCountryPractising)} onBack={() => run(backStagedCountry)} onExit={onExit} celebration="set" surface />
      break
    case 'combined-ready':
      content = <StagedLearningReadyStep title="Mixed practice complete" summary={`You recalled all ${stageEntries.length} introduced countries together.`} nextDescription={getNextLearningStageDescription(flow.plan, flow.stageIndex, 'countries')} nextLabel={getNextLearningStageLabel(flow.plan, flow.stageIndex)} onNext={() => run(advanceStagedCountryPlan)} onKeepPractising={() => run(keepStagedCountryPractising)} onBack={() => run(backStagedCountry)} onExit={onExit} surface />
      break
    case 'final-gate':
      content = <FinalRecallGate ready={flow.finalScopeReady} onStart={() => run(startStagedCountryFinalRecall)} onKeepPractising={() => run(keepStagedCountryPractising)} onBack={() => run(backStagedCountry)} onExit={onExit} surface />
      break
    case 'final-recall':
      content = flow.ordered ? <StagedFinalRecallStep continent={continent} entries={entries} ordered={flow.ordered} stepLabel="Final recall" answerLabel="Country name" placeholder="Type the country…" showCountryName={false} answerKind="country" evaluateAnswer={(answer, country) => evaluateCountryAnswer(answer, country, fuzzyMatching, entries)} formatFeedback={formatCountryFeedback} onSubmit={updateFinal} onRecordAnswer={recordFinalAnswer} onBack={() => run(backStagedCountry)} onExit={onExit} allowIncorrectSpellingPractice={allowIncorrectSpellingPractice} surface /> : null
      break
    case 'complete':
      content = <CountryLearningComplete subregion={subregion} scopeLabel={learningScopeLabel} countryCount={entries.length} onDone={onDone ?? onExit} doneLabel={doneLabel} completionHandoff={completionHandoff} regionCompletion={regionCompletion} completedRegionAction={completedRegionAction} completionCelebration={completionCelebration} recordCompletion={recordCompletion} onRestart={() => { completionReported.current = false; transition(createStagedCountryLearningFlow({ countryIds: ids, maximum: newItemsPerSet, schedulerSettings })) }} surface />
      break
  }
  const dockPlacement = ['practice', 'combined-practice', 'final-recall'].includes(flow.phase) ? 'stacked' : 'attached'
  return <>{rails}<LearningMapSurface continent={continent} scopeCountries={mapEntries} cameraIntent={subregion && !editingOrder ? { kind: 'subregion-learning', subregionId: subregion } : { kind: 'default' }} presentation={mapPresentation} presentationKey={presentationKey} context={context} task={activeTask} mapMeta={mapMeta} dockPlacement={dockPlacement}>{content}</LearningMapSurface>{finalRecallSkipDialogOpen && <FinalRecallSkipDialog learningScopeLabel={learningScopeLabel} track="countries" willPersistCompletion={persistsSkipAsCompleted} onDismiss={() => setFinalRecallSkipDialogOpen(false)} onConfirm={confirmFinalRecallSkip} />}</>
}

function learningSetContext(flow: StagedCountryLearningFlowState, count: number): string {
  return getLearningSetContextLabel(deriveLearningStagePresentation(flow.plan, flow.stageIndex), count, 'countries')
}
