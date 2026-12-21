import { VoiceAnswerSession } from '../ui/VoiceAnswerSession'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnswerMode } from '@/core/types'
import { useSettings } from '@/app/settings/SettingsContext'
import type { Continent, CountryId } from '@/features/world-countries/data/countries'
import { getSubregionDefinition, type SubregionId } from '@/features/world-countries/data/subregions'
import { useCountryPopulation } from '@/features/world-countries/CountryPopulationContext'
import { useWorldCountriesGeographyRevision } from '@/features/world-countries/geography/geographyRefresh'
import { readWorldCountriesGeography } from '@/features/world-countries/geography/worldScope'
import { getAllSubregionLearningStates, useWorldCountriesSubregionLearningRevision } from '@/features/world-countries/learning/subregionLearningStore'
import { getPracticeModeInteraction, getPracticeModeSkill, type WorldCountriesPracticeMode } from '@/features/world-countries/practice/practiceModes'
import { recordCountryRecallAttempt } from '@/features/world-countries/learning/recallProgress'
import { DrillResults } from './DrillResults'
import { PracticeResults } from '@/features/world-countries/practice/PracticeResults'
import { PracticeSession, type PracticeSessionAnswer, type PracticeSessionInteraction } from '@/features/world-countries/practice/PracticeSession'
import { DrillSession } from './DrillSession'
import { DrillSetup } from './DrillSetup'
import type { WorldCountriesDrillMode } from './drillModes'
import type { WorldCountriesDrillOrder } from './drillOrder'
import type { WorldCountriesDrillInitialScope } from '../WorldCountriesDrillScope'
export type { WorldCountriesDrillInitialScope } from '../WorldCountriesDrillScope'
import { getCountriesForDrillSelectionInEffectiveOrder, getAllDrillSubregionIds, normalizeDrillSelection, selectAllDrillSubregions, type DrillSelectionMetadata, type WorldCountriesDrillSelection } from './drillSelection'
import { toggleWorldScope } from '@/features/world-countries/geography/subregionScope'
import {
  createDrillSession,
  getCurrentDrillStep,
  isDrillSessionCompatible,
  submitDrillStep,
  type DrillAnswerRecord,
  type DrillSessionState,
} from './drillSessionState'
import { loadDrillPreferences, saveDrillPreferences, type WorldCountriesDrillPreferences } from './drillPreferences'
import type { WorldCountriesDrillScopeSource, WorldCountriesProficiencySelection } from './drillProficiencyScope'
import { getRetryableFailedDrillCountryIds } from './drillResultSummary'
import { resolveDrillSessionLaunch, type WorldCountriesDrillSessionLaunch } from './drillSessionLaunch'
import type { WorldCountriesSetupActivity } from './setupActivity'

type DrillPhase = 'setup' | 'practice' | 'recall' | 'results'
type StartSessionOptions = {
  persistPreferences?: boolean
  interaction?: PracticeSessionInteraction
  activity?: 'drill' | 'practice'
  skills?: DrillAnswerRecord['skill'][]
  practiceMode?: WorldCountriesPracticeMode
  /** A transient Country subset for a retry; it never changes preferences. */
  countryIds?: readonly CountryId[]
}

type ActiveDrillRun = {
  runId: number
  session: DrillSessionState
  selection: WorldCountriesDrillSelection
  scopeLabel: string
  activity: 'drill' | 'practice'
  interaction: PracticeSessionInteraction
  practiceMode?: WorldCountriesPracticeMode
  answers: DrillAnswerRecord[]
}



/** Coordinator for shared geography setup, recorded Drill, and non-recording Practice. */
export function WorldCountriesDrill({ answerMode, onExit, returnLabel = 'Back to guided home', initialActivity = { kind: 'drill' }, initialScope }: { answerMode: AnswerMode; onExit?: () => void; returnLabel?: string; initialActivity?: WorldCountriesSetupActivity; initialScope?: WorldCountriesDrillInitialScope }) {
  const { settings } = useSettings()
  const activeCountries = useCountryPopulation()
  const geographyRevision = useWorldCountriesGeographyRevision()
  const learningRevision = useWorldCountriesSubregionLearningRevision()
  const selectionMetadata = useMemo<DrillSelectionMetadata>(() => {
    void geographyRevision
    return readWorldCountriesGeography(activeCountries).metadata
  }, [activeCountries, geographyRevision])
  const [preferences, setPreferences] = useState<WorldCountriesDrillPreferences>(() => {
    const loaded = loadDrillPreferences()
    if (initialScope?.kind === 'world') {
      return { ...loaded, subregionIds: selectAllDrillSubregions(activeCountries, selectionMetadata).subregionIds }
    }
    if (initialScope?.kind === 'continent') {
      return { ...loaded, subregionIds: getAllDrillSubregionIds(initialScope.continent, activeCountries, selectionMetadata) }
    }
    return initialScope?.kind === 'subregion'
      ? { ...loaded, subregionIds: [initialScope.subregionId] }
      : loaded
  })
  const [phase, setPhase] = useState<DrillPhase>('setup')
  const [practiceMode, setPracticeMode] = useState<WorldCountriesPracticeMode | null>(
    () => initialActivity.kind === 'practice' ? initialActivity.mode : null,
  )
  const [scopeSource, setScopeSource] = useState<WorldCountriesDrillScopeSource>('geography')
  const [proficiencySelection, setProficiencySelection] = useState<WorldCountriesProficiencySelection>([])
  /**
   * Geography and proficiency are alternative scope sources, so only the
   * active one contributes. Each keeps its own selection across a switch:
   * the explicit source control already says which one counts, and clearing
   * the other threw away work the learner had done.
   */
  const effectiveProficiencySelection = useMemo(
    () => scopeSource === 'proficiency' ? proficiencySelection : [],
    [scopeSource, proficiencySelection],
  )
  const isDrill = initialActivity.kind === 'drill'
  const currentActivity: WorldCountriesSetupActivity = isDrill
    ? { kind: 'drill' }
    : { kind: 'practice', mode: practiceMode ?? 'locate-countries' }

  const [setupContinent, setSetupContinent] = useState<Continent | null>(() => initialScope?.kind === 'continent' ? initialScope.continent : initialScope?.kind === 'subregion' ? getSubregionDefinition(initialScope.subregionId).continent : null)
  const [hoveredGroupId, setHoveredGroupId] = useState<string | null>(null)
  const [activeRun, setActiveRun] = useState<ActiveDrillRun | null>(null)
  const launchGeneration = useRef(0)
  const navigationGenerationRef = useRef<number | null>(null)
  const navigationTargetRef = useRef<(() => void) | null>(null)
  const activeRunRef = useRef<ActiveDrillRun | null>(null)
  const activeCountriesRef = useRef(activeCountries)
  activeCountriesRef.current = activeCountries
  const pendingWritesRef = useRef(new Set<Promise<void>>())
  const acceptedStepKeysRef = useRef(new Set<string>())
  const advancedStepKeysRef = useRef(new Set<string>())
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      activeRunRef.current = null
      launchGeneration.current += 1
    }
  }, [])
  const settleAcceptedWrites = useCallback(async () => {
    while (pendingWritesRef.current.size > 0) {
      await Promise.allSettled([...pendingWritesRef.current])
    }
  }, [])
  const navigateExternally = useCallback((navigate: (() => void) | undefined) => {
    if (!navigate) return
    if (navigationGenerationRef.current === launchGeneration.current && navigationTargetRef.current === navigate) return
    const generation = ++launchGeneration.current
    navigationGenerationRef.current = generation
    navigationTargetRef.current = navigate
    activeRunRef.current = null
    const publishNavigation = () => {
      if (!mountedRef.current || launchGeneration.current !== generation) return
      navigate()
    }
    if (pendingWritesRef.current.size === 0) {
      publishNavigation()
      return
    }
    void settleAcceptedWrites().then(publishNavigation)
  }, [settleAcceptedWrites])
  const effectivePreferences = useMemo(
    () => ({ ...normalizeDrillSelection(preferences, activeCountries, selectionMetadata), mode: preferences.mode, order: preferences.order }),
    [activeCountries, preferences, selectionMetadata],
  )
  useEffect(() => {
    if (sameSubregionSelection(preferences.subregionIds, effectivePreferences.subregionIds)) return
    setPreferences(effectivePreferences)
    saveDrillPreferences(effectivePreferences)
  }, [effectivePreferences, preferences.subregionIds])
  const geographicEntries = useMemo(
    () => getCountriesForDrillSelectionInEffectiveOrder(effectivePreferences, activeCountries, selectionMetadata),
    [activeCountries, effectivePreferences, selectionMetadata],
  )
  const sessionEntries = useMemo(
    () => activeRun
      ? activeRun.session.countryIds.map(countryId => activeCountries.find(country => country.id === countryId)).filter((country): country is typeof activeCountries[number] => country !== undefined)
      : geographicEntries,
    [activeCountries, activeRun, geographicEntries],
  )
  const activeRunMatchesPopulation = activeRun ? isDrillSessionCompatible(activeRun.session, activeCountries) : false
  const activeRunActivity = activeRun?.activity
  const activeRunMode = activeRun?.session.mode
  const activePracticeMode = activeRun?.practiceMode
  const learningStates = useMemo(() => {
    void learningRevision
    return getAllSubregionLearningStates(activeCountries)
  }, [activeCountries, learningRevision])
  useEffect(() => {
    if (phase !== 'recall' && phase !== 'practice' || !activeRun || activeRunMatchesPopulation) return
    activeRunRef.current = null
    launchGeneration.current += 1
    setActiveRun(null)
    setPhase('setup')
  }, [activeRun, activeRunMatchesPopulation, phase])

  const updatePreferences = useCallback((next: WorldCountriesDrillPreferences) => {
    launchGeneration.current += 1
    const normalized = {
      ...normalizeDrillSelection(next, activeCountries, selectionMetadata),
      mode: next.mode,
      order: next.order,
    }
    setPreferences(normalized)
    saveDrillPreferences(normalized)
  }, [activeCountries, selectionMetadata])

  const startSession = useCallback((startPreferences: WorldCountriesDrillPreferences, { persistPreferences = true, interaction = 'recall', activity = 'drill', skills, practiceMode, countryIds }: StartSessionOptions = {}) => {
    const generation = ++launchGeneration.current
    const applyLaunch = (launch: WorldCountriesDrillSessionLaunch | null) => {
      if (launchGeneration.current !== generation) return
      if (!launch || launch.activity === 'practice' && !launch.practiceMode) return
      if (persistPreferences) saveDrillPreferences(startPreferences)
      const run: ActiveDrillRun = {
        runId: generation,
        session: createDrillSession({
          mode: startPreferences.mode,
          ...(launch.skills ? { skills: launch.skills } : {}),
          countryIds: launch.countryIds,
          countryOrder: launch.countryOrder,
          randomizeSteps: launch.activity === 'drill' && startPreferences.order === 'random',
        }),
        selection: launch.selection,
        scopeLabel: launch.scopeLabel,
        activity: launch.activity,
        interaction: launch.interaction,
        ...(launch.practiceMode ? { practiceMode: launch.practiceMode } : {}),
        answers: [],
      }
      activeRunRef.current = run
      acceptedStepKeysRef.current.clear()
      advancedStepKeysRef.current.clear()
      setActiveRun(run)
      setPhase(launch.activity === 'practice' ? 'practice' : 'recall')
    }
    void (async () => {
      if (pendingWritesRef.current.size > 0) await settleAcceptedWrites()
      if (launchGeneration.current !== generation || !mountedRef.current) return
      const launch = resolveDrillSessionLaunch({
        startPreferences,
        activeCountries,
        proficiencySelection: effectiveProficiencySelection,
        interaction,
        activity,
        skills,
        practiceMode,
        countryIds,
        proficiencyContinent: setupContinent,
        selectionMetadata,
        learningStates,
      })
      if (launch instanceof Promise) void launch.then(applyLaunch)
      else applyLaunch(launch)
    })()
  }, [activeCountries, effectiveProficiencySelection, learningStates, selectionMetadata, setupContinent, settleAcceptedWrites])

  const startDrill = useCallback(() => startSession(effectivePreferences), [effectivePreferences, startSession])

  const startPractice = useCallback(() => {
    if (initialActivity.kind !== 'practice' || !practiceMode) return
    startSession(effectivePreferences, {
      persistPreferences: false,
      activity: 'practice',
      practiceMode,
      skills: [getPracticeModeSkill(practiceMode)],
      interaction: getPracticeModeInteraction(practiceMode),
    })
  }, [effectivePreferences, initialActivity.kind, practiceMode, startSession])

  const restart = useCallback(() => {
    if (!activeRunActivity) return
    if (activeRunActivity === 'practice') {
      if (!activePracticeMode) return
      if (initialActivity.kind !== 'practice') return
      startPractice()
    } else startDrill()
  }, [activePracticeMode, activeRunActivity, initialActivity, startDrill, startPractice])

  const retryFailedCountryIds = useMemo(() => {
    if (phase !== 'results' || activeRunActivity !== 'drill' || !activeRun) return []
    return getRetryableFailedDrillCountryIds(activeRun.answers, activeRun.session.countryIds, activeCountries.map(country => country.id))
  }, [activeCountries, activeRun, activeRunActivity, phase])

  const retryFailedCountries = useCallback(() => {
    if (!activeRunMode || retryFailedCountryIds.length === 0) return
    void startSession(
      { ...effectivePreferences, mode: activeRunMode },
      { persistPreferences: false, countryIds: retryFailedCountryIds },
    )
  }, [activeRunMode, effectivePreferences, retryFailedCountryIds, startSession])

  const answer = useCallback((record: DrillAnswerRecord, runId: number) => {
    const run = activeRunRef.current
    if (!run || run.runId !== runId || launchGeneration.current !== runId || run.activity !== 'drill' || !isDrillSessionCompatible(run.session, activeCountriesRef.current)) return
    const step = getCurrentDrillStep(run.session)
    const stepKey = step ? `${step.countryId}-${step.skill}` : null
    if (!stepKey || stepKey !== `${record.countryId}-${record.skill}`) return
    const acceptedKey = `${runId}:${stepKey}`
    if (acceptedStepKeysRef.current.has(acceptedKey)) return
    acceptedStepKeysRef.current.add(acceptedKey)
    const updatedRun = { ...run, answers: [...run.answers, record] }
    activeRunRef.current = updatedRun
    setActiveRun(updatedRun)
    if (record.assisted) return
    const write = recordCountryRecallAttempt(record.countryId, record.skill, {
      at: record.at,
      ok: record.correct,
      ms: record.ms,
      evidenceKind: record.evidenceKind ?? 'recall',
      attemptType: 'drill',
    }).catch(() => undefined).then(() => undefined).finally(() => {
      pendingWritesRef.current.delete(write)
    })
    pendingWritesRef.current.add(write)
  }, [])

  const answerPractice = useCallback((record: PracticeSessionAnswer, runId: number) => {
    const run = activeRunRef.current
    if (!run || run.runId !== runId || launchGeneration.current !== runId || run.activity !== 'practice' || !isDrillSessionCompatible(run.session, activeCountriesRef.current)) return
    const practiceRecord: DrillAnswerRecord = {
      ...record,
      at: Date.now(),
      ms: 0,
      evidenceKind: run.interaction === 'location-click' ? 'recognition' : 'recall',
    }
    const updatedRun = { ...run, answers: [...run.answers, practiceRecord] }
    activeRunRef.current = updatedRun
    setActiveRun(updatedRun)
  }, [])

  const continuePractice = useCallback((correct: boolean, runId: number) => {
    const run = activeRunRef.current
    if (!run || run.runId !== runId || launchGeneration.current !== runId || run.activity !== 'practice' || !isDrillSessionCompatible(run.session, activeCountriesRef.current)) return
    const result = submitDrillStep(run.session, correct)
    const updatedRun = { ...run, session: result.state }
    activeRunRef.current = updatedRun
    setActiveRun(updatedRun)
    if (result.completedNow) setPhase('results')
  }, [])

  const continueSession = useCallback((correct: boolean, runId: number, stepKey: string) => {
    const run = activeRunRef.current
    if (!run || run.runId !== runId || launchGeneration.current !== runId || run.activity !== 'drill' || !isDrillSessionCompatible(run.session, activeCountriesRef.current)) return
    const step = getCurrentDrillStep(run.session)
    if (!step || `${step.countryId}-${step.skill}` !== stepKey) return
    const acceptedKey = `${runId}:${stepKey}`
    if (!acceptedStepKeysRef.current.has(acceptedKey) || advancedStepKeysRef.current.has(acceptedKey)) return
    advancedStepKeysRef.current.add(acceptedKey)
    const result = submitDrillStep(run.session, correct)
    const updatedRun = { ...run, session: result.state }
    activeRunRef.current = updatedRun
    setActiveRun(updatedRun)
    if (result.completedNow) {
      void settleAcceptedWrites().then(() => {
        if (!mountedRef.current || launchGeneration.current !== runId || activeRunRef.current?.runId !== runId || !isDrillSessionCompatible(activeRunRef.current.session, activeCountriesRef.current)) return
        setPhase('results')
      })
    }
  }, [settleAcceptedWrites])

  const returnToSetup = useCallback(() => {
    launchGeneration.current += 1
    activeRunRef.current = null
    setActiveRun(null)
    setPhase('setup')
    setHoveredGroupId(null)
  }, [])
  const exitActiveRun = useCallback((expectedRunId: number) => {
    const run = activeRunRef.current
    if (!run || run.runId !== expectedRunId || launchGeneration.current !== expectedRunId || !isDrillSessionCompatible(run.session, activeCountriesRef.current)) return
    const exitGeneration = ++launchGeneration.current
    activeRunRef.current = null
    setPhase('setup')
    void settleAcceptedWrites().then(() => {
      if (!mountedRef.current || launchGeneration.current !== exitGeneration) return
      if (onExit) {
        navigateExternally(onExit)
        return
      }
      returnToSetup()
    })
  }, [navigateExternally, onExit, returnToSetup, settleAcceptedWrites])

  const selectContinent = useCallback((continent: Continent) => {
    launchGeneration.current += 1
    setSetupContinent(continent)
    setHoveredGroupId(null)
  }, [])

  const goToWorld = useCallback(() => {
    launchGeneration.current += 1
    setSetupContinent(null)
    setHoveredGroupId(null)
  }, [])
  const handleScopeSourceChange = useCallback((source: WorldCountriesDrillScopeSource) => {
    launchGeneration.current += 1
    setScopeSource(source)
  }, [])
  const handleSelectionChange = useCallback((selection: WorldCountriesDrillSelection) => {
    updatePreferences({ ...selection, mode: preferences.mode, order: preferences.order })
  }, [preferences.mode, preferences.order, updatePreferences])
  const toggleWorld = useCallback(() => {
    updatePreferences({ ...toggleWorldScope(effectivePreferences, activeCountries, selectionMetadata), mode: preferences.mode, order: preferences.order })
  }, [activeCountries, effectivePreferences, preferences.mode, preferences.order, selectionMetadata, updatePreferences])
  const handleProficiencySelectionChange = useCallback((selection: WorldCountriesProficiencySelection) => {
    launchGeneration.current += 1
    setProficiencySelection(selection)
  }, [])
  const handleModeChange = useCallback((mode: WorldCountriesDrillMode) => updatePreferences({ ...preferences, mode }), [preferences, updatePreferences])
  const handleOrderChange = useCallback((order: WorldCountriesDrillOrder) => updatePreferences({ ...preferences, order }), [preferences, updatePreferences])
  const handlePracticeModeChange = useCallback((nextMode: WorldCountriesPracticeMode) => {
    launchGeneration.current += 1
    setPracticeMode(nextMode)
  }, [])
  if ((phase === 'recall' || phase === 'practice') && activeRun && activeRunRef.current?.runId === activeRun.runId && launchGeneration.current === activeRun.runId && activeRunMatchesPopulation) {
    if (activeRun.activity === 'practice') {
      return <VoiceAnswerSession scope={geographicEntries}><PracticeSession answerMode={answerMode} fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching} state={activeRun.session} interaction={activeRun.interaction} learningStates={learningStates} proficiencySelection={effectiveProficiencySelection} selection={activeRun.selection} scopeLabel={activeRun.scopeLabel} entries={sessionEntries} activeCountries={activeCountries} onAnswer={record => answerPractice(record, activeRun.runId)} onContinue={correct => continuePractice(correct, activeRun.runId)} onExit={() => exitActiveRun(activeRun.runId)} /></VoiceAnswerSession>
    }
    return <VoiceAnswerSession scope={geographicEntries}><DrillSession answerMode={answerMode} fuzzyMatching={settings.worldCountriesFuzzyAnswerMatching} state={activeRun.session} selection={activeRun.selection} scopeLabel={activeRun.scopeLabel} entries={sessionEntries} proficiencySelection={effectiveProficiencySelection} onAnswer={record => answer(record, activeRun.runId)} onContinueStep={(correct, stepKey) => continueSession(correct, activeRun.runId, stepKey)} onExit={() => exitActiveRun(activeRun.runId)} /></VoiceAnswerSession>
  }

  if (phase === 'results' && activeRun && activeRunRef.current?.runId === activeRun.runId && launchGeneration.current === activeRun.runId) {
    if (activeRun.activity === 'practice') return <PracticeResults scopeCountries={sessionEntries} answers={activeRun.answers} onAgain={restart} onChangeSetup={returnToSetup} />
    return <DrillResults mode={activeRun.session.mode} scopeCountries={sessionEntries} answers={activeRun.answers} retryFailedCountryCount={retryFailedCountryIds.length} onRetryFailedCountries={retryFailedCountries} onAgain={restart} onChangeSetup={returnToSetup} />
  }

  return <DrillSetup
    key={setupContinent ?? 'world'}
    level={setupContinent ? 'continent' : 'world'}
    setupContinent={setupContinent}
    selection={effectivePreferences}
    mode={effectivePreferences.mode}
    order={effectivePreferences.order}
    activity={currentActivity}
    onPracticeModeChange={handlePracticeModeChange}
    scopeSource={scopeSource}
    onScopeSourceChange={handleScopeSourceChange}
    proficiencySelection={proficiencySelection}
    learningStates={learningStates}
    hoveredGroupId={hoveredGroupId}
    onHoverGroup={setHoveredGroupId}
    onSelectionChange={handleSelectionChange}
    onProficiencySelectionChange={handleProficiencySelectionChange}
    onModeChange={handleModeChange}
    onOrderChange={handleOrderChange}
    onStart={isDrill ? startDrill : startPractice}
    onWorld={goToWorld}
    onExit={onExit ? () => navigateExternally(onExit) : undefined}
    returnLabel={returnLabel}
    onSelectContinent={selectContinent}
    onToggleWorld={toggleWorld}
    selectionMetadata={selectionMetadata}
    entries={activeCountries}
  />
}

function sameSubregionSelection(left: readonly SubregionId[], right: readonly SubregionId[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}
