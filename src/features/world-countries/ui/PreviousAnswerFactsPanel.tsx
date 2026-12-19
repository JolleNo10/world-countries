import { useState } from 'react'
import { countries, type CountryId } from '@/features/world-countries/data/countries'
import { getCountryFacts, type CountryFactCategory } from '@/features/world-countries/data/countryFacts'
import { CountryFlag } from './CountryFlag'
import { WorldCountriesPanel } from './WorldCountriesPanel'

export interface PreviousAnswerReference {
  countryId: CountryId
  category: CountryFactCategory
  occurrence: number
}

const CATEGORIES: readonly { id: CountryFactCategory; label: string }[] = [
  { id: 'country', label: 'Country' },
  { id: 'capital', label: 'Capital' },
  { id: 'flag', label: 'Flag' },
]

export function PreviousAnswerFactsPanel({ previousAnswer }: {
  previousAnswer: PreviousAnswerReference
}) {
  const [expanded, setExpanded] = useState(false)
  const country = countries.find(entry => entry.id === previousAnswer.countryId)
  if (!country) return null

  const answerTitle = previousAnswer.category === 'capital' ? country.capital : country.country
  const additionalFacts = CATEGORIES.flatMap(category => {
    const facts = getCountryFacts(country.id, category.id)
    return facts.slice(category.id === previousAnswer.category ? 1 : 0).map(fact => ({ ...fact, category }))
  })
  const primaryFact = getCountryFacts(country.id, previousAnswer.category)[0]
  if (!primaryFact) return null

  return (
    <WorldCountriesPanel className="space-y-3" aria-labelledby="world-countries-previous-answer-heading">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Previous answer</p>
        <h2 id="world-countries-previous-answer-heading" className="mt-1 text-lg font-bold text-zinc-100">{answerTitle}</h2>
        {previousAnswer.category === 'capital' && <p className="mt-1 text-sm text-zinc-400">Capital of {country.country}</p>}
      </div>
      {previousAnswer.category === 'flag' && (
        <CountryFlag countryId={country.id} alt={`Flag of ${country.country}`} className="h-12 w-20" />
      )}
      <p className="text-sm leading-relaxed text-zinc-300">{primaryFact.text}</p>
      <a href={primaryFact.source.url} target="_blank" rel="noreferrer" className="inline-block text-xs text-cyan-400 underline decoration-cyan-800 underline-offset-2 hover:text-cyan-300">
        Source: {primaryFact.source.title}
      </a>
      {additionalFacts.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(value => !value)}
            className="rounded-md text-sm font-semibold text-cyan-300 underline decoration-cyan-800 underline-offset-4 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            {expanded ? 'Show less' : 'More facts'}
          </button>
          {expanded && (
            <div className="space-y-3 border-t border-zinc-800 pt-3">
              {CATEGORIES.map(category => {
                const facts = getCountryFacts(country.id, category.id)
                  .slice(category.id === previousAnswer.category ? 1 : 0)
                if (!facts.length) return null
                return (
                  <section key={category.id} aria-label={`${category.label} facts`} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">{category.label}</h3>
                    {facts.map((fact, index) => (
                      <div key={`${category.id}-${index}`} className="text-sm leading-relaxed text-zinc-300">
                        <p>{fact.text}</p>
                        <a href={fact.source.url} target="_blank" rel="noreferrer" className="text-xs text-cyan-400 underline decoration-cyan-800 underline-offset-2 hover:text-cyan-300">
                          Source: {fact.source.title}
                        </a>
                      </div>
                    ))}
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}
    </WorldCountriesPanel>
  )
}