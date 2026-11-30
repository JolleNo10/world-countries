import { describe, expect, it } from 'vitest'
import {
  dataUrlToBlob,
  decodeMnemonicEntry,
  encodeMnemonicEntries,
  parseMnemonicEntries,
  parseMnemonicExport,
} from './backup'
import type { MnemonicRecord } from './types'

describe('shared mnemonic backup transport', () => {
  it('encodes shared fields and feature-owned metadata as transport entries', async () => {
    const entries = await encodeMnemonicEntries([{
      targetId: 'geo:country-capital:NO',
      text: 'A Viking lassos Oslo',
      image: null,
      updatedAt: 1,
      countryIds: ['NO'],
    } as MnemonicRecord])

    expect(entries).toEqual([{
      countryIds: ['NO'],
      targetId: 'geo:country-capital:NO',
      text: 'A Viking lassos Oslo',
      imageDataUrl: null,
    }])
  })

  it('parses version-1 mnemonic-only envelopes', () => {
    const entries = [{ targetId: 'geo:country-capital:NO', text: 'kept', imageDataUrl: null }]
    expect(parseMnemonicExport(JSON.stringify({ version: 1, mnemonics: entries }))).toEqual(entries)
  })

  it('decodes base64 image data into a Blob', () => {
    const [entry] = parseMnemonicEntries([{
      targetId: 'geo:country-capital:NO',
      text: 'kept',
      imageDataUrl: 'data:image/webp;base64,aGVsbG8=',
    }])
    expect(entry).toBeDefined()
    const record = decodeMnemonicEntry(entry!)
    expect(dataUrlToBlob('data:image/webp;base64,aGVsbG8=').size).toBe(5)
    expect(record.image).toBeInstanceOf(Blob)
    expect(record.image?.type).toBe('image/webp')
    expect(record.image?.size).toBe(5)
  })

  it('rejects invalid transport data', () => {
    expect(() => parseMnemonicExport(JSON.stringify({ version: 2, mnemonics: [] }))).toThrow()
    expect(() => parseMnemonicEntries({ targetId: 'geo:country-capital:NO' })).toThrow()
    expect(() => parseMnemonicEntries([{ targetId: ' ', text: '', imageDataUrl: null }])).toThrow()
    const [entry] = parseMnemonicEntries([{
      targetId: 'geo:country-capital:NO', text: '', imageDataUrl: 'data:image/png;base64,%%%'
    }])
    expect(() => decodeMnemonicEntry(entry!)).toThrow()
  })
})
