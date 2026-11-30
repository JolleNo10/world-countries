import { describe, expect, it, vi } from 'vitest'
import { shuffleItems } from './shuffleItems'

describe('shuffleItems', () => {
  it('shuffles a copy deterministically with injected randomness', () => {
    const values = Object.freeze(['A', 'B', 'C'] as const)
    const random = vi.fn(() => 0)

    expect(shuffleItems(values, random)).toEqual(['B', 'C', 'A'])
    expect(random).toHaveBeenCalledTimes(2)
    expect(values).toEqual(['A', 'B', 'C'])
  })

  it('returns fresh empty and single-item copies without asking for randomness', () => {
    const random = vi.fn(() => 0)
    const empty: readonly string[] = []
    const single = ['A'] as const

    expect(shuffleItems(empty, random)).toEqual([])
    expect(shuffleItems(empty, random)).not.toBe(empty)
    expect(shuffleItems(single, random)).toEqual(['A'])
    expect(shuffleItems(single, random)).not.toBe(single)
    expect(random).not.toHaveBeenCalled()
  })

  it('clamps injected random values at both boundaries', () => {
    expect(shuffleItems(['A', 'B'], () => -1)).toEqual(['B', 'A'])
    expect(shuffleItems(['A', 'B'], () => 1)).toEqual(['A', 'B'])
  })
})
