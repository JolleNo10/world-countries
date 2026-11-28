import { describe, expect, it, vi } from 'vitest'
import { countries, type Country } from '@/features/world-countries/data/countries'
import {
  createContinentHoverGroups,
  createCountryOrderLabels,
  createCountryColors,
  createCountryInnerGlowsById,
  createCountryPatternsById,
  createSubregionHoverGroups,
  findUnresolvedCountries,
  getContinentHoverGroupId,
  getSubregionHoverGroupId,
  resolveCountryIdsToSvgIds,
  resolveCountryToSvgIds,
  resolveSvgIdsOutsideCountryPopulation,
  sortCountriesByMapPosition,
  sortSubregionsByMapPosition,
} from './geographyMapAdapter'
import * as subregions from '@/features/world-countries/data/subregions'
import { SUBREGION_DEFINITIONS, getSubregionDefinition } from '@/features/world-countries/data/subregions'
import { getContinents } from '@/features/world-countries/geography/queries'

const norway = countries.find(country => country.id === 'NO') as Country
const sweden = countries.find(country => country.id === 'SE') as Country
const unitedStates = countries.find(country => country.id === 'US') as Country
const unitedKingdom = countries.find(country => country.id === 'GB') as Country

describe('World Countries geography map adapter', () => {
  it('resolves domain names to asset-specific SVG IDs', () => {
    expect(resolveCountryToSvgIds(norway, ['Norway'])).toEqual(['Norway'])
    expect(resolveCountryToSvgIds(unitedStates, ['United_States_of_America'])).toEqual(['United_States_of_America'])
    expect(resolveCountryToSvgIds(unitedKingdom, ['England', 'Scotland', 'Wales'])).toEqual([
      'England', 'Scotland', 'Wales',
    ])
    expect(resolveCountryIdsToSvgIds(['NO', 'SE'], [norway, sweden], ['Norway', 'Sweden'])).toEqual(['Norway', 'Sweden'])
  })

  it('identifies canonical and map-only SVG geometry outside a Country population', () => {
    expect(resolveSvgIdsOutsideCountryPopulation(
      [norway],
      ['Norway', 'France', 'MapOnly_Territory'],
    )).toEqual(['France', 'MapOnly_Territory'])
  })

  it('preserves canonical hover group IDs for every Continent and Subregion', () => {
    expect(getContinents().map(getContinentHoverGroupId)).toEqual([
      'continent-europe',
      'continent-asia',
      'continent-oceania',
      'continent-africa',
      'continent-north-america',
      'continent-south-america',
    ])
    expect(SUBREGION_DEFINITIONS.map(definition => getSubregionHoverGroupId(definition.id))).toEqual([
      'subregion-central-africa',
      'subregion-east-africa',
      'subregion-indian-ocean',
      'subregion-north-africa',
      'subregion-southern-africa',
      'subregion-west-africa',
      'subregion-caucasus',
      'subregion-central-asia',
      'subregion-east-asia',
      'subregion-south-asia',
      'subregion-southeast-asia',
      'subregion-west-asia',
      'subregion-balkans',
      'subregion-central-europe',
      'subregion-eastern-europe',
      'subregion-northern-europe',
      'subregion-southern-europe',
      'subregion-western-europe',
      'subregion-caribbean',
      'subregion-central-america',
      'subregion-northern-america',
      'subregion-australia-new-zealand',
      'subregion-melanesia',
      'subregion-micronesia',
      'subregion-polynesia',
      'subregion-andean-countries',
      'subregion-eastern-south-america',
      'subregion-northern-south-america',
      'subregion-southern-cone',
    ])
  })

  it('groups Countries by stable Subregion ID when its registry label changes', () => {
    const definition = subregions.getSubregionDefinition('northern-europe')
    const alternateDefinition = {
      ...definition,
      label: 'Alternate display label' as typeof definition.label,
    } as typeof definition
    const getDefinitionSpy = vi.spyOn(subregions, 'getSubregionDefinition')
      .mockReturnValue(alternateDefinition)

    try {
      expect(alternateDefinition.label).toBe('Alternate display label')
      expect(createSubregionHoverGroups('Europe', [norway], ['Norway'])).toEqual([
        { id: 'subregion-northern-europe', countryIds: ['Norway'] },
      ])
    } finally {
      getDefinitionSpy.mockRestore()
    }
  })

  it('derives hover groups and learned colors from domain records', () => {
    expect(getContinentHoverGroupId('North America')).toBe('continent-north-america')
    expect(getSubregionHoverGroupId('northern-europe')).toBe('subregion-northern-europe')
    expect(createContinentHoverGroups([norway], ['Norway'])).toEqual([
      { id: 'continent-europe', countryIds: ['Norway'] },
    ])
    expect(createSubregionHoverGroups('Europe', [norway], ['Norway'])).toEqual([
      { id: 'subregion-northern-europe', countryIds: ['Norway'] },
    ])
    expect(createCountryColors([norway], ['NO'], ['Norway'], '#22c55e')).toEqual([
      ['Norway', '#22c55e'],
    ])
  })


  it('translates Country-ID inner glows to normal and multipart SVG IDs without interpreting them', () => {
    const glow = { color: '#769A70', edgeIntensity: 111, fadeLength: 10, fadeBody: 31, edgeConcentration: 79 }
    expect(createCountryInnerGlowsById([norway], new Map([['NO', glow]]), ['Norway'])).toEqual([
      ['Norway', glow],
    ])
    expect(createCountryInnerGlowsById([unitedKingdom], new Map([['GB', glow]]), ['England', 'Scotland', 'Wales'])).toEqual([
      ['England', glow], ['Scotland', glow], ['Wales', glow],
    ])
    expect(createCountryInnerGlowsById([norway], new Map([['NO', glow]]), ['Norway', 'Norway_wrap'])).toEqual([
      ['Norway', glow],
    ])
    expect(createCountryInnerGlowsById([norway], new Map([['SE', glow]]), ['Norway'])).toEqual([])
  })

  it('translates patterns to every multipart SVG ID', () => {
    const pattern = { kind: 'crosshatch' as const, baseColor: '#52525b', lineColor: '#918779' }
    expect(createCountryPatternsById([unitedKingdom], new Map([['GB', pattern]]), ['England', 'Scotland', 'Wales'])).toEqual([
      ['England', pattern], ['Scotland', pattern], ['Wales', pattern],
    ])
  })

  it('derives 1-based temporary labels from the supplied Country order', () => {
    const sweden = countries.find(country => country.id === 'SE') as Country
    expect(createCountryOrderLabels([norway, sweden], ['Norway', 'Sweden'])).toEqual({
      Norway: '1. Norway',
      Sweden: '2. Sweden',
    })
    expect(createCountryOrderLabels([sweden, norway], ['Norway', 'Sweden'])).toEqual({
      Sweden: '1. Sweden',
      Norway: '2. Norway',
    })
  })

  it('sorts countries by their map label position and preserves unresolved order', () => {
    const markup = `
      <svg xmlns="http://www.w3.org/2000/svg">
        <g><path id="Norway"/><text id="Norway_label" x="20"/></g>
        <g><path id="Sweden"/><text id="Sweden_label" x="80"/></g>
      </svg>`

    expect(sortCountriesByMapPosition([unitedKingdom, sweden, norway], markup).map(country => country.id))
      .toEqual(['NO', 'SE', 'GB'])
  })

  it('sorts subregions by the mean map position of their members and trails unpositioned ones', () => {
    const france = countries.find(country => country.id === 'FR') as Country
    const markup = `
      <svg xmlns="http://www.w3.org/2000/svg">
        <g><path id="France"/><text id="France_label" x="20"/></g>
        <g><path id="Norway"/><text id="Norway_label" x="80"/></g>
      </svg>`
    const northern = getSubregionDefinition('northern-europe')
    const western = getSubregionDefinition('western-europe')
    const southern = getSubregionDefinition('southern-europe')

    expect(
      sortSubregionsByMapPosition([northern, southern, western], markup, [norway, france])
        .map(subregion => subregion.id),
    ).toEqual(['western-europe', 'northern-europe', 'southern-europe'])
  })

  it('reports unresolved domain records instead of silently inventing membership', () => {
    expect(findUnresolvedCountries([norway], ['Missing'])).toHaveLength(1)
  })
})
