import { useCallback, useId, useRef, useState, type ReactNode } from 'react'
import type { Continent, Country, CountryId } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import { CountryFlag } from '@/features/world-countries/ui/CountryFlag'
import { FlagSelectionQuestion, type FlagSelectionResult } from '@/features/world-countries/ui/FlagSelectionQuestion'
import { TaskDock } from '@/features/world-countries/ui/MapSurface'
import { evaluateRecallAnswer } from '../recallAnswerEvaluation'
import { deriveRecallTaskPresentation } from '../recallTaskPresentation'
import type { LearningSchedulerSettings } from '../schedulerLearningSession'
import { canRecognizeStagedLearningSet, type StagedLearningPhase } from '../stagedLearningFlow'
import {
  getLearningSetCompletionLabel,
  getNextLearningStageDescription,
  getNextLearningStageLabel,
  type LearningSetMaximum,
} from '../stagedLearningPlan'
import { FinalRecallSkipDialog } from './FinalRecallSkipDialog'
import { GuidedLearningRails } from './GuidedLearningRails'
import { LearningComplete, type LearningCompletionHandoff } from './LearningComplete'
import { LearningHeader } from './MemoryPreviewStep'
import { FinalRecallGate, StagedLearningReadyStep } from './StagedLearningReadyStep'
import { StagedLearningTypedQuestion } from './StagedLearningTypedQuestion'
import { StagedWalkthroughStep } from './StagedWalkthroughStep'
import { useStagedLearningFlow } from './useStagedLearningFlow'

const revealButtonClass = 'w-full rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-300 hover:border-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-40'

function FlagRecognitionPrompt({ country, options, countriesById, cueId, onSubmit }: {
  country: Country
  options: readonly CountryId[]
  countriesById: ReadonlyMap<CountryId, Country>
  cueId: string
  onSubmit: (correct: boolean, latencyMs: number) => void
}) {
  const pending = useRef<FlagSelectionResult | null>(null)
  // This callback belongs to the committed occurrence, as does its feedback.
  const [submit] = useState(() => onSubmit)
  const completeFeedback = useCallback(() => {
    const result = pending.current
    if (!result) return
    pending.current = null
    submit(result.correct, result.latencyMs)
  }, [submit])

  return (
    <FlagSelectionQuestion
      country={country}
      options={options}
      countriesById={countriesById}
      cueId={cueId}
      revealButtonClass={revealButtonClass}
      onAnswer={result => { pending.current = result }}
      onFeedbackComplete={completeFeedback}
    />
  )
}

export function FlagLearningFlow({
  continent,
  subregion,
  entries,
  activeCountries,
  newItemsPerSet,
  schedulerSettings,
  fuzzyMatching,
  recordCompletion,
  recordFinalRecallEvidence = recordCompletion,
  onPhaseChange,
  onExit,
  onDone = onExit,
  doneLabel,
  completionHandoff,
}: {
  continent: Continent
  subregion?: SubregionId
  entries: readonly Country[]
  activeCountries: readonly Country[]
  newItemsPerSet: LearningSetMaximum
  schedulerSettings: LearningSchedulerSettings
  fuzzyMatching: boolean
  recordCompletion: boolean
  recordFinalRecallEvidence?: boolean
  onPhaseChange: (phase: StagedLearningPhase) => void
  onExit: () => void
  onDone?: () => void
  doneLabel?: string
  completionHandoff?: LearningCompletionHandoff
}) {
  const {
    flow, learningScopeLabel, committedEntries, stageEntries, stagePresentation,
    walkthroughCountry, setContextLabel, practiceProgress, canGoBack, canSkip,
    canJumpToFinalRecall, finalRecallSkipDialogOpen, persistsSkipAsCompleted,
    recordFinalAnswer, recognitionCountriesById, afterEvidence, actions,
  } = useStagedLearningFlow({
    track: 'flags', entries, activeCountries, subregion, newItemsPerSet, schedulerSettings,
    recordCompletion, recordFinalRecallEvidence, onPhaseChange,
  })
  const cueId = useId()
  const exit = afterEvidence(onExit)
  const handoff = completionHandoff && {
    ...completionHandoff,
    onContinue: afterEvidence(completionHandoff.onContinue),
    onStop: afterEvidence(completionHandoff.onStop),
  }
  const nextWalkthroughLabel = canRecognizeStagedLearningSet(flow) ? 'Select flags' : 'Recall flags'
  const backLabel = flow.finalRecallOrigin ? 'Back to learning'
    : flow.phase === 'final-recall' ? 'Back to Final recall' : 'Back'
  const skipLabel = flow.phase === 'walkthrough' ? `Skip to ${nextWalkthroughLabel.toLowerCase()}`
    : flow.phase === 'recognition-practice' || flow.phase === 'recognition-ready' ? 'Next: Recall'
      : flow.phase === 'final-gate' ? 'Skip final recall'
        : flow.phase === 'practice' || flow.phase === 'combined-practice' ? 'Skip practice' : 'Next'

  let content: ReactNode
  switch (flow.phase) {
    case 'walkthrough':
      content = walkthroughCountry && (
        <>
          <LearningHeader label="Meet the flags" title={walkthroughCountry.country} meta={`${flow.walkthroughIndex + 1} / ${stageEntries.length}`} onExit={exit} />
          <CountryFlag countryId={walkthroughCountry.id} alt={`Flag of ${walkthroughCountry.country}`} className="mx-auto h-48 w-full max-w-sm sm:h-64" />
          <StagedWalkthroughStep
            entries={stageEntries}
            index={flow.walkthroughIndex}
            onMove={actions.moveWalkthrough}
            onContinue={actions.continueWalkthrough}
            continueLabel={nextWalkthroughLabel}
          />
        </>
      )
      break
    case 'recognition-practice': {
      const country = stageEntries.find(entry => entry.id === flow.recognition?.currentKey)
      content = country && flow.recognition && flow.flagOptions && (
        <>
          <h1 id={cueId} className="text-2xl font-bold text-zinc-100">Select the flag of {country.country}.</h1>
          <FlagRecognitionPrompt
            key={flow.recognition.round.seq}
            country={country}
            options={flow.flagOptions}
            countriesById={recognitionCountriesById}
            cueId={cueId}
            onSubmit={actions.submitRecognition}
          />
        </>
      )
      break
    }
    case 'recognition-ready':
      content = (
        <StagedLearningReadyStep
          title="Select complete"
          summary="You can recognize the flags in this Set."
          nextDescription="Next, recall the country names from their flags."
          nextLabel="Continue to Recall"
          onNext={actions.startPractice}
          onKeepPractising={actions.startRecognition}
          onBack={actions.back}
          onExit={exit}
          surface
        />
      )
      break
    case 'practice':
    case 'combined-practice':
    case 'final-recall': {
      const ordered = flow.phase === 'final-recall' ? flow.ordered : null
      const currentId = ordered ? ordered.order[ordered.currentIndex] : flow.practice?.currentKey
      const country = stageEntries.find(entry => entry.id === currentId)
      const presentation = country ? deriveRecallTaskPresentation('flag-to-country', country) : null
      const promptKey = ordered
        ? `final-${ordered.promptSequence}`
        : `${flow.phase}-${flow.practice?.round.seq}`
      const phaseLabel = ordered ? (ordered.mode === 'repair' ? 'Final recall · Repair traversal' : 'Final recall')
        : flow.phase === 'combined-practice' ? "Mix what you've learned" : 'Recall the flags'
      content = country && (
        <StagedLearningTypedQuestion
          key={promptKey}
          country={country}
          promptKey={promptKey}
          cueId={cueId}
          answerKind="country"
          evaluate={answer => evaluateRecallAnswer({
            skill: 'flag-to-country',
            answer,
            country,
            fuzzy: fuzzyMatching,
            expectedAnswer: country.country,
            answerKind: 'country',
            countryCandidates: committedEntries,
            capitalCandidates: [],
          })}
          onSubmit={ordered ? actions.submitFinalAnswer : actions.submitPractice}
          onRecordAnswer={ordered ? recordFinalAnswer : undefined}
          orderedRepair={Boolean(ordered)}
        >
          {typed => (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-zinc-400">
                <span>{phaseLabel}</span>
                {ordered && <span>{ordered.currentIndex + 1} / {ordered.order.length}</span>}
              </div>
              <h1 id={cueId} className="text-2xl font-bold text-zinc-100">{presentation?.cue}</h1>
              <div className="relative">
                <CountryFlag countryId={country.id} alt="Flag to identify" className="mx-auto h-48 w-full max-w-sm sm:h-64" />
                {typed.feedbackOverlay && <div className="pointer-events-none absolute inset-0 grid place-items-center p-2">{typed.feedbackOverlay}</div>}
              </div>
              <TaskDock variant="form" answerKind={typed.feedbackActive ? undefined : 'country'}>{typed.input}</TaskDock>
            </>
          )}
        </StagedLearningTypedQuestion>
      )
      break
    }
    case 'set-ready':
    case 'combined-ready': {
      const combined = flow.phase === 'combined-ready'
      content = (
        <StagedLearningReadyStep
          title={combined ? 'Mixed practice complete' : getLearningSetCompletionLabel(stagePresentation)}
          summary={combined ? 'You recalled the introduced flags together.' : 'You recalled the flags in this Set.'}
          nextDescription={getNextLearningStageDescription(flow.plan, flow.stageIndex, 'flags')}
          nextLabel={getNextLearningStageLabel(flow.plan, flow.stageIndex)}
          onNext={actions.advance}
          onKeepPractising={actions.keepPractising}
          onBack={actions.back}
          onExit={exit}
          celebration={combined ? undefined : 'set'}
          surface
        />
      )
      break
    }
    case 'final-gate':
      content = <FinalRecallGate ready={flow.finalScopeReady} onStart={actions.startFinalRecall} onKeepPractising={actions.keepPractising} onBack={actions.back} onExit={exit} surface />
      break
    case 'complete':
      content = <LearningComplete eyebrow="Flag Learning complete" title={learningScopeLabel} summary={setContextLabel} onDone={afterEvidence(onDone)} doneLabel={doneLabel} completionHandoff={handoff} onRestart={actions.restart} />
      break
  }
  return (
    <>
      <GuidedLearningRails
        continent={continent}
        subregion={subregion}
        entries={committedEntries}
        stagePresentation={stagePresentation}
        phase={flow.phase}
        track="flags"
        walkthroughCountryId={flow.phase === 'walkthrough' ? walkthroughCountry?.id ?? null : null}
        practiceProgress={practiceProgress}
        onExit={exit}
        onBack={canGoBack ? actions.back : undefined}
        backLabel={backLabel}
        onSkip={canSkip ? actions.skip : undefined}
        skipLabel={skipLabel}
        onJumpToFinalRecall={canJumpToFinalRecall ? actions.jumpToFinalRecall : undefined}
      />
      <section className="mx-auto w-full max-w-2xl space-y-4 px-4 py-8">
        {flow.phase !== 'complete' && <p className="text-sm font-semibold text-zinc-400">{learningScopeLabel} · {setContextLabel}</p>}
        {content}
      </section>
      {finalRecallSkipDialogOpen && <FinalRecallSkipDialog learningScopeLabel={learningScopeLabel} track="flags" willPersistCompletion={persistsSkipAsCompleted} onDismiss={actions.dismissFinalRecallSkip} onConfirm={actions.confirmFinalRecallSkip} />}
    </>
  )
}
