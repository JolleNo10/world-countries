import { describe, expect, it } from 'vitest'
import { createFlagOptions, hasFlagDistractor } from './flagRecognition'

describe('flag recognition options', () => {
  it.each([['TD', 'RO'], ['ID', 'MC'], ['NL', 'LU']])('excludes the pair %s and %s', (left, right) => {
    expect(hasFlagDistractor(left, [left, right])).toBe(false)
    expect(createFlagOptions(left, [left, right], [], () => 0)).toBeNull()
    expect(createFlagOptions(left, [right], ['NO'], () => 0)).toEqual(['NO', left])
    expect(createFlagOptions('NO', [left], [right], () => 0)).toEqual([left, 'NO'])
  })

  it('deduplicates across populations and uses fallback only for remaining slots', () => {
    const options = createFlagOptions('NO', ['NO', 'SE', 'SE', 'DK'], ['SE', 'IS', 'FI'], () => 0.999)
    expect(options).toEqual(['NO', 'SE', 'DK', 'IS'])
  })
})
