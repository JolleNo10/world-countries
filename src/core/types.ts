export type Mode =
  | 'home'
  | 'encoding'
  | 'decoding'
  | 'sound-key'
  | 'reverse-sound-key'
  | 'sequence'
  | 'speed-round'
  | 'weak-spots'
  | 'repetition'
  | 'pi-digits'
  | 'themed-cards'
  | 'pao-cards'
  | 'world-countries'

export type AnswerMode = 'multiple-choice' | 'typing'

export function isAnswerMode(value: unknown): value is AnswerMode {
  return value === 'typing' || value === 'multiple-choice'
}

export type Direction = 'enc' | 'dec'

export interface NumberStats {
  correct: number
  wrong: number
}

export type AllStats = Record<string, NumberStats>
