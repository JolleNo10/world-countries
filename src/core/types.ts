export type AnswerMode = 'multiple-choice' | 'typing'

export function isAnswerMode(value: unknown): value is AnswerMode {
  return value === 'typing' || value === 'multiple-choice'
}
