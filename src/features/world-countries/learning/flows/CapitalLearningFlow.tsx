import { useEffect, useMemo, type ReactNode } from 'react'
import type { Continent, Country } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import {
  getNextLearningStageLabel,
  getNextLearningStageDescription,
  getLearningSetCompletionLabel,
  type LearningSetMaximum,
} from '@/features/world-countries/learning/stagedLearningPlan'
import type { LearningSchedulerSettings } from '@/features/world-countries/learning/schedulerLearningSession'
import type { RecallProgress } from '@/features/world-countries/learning/recallProgress'
import { createWorldCountriesRecallColorsByCountry } from '@/features/world-countries/learning/progressPresentation'
import type { StagedLearningPhase } from '@/features/world-countries/learning/stagedLearningFlow'
import { classifyRecallAnswer } from '@/features/world-countries/learning/recallAnswerMatching'
import { CapitalLearningComplete } from './CapitalLearningComplete'
import type { LearningCompletedRegionAction, LearningCompletionCelebration, LearningCompletionHandoff, LearningRegionCompletion } from './LearningComplete'
import { GuidedLearningRails } from './GuidedLearningRails'
import { LearningMapSurface } from './LearningMapSurface'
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

function evaluateCapitalAnswer(answer: string, country: Country, fuzzyMatching: boolean, candidates: readonly Country[]): SchedulerAnswerEvaluation {
  const match = classifyRecallAnswer('country-to-capital', answer, country, {
    fuzzy: fuzzyMatching,
    capitalCandidates: candidates.map(candidate => candidate.capital),
  })
  return {
    correct: match === 'exact' || match === 'fuzzy',
    fuzzyMatch: match === 'fuzzy',
    wrongAnswerKind: match === 'wrong-kind',
    canonicalAnswer: country.capital,
  }
}

function formatCapitalFeedback(evaluation: SchedulerAnswerEvaluation): string {
  return evaluation.correct
    ? evaluation.fuzzyMatch ? `Correct. The canonical answer is ${evaluation.canonicalAnswer}.` : 'Correct.'
    : `The correct capital is ${evaluation.canonicalAnswer}.`
}

export function CapitalLearningFlow({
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
  onWalkthroughCountryChange,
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
  onWalkthroughCountryChange?: (countryId: string | null) => void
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
    track: 'capitals', entries, activeCountries, subregion, scopeLabel, newItemsPerSet, schedulerSettings,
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
    () => countriesEstablished && recallProgress && (capitalsEstablished || (recordCompletion && flow.phase === 'complete'))
      ? createWorldCountriesRecallColorsByCountry(allPresentationEntries, recallProgress)
      : undefined,
    [allPresentationEntries, capitalsEstablished, countriesEstablished, flow.phase, recallProgress, recordCompletion],
  )

  const backLabel = flow.finalRecallOrigin === 'initial-walkthrough' && (flow.phase === 'final-gate' || flow.phase === 'final-recall') ? 'Back to learning' : flow.phase === 'final-recall' ? 'Back to Final recall' : 'Back'

  useEffect(() => {
    onWalkthroughCountryChange?.(flow.phase === 'walkthrough' ? walkthroughCountry?.id ?? null : null)
  }, [flow, onWalkthroughCountryChange, walkthroughCountry?.id])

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
    completionPatternKind: countriesEstablished && !recordCompletion ? 'diagonal' : undefined,
    activeLearningPatternKind: countriesEstablished && !capitalsEstablished ? 'diagonal' : undefined,
    countryColorsById: recallColorsById,
  })
  const mapMeta = <LearningMapMetadata scopeLabel={learningScopeLabel} fullEntries={allPresentationEntries} activeEntries={mapEntries} activeScopeLabel={currentPlanStage?.kind === 'set' ? 'Current Set' : currentPlanStage?.kind === 'combined' ? 'Introduced scope' : 'Full Subregion'} />

  const context = (() => {
    switch (flow.phase) {
      case 'recognition-practice':
      case 'recognition-ready': return null
      case 'walkthrough': return <LearningHeader label="Meet the capitals" title={walkthroughCountry ? `${walkthroughCountry.country} ↔ ${walkthroughCountry.capital}` : 'Country ↔ Capital'} meta={`${flow.walkthroughIndex + 1} / ${stageEntries.length}`} onExit={exit} />
      case 'practice': return <LearningHeader label="Recall the capitals" title="Name the capital" meta={setContextLabel} onExit={exit} />
      case 'set-ready': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={setContextLabel} onExit={exit} />
      case 'combined-practice': return <LearningHeader label="Mix what you've learned" title="Name the capital" meta={`${stageEntries.length} ${stageEntries.length === 1 ? 'pair' : 'pairs'}`} onExit={exit} />
      case 'combined-ready': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={`${stageEntries.length} ${stageEntries.length === 1 ? 'pair' : 'pairs'} introduced`} onExit={exit} />
      case 'final-gate': return <LearningHeader label="Learning context" title={learningScopeLabel} meta={`All ${committedEntries.length} ${committedEntries.length === 1 ? 'country' : 'countries'}`} onExit={exit} />
      case 'final-recall': return <LearningHeader label="Final recall" title={`${(flow.ordered?.currentIndex ?? 0) + 1} / ${flow.ordered?.order.length ?? committedEntries.length}`} onExit={exit} />
      case 'complete': return <LearningHeader label="Learning context" title={learningScopeLabel} onExit={exit} />
    }
  })()

  const activeTask: WorldCountriesActivityTask | undefined = (() => {
    switch (flow.phase) {
      case 'walkthrough':
        return { direction: 'Meet the capitals', cue: walkthroughCountry ? `${walkthroughCountry.country} ↔ ${walkthroughCountry.capital}` : 'Country ↔ Capital', sessionContext: `Meet the capitals · ${setContextLabel}`, progress: { label: 'Country', current: flow.walkthroughIndex + 1, total: stageEntries.length } }
      case 'practice':
      case 'combined-practice':
        return { direction: flow.phase === 'combined-practice' ? 'Mix what you\'ve learned' : 'Recall the capitals', cue: 'Name the capital', sessionContext: flow.phase === 'combined-practice' ? `${stageEntries.length} ${stageEntries.length === 1 ? 'pair' : 'pairs'}` : setContextLabel, answerKind: 'capital', progress: practiceProgress ? { label: 'Recall', current: practiceProgress.atTarget, total: practiceProgress.total, percent: practiceProgress.pct * 100 } : undefined }
      case 'final-recall':
        return { direction: 'Final recall', cue: 'Name the capital', sessionContext: flow.ordered?.mode === 'repair' ? 'Repair traversal' : 'Final recall', answerKind: 'capital', progress: { label: 'Country', current: (flow.ordered?.currentIndex ?? 0) + 1, total: flow.ordered?.order.length ?? committedEntries.length } }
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
    track="capitals"
    stagePresentation={stagePresentation}
    onBack={canGoBack ? actions.back : undefined}
    backLabel={backLabel}
    onExit={exit}
    onJumpToFinalRecall={canJumpToFinalRecall ? actions.jumpToFinalRecall : undefined}
    onSkip={canSkip ? actions.skip : undefined}
    skipLabel={flow.phase === 'final-gate' ? 'Skip final recall' : flow.phase === 'walkthrough' ? 'Skip to Recall' : flow.phase === 'practice' || flow.phase === 'combined-practice' ? 'Skip practice' : 'Next'}
    walkthroughCountryId={flow.phase === 'walkthrough' ? walkthroughCountry?.id ?? null : null}
    practiceProgress={practiceProgress}
  />

  let content: ReactNode
  switch (flow.phase) {
    case 'recognition-practice':
    case 'recognition-ready':
      break
    case 'walkthrough':
       content = <StagedWalkthroughStep entries={stageEntries} index={flow.walkthroughIndex} onMove={actions.moveWalkthrough} onContinue={actions.continueWalkthrough} continueLabel="Continue to Recall" />
      break
    case 'practice':
    case 'combined-practice':
      content = flow.practice ? <SchedulerPracticeStep continent={continent} entries={stageEntries.length ? stageEntries : allPresentationEntries} session={flow.practice} stepLabel={flow.phase === 'combined-practice' ? `${stageEntries.length} ${stageEntries.length === 1 ? 'pair' : 'pairs'}` : setContextLabel} questionLabel={flow.phase === 'combined-practice' ? 'Mix what you\'ve learned' : 'Recall the capitals'} questionTitle="Name the capital" showCountryName answerKind="capital" surface promptText="Name the capital" evaluateAnswer={(answer, country) => evaluateCapitalAnswer(answer, country, fuzzyMatching, allPresentationEntries)} formatFeedback={formatCapitalFeedback} onSubmit={actions.submitPractice} onBack={actions.back} onExit={exit} allowIncorrectSpellingPractice={allowIncorrectSpellingPractice} /> : null
      break
    case 'set-ready':
      content = <StagedLearningReadyStep title={getLearningSetCompletionLabel(stagePresentation)} summary={`You recalled all ${stageEntries.length} ${stageEntries.length === 1 ? 'country–capital pair' : 'country–capital pairs'} in this practice.`} nextDescription={getNextLearningStageDescription(flow.plan, flow.stageIndex, 'capitals')} nextLabel={getNextLearningStageLabel(flow.plan, flow.stageIndex)} onNext={actions.advance} onKeepPractising={actions.keepPractising} onBack={actions.back} onExit={exit} celebration="set" surface />
      break
    case 'combined-ready':
      content = <StagedLearningReadyStep title="Mixed practice complete" summary={`You recalled all ${stageEntries.length} introduced country–capital pairs together.`} nextDescription={getNextLearningStageDescription(flow.plan, flow.stageIndex, 'capitals')} nextLabel={getNextLearningStageLabel(flow.plan, flow.stageIndex)} onNext={actions.advance} onKeepPractising={actions.keepPractising} onBack={actions.back} onExit={exit} surface />
      break
    case 'final-gate':
      content = <FinalRecallGate ready={flow.finalScopeReady} onStart={actions.startFinalRecall} onKeepPractising={actions.keepPractising} onBack={actions.back} onExit={exit} surface />
      break
    case 'final-recall':
      content = flow.ordered ? <StagedFinalRecallStep continent={continent} entries={committedEntries} ordered={flow.ordered} stepLabel="Final recall" showCountryName answerKind="capital" evaluateAnswer={(answer, country) => evaluateCapitalAnswer(answer, country, fuzzyMatching, committedEntries)} formatFeedback={formatCapitalFeedback} onSubmit={actions.submitFinalAnswer} onRecordAnswer={recordFinalAnswer} onBack={actions.back} onExit={exit} allowIncorrectSpellingPractice={allowIncorrectSpellingPractice} surface /> : null
      break
    case 'complete':
      content = <CapitalLearningComplete subregion={subregion} scopeLabel={learningScopeLabel} onDone={done} doneLabel={doneLabel} completionHandoff={handoff} regionCompletion={regionCompletion} completedRegionAction={regionAction} completionCelebration={completionCelebration} recordCompletion={recordCompletion} onRestart={actions.restart} surface />
      break
  }
  const dockPlacement = ['practice', 'combined-practice', 'final-recall'].includes(flow.phase) ? 'stacked' : 'attached'
  return <>{rails}<LearningMapSurface continent={continent} scopeCountries={mapEntries} cameraIntent={subregion && !editingOrder ? { kind: 'subregion-learning', subregionId: subregion } : { kind: 'default' }} presentation={mapPresentation} presentationKey={presentationKey} context={context} task={activeTask} mapMeta={mapMeta} dockPlacement={dockPlacement}>{content}</LearningMapSurface>{finalRecallSkipDialogOpen && <FinalRecallSkipDialog learningScopeLabel={learningScopeLabel} track="capitals" willPersistCompletion={persistsSkipAsCompleted} onDismiss={actions.dismissFinalRecallSkip} onConfirm={actions.confirmFinalRecallSkip} />}</>
}
