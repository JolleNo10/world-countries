// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest'
import africaSvg from '@/features/world-countries/maps/assets/MapChart_Map_Africa.svg?raw'
import americaSvg from '@/features/world-countries/maps/assets/MapChart_Map_America.svg?raw'
import asiaSvg from '@/features/world-countries/maps/assets/MapChart_Map_Asia.svg?raw'
import europeSvg from '@/features/world-countries/maps/assets/MapChart_Map_Europe.svg?raw'
import oceaniaSvg from '@/features/world-countries/maps/assets/MapChart_Map_Oceania.svg?raw'
import { SvgMapController } from '@/features/world-countries/maps/SvgMapController'
import { countries, type Continent } from '@/features/world-countries/data/countries'
import { getContinents, getCountriesForContinent } from '@/features/world-countries/geography/queries'
import { findUnresolvedCountries } from './geographyMapAdapter'
import { getContinentMapDefinition, WORLD_MAP_DEFINITION } from './mapDefinitions'

const controllers: SvgMapController[] = []

afterEach(() => {
  while (controllers.length) controllers.pop()?.destroy()
  document.body.replaceChildren()
})

describe('World Countries map definitions', () => {
  it('keeps the World definition explicit and in canonical Continent order', () => {
    expect(WORLD_MAP_DEFINITION).toMatchObject({
      id: 'world',
      label: 'World',
      domainContinents: getContinents(),
      zoomPadding: 40,
    })
  })

  it.each([
    ['Africa', 'africa'],
    ['Asia', 'asia'],
    ['Europe', 'europe'],
    ['North America', 'america'],
    ['South America', 'america'],
    ['Oceania', 'oceania'],
  ] as const)('resolves %s to its existing regional map', (continent, mapId) => {
    expect(getContinentMapDefinition(continent).id).toBe(mapId)
  })

  it('shares one map definition for North and South America', () => {
    expect(getContinentMapDefinition('North America')).toBe(getContinentMapDefinition('South America'))
  })

  it('falls back to the World definition when no regional map applies', () => {
    expect(getContinentMapDefinition('Atlantis' as Continent)).toBe(WORLD_MAP_DEFINITION)
  })

  it.each([
    ['Africa', africaSvg],
    ['Asia', asiaSvg],
    ['Europe', europeSvg],
    ['North America', americaSvg],
    ['South America', americaSvg],
    ['Oceania', oceaniaSvg],
  ] as const)('resolves every %s domain record against its registered asset', async (continent, markup) => {
    const definition = getContinentMapDefinition(continent as Continent)
    const mount = document.createElement('div')
    document.body.append(mount)
    const controller = new SvgMapController(mount)
    controllers.push(controller)
    const discovered = await controller.load({ markup })
    const unresolved = findUnresolvedCountries(
      getCountriesForContinent(continent, countries),
      discovered.map(country => country.id),
    )
    const unresolvedNames = unresolved.map(item => item.country.country)
    const expectedUnresolved = continent === 'Oceania' ? ['Cook Islands', 'Niue'] : []
    const expectedMapId = continent === 'North America' || continent === 'South America' ? 'america' : continent.toLowerCase()
    expect(definition.id).toBe(expectedMapId)
    expect(unresolvedNames, unresolvedNames.join(', ')).toEqual(expectedUnresolved)

    const highlighted = controller.setHighlighted(discovered.map(country => country.id))
    expect(highlighted).toEqual({
      activeIds: discovered.map(country => country.id),
      unknownIds: [],
    })
    for (const country of discovered) {
      const path = mount.querySelector<SVGPathElement>('path[id="' + country.pathId + '"]')
      expect(path?.getAttribute('id')).toBe(country.pathId)
      expect(path?.style.getPropertyValue('fill')).toBe('#0891b2')
    }
  })
})
