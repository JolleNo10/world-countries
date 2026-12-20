import { describe, expect, it } from 'vitest'
import { COUNTRY_RECORDS, countries } from '@/features/world-countries/data/countries'
import { getFlagConstructionDefinition } from './flagConstructionCatalog'
import { classifyFlagPixels, renderFlagPixels } from './flagConstructionPixels'
import { createFlagConstructionRun, getFlagConstructionTargets } from './flagConstructionRun'

describe('flag construction answers', () => {
  it('covers the canonical country population with a unique mapping from samples to colours', () => {
    const targets = getFlagConstructionTargets(countries)
    expect(targets.map(target => target.id).sort()).toEqual(COUNTRY_RECORDS.map(country => country.id).sort())
    expect(getFlagConstructionDefinition('ZZ')).toBeUndefined()

    for (const { id, definition } of targets) {
      const { colours, samples } = definition
      expect(colours.length, id).toBeGreaterThan(1)
      expect(new Set(samples.map(sample => sample.colour)), id).toEqual(new Set(colours))
      expect(new Set(samples.map(sample => sample.rgb)).size, id).toBe(samples.length)
    }

    expect(getFlagConstructionDefinition('CH')?.outline).toBe('square')
    expect(getFlagConstructionDefinition('VA')?.outline).toBe('square')
    expect(getFlagConstructionDefinition('NP')?.outline).toBe('pennant')
    expect(getFlagConstructionDefinition('FR')?.colours).toEqual(['blue', 'red', 'white'])
    expect(getFlagConstructionDefinition('MX')?.colours).toEqual(['blue', 'brown', 'green', 'red', 'white'])
  })

  it('samples unique targets from the selected countries', () => {
    const scope = countries.slice(0, 15)
    const targets = getFlagConstructionTargets([...scope, scope[0]])
    const run = createFlagConstructionRun(targets, 'Selected countries', 10)
    expect(run.targets).toHaveLength(10)
    expect(new Set(run.targets.map(target => target.id)).size).toBe(10)
    expect(run.targets.every(target => scope.some(country => country.id === target.id))).toBe(true)
  })

  it('reveals every matching shade together and preserves transparency', () => {
    const definition = getFlagConstructionDefinition('MX')!
    const pixels = new Uint8ClampedArray([
      0x8f, 0x46, 0x20, 255,
      0x4d, 0x2a, 0x15, 170,
      0x30, 0xc2, 0xdc, 255,
      255, 255, 255, 0,
    ])
    const labels = classifyFlagPixels(pixels, definition.samples)
    const output = new Uint8ClampedArray(pixels.length)

    renderFlagPixels(pixels, labels, definition.colours, new Set(['brown']), output)
    expect([...output]).toEqual([
      0x8f, 0x46, 0x20, 255,
      0x4d, 0x2a, 0x15, 170,
      100, 116, 139, 255,
      100, 116, 139, 0,
    ])
    renderFlagPixels(pixels, labels, definition.colours, new Set(['blue', 'brown']), output)
    expect(output.slice(0, 12)).toEqual(pixels.slice(0, 12))
  })
})
