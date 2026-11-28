import { describe, expect, it } from 'vitest'
import { COUNTRY_RECORDS, countries } from './countries'
import { getSubregionDefinition } from './subregions'

const knownIdentityByCountry = {
  Pakistan: 'PK',
  India: 'IN',
  Maldives: 'MV',
  Myanmar: 'MM',
} as const

describe('canonical Country identity', () => {
  it('keeps known stable IDs attached to their Country records', () => {
    const recordsByCountry = new Map(COUNTRY_RECORDS.map(record => [record.country, record] as const))

    for (const [countryName, expectedId] of Object.entries(knownIdentityByCountry)) {
      expect(recordsByCountry.get(countryName)?.id).toBe(expectedId)
    }
  })

  it('authors explicit Subregion identity while preserving canonical Country order', () => {
    expect(COUNTRY_RECORDS).toHaveLength(200)
    expect(COUNTRY_RECORDS.every(record => 'subregionId' in record)).toBe(true)
    expect(COUNTRY_RECORDS.every(record => !('continent' in record) && !('subregion' in record))).toBe(true)
    expect(countries.map(({ id, country }) => [id, country])).toEqual(
      COUNTRY_RECORDS.map(({ id, country }) => [id, country]),
    )
  })

  it('derives runtime Subregion labels and Continents from authored IDs', () => {
    for (const [index, record] of COUNTRY_RECORDS.entries()) {
      const definition = getSubregionDefinition(record.subregionId)
      expect(countries[index]).toMatchObject({
        id: record.id,
        subregionId: record.subregionId,
        subregion: definition.label,
        continent: definition.continent,
      })
    }
  })

  it('has a complete, unique stable-ID population', () => {
    const ids = countries.map(country => country.id)

    expect(countries).toHaveLength(200)
    expect(ids.every(id => id.trim().length > 0)).toBe(true)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('preserves identity when canonical records are reordered', () => {
    const reordered = [...countries].reverse()

    for (const [countryName, expectedId] of Object.entries(knownIdentityByCountry)) {
      expect(reordered.find(country => country.country === countryName)?.id).toBe(expectedId)
    }
  })
})
