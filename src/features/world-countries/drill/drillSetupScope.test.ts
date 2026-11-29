import { describe, expect, it } from 'vitest'
import { describeDrillSetupRun } from './drillSetupScope'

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