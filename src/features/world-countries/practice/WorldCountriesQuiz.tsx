import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AnswerMode } from '@/core/types'
import { useRails } from '@/app/layout/PageLayoutContext'
import { useSettings } from '@/app/settings/SettingsContext'
import type { Continent, Country, CountryId } from '@/features/world-countries/data/countries'
import type { SubregionId } from '@/features/world-countries/data/subregions'
import { useCountryPopulation } from '@/features/world-countries/CountryPopulationContext'
import { useWorldCountriesGeographyRevision } from '@/features/world-countries/geography/geographyRefresh'
import { getContinentMetadata } from '@/features/world-countries/geography/continentMetadataStore'
import { getSubregionsForContinentInEffectiveOrder } from '@/features/world-countries/geography/queries'
import { readWorldCountriesGeography } from '@/features/world-countries/geography/worldScope'
import { getAllSubregionIdsForScopeContinent, getCountriesForSubregionScopeInEffectiveOrder, normalizeSubregionScope, selectAllSubregions, toggleContinentInScope, toggleSubregionInScope, toggleWorldScope, type WorldCountriesSubregionScope } from '@/features/world-countries/geography/subregionScope'
import { advanceRecallStep, getCurrentRecallStep, type RecallSessionState } from '@/features/world-countries/learning/recallSession'
import { GeographyOverviewMap } from '@/features/world-countries/maps/GeographyOverviewMap'
import { GeographySelectionRail } from '@/features/world-countries/ui/GeographySelectionRail'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'
import { RecallQuizSession } from './RecallQuizSession'
import {
  createPracticeQuizRetryRun, createPracticeQuizRun, getDefaultPracticeQuestionCount, getEligiblePracticeFlagTargets,
  getPracticeMissedCountryIds, isPracticeQuestionCountValid, isPracticeRecallCorrect, normalizePracticeQuestionCount,
  PRACTICE_QUESTION_COUNTS, type PracticeQuizDirection, type PracticeRecallAnswer, type PracticeQuestionCount, type PracticeQuizRun,
} from './practiceRun'
import { QuizResults } from './QuizResults'
import { NeighboursQuizResults } from './NeighboursQuizResults'
import { NeighboursQuizSession } from './NeighboursQuizSession'
import { advanceNeighboursTarget, createNeighboursQuizRun, createNeighboursQuizSession, createNeighboursRetryRun, getEligibleNeighboursTargetCountries, summarizeNeighboursRun, type NeighboursQuizRun, type NeighboursQuizSessionState } from './neighboursRun'

type QuizPhase = 'setup' | 'session' | 'results'

export type WorldCountriesQuizInitialScope =
  | { kind: 'world' }
  | { kind: 'continent'; continent: Continent }
type QuizType = 'capitals' | 'countries-from-capitals' | 'countries-from-flags' | 'flags-from-countries' | 'neighbours'

interface QuizTypeDefinition {
  label: string
  heading: string
  description: string
  emptyStateLabel: string
  skill?: PracticeQuizDirection
}

const QUIZ_TYPE_DEFINITIONS: Record<QuizType, QuizTypeDefinition> = {
  capitals: {
    label: 'Capitals',
    heading: 'Capitals quiz',
    description: 'Given a Country, type its Capital.',
    emptyStateLabel: 'Choose at least one Subregion',
    skill: 'country-to-capital',
  },
  'countries-from-capitals': {
    label: 'Countries from Capitals',
    heading: 'Countries from Capitals quiz',
    description: 'Given a Capital, type its Country.',
    emptyStateLabel: 'Choose at least one Subregion',
    skill: 'capital-to-country',
  },
  'countries-from-flags': {
    label: 'Countries from Flags',
    heading: 'Countries from Flags quiz',
    description: 'Given a flag, type its Country.',
    emptyStateLabel: 'Choose at least one Subregion',
    skill: 'flag-to-country',
  },
  'flags-from-countries': {
    label: 'Flags from Countries',
    heading: 'Flags from Countries quiz',
    description: 'Given a Country, select its flag.',
    emptyStateLabel: 'At least two distinct flags are needed',
    skill: 'country-to-flag',
  },
  neighbours: {
    label: 'Neighbours',
    heading: 'Neighbours quiz',
    description: 'Given a Country, name every Country that shares a land border with it.',
    emptyStateLabel: 'No eligible target Countries',
  },
}

const QUIZ_TYPES = Object.keys(QUIZ_TYPE_DEFINITIONS) as QuizType[]

interface ActiveRecallQuizRun {
  type: 'recall'
  run: PracticeQuizRun
  session: RecallSessionState<PracticeQuizDirection>
  answers: readonly PracticeRecallAnswer[]
}

interface ActiveNeighboursQuizRun {
  type: 'neighbours'
  run: NeighboursQuizRun
  session: NeighboursQuizSessionState
}

type ActiveQuizRun = ActiveRecallQuizRun | ActiveNeighboursQuizRun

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
  const quizSkill = QUIZ_TYPE_DEFINITIONS[quizType].skill
  const setupQuestionTargetCount = useMemo(() => {
    if (!quizSkill) return eligibleNeighboursTargetCountries.length
    if (quizSkill === 'flag-to-country' || quizSkill === 'country-to-flag') {
      return getEligiblePracticeFlagTargets(setupScopeCountries, activeCountries, quizSkill).length
    }
    return setupScopeCountries.length
  }, [activeCountries, eligibleNeighboursTargetCountries.length, quizSkill, setupScopeCountries])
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
    if (quizSkill) {
      const run = createPracticeQuizRun({ scopeCountries: setupScopeCountries, activeCountries, questionCount: normalizedQuestionCount, skill: quizSkill })
      if (!run) return
      setActiveRun({ type: 'recall', run, session: run.session, answers: [] })
    } else {
      const run = createNeighboursQuizRun({ scopeCountries: setupScopeCountries, activeCountries, questionCount: normalizedQuestionCount, fuzzyMatching: settings.worldCountriesFuzzyAnswerMatching })
      if (!run) return
      setActiveRun({ type: 'neighbours', run, session: createNeighboursQuizSession(run) })
    }
    setPhase('session')
    setHoveredGroupId(null)
  }, [activeCountries, normalizedQuestionCount, quizSkill, settings.worldCountriesFuzzyAnswerMatching, setupQuestionTargetCount, setupScopeCountries])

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

  const updateNeighboursSession = useCallback((session: NeighboursQuizSessionState) => {
    setActiveRun(current => current?.type === 'neighbours' ? { ...current, session } : current)
  }, [])

  const advanceNeighbours = useCallback(() => {
    setActiveRun(current => current?.type === 'neighbours'
      ? { ...current, session: advanceNeighboursTarget(current.session) }
      : current)
  }, [])

  useEffect(() => {
    if (phase !== 'session' || activeRun?.session.phase !== 'complete') return
    setPhase('results')
  }, [activeRun?.session.phase, phase])

  const retryMissed = useCallback(() => {
    if (!activeRun) return
    if (activeRun.type === 'recall') {
      const missedCountryIds = getPracticeMissedCountryIds(activeRun.run, activeRun.answers)
      if (missedCountryIds.length === 0) return
      const run = createPracticeQuizRetryRun(activeRun.run, missedCountryIds)
      if (!run) return
      setActiveRun({ type: 'recall', run, session: run.session, answers: [] })
    } else {
      const missedTargetIds = summarizeNeighboursRun(activeRun.run, activeRun.session).imperfectTargetIds
      const run = createNeighboursRetryRun(activeRun.run, missedTargetIds)
      if (!run) return
      setActiveRun({ type: 'neighbours', run, session: createNeighboursQuizSession(run) })
    }
    setPhase('session')
  }, [activeRun])

  const changeSetup = useCallback(() => {
    setActiveRun(null)
    setPhase('setup')
    setHoveredGroupId(null)
  }, [])

  if (phase === 'setup') return <QuizSetupPhase
    activeCountries={activeCountries}
    normalizedSelection={normalizedSelection}
    selectionMetadata={selectionMetadata}
    worldOrder={worldOrder}
    subregionOrder={subregionOrder}
    setupContinent={setupContinent}
    quizType={quizType}
    hoveredGroupId={hoveredGroupId}
    normalizedQuestionCount={normalizedQuestionCount}
    setupQuestionTargetCount={setupQuestionTargetCount}
    setupScopeCountryCount={setupScopeCountries.length}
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

  if (phase === 'session' && activeRun?.type === 'recall') return <RecallQuizSession run={activeRun.run} session={activeRun.session} fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching} correctCount={activeRun.answers.filter(answer => isPracticeRecallCorrect(answer.outcome)).length} onAnswer={submitAnswer} onAdvance={advanceQuiz} onExit={onExit} />
  if (phase === 'session' && activeRun?.type === 'neighbours') return <NeighboursQuizSession run={activeRun.run} session={activeRun.session} onSessionChange={updateNeighboursSession} onAdvance={advanceNeighbours} onExit={onExit} />
  if (phase === 'results' && activeRun?.type === 'recall') return <QuizResults run={activeRun.run} answers={activeRun.answers} onRetryMissed={retryMissed} onNewQuiz={startQuiz} onChangeSetup={changeSetup} />
  if (phase === 'results' && activeRun?.type === 'neighbours') return <NeighboursQuizResults run={activeRun.run} session={activeRun.session} onRetryMissed={retryMissed} onNewQuiz={startQuiz} onChangeSetup={changeSetup} />
  return null
}

function QuizSetupPhase({
  activeCountries, normalizedSelection, selectionMetadata, worldOrder, subregionOrder, setupContinent, quizType,
  hoveredGroupId, normalizedQuestionCount, setupQuestionTargetCount, setupScopeCountryCount,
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
  hoveredGroupId: string | null
  normalizedQuestionCount: PracticeQuestionCount
  setupQuestionTargetCount: number
  setupScopeCountryCount: number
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
  const rails = useMemo(() => ({
    left: <GeographySelectionRail level={setupContinent ? 'continent' : 'world'} setupContinent={setupContinent} selection={normalizedSelection} selectionMetadata={selectionMetadata} worldOrder={worldOrder} subregionOrder={subregionOrder} entries={activeCountries} hoveredGroupId={hoveredGroupId} onHoverGroup={onHoverGroup} onWorld={onWorld} onSelectContinent={onSelectContinent} onToggleContinent={onToggleContinent} onToggleWorld={onToggleWorld} onToggleSubregion={onToggleSubregion} onSelectEntireContinent={onSelectEntireContinent} headingId="world-countries-quiz-geography-heading" />,
    right: <QuizSetupControls quizType={quizType} onQuizTypeChange={onQuizTypeChange} questionCount={normalizedQuestionCount} targetCount={setupQuestionTargetCount} hasScope={setupScopeCountryCount > 0} onQuestionCountChange={onQuestionCountChange} canStart={setupQuestionTargetCount > 0} onStart={onStart} onExit={onExit} returnLabel={returnLabel} />,
    leftLabel: 'Geography',
    rightLabel: 'Quiz',
  }), [activeCountries, hoveredGroupId, normalizedQuestionCount, normalizedSelection, onExit, onHoverGroup, onQuestionCountChange, onQuizTypeChange, onSelectContinent, onSelectEntireContinent, onStart, onToggleContinent, onToggleSubregion, onToggleWorld, onWorld, quizType, returnLabel, selectionMetadata, setupContinent, setupQuestionTargetCount, setupScopeCountryCount, subregionOrder, worldOrder])
  useRails(rails)

  return <>{navigation}<section className="space-y-3 animate-fade-in" aria-labelledby="world-countries-quiz-heading">
    <div className="space-y-1 text-center"><p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">World Countries / Quiz</p><h1 id="world-countries-quiz-heading" className="text-2xl font-black text-zinc-100">{quizTypeDefinition.heading}</h1><p className="text-sm text-zinc-500">{quizTypeDefinition.description}</p></div>
    <GeographyOverviewMap level={setupContinent ? 'continent' : 'world'} continent={setupContinent ?? undefined} selectedSubregionIds={setupContinent ? normalizedSelection.subregionIds : undefined} hoveredGroupId={hoveredGroupId} onHoverGroup={onHoverGroup} onCountryClick={country => setupContinent ? onToggleSubregion(country.subregionId) : onSelectContinent(country.continent)} ariaLabel={setupContinent ? `${setupContinent} map for ${quizTypeDefinition.label} Quiz setup` : `World map for ${quizTypeDefinition.label} Quiz setup`} />
    <p className="px-1 text-xs text-zinc-500">{quizType === 'neighbours' ? setupQuestionTargetCount > 0 ? `${setupQuestionTargetCount} eligible target Countries` : 'No selected target Country has an active land-border neighbour' : setupScopeCountryCount > 0 ? `${setupScopeCountryCount} Countries in current scope` : 'Select at least one Subregion to begin'}</p>
  </section></>
}

function QuizSetupControls({ quizType, onQuizTypeChange, questionCount, targetCount, hasScope, onQuestionCountChange, canStart, onStart, onExit, returnLabel }: { quizType: QuizType; onQuizTypeChange: (value: QuizType) => void; questionCount: PracticeQuestionCount; targetCount: number; hasScope: boolean; onQuestionCountChange: (value: PracticeQuestionCount) => void; canStart: boolean; onStart: () => void; onExit?: () => void; returnLabel: string }) {
  const quizTypeDefinition = QUIZ_TYPE_DEFINITIONS[quizType]
  const startButtonLabel = canStart
    ? 'Start Quiz'
    : quizType === 'flags-from-countries' && !hasScope
      ? 'Choose at least one Subregion'
      : quizTypeDefinition.emptyStateLabel
  return <WorldCountriesPanel className="space-y-4" aria-labelledby="world-countries-quiz-controls-heading"><div><p className="text-xs font-semibold uppercase tracking-wider text-violet-400">Quiz</p><h2 id="world-countries-quiz-controls-heading" className="mt-1 text-lg font-bold text-zinc-100">Quiz type</h2></div><fieldset className="grid gap-2"><legend className="sr-only">Quiz type</legend>{QUIZ_TYPES.map(candidate => { const candidateDefinition = QUIZ_TYPE_DEFINITIONS[candidate]; return <label key={candidate} className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-3 text-sm font-semibold ${quizType === candidate ? 'border-cyan-500 bg-cyan-500/15 text-cyan-100' : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-cyan-600'}`}><input type="radio" name="world-countries-quiz-type" value={candidate} checked={quizType === candidate} onChange={() => onQuizTypeChange(candidate)} className="sr-only" />{candidateDefinition.label}</label> })}</fieldset><div><h3 className="text-sm font-semibold text-zinc-200">Question count</h3><fieldset className="mt-2 grid grid-cols-2 gap-2"><legend className="sr-only">Question count</legend>{PRACTICE_QUESTION_COUNTS.map(candidate => { const disabled = candidate !== 'all' && candidate > targetCount; return <label key={candidate} className={`flex cursor-pointer items-center justify-center rounded-lg border px-3 py-3 text-sm font-semibold ${questionCount === candidate ? 'border-cyan-500 bg-cyan-500/15 text-cyan-100' : 'border-zinc-800 bg-zinc-900 text-zinc-300'} ${disabled ? 'cursor-not-allowed opacity-40' : 'hover:border-cyan-600'}`}><input type="radio" name="world-countries-quiz-question-count" value={candidate} checked={questionCount === candidate} disabled={disabled} onChange={() => onQuestionCountChange(candidate)} className="sr-only" />{candidate === 'all' ? 'All' : candidate}</label> })}</fieldset></div><p className="text-xs leading-relaxed text-zinc-500">Quiz is Practice: it is randomized, finite, and does not record learner progress.</p><button type="button" disabled={!canStart} onClick={onStart} className="w-full rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40">{startButtonLabel}</button>{onExit && <button type="button" onClick={onExit} className="w-full rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">{returnLabel}</button>}</WorldCountriesPanel>
}

function sameIds(left: readonly SubregionId[], right: readonly SubregionId[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}
