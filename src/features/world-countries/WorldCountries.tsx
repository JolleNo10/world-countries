import { useCallback, useMemo, useState } from 'react'
import type { AnswerMode } from '@/core/types'
import { useSettings } from '@/app/settings/SettingsContext'
import type { Continent } from './data/countries'
import { countries } from './data/countries'
import { countryClassifications } from './data/countryClassification'
import { normalizeWorldCountriesIncludedEntityGroups, resolveCountrySet } from './geography/countrySet'
import { WorldCountriesDrill, type WorldCountriesDrillInitialScope } from '@/features/world-countries/drill/WorldCountriesDrill'
import { WorldCountriesFreeRecall } from '@/features/world-countries/freeRecall/WorldCountriesFreeRecall'
import { WorldCountriesToday } from '@/features/world-countries/today/WorldCountriesToday'
import type { WorldCountriesTodayNavigation } from '@/features/world-countries/today/WorldCountriesToday'
import { WorldCountriesQuiz, type WorldCountriesQuizInitialScope } from '@/features/world-countries/practice/WorldCountriesQuiz'
import { Playground } from './Playground'
import { WorldCountriesNavigation } from './WorldCountriesNavigation'
import { CountryPopulationProvider } from './CountryPopulationContext'
import type { WorldCountriesPracticeMode } from './practice/practiceModes'
import type { WorldCountriesSetupActivity } from './drill/setupActivity'

type WorldCountriesArea = 'home' | 'continent' | 'playground' | 'drill' | 'free-recall' | 'quiz'
type DrillEntry = {
  activity: WorldCountriesSetupActivity
  initialScope?: WorldCountriesDrillInitialScope
}

/** World Countries composition boundary for Home, geography hubs, Playground, and existing workflows. */
export function WorldCountries({ answerMode }: { answerMode: AnswerMode }) {
  const { settings } = useSettings()
  const [area, setArea] = useState<WorldCountriesArea>('home')
  const [continent, setContinent] = useState<Continent | null>(null)
  const [worldJourneyContinent, setWorldJourneyContinent] = useState<Continent | null>(null)
  const [drillEntry, setDrillEntry] = useState<DrillEntry | null>(null)
  const [quizEntry, setQuizEntry] = useState<WorldCountriesQuizInitialScope>({ kind: 'world' })
  const activeCountries = useMemo(
    () => resolveCountrySet(
      countries,
      countryClassifications,
      normalizeWorldCountriesIncludedEntityGroups(settings.worldCountriesIncludedEntityGroups),
    ),
    [settings.worldCountriesIncludedEntityGroups],
  )
  const goHome = useCallback(() => {
    setDrillEntry(null)
    setContinent(null)
    setWorldJourneyContinent(null)
    setArea('home')
  }, [])
  const goToContinent = useCallback((nextContinent: Continent, nextWorldJourneyContinent: Continent | null = worldJourneyContinent) => {
    setContinent(nextContinent)
    setWorldJourneyContinent(nextWorldJourneyContinent)
    setArea('continent')
  }, [worldJourneyContinent])
  const goToScope = useCallback(() => {
    setDrillEntry(null)
    setArea(continent ? 'continent' : 'home')
  }, [continent])
  const openPlayground = useCallback(() => setArea('playground'), [])
  const openFreeRecall = useCallback(() => setArea('free-recall'), [])
  const openQuiz = useCallback(() => {
    setQuizEntry(continent ? { kind: 'continent', continent } : { kind: 'world' })
    setArea('quiz')
  }, [continent])

  const openDrillEntry = useCallback((entry: DrillEntry) => {
    setDrillEntry(entry)
    setArea('drill')
  }, [])
  const openPractice = useCallback((mode: WorldCountriesPracticeMode) => {
    openDrillEntry({ activity: { kind: 'practice', mode } })
  }, [openDrillEntry])
  const openTodayNavigation = useCallback((navigation: WorldCountriesTodayNavigation) => {
    openDrillEntry({ activity: { kind: 'drill' }, initialScope: navigation.scope })
  }, [openDrillEntry])
  const homeNavigation = useMemo(() => <WorldCountriesNavigation destination="home" onHome={() => undefined} onPlayground={openPlayground} onQuiz={openQuiz} />, [openPlayground, openQuiz])
  const playgroundNavigation = useMemo(() => <WorldCountriesNavigation destination="playground" onHome={goToScope} onPlayground={() => undefined} onQuiz={openQuiz} />, [goToScope, openQuiz])
  const quizNavigation = useMemo(() => <WorldCountriesNavigation destination="quiz" onHome={goToScope} onPlayground={openPlayground} onQuiz={() => undefined} />, [goToScope, openPlayground])
  const exitDrillEntry = useCallback(() => {
    const parent = drillEntry?.activity.kind === 'practice' ? 'playground' : continent ? 'continent' : 'home'
    setDrillEntry(null)
    setArea(parent)
  }, [continent, drillEntry?.activity.kind])
  const returnLabel = `Back to ${continent ?? 'World'}`

  return (
    <CountryPopulationProvider countries={activeCountries}>
      {area === 'home' && <WorldCountriesToday answerMode={answerMode} navigation={homeNavigation} onNavigate={openTodayNavigation} onSelectContinent={goToContinent} />}
      {area === 'continent' && continent && <WorldCountriesToday answerMode={answerMode} continent={continent} worldJourneyContinent={worldJourneyContinent} navigation={homeNavigation} onNavigate={openTodayNavigation} onSelectContinent={goToContinent} onWorld={goHome} />}
      {area === 'playground' && <Playground navigation={playgroundNavigation} scopeLabel={continent ?? 'World'} scopeContinent={continent ?? undefined} onBack={goToScope} onOpenFreeRecall={openFreeRecall} onOpenPractice={openPractice} />}
      {area === 'drill' && <WorldCountriesDrill answerMode={answerMode} onExit={exitDrillEntry} returnLabel={drillEntry?.activity.kind === 'practice' ? 'Back to Playground' : returnLabel} initialActivity={drillEntry?.activity} initialScope={drillEntry?.initialScope} />}
      {area === 'free-recall' && <WorldCountriesFreeRecall answerMode={answerMode} onExit={() => setArea('playground')} returnLabel="Back to Playground" />}
      {area === 'quiz' && <WorldCountriesQuiz answerMode={answerMode} onExit={goToScope} returnLabel={returnLabel} initialScope={quizEntry} navigation={quizNavigation} />}
    </CountryPopulationProvider>
  )
}
