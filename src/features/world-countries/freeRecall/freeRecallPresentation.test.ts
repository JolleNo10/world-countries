import { describe, expect, it } from 'vitest'
import { FREE_RECALL_MODE_DEFINITIONS, getFreeRecallModeDescription, getFreeRecallModeLabel } from './freeRecallPresentation'

describe('World Countries Free Recall presentation', () => {
  it('exposes exactly the two supported unordered recall modes', () => {
    expect(FREE_RECALL_MODE_DEFINITIONS.map(mode => mode.id)).toEqual(['countries', 'countries-capitals'])
  })

  it('describes the Capital phase without exposing assistance settings', () => {
    expect(getFreeRecallModeLabel('countries')).toBe('Countries')
    expect(getFreeRecallModeLabel('countries-capitals')).toBe('Countries + Capitals')
    expect(getFreeRecallModeDescription('countries-capitals')).toContain('Capital')
  })
})
