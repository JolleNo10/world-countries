import { describe, expect, it } from 'vitest'
import { COUNTRY_RECORDS } from './countries'
import { getCountryFlagUrl } from './countryFlags'

const artwork = import.meta.glob<string>('./flags/flag-*.svg', {
  eager: true,
  import: 'default',
  query: '?raw',
})

function parseFlag(code: string): SVGSVGElement {
  const markup = artwork[`./flags/flag-${code}.svg`]
  return new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement as unknown as SVGSVGElement
}

describe('canonical Country flags', () => {
  it('vendors exactly one locally usable SVG for each canonical Country', () => {
    expect(Object.keys(artwork).sort()).toEqual(COUNTRY_RECORDS.map(({ id }) => `./flags/flag-${id.toLowerCase()}.svg`).sort())
    const urls = new Set<string>()
    for (const { id } of COUNTRY_RECORDS) {
      const url = getCountryFlagUrl(id)
      expect(url, id).toMatch(/^\/(?!\/).*\.svg(?:\?|$)/)
      urls.add(url!)
      const flag = parseFlag(id.toLowerCase())
      expect(flag.localName, id).toBe('svg')
      expect(flag.childElementCount, id).toBeGreaterThan(0)
      const coordinates = flag.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
      const width = coordinates?.[2] ?? Number.parseFloat(flag.getAttribute('width') ?? '')
      const height = coordinates?.[3] ?? Number.parseFloat(flag.getAttribute('height') ?? '')
      expect(width, id).toBeGreaterThan(0)
      expect(height, id).toBeGreaterThan(0)
      for (const node of flag.querySelectorAll('*')) {
        const href = node.getAttribute('href') ?? node.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
        if (href !== null) expect(href, id).toMatch(/^#/)
      }
    }
    expect(urls.size).toBe(COUNTRY_RECORDS.length)
  })

  it('uses the explicitly mapped Kosovo artwork and leaves unknown IDs unresolved', () => {
    expect(getCountryFlagUrl('XK')).toMatch(/flag-xk\.svg/)
    expect(getCountryFlagUrl('ZZ')).toBeUndefined()
  })

  it('retains Nepal’s tall pennant, Switzerland’s square and Qatar’s wide artwork', () => {
    const ratio = (code: string) => {
      const [, , width, height] = parseFlag(code).getAttribute('viewBox')!.split(/\s+/).map(Number)
      return width / height
    }
    expect(ratio('np')).toBeLessThan(1)
    expect(ratio('ch')).toBe(1)
    expect(ratio('qa')).toBeGreaterThan(2.5)
  })
})
