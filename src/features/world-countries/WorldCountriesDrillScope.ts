import type { Continent } from './data/countries'
import type { SubregionId } from './data/subregions'

/** Initial geographic breadth for recorded Drill and its Home contextual entry. */
export type WorldCountriesDrillInitialScope =
  | { kind: 'world' }
  | { kind: 'continent'; continent: Continent }
  | { kind: 'subregion'; subregionId: SubregionId }