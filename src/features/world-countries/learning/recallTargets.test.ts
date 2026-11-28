import { describe, expect, it } from 'vitest'
import { CORE_RECALL_SKILLS, CURRICULUM_RECALL_SKILLS, getRecallSkillCategory, parseRecallTargetId, recallTargetIdFor } from './recallTargets'

describe('World Countries recall targets', () => {
  it('centralizes stable Country + skill identities', () => {
    expect(recallTargetIdFor('NO', 'location-to-country')).toBe('world-countries:location-to-country:NO')
    expect(recallTargetIdFor('NO', 'country-to-capital')).not.toBe(recallTargetIdFor('NO', 'capital-to-country'))
  })

  it('keeps all atomic IDs stable and separates Flag curriculum from primary mastery', () => {
    const skills = ['location-to-country', 'shape-to-country', 'country-to-capital', 'capital-to-country', 'flag-to-country'] as const
    for (const skill of skills) {
      const id = recallTargetIdFor('XK', skill)
      expect(id).toBe(`world-countries:${skill}:XK`)
      expect(parseRecallTargetId(id)).toEqual({ skill, countryId: 'XK' })
    }
    expect(parseRecallTargetId('world-countries:country-to-flag:XK')).toBeNull()
    expect(CORE_RECALL_SKILLS).toEqual(['location-to-country', 'country-to-capital'])
    expect(CURRICULUM_RECALL_SKILLS).toEqual([...CORE_RECALL_SKILLS, 'flag-to-country'])
    expect(getRecallSkillCategory('flag-to-country')).toBe('additional')
  })

  it('keeps shape recall separate from the core finish line', () => {
    expect(recallTargetIdFor('NO', 'shape-to-country')).toBe('world-countries:shape-to-country:NO')
    expect(getRecallSkillCategory('shape-to-country')).toBe('additional')
  })
})
