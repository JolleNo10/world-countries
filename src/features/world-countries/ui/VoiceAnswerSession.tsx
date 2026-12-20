import type { Country } from '../data/countries'
import { useCountryPopulation } from '../CountryPopulationContext'
import type { WorldCountriesAnswerKind } from './WorldCountriesAnswerSemantics'
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

const VoiceSession = createContext<[boolean, (value: boolean) => void] | null>(null)

const VoiceScope = createContext<readonly Country[]>([])

export function VoiceAnswerSession({ children, scope }: { children: ReactNode; scope: readonly Country[] }) {
  const state = useState(false)
  return (
    <VoiceSession.Provider value={state}>
      <VoiceScope.Provider value={scope}>{children}</VoiceScope.Provider>
    </VoiceSession.Provider>
  )
}

export function useVoiceSession() {
  const local = useState(false)
  return useContext(VoiceSession) ?? local
}

export function useVoiceHotwords(kind: WorldCountriesAnswerKind) {
  const scope = useContext(VoiceScope)
  const population = useCountryPopulation()
  return useMemo(() => buildVoiceVocabulary(scope, population, kind), [scope, population, kind])
}

function buildVoiceVocabulary(scope: readonly Country[], population: readonly Country[], kind: WorldCountriesAnswerKind) {
  const names = new Set(scope.map(country => country[kind]))
  // Widen small pools without using the current question or the remaining answers.
  if (names.size < 10) {
    const continents = new Set(scope.map(country => country.continent))
    for (const country of population) {
      if (continents.has(country.continent)) names.add(country[kind])
    }
    if (names.size < 10) {
      for (const country of population) names.add(country[kind])
    }
  }
  return { names, hotwords: [...names].sort().join(', ') }
}
