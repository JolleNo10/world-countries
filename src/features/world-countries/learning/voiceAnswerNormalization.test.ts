import { describe, expect, it } from 'vitest'
import { normalizeVoiceAnswer } from './voiceAnswerNormalization'

describe('normalizeVoiceAnswer', () => {
  it('accepts the molly transcription as Mali in a country scope containing Mali', () => {
    expect(normalizeVoiceAnswer('Molly', 'country', new Set(['Mali']))).toBe('Mali')
  })

  it('does not apply the Mali alias outside the country scope', () => {
    expect(normalizeVoiceAnswer('Molly', 'country', new Set(['Niger']))).toBe('Molly')
    expect(normalizeVoiceAnswer('Molly', 'capital', new Set(['Mali']))).toBe('Molly')
  })
})