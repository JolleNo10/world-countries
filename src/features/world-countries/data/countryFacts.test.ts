import { describe, expect, it } from 'vitest'
import { COUNTRY_RECORDS } from './countries'
import rawCountryFacts from './countryFacts.json'
import { getCountryFacts } from './countryFacts'

const factCountryIds = Object.keys(rawCountryFacts.countries)
const canonicalCountryIds = COUNTRY_RECORDS.map(country => country.id)

describe('bundled country facts', () => {
  it('covers each canonical CountryId exactly once with all three fact categories', () => {
    expect(new Set(factCountryIds).size).toBe(factCountryIds.length)
    expect(factCountryIds).toHaveLength(canonicalCountryIds.length)
    expect([...factCountryIds].sort()).toEqual([...canonicalCountryIds].sort())

    for (const countryId of canonicalCountryIds) {
      for (const category of ['country', 'capital', 'flag'] as const) {
        const facts = getCountryFacts(countryId, category)
        expect(facts.length, `${countryId} ${category} facts`).toBeGreaterThan(0)
        for (const fact of facts) {
          expect(fact.text.trim()).not.toBe('')
          expect(fact.source.title.trim()).not.toBe('')
          expect(fact.source.url.trim()).not.toBe('')
        }
      }
    }
  })
})