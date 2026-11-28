import { useMemo, type ReactNode } from 'react'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import {
  getLearningSetCompletionLabel,
  getNextLearningStageDescription,
  getNextLearningStageLabel,
  type LearningSetMaximum,
} from '@/features/world-countries/learning/stagedLearningPlan'
import type { LearningSchedulerSettings } from '@/features/world-countries/learning/schedulerLearningSession'
import type { RecallProgress } from '@/features/world-countries/learning/recallProgress'
import { createWorldCountriesRecallColorsByCountry } from '@/features/world-countries/learning/progressPresentation'
import type { StagedLearningPhase } from '@/features/world-countries/learning/stagedLearningFlow'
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
import type { SchedulerAnswerEvaluation } from './StagedLearningTypedQuestion'
import type { WorldCountriesActivityTask } from '@/features/world-countries/ui/WorldCountriesActivity'
import { useStagedLearningFlow } from './useStagedLearningFlow'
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
  onPhaseChange: (phase: StagedLearningPhase) => void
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
  const {
    flow, learningScopeLabel, committedEntries, allPresentationEntries, stageEntries,
    currentPlanStage, stagePresentation, walkthroughCountry, setContextLabel, practiceProgress,
    canGoBack, canSkip, canJumpToFinalRecall, finalRecallSkipDialogOpen, persistsSkipAsCompleted, recordFinalAnswer, afterEvidence,
    editingOrder, hoveredCountryId, orderMapPresentation, orderRailProps, actions,
  } = useStagedLearningFlow({
    track: 'countries', entries, activeCountries, subregion, scopeLabel, newItemsPerSet, schedulerSettings,
    recordCompletion, recordFinalRecallEvidence, onPhaseChange,
  })
  const exit = afterEvidence(onExit)
  const done = onDone ? afterEvidence(onDone) : exit
  const handoff = completionHandoff && {
    ...completionHandoff,
    onContinue: afterEvidence(completionHandoff.onContinue),
    onStop: completionHandoff.onStop && afterEvidence(completionHandoff.onStop),
  }
  const regionAction = completedRegionAction && {
    ...completedRegionAction,
    onAction: afterEvidence(completedRegionAction.onAction),
  }

  const recallColorsById = useMemo(
    () => capitalsEstablished && recallProgress && (countriesEstablished || (recordCompletion && flow.phase === 'complete'))
      ? createWorldCountriesRecallColorsByCountry(allPresentationEntries, recallProgress)
      : undefined,
    [allPresentationEntries, capitalsEstablished, countriesEstablished, flow.phase, recallProgress, recordCompletion],
  )

  const backLabel = flow.phase === 'recognition-practice' ? 'Back to Meet countries'
    : flow.finalRecallOrigin === 'initial-walkthrough' && (flow.phase === 'final-gate' || flow.phase === 'final-recall') ? 'Back to learning'
      : flow.phase === 'final-recall' ? 'Back to Final recall'
        : 'Back'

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
      case 'walkthrough': return <LearningHeader label="Meet the countries" title={walkthroughCountry?.country ?? 'Country'} meta={`${flow.walkthroughIndex + 1} / ${stageEntries.length}`} onExit={exit} />
      case 'recognition-practice': return <LearningHeader label="Find the countries" title={`Find ${flow.recognition ? stageEntries.find(entry => entry.id === flow.recognition?.currentKey)?.country ?? 'the Country' : 'the Country'}`} meta={setContextLabel} onExit={exit} />
      case 'recognition-ready': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={setContextLabel} onExit={exit} />
      case 'practice': return <LearningHeader label="Recall the countries" title="Name the country" meta={setContextLabel} onExit={exit} />
      case 'set-ready': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={setContextLabel} onExit={exit} />
      case 'combined-practice': return <LearningHeader label="Mix what you've learned" title="Name the country" meta={`${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'}`} onExit={exit} />
      case 'combined-ready': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={`${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'} introduced`} onExit={exit} />
      case 'final-gate': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={`All ${committedEntries.length} ${committedEntries.length === 1 ? 'country' : 'countries'}`} onExit={exit} />
      case 'final-recall': return <LearningHeader label="Final recall" title={`${(flow.ordered?.currentIndex ?? 0) + 1} / ${flow.ordered?.order.length ?? committedEntries.length}`} onExit={exit} />
      case 'complete': return <LearningHeader label="Learning context" title={learningScopeLabel} onExit={exit} />
    }
  })()

  const activeTask: WorldCountriesActivityTask | undefined = (() => {
    switch (flow.phase) {
      case 'walkthrough':
        return { direction: 'Meet the countries', cue: walkthroughCountry?.country ?? 'Country', sessionContext: `Meet the countries · ${setContextLabel}`, progress: { label: 'Country', current: flow.walkthroughIndex + 1, total: stageEntries.length } }
      case 'recognition-practice': {
        const current = flow.recognition ? stageEntries.find(entry => entry.id === flow.recognition?.currentKey) : undefined
        return { direction: 'Find the countries', cue: current ? `Find ${current.country}` : 'Find the Country', sessionContext: setContextLabel, answerKind: 'country', progress: practiceProgress ? { label: 'Find', current: practiceProgress.atTarget, total: practiceProgress.total, percent: practiceProgress.pct * 100 } : undefined }
      }
      case 'practice':
      case 'combined-practice':
        return { direction: flow.phase === 'combined-practice' ? 'Mix what you\'ve learned' : 'Recall the countries', cue: 'Name the country', sessionContext: flow.phase === 'combined-practice' ? `${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'}` : setContextLabel, answerKind: 'country', progress: practiceProgress ? { label: 'Recall', current: practiceProgress.atTarget, total: practiceProgress.total, percent: practiceProgress.pct * 100 } : undefined }
      case 'final-recall':
        return { direction: 'Final recall', cue: 'Name the country', sessionContext: flow.ordered?.mode === 'repair' ? 'Repair traversal' : 'Final recall', answerKind: 'country', progress: { label: 'Country', current: (flow.ordered?.currentIndex ?? 0) + 1, total: flow.ordered?.order.length ?? committedEntries.length } }
      default:
        return undefined
    }
  })()

  const rails = <GuidedLearningRails
    continent={continent}
    subregion={subregion}
    scopeLabel={learningScopeLabel}
    entries={allPresentationEntries}
    {...orderRailProps}
    phase={flow.phase}
    track="countries"
    stagePresentation={stagePresentation}
    onBack={canGoBack ? actions.back : undefined}
    backLabel={backLabel}
    onExit={exit}
    onJumpToFinalRecall={canJumpToFinalRecall ? actions.jumpToFinalRecall : undefined}
    onSkip={canSkip ? actions.skip : undefined}
    skipLabel={flow.phase === 'final-gate' ? 'Skip final recall' : flow.phase === 'walkthrough' ? 'Skip to Find' : flow.phase === 'recognition-practice' || flow.phase === 'recognition-ready' ? 'Next: Recall' : flow.phase === 'practice' || flow.phase === 'combined-practice' ? 'Skip practice' : 'Next'}
    practiceProgress={practiceProgress}
  />

  let content: ReactNode
  switch (flow.phase) {
    case 'walkthrough':
      content = <StagedWalkthroughStep entries={stageEntries} index={flow.walkthroughIndex} onMove={actions.moveWalkthrough} onContinue={actions.continueWalkthrough} continueLabel="Continue to Find" />
      break
    case 'recognition-practice':
       content = flow.recognition ? <SchedulerLocationPracticeStep continent={continent} entries={stageEntries} session={flow.recognition} label={setContextLabel} onSelect={actions.submitRecognition} onBack={actions.back} onExit={exit} surface /> : null
      break
    case 'recognition-ready':
       content = <StagedLearningReadyStep title="Find complete" summary={stagePresentation?.setCount === 1 ? `You found all ${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'}.` : 'You can now find the countries in this Set.'} nextDescription="Next: recall their names." nextLabel="Continue to Recall" onNext={actions.startPractice} onKeepPractising={actions.startRecognition} onBack={actions.back} onExit={exit} surface />
      break
    case 'practice':
    case 'combined-practice':
       content = flow.practice ? <SchedulerPracticeStep continent={continent} entries={stageEntries.length ? stageEntries : allPresentationEntries} session={flow.practice} stepLabel={flow.phase === 'combined-practice' ? `${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'}` : setContextLabel} questionLabel={flow.phase === 'combined-practice' ? 'Mix what you\'ve learned' : 'Recall the countries'} questionTitle="Name the country" showCountryName={false} answerKind="country" showMap={flow.phase !== 'combined-practice'} promptText="Name the country" evaluateAnswer={(answer, country) => evaluateCountryAnswer(answer, country, fuzzyMatching, allPresentationEntries)} formatFeedback={formatCountryFeedback} onSubmit={actions.submitPractice} onBack={actions.back} onExit={exit} allowIncorrectSpellingPractice={allowIncorrectSpellingPractice} surface /> : null
      break
    case 'set-ready':
      content = <StagedLearningReadyStep title={getLearningSetCompletionLabel(stagePresentation)} summary={`You recalled all ${stageEntries.length} ${stageEntries.length === 1 ? 'country' : 'countries'} in this practice.`} nextDescription={getNextLearningStageDescription(flow.plan, flow.stageIndex, 'countries')} nextLabel={getNextLearningStageLabel(flow.plan, flow.stageIndex)} onNext={actions.advance} onKeepPractising={actions.keepPractising} onBack={actions.back} onExit={exit} celebration="set" surface />
      break
    case 'combined-ready':
      content = <StagedLearningReadyStep title="Mixed practice complete" summary={`You recalled all ${stageEntries.length} introduced countries together.`} nextDescription={getNextLearningStageDescription(flow.plan, flow.stageIndex, 'countries')} nextLabel={getNextLearningStageLabel(flow.plan, flow.stageIndex)} onNext={actions.advance} onKeepPractising={actions.keepPractising} onBack={actions.back} onExit={exit} surface />
      break
    case 'final-gate':
      content = <FinalRecallGate ready={flow.finalScopeReady} onStart={actions.startFinalRecall} onKeepPractising={actions.keepPractising} onBack={actions.back} onExit={exit} surface />
      break
    case 'final-recall':
      content = flow.ordered ? <StagedFinalRecallStep continent={continent} entries={committedEntries} ordered={flow.ordered} stepLabel="Final recall" showCountryName={false} answerKind="country" evaluateAnswer={(answer, country) => evaluateCountryAnswer(answer, country, fuzzyMatching, committedEntries)} formatFeedback={formatCountryFeedback} onSubmit={actions.submitFinalAnswer} onRecordAnswer={recordFinalAnswer} onBack={actions.back} onExit={exit} allowIncorrectSpellingPractice={allowIncorrectSpellingPractice} surface /> : null
      break
    case 'complete':
      content = <CountryLearningComplete subregion={subregion} scopeLabel={learningScopeLabel} countryCount={committedEntries.length} onDone={done} doneLabel={doneLabel} completionHandoff={handoff} regionCompletion={regionCompletion} completedRegionAction={regionAction} completionCelebration={completionCelebration} recordCompletion={recordCompletion} onRestart={actions.restart} surface />
      break
  }
  const dockPlacement = ['practice', 'combined-practice', 'final-recall'].includes(flow.phase) ? 'stacked' : 'attached'
  return <>{rails}<LearningMapSurface continent={continent} scopeCountries={mapEntries} cameraIntent={subregion && !editingOrder ? { kind: 'subregion-learning', subregionId: subregion } : { kind: 'default' }} presentation={mapPresentation} presentationKey={presentationKey} context={context} task={activeTask} mapMeta={mapMeta} dockPlacement={dockPlacement}>{content}</LearningMapSurface>{finalRecallSkipDialogOpen && <FinalRecallSkipDialog learningScopeLabel={learningScopeLabel} track="countries" willPersistCompletion={persistsSkipAsCompleted} onDismiss={actions.dismissFinalRecallSkip} onConfirm={actions.confirmFinalRecallSkip} />}</>
}
