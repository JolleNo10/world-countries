import { describe, expect, it } from 'vitest'
import { COUNTRY_RECORDS, countries } from '@/features/world-countries/data/countries'
import { classifyFlagConstructionGuess, getFlagConstructionBaseShape, getFlagConstructionDefinition } from './flagConstructionCatalog'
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
      expect(definition.primaryColours.length, id).toBeGreaterThan(0)
      expect(definition.primaryColours.every(colour => colours.includes(colour)), id).toBe(true)
      expect(new Set(samples.map(sample => sample.colour)), id).toEqual(new Set(colours))
      expect(new Set(samples.map(sample => sample.rgb)).size, id).toBe(samples.length)
    }

    expect(getFlagConstructionDefinition('CH')?.outline).toBe('square')
    expect(getFlagConstructionDefinition('VA')?.outline).toBe('square')
    expect(getFlagConstructionDefinition('NP')?.outline).toBe('pennant')
    expect(getFlagConstructionDefinition('FR')?.colours).toEqual(['blue', 'red', 'white'])
    expect(getFlagConstructionDefinition('MX')?.colours).toEqual(['blue', 'brown', 'green', 'red', 'white'])
    expect(getFlagConstructionDefinition('MX')?.primaryColours).toEqual(['green', 'red', 'white'])
    expect(getFlagConstructionDefinition('MX')?.primaryColours).not.toContain('brown')
    expect(getFlagConstructionDefinition('MX')?.primaryColours).not.toContain('blue')
    expect(getFlagConstructionDefinition('AR')?.primaryColours).toEqual(['blue', 'white', 'yellow'])
    expect(getFlagConstructionDefinition('LB')?.primaryColours).toContain('green')
    expect(getFlagConstructionDefinition('UY')?.primaryColours).toContain('yellow')
    expect(classifyFlagConstructionGuess('MX', 'blue', 'primary')).toBe('emblem-detail')
    expect(classifyFlagConstructionGuess('MX', 'brown', 'primary')).toBe('emblem-detail')
    expect(classifyFlagConstructionGuess('MX', 'black', 'primary')).toBe('absent')
    expect(classifyFlagConstructionGuess('MX', 'blue', 'all')).toBe('answer')
    expect(getFlagConstructionBaseShape('MX')?.bands?.map(band => band.colour)).toEqual(['green', 'white', 'red'])
    expect(getFlagConstructionBaseShape('ES')?.bands?.map(band => band.ratio)).toEqual([1, 2, 1])
    expect(getFlagConstructionBaseShape('PT')?.bands?.map(band => band.ratio)).toEqual([2, 3])
    expect(getFlagConstructionDefinition('AD')?.primaryColours).toEqual(['blue', 'red', 'yellow'])
    expect(getFlagConstructionDefinition('IN')?.primaryColours).toEqual(['blue', 'green', 'orange', 'white'])
    expect(getFlagConstructionDefinition('LB')?.primaryColours).toEqual(['green', 'red', 'white'])
    expect(getFlagConstructionBaseShape('FR')).toBeUndefined()
    expect(getFlagConstructionDefinition('DO')?.primaryColours).toEqual(['blue', 'white', 'red'])
    expect(getFlagConstructionDefinition('GQ')?.primaryColours).toEqual(['green', 'white', 'red', 'blue'])
    expect(getFlagConstructionDefinition('ME')?.primaryColours).toEqual(['yellow', 'red'])
    expect(getFlagConstructionDefinition('FJ')?.primaryColours).toEqual(['blue', 'red', 'white'])
    expect(getFlagConstructionDefinition('DM')?.primaryColours).toEqual(['green', 'yellow', 'white', 'black', 'red'])
    expect(getFlagConstructionDefinition('UY')?.primaryColours).toEqual(['blue', 'white', 'yellow'])
  })

  it('samples unique targets from the selected countries', () => {
    const scope = countries.slice(0, 15)
    const targets = getFlagConstructionTargets([...scope, scope[0]])
    const run = createFlagConstructionRun(targets, 'Selected countries', 10)
    expect(run.colourMode).toBe('primary')
    expect(createFlagConstructionRun(targets, 'Selected countries', 10, 'all').colourMode).toBe('all')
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
