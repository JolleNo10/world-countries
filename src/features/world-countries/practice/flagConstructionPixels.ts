import type { FlagColour, FlagColourSample } from './flagConstructionCatalog'

type Lab = readonly [number, number, number]

function linearChannel(channel: number): number {
  const value = channel / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function toLab(red: number, green: number, blue: number): Lab {
  const r = linearChannel(red)
  const g = linearChannel(green)
  const b = linearChannel(blue)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

export function classifyFlagPixels(pixels: Uint8ClampedArray, samples: readonly FlagColourSample[]): Uint8Array {
  // Zero is reserved for fully transparent pixels. Colour indices start at one.
  const families = [...new Set(samples.map(sample => sample.colour))]
  const anchors = samples.map(({ colour, rgb }) => ({
    index: families.indexOf(colour) + 1,
    lab: toLab(rgb >> 16, (rgb >> 8) & 255, rgb & 255),
  }))
  const cache = new Map<number, number>()
  const labels = new Uint8Array(pixels.length / 4)
  for (let offset = 0; offset < pixels.length; offset += 4) {
    if (pixels[offset + 3] === 0) continue
    const r = pixels[offset]
    const g = pixels[offset + 1]
    const b = pixels[offset + 2]
    const rgb = (r << 16) | (g << 8) | b
    let index = cache.get(rgb)
    if (index === undefined) {
      const [lightness, redGreen, yellowBlue] = toLab(r, g, b)
      let bestDistance = Infinity
      index = 0
      for (const anchor of anchors) {
        const [sampleL, sampleA, sampleB] = anchor.lab
        const distance = (lightness - sampleL) ** 2 + (redGreen - sampleA) ** 2 + (yellowBlue - sampleB) ** 2
        if (distance >= bestDistance) continue
        bestDistance = distance
        index = anchor.index
      }
      cache.set(rgb, index)
    }
    labels[offset / 4] = index
  }
  return labels
}

export function renderFlagPixels(
  source: Uint8ClampedArray,
  labels: Uint8Array,
  families: readonly FlagColour[],
  found: ReadonlySet<FlagColour>,
  output: Uint8ClampedArray,
): void {
  const visible = [false, ...families.map(colour => found.has(colour))]
  for (let index = 0; index < labels.length; index++) {
    const offset = index * 4
    const show = visible[labels[index]]
    output[offset] = show ? source[offset] : 100
    output[offset + 1] = show ? source[offset + 1] : 116
    output[offset + 2] = show ? source[offset + 2] : 139
    output[offset + 3] = source[offset + 3]
  }
}

export interface FlagRaster {
  width: number
  height: number
  pixels: Uint8ClampedArray
  labels: Uint8Array
}

export async function loadFlagRaster(url: string, samples: readonly FlagColourSample[]): Promise<FlagRaster> {
  const image = new Image()
  image.src = url
  await image.decode()
  const { naturalWidth, naturalHeight } = image
  if (naturalWidth < 1 || naturalHeight < 1) throw new Error('Invalid flag dimensions')
  const size = 512 / Math.max(naturalWidth, naturalHeight)
  const width = Math.max(1, Math.round(naturalWidth * size))
  const height = Math.max(1, Math.round(naturalHeight * size))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Flag canvas unavailable')
  context.drawImage(image, 0, 0, width, height)
  const { data: pixels } = context.getImageData(0, 0, width, height)
  return { width, height, pixels, labels: classifyFlagPixels(pixels, samples) }
}
