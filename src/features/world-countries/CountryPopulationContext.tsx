import { createContext, useContext, type ReactNode } from 'react'
import { countries, type Country } from './data/countries'

const CountryPopulationContext = createContext<readonly Country[]>(countries)

export function CountryPopulationProvider({
  countries: activeCountries,
  children,
}: {
  countries: readonly Country[]
  children: ReactNode
}) {
  return (
    <CountryPopulationContext.Provider value={activeCountries}>
      {children}
    </CountryPopulationContext.Provider>
  )
}

/** Read the shell-resolved active population; direct consumers fall back to canonical data. */
export function useCountryPopulation(): readonly Country[] {
  return useContext(CountryPopulationContext)
}
