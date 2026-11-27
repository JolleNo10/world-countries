import { afterEach, describe, it, expect, vi } from 'vitest'
import { adjustLatency, getMsPerChar, recordTypingSpeed } from '@/core/scoring/typingSpeed'

// getMsPerChar falls back to the 160ms default when localStorage is unavailable
// (Node), so these assertions use that default.
describe('typing speed compensation', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('leaves multiple-choice latency unchanged (no typing)', () => {
    expect(adjustLatency(1500, 'multiple-choice', 0)).toBe(1500)
  })

  it('subtracts estimated typing time in typing mode', () => {
    expect(adjustLatency(2000, 'typing', 5)).toBe(2000 - 160 * 5) // 1200
  })

  it('floors at 20% of raw so it never over-subtracts to ~instant', () => {
    // 1000 - 160*10 = -600 → floored to 0.2*1000 = 200
    expect(adjustLatency(1000, 'typing', 10)).toBe(200)
  })

  it('does not adjust when chars is 0', () => {
    expect(adjustLatency(900, 'typing', 0)).toBe(900)
  })

  it('trains the standalone word and digit tracks independently of Memo', () => {
    const store = new Map([['major-typing-speed', '340'], ['major-typing-speed-digit', '250']])
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
    })

    expect(getMsPerChar(2)).toBe(160)
    expect(getMsPerChar(5)).toBe(160)

    recordTypingSpeed(1000, 2)
    expect(adjustLatency(1000, 'typing', 2)).toBe(646)
    expect(adjustLatency(2000, 'typing', 5)).toBe(1200)

    recordTypingSpeed(400, 5)
    expect(getMsPerChar(5)).toBe(140)
    expect(getMsPerChar(2)).toBe(177)
    expect(Object.fromEntries(store)).toEqual({
      'major-typing-speed': '340',
      'major-typing-speed-digit': '250',
      'world-countries-typing-speed': '140',
      'world-countries-typing-speed-digit': '177',
    })
  })
})
