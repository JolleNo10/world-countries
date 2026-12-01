import { describe, expect, it } from 'vitest'
import { describeDrillSetupRun, deriveDrillSetupLaunchState } from './drillSetupScope'

describe('Drill setup run description', () => {
  it('names both core skills in order for the main Drill mode', () => {
    expect(describeDrillSetupRun({ activity: { kind: 'drill' }, mode: 'countries-capitals', order: 'random' }))
      .toBe('Location → Country, then Country → Capital · Random order')
  })

  it('names the single skill and the chosen order for a sub mode', () => {
    expect(describeDrillSetupRun({ activity: { kind: 'drill' }, mode: 'capitals', order: 'ordered' }))
      .toBe('Country → Capital · In order')
  })

  it('describes the selected Map Challenge cue without an order setting', () => {
    expect(describeDrillSetupRun({ activity: { kind: 'practice', mode: 'locate-countries' }, mode: 'countries', order: 'ordered' }))
      .toBe('Map Challenge · Country name')
    expect(describeDrillSetupRun({ activity: { kind: 'practice', mode: 'countries-from-capitals' }, mode: 'countries', order: 'random' }))
      .toBe('Map Challenge · Capital')
  })
})
describe('Flag cue setup eligibility', () => {
  it('disables launch when the resolved geography contains no eligible flag targets', () => {
    const state = deriveDrillSetupLaunchState({
      scopeSource: 'geography',
      selection: { subregionIds: ['western-europe'] },
      selectionCounts: { continents: 1, subregions: 1, countries: 2 },
      proficiencySelection: [],
      proficiencyScope: { counts: { weak: 0, developing: 0 }, countryIds: [], countries: [] },
      proficiencyLoading: false, entries: [], selectionMetadata: {}, worldOrder: ['Europe'],
      eligibleGeographyCountryCount: 0, eligibilityMessage: '2 Countries with indistinguishable flags excluded.',
    })
    expect(state.canStart).toBe(false)
    expect(state.noMatching).toBe(true)
    expect(state.eligibilityMessage).toContain('indistinguishable flags')
  })
})
