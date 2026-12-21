import { VoiceAnswerSession } from '../ui/VoiceAnswerSession'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AnswerMode } from '@/core/types'
import { useRails } from '@/app/layout/PageLayoutContext'
import { useSettings } from '@/app/settings/SettingsContext'
import type { Continent, Country, CountryId } from '@/features/world-countries/data/countries'
import { getSubregionDefinition, type SubregionId } from '@/features/world-countries/data/subregions'
import { useCountryPopulation } from '@/features/world-countries/CountryPopulationContext'
import { useWorldCountriesGeographyRevision } from '@/features/world-countries/geography/geographyRefresh'
import { getContinentMetadata } from '@/features/world-countries/geography/continentMetadataStore'
import { getSubregionsForContinentInEffectiveOrder } from '@/features/world-countries/geography/queries'
import { readWorldCountriesGeography } from '@/features/world-countries/geography/worldScope'
import { getAllSubregionIdsForScopeContinent, getCountriesForSubregionScopeInEffectiveOrder, getSubregionScopeCounts, getWorldScopeState, normalizeSubregionScope, selectAllSubregions, toggleContinentInScope, toggleSubregionInScope, toggleWorldScope, type WorldCountriesSubregionScope } from '@/features/world-countries/geography/subregionScope'
import { advanceRecallStep, getCurrentRecallStep, type RecallSessionState } from '@/features/world-countries/learning/recallSession'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { GeographySelectionRail } from '@/features/world-countries/ui/GeographySelectionRail'
import { RecallQuizSession } from './RecallQuizSession'
import {
  createPracticeQuizRetryRun, createPracticeQuizRun, getDefaultPracticeQuestionCount, getEligiblePracticeFlagTargets,
  getPracticeMissedCountryIds, isPracticeQuestionCountValid, isPracticeRecallCorrect, normalizePracticeQuestionCount,
  PRACTICE_QUESTION_COUNTS, type PracticeFlagOptionMode, type PracticeQuizDirection, type PracticeRecallAnswer, type PracticeQuestionCount, type PracticeQuizRun,
} from './practiceRun'
import { QuizResults } from './QuizResults'
import { FlagConstructionQuestion, FlagConstructionResults } from './FlagConstructionQuiz'
import { createFlagConstructionRun, getFlagConstructionTargets, type FlagConstructionRun } from './flagConstructionRun'
import { NeighboursQuizResults } from './NeighboursQuizResults'
import { NeighboursQuizSession } from './NeighboursQuizSession'
import { advanceNeighboursTarget, createNeighboursQuizRun, createNeighboursQuizSession, createNeighboursRetryRun, getEligibleNeighboursTargetCountries, summarizeNeighboursRun, type NeighboursQuizRun, type NeighboursQuizSessionState } from './neighboursRun'

type QuizPhase = 'setup' | 'session' | 'results'

export type WorldCountriesQuizInitialScope =
  | { kind: 'world' }
  | { kind: 'continent'; continent: Continent }
type QuizType = 'capitals' | 'countries-from-capitals' | 'countries-from-flags' | 'flags-from-countries' | 'similar-flags' | 'neighbours' | 'construct-the-flag'

interface QuizTypeDefinition {
  label: string
  description: string
  emptyStateLabel: string
  skill?: PracticeQuizDirection
  flagOptionMode?: PracticeFlagOptionMode
}

const QUIZ_TYPE_DEFINITIONS: Record<QuizType, QuizTypeDefinition> = {
  capitals: {
    label: 'Capitals',
    description: 'Recall the Capital from a Country.',
    emptyStateLabel: 'Choose at least one Subregion',
    skill: 'country-to-capital',
  },
  'countries-from-capitals': {
    label: 'Reverse Capitals',
    description: 'Recall the Country from a Capital.',
    emptyStateLabel: 'Choose at least one Subregion',
    skill: 'capital-to-country',
  },
  'countries-from-flags': {
    label: 'Identify Flags',
    description: 'Name the Country shown by a flag.',
    emptyStateLabel: 'No eligible flags are available in this selection.',
    skill: 'flag-to-country',
  },
  'flags-from-countries': {
    label: 'Match Flags',
    description: 'Choose the matching flag for a Country.',
    emptyStateLabel: 'At least two distinct flags are needed',
    skill: 'country-to-flag',
  },
  'similar-flags': {
    label: 'Similar Flags',
    description: 'Pick the matching flag from lookalike designs.',
    emptyStateLabel: 'No similar-flag questions are available for this selection.',
    skill: 'country-to-flag',
    flagOptionMode: 'similar',
  },
  'construct-the-flag': {
    label: 'Construct the Flag',
    description: 'Recall the outline and colours of a flag.',
    emptyStateLabel: 'No eligible flags are available in this selection.',
  },
  neighbours: {
    label: 'Neighbours',
    description: 'Name every Country sharing a land border.',
    emptyStateLabel: 'No eligible target Countries',
  },
}

const QUIZ_TYPES = Object.keys(QUIZ_TYPE_DEFINITIONS) as QuizType[]

interface ActiveRecallQuizRun {
  type: 'recall'
  challengeLabel: string
  run: PracticeQuizRun
  session: RecallSessionState<PracticeQuizDirection>
  answers: readonly PracticeRecallAnswer[]
}

interface ActiveNeighboursQuizRun {
  type: 'neighbours'
  challengeLabel: string
  run: NeighboursQuizRun
  session: NeighboursQuizSessionState
}

interface ActiveFlagConstructionRun {
  type: 'construct-the-flag'
  run: FlagConstructionRun
  answers: readonly boolean[]
}

type ActiveQuizRun = ActiveRecallQuizRun | ActiveNeighboursQuizRun | ActiveFlagConstructionRun

export function WorldCountriesQuiz({ answerMode: _answerMode, onExit, returnLabel = 'Back to guided home', initialScope = { kind: 'world' }, navigation }: { answerMode: AnswerMode; onExit?: () => void; returnLabel?: string; initialScope?: WorldCountriesQuizInitialScope; navigation?: ReactNode }) {
  const { settings } = useSettings()
  const activeCountries = useCountryPopulation()
  const geographyRevision = useWorldCountriesGeographyRevision()
  const geography = useMemo(() => {
    void geographyRevision
    return readWorldCountriesGeography(activeCountries)
  }, [activeCountries, geographyRevision])
  const { metadata: selectionMetadata, worldOrder } = geography
  const [phase, setPhase] = useState<QuizPhase>('setup')
  const [quizType, setQuizType] = useState<QuizType>('capitals')
  const [setupContinent, setSetupContinent] = useState<Continent | null>(() => initialScope.kind === 'continent' ? initialScope.continent : null)
  const [selectedSubregionIds, setSelectedSubregionIds] = useState<readonly SubregionId[]>(() => initialScope.kind === 'continent' ? getAllSubregionIdsForScopeContinent(initialScope.continent, activeCountries, selectionMetadata) : selectAllSubregions(activeCountries, selectionMetadata).subregionIds)
  const [questionCount, setQuestionCount] = useState<PracticeQuestionCount>(() => getDefaultPracticeQuestionCount(activeCountries.length))
  const [hoveredGroupId, setHoveredGroupId] = useState<string | null>(null)
  const [activeRun, setActiveRun] = useState<ActiveQuizRun | null>(null)

  const selection = useMemo<WorldCountriesSubregionScope>(() => ({ subregionIds: selectedSubregionIds }), [selectedSubregionIds])
  const normalizedSelection = useMemo(() => normalizeSubregionScope(selection, activeCountries, selectionMetadata), [activeCountries, selection, selectionMetadata])
  const setupScopeCountries = useMemo(() => getCountriesForSubregionScopeInEffectiveOrder(normalizedSelection, activeCountries, selectionMetadata), [activeCountries, normalizedSelection, selectionMetadata])
  const eligibleNeighboursTargetCountries = useMemo(() => getEligibleNeighboursTargetCountries(setupScopeCountries, activeCountries), [activeCountries, setupScopeCountries])
  const flagConstructionTargets = useMemo(() => getFlagConstructionTargets(setupScopeCountries), [setupScopeCountries])
  const { skill: quizSkill, flagOptionMode } = QUIZ_TYPE_DEFINITIONS[quizType]
  const setupQuestionTargetCount = useMemo(() => {
    if (quizType === 'construct-the-flag') return flagConstructionTargets.length
    if (!quizSkill) return eligibleNeighboursTargetCountries.length
    if (quizSkill === 'flag-to-country' || quizSkill === 'country-to-flag') {
      return getEligiblePracticeFlagTargets(setupScopeCountries, activeCountries, quizSkill, flagOptionMode).length
    }
    return setupScopeCountries.length
  }, [activeCountries, eligibleNeighboursTargetCountries.length, flagConstructionTargets.length, flagOptionMode, quizSkill, quizType, setupScopeCountries])
  const normalizedQuestionCount = useMemo(() => normalizePracticeQuestionCount(questionCount, setupQuestionTargetCount), [questionCount, setupQuestionTargetCount])
  const subregionOrder = useMemo(() => {
    void geographyRevision
    return setupContinent ? getSubregionsForContinentInEffectiveOrder(setupContinent, activeCountries, getContinentMetadata(setupContinent)) : []
  }, [activeCountries, geographyRevision, setupContinent])

  useEffect(() => {
    if (sameIds(selectedSubregionIds, normalizedSelection.subregionIds)) return
    setSelectedSubregionIds(normalizedSelection.subregionIds)
  }, [normalizedSelection.subregionIds, selectedSubregionIds])

  useEffect(() => {
    if (questionCount === normalizedQuestionCount) return
    setQuestionCount(normalizedQuestionCount)
  }, [normalizedQuestionCount, questionCount])

  useEffect(() => {
    if (setupContinent && !worldOrder.includes(setupContinent)) setSetupContinent(null)
  }, [setupContinent, worldOrder])

  const selectContinent = useCallback((continent: Continent) => {
    setSetupContinent(continent)
    setHoveredGroupId(null)
  }, [])
  const goToWorld = useCallback(() => {
    setSetupContinent(null)
    setHoveredGroupId(null)
  }, [])
  const toggleSubregion = useCallback((subregionId: SubregionId) => {
    if (!setupContinent) return
    setSelectedSubregionIds(toggleSubregionInScope(normalizedSelection, subregionId, activeCountries, selectionMetadata).subregionIds)
  }, [activeCountries, normalizedSelection, selectionMetadata, setupContinent])
  const toggleContinent = useCallback((continent: Continent) => {
    setSelectedSubregionIds(toggleContinentInScope(normalizedSelection, continent, activeCountries, selectionMetadata).subregionIds)
  }, [activeCountries, normalizedSelection, selectionMetadata])
  const toggleWorld = useCallback(() => {
    setSelectedSubregionIds(toggleWorldScope(normalizedSelection, activeCountries, selectionMetadata).subregionIds)
  }, [activeCountries, normalizedSelection, selectionMetadata])

  const startQuiz = useCallback(() => {
    if (setupQuestionTargetCount === 0 || !isPracticeQuestionCountValid(normalizedQuestionCount, setupQuestionTargetCount)) return
    const scopeLabel = getQuizScopeSummary(normalizedSelection, activeCountries, selectionMetadata, worldOrder)
    if (quizType === 'construct-the-flag') {
      const run = createFlagConstructionRun(flagConstructionTargets, scopeLabel, normalizedQuestionCount, settings.worldCountriesFlagColours)
      if (run.targets.length === 0) return
      setActiveRun({ type: 'construct-the-flag', run, answers: [] })
    } else if (quizSkill) {
      const run = createPracticeQuizRun({ scopeCountries: setupScopeCountries, activeCountries, questionCount: normalizedQuestionCount, skill: quizSkill, flagOptionMode, scopeLabel, fuzzyMatching: settings.worldCountriesFuzzyAnswerMatching })
      if (!run) return
      setActiveRun({ type: 'recall', challengeLabel: QUIZ_TYPE_DEFINITIONS[quizType].label, run, session: run.session, answers: [] })
    } else {
      const run = createNeighboursQuizRun({ scopeCountries: setupScopeCountries, activeCountries, questionCount: normalizedQuestionCount, scopeLabel, fuzzyMatching: settings.worldCountriesFuzzyAnswerMatching })
      if (!run) return
      setActiveRun({ type: 'neighbours', challengeLabel: QUIZ_TYPE_DEFINITIONS.neighbours.label, run, session: createNeighboursQuizSession(run) })
    }
    setPhase('session')
    setHoveredGroupId(null)
  }, [activeCountries, flagConstructionTargets, flagOptionMode, normalizedQuestionCount, quizSkill, quizType, selectionMetadata, settings.worldCountriesFuzzyAnswerMatching, settings.worldCountriesFlagColours, setupQuestionTargetCount, setupScopeCountries, normalizedSelection, worldOrder])

  const recallRun = activeRun?.type === 'recall' ? activeRun.run : null
  const submitAnswer = useCallback((answer: PracticeRecallAnswer) => {
    setActiveRun(current => {
      if (current?.type !== 'recall' || current.run !== recallRun) return current
      const step = getCurrentRecallStep(current.session)
      if (!step || step.countryId !== answer.countryId || step.skill !== answer.skill || current.answers.some(candidate => candidate.countryId === answer.countryId)) return current
      return { ...current, answers: [...current.answers, answer] }
    })
  }, [recallRun])

  const advanceQuiz = useCallback((countryId: CountryId) => {
    setActiveRun(current => {
      if (current?.type !== 'recall' || current.run !== recallRun) return current
      const step = getCurrentRecallStep(current.session)
      const answer = current.answers[current.answers.length - 1]
      if (step?.countryId !== countryId || answer?.countryId !== countryId) return current
      return { ...current, session: advanceRecallStep(current.session).state }
    })
  }, [recallRun])

  const neighboursRun = activeRun?.type === 'neighbours' ? activeRun.run : null
  const updateNeighboursSession = useCallback((session: NeighboursQuizSessionState) => {
    if (!neighboursRun) return
    setActiveRun(current => current?.type === 'neighbours' && current.run === neighboursRun
      ? { ...current, session }
      : current)
  }, [neighboursRun])

  const advanceNeighbours = useCallback(() => {
    if (!neighboursRun) return
    setActiveRun(current => current?.type === 'neighbours' && current.run === neighboursRun
      ? { ...current, session: advanceNeighboursTarget(current.session) }
      : current)
  }, [neighboursRun])

  const flagRun = activeRun?.type === 'construct-the-flag' ? activeRun.run : null
  const advanceFlag = useCallback((index: number, correct: boolean) => {
    setActiveRun(current => {
      if (current?.type !== 'construct-the-flag' || current.run !== flagRun ||
        current.answers.length !== index || !current.run.targets[index]) return current
      return { ...current, answers: [...current.answers, correct] }
    })
  }, [flagRun])

  const complete = activeRun?.type === 'construct-the-flag'
    ? activeRun.answers.length === activeRun.run.targets.length
    : activeRun?.session.phase === 'complete'
  useEffect(() => {
    if (phase === 'session' && complete) setPhase('results')
  }, [complete, phase])

  const retryMissed = useCallback(() => {
    if (!activeRun) return
    if (activeRun.type === 'recall') {
      const missedCountryIds = getPracticeMissedCountryIds(activeRun.run, activeRun.answers)
      if (missedCountryIds.length === 0) return
      const run = createPracticeQuizRetryRun(activeRun.run, missedCountryIds)
      if (!run) return
      setActiveRun({ type: 'recall', challengeLabel: activeRun.challengeLabel, run, session: run.session, answers: [] })
    } else if (activeRun.type === 'construct-the-flag') {
      const missed = activeRun.run.targets.filter((_, index) => !activeRun.answers[index])
      if (missed.length === 0) return
      const run = createFlagConstructionRun(missed, activeRun.run.scopeLabel, 'all', activeRun.run.colourMode)
      setActiveRun({ type: 'construct-the-flag', run, answers: [] })
    } else {
      const missedTargetIds = summarizeNeighboursRun(activeRun.run, activeRun.session).imperfectTargetIds
      const run = createNeighboursRetryRun(activeRun.run, missedTargetIds)
      if (!run) return
      setActiveRun({ type: 'neighbours', challengeLabel: activeRun.challengeLabel, run, session: createNeighboursQuizSession(run) })
    }
    setPhase('session')
  }, [activeRun])

  const changeSetup = useCallback(() => {
    setActiveRun(null)
    setPhase('setup')
    setHoveredGroupId(null)
  }, [])
  const startNewQuiz = useCallback(() => {
    if (setupQuestionTargetCount === 0 || !isPracticeQuestionCountValid(normalizedQuestionCount, setupQuestionTargetCount)) {
      changeSetup()
      return
    }
    startQuiz()
  }, [changeSetup, normalizedQuestionCount, setupQuestionTargetCount, startQuiz])

  if (phase === 'setup') return <QuizSetupPhase
    activeCountries={activeCountries}
    normalizedSelection={normalizedSelection}
    selectionMetadata={selectionMetadata}
    worldOrder={worldOrder}
    subregionOrder={subregionOrder}
    setupContinent={setupContinent}
    quizType={quizType}
    scopeLabel={getQuizScopeSummary(normalizedSelection, activeCountries, selectionMetadata, worldOrder)}
    hoveredGroupId={hoveredGroupId}
    normalizedQuestionCount={normalizedQuestionCount}
    setupQuestionTargetCount={setupQuestionTargetCount}
    setupScopeCountryCount={setupScopeCountries.length}
    eligibleNeighboursTargetCount={eligibleNeighboursTargetCountries.length}
    onQuizTypeChange={setQuizType}
    onQuestionCountChange={setQuestionCount}
    onStart={startQuiz}
    onHoverGroup={setHoveredGroupId}
    onWorld={goToWorld}
    onSelectContinent={selectContinent}
    onToggleContinent={toggleContinent}
    onToggleWorld={toggleWorld}
    onToggleSubregion={toggleSubregion}
    onSelectEntireContinent={() => { if (setupContinent) setSelectedSubregionIds(toggleContinentInScope(normalizedSelection, setupContinent, activeCountries, selectionMetadata).subregionIds) }}
    onExit={onExit}
    returnLabel={returnLabel}
    navigation={navigation}
  />

  if (activeRun?.type === 'construct-the-flag') {
    const challengeLabel = QUIZ_TYPE_DEFINITIONS[activeRun.type].label
    const index = activeRun.answers.length
    const target = activeRun.run.targets[index]
    if (phase === 'session' && target) return <FlagConstructionQuestion key={target.id} challengeLabel={challengeLabel} target={target} scope={activeRun.run.scopeLabel} position={index + 1} total={activeRun.run.targets.length} colourMode={activeRun.run.colourMode} correctCount={activeRun.answers.filter(Boolean).length} onAdvance={correct => advanceFlag(index, correct)} onExit={changeSetup} />
    if (phase === 'results') return <FlagConstructionResults challengeLabel={challengeLabel} run={activeRun.run} answers={activeRun.answers} onRetryMissed={retryMissed} onNewQuiz={startNewQuiz} onChangeSetup={changeSetup} />
  }
  if (phase === 'session' && activeRun?.type === 'recall') return <VoiceAnswerSession scope={setupScopeCountries}><RecallQuizSession challengeLabel={activeRun.challengeLabel} run={activeRun.run} session={activeRun.session} fuzzyMatching={activeRun.run.fuzzyMatching} correctCount={activeRun.answers.filter(answer => isPracticeRecallCorrect(answer.outcome)).length} answeredCount={activeRun.answers.length} onAnswer={submitAnswer} onAdvance={advanceQuiz} onExit={changeSetup} /></VoiceAnswerSession>
  if (phase === 'session' && activeRun?.type === 'neighbours') return <VoiceAnswerSession scope={setupScopeCountries}><NeighboursQuizSession challengeLabel={activeRun.challengeLabel} run={activeRun.run} session={activeRun.session} onSessionChange={updateNeighboursSession} onAdvance={advanceNeighbours} onExit={changeSetup} /></VoiceAnswerSession>
  if (phase === 'results' && activeRun?.type === 'recall') return <QuizResults run={activeRun.run} quizLabel={activeRun.challengeLabel} answers={activeRun.answers} onRetryMissed={retryMissed} onNewQuiz={startNewQuiz} onChangeSetup={changeSetup} />
  if (phase === 'results' && activeRun?.type === 'neighbours') return <NeighboursQuizResults run={activeRun.run} quizLabel={activeRun.challengeLabel} session={activeRun.session} onRetryMissed={retryMissed} onNewQuiz={startNewQuiz} onChangeSetup={changeSetup} />
  return null
}

function QuizSetupPhase({
  activeCountries, normalizedSelection, selectionMetadata, worldOrder, subregionOrder, setupContinent, quizType, scopeLabel,
  hoveredGroupId, normalizedQuestionCount, setupQuestionTargetCount, setupScopeCountryCount, eligibleNeighboursTargetCount,
  onQuizTypeChange, onQuestionCountChange, onStart, onHoverGroup, onWorld, onSelectContinent,
  onToggleContinent, onToggleWorld, onToggleSubregion, onSelectEntireContinent, onExit, returnLabel, navigation,
}: {
  activeCountries: readonly Country[]
  normalizedSelection: WorldCountriesSubregionScope
  selectionMetadata: ReturnType<typeof readWorldCountriesGeography>['metadata']
  worldOrder: readonly Continent[]
  subregionOrder: ReturnType<typeof getSubregionsForContinentInEffectiveOrder>
  setupContinent: Continent | null
  quizType: QuizType
  scopeLabel: string
  hoveredGroupId: string | null
  normalizedQuestionCount: PracticeQuestionCount
  setupQuestionTargetCount: number
  setupScopeCountryCount: number
  eligibleNeighboursTargetCount: number
  onQuizTypeChange: (value: QuizType) => void
  onQuestionCountChange: (value: PracticeQuestionCount) => void
  onStart: () => void
  onHoverGroup: (groupId: string | null) => void
  onWorld: () => void
  onSelectContinent: (continent: Continent) => void
  onToggleContinent: (continent: Continent) => void
  onToggleWorld: () => void
  onToggleSubregion: (subregionId: SubregionId) => void
  onSelectEntireContinent: () => void
  onExit?: () => void
  returnLabel: string
  navigation?: ReactNode
}) {
  const quizTypeDefinition = QUIZ_TYPE_DEFINITIONS[quizType]
  const [mapOpen, setMapOpen] = useState(false)
  const canStart = setupQuestionTargetCount > 0 && isPracticeQuestionCountValid(normalizedQuestionCount, setupQuestionTargetCount)
  const unavailableReason = (() => {
    if (setupScopeCountryCount === 0) return 'Choose at least one Subregion'
    if (quizType === 'neighbours' && eligibleNeighboursTargetCount === 0) return 'No eligible land-border targets in this selection.'
    if (setupQuestionTargetCount === 0) return quizTypeDefinition.emptyStateLabel
    if (!isPracticeQuestionCountValid(normalizedQuestionCount, setupQuestionTargetCount)) return 'Choose a valid question count for this challenge.'
    return null
  })()
  const rails = useMemo(() => ({
    left: <GeographySelectionRail level={setupContinent ? 'continent' : 'world'} setupContinent={setupContinent} selection={normalizedSelection} selectionMetadata={selectionMetadata} worldOrder={worldOrder} subregionOrder={subregionOrder} entries={activeCountries} hoveredGroupId={hoveredGroupId} onHoverGroup={onHoverGroup} onWorld={onWorld} onSelectContinent={onSelectContinent} onToggleContinent={onToggleContinent} onToggleWorld={onToggleWorld} onToggleSubregion={onToggleSubregion} onSelectEntireContinent={onSelectEntireContinent} headingId="world-countries-quiz-geography-heading" />,
    leftLabel: 'Geography',
  }), [activeCountries, hoveredGroupId, normalizedSelection, onHoverGroup, onSelectContinent, onSelectEntireContinent, onToggleContinent, onToggleSubregion, onToggleWorld, onWorld, selectionMetadata, setupContinent, subregionOrder, worldOrder])
  useRails(rails)

  return <>
    {navigation}
    <section className="mx-auto w-full max-w-3xl space-y-5 py-5 animate-fade-in" aria-labelledby="world-countries-quiz-heading">
      <header className="space-y-2 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-violet-400">World Countries / Quiz</p>
        <h1 id="world-countries-quiz-heading" className="text-3xl font-black text-zinc-100">Quiz</h1>
        <p className="text-sm text-zinc-500">Choose a focused geography challenge.</p>
      </header>
      <fieldset className="space-y-2" aria-label="Quiz challenge">
        <legend className="text-sm font-semibold text-zinc-200">Choose a challenge</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {QUIZ_TYPES.map(candidate => {
            const definition = QUIZ_TYPE_DEFINITIONS[candidate]
            return <label key={candidate} className={'flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition-colors ' + (quizType === candidate ? 'border-violet-400 bg-violet-500/10 text-violet-50' : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-violet-500')}>
              <input type="radio" name="world-countries-quiz-type" value={candidate} checked={quizType === candidate} onChange={() => onQuizTypeChange(candidate)} className="mt-1 accent-violet-500" />
              <span><span className="block font-semibold">{definition.label}</span><span className="mt-1 block text-xs leading-relaxed text-zinc-500">{definition.description}</span></span>
            </label>
          })}
        </div>
      </fieldset>
      <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-4" aria-label="Quiz geographic scope">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Geographic scope</p>
        <p className="mt-1 text-lg font-bold text-zinc-100">{scopeLabel}</p>
        <p className="mt-1 text-sm text-zinc-400">{setupScopeCountryCount} active {setupScopeCountryCount === 1 ? 'Country' : 'Countries'} available.</p>
      </section>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-zinc-200">Question count</legend>
        <div className="grid grid-cols-2 gap-2">
          {PRACTICE_QUESTION_COUNTS.map(candidate => {
            const disabled = candidate !== 'all' && candidate > setupQuestionTargetCount
            return <label key={candidate} className={'flex cursor-pointer items-center justify-center rounded-lg border px-3 py-2.5 text-sm font-semibold focus-within:ring-2 focus-within:ring-violet-500 ' + questionCountClass(normalizedQuestionCount, candidate, disabled)}>
              <input type="radio" name="world-countries-quiz-question-count" value={candidate} checked={normalizedQuestionCount === candidate} disabled={disabled} onChange={() => onQuestionCountChange(candidate)} className="sr-only" />
              {candidate === 'all' ? 'All' : candidate}
            </label>
          })}
        </div>
        {setupQuestionTargetCount > 0 && <p className="text-xs text-zinc-500">{Math.min(normalizedQuestionCount === 'all' ? setupQuestionTargetCount : normalizedQuestionCount, setupQuestionTargetCount)} questions selected from {setupQuestionTargetCount} eligible targets.</p>}
      </fieldset>
      <p className="text-xs leading-relaxed text-zinc-500">Quiz is a finite, randomized challenge and does not affect mastery or scheduling.</p>
      {unavailableReason && <p className="text-sm text-amber-300" role="alert">{unavailableReason}</p>}
      <button type="button" data-primary-action disabled={!canStart} onClick={onStart} className="w-full rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40">Start Quiz</button>
      {onExit && <button type="button" onClick={onExit} className="w-full rounded-lg border border-zinc-700 px-3 py-2.5 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">{returnLabel}</button>}
      <button type="button" aria-expanded={mapOpen} onClick={() => setMapOpen(open => !open)} className="w-full rounded-lg border border-zinc-800 px-3 py-2 text-sm font-semibold text-zinc-400 hover:border-violet-500 hover:text-zinc-100">{mapOpen ? 'Hide map and geography editor' : 'View map and edit geography'}</button>
      {mapOpen && <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/40 p-2">
        <GeographyOverviewMap level={setupContinent ? 'continent' : 'world'} continent={setupContinent ?? undefined} selectedSubregionIds={setupContinent ? normalizedSelection.subregionIds : undefined} hoveredGroupId={hoveredGroupId} onHoverGroup={onHoverGroup} onCountryClick={country => setupContinent ? onToggleSubregion(country.subregionId) : onSelectContinent(country.continent)} ariaLabel={setupContinent ? setupContinent + ' map for ' + quizTypeDefinition.label + ' Quiz setup' : 'World map for ' + quizTypeDefinition.label + ' Quiz setup'} />
        <p className="px-1 text-xs text-zinc-500">Use the geography rail or map to edit the selected scope.</p>
      </div>}
    </section>
  </>
}

function questionCountClass(selected: PracticeQuestionCount, candidate: PracticeQuestionCount, disabled: boolean): string {
  if (disabled) return 'cursor-not-allowed border-zinc-800 bg-zinc-900 text-zinc-600 opacity-40'
  return selected === candidate ? 'border-cyan-500 bg-cyan-500/15 text-cyan-100' : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-cyan-600'
}

function getQuizScopeSummary(scope: WorldCountriesSubregionScope, activeCountries: readonly Country[], metadata: ReturnType<typeof readWorldCountriesGeography>['metadata'], worldOrder: readonly Continent[]): string {
  if (getWorldScopeState(scope, activeCountries, metadata) === 'all') return 'World'
  const selectedIds = new Set(scope.subregionIds)
  if (scope.subregionIds.length === 1) return getSubregionDefinition(scope.subregionIds[0]!)?.label ?? 'Selected Subregion'
  const completeContinent = worldOrder.find(continent => {
    const ids = getAllSubregionIdsForScopeContinent(continent, activeCountries, metadata)
    return ids.length === scope.subregionIds.length && ids.every(id => selectedIds.has(id))
  })
  if (completeContinent) return completeContinent
  const counts = getSubregionScopeCounts(scope, activeCountries, metadata)
  return counts.continents === 1 ? counts.subregions + ' Subregions' : counts.subregions + ' Subregions across ' + counts.continents + ' Continents'
}

function sameIds(left: readonly SubregionId[], right: readonly SubregionId[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}
