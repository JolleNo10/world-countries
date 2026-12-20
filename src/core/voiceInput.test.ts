// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { captureAnswer, saveVoiceSetting, transcribe } from './voiceInput'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('waits for speech and a trailing pause, keeps a short internal pause, and releases the mic', async () => {
  const stop = vi.fn()
  const close = vi.fn()
  const processor = { connect: vi.fn(), onaudioprocess: null as null | ((event: unknown) => void) }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) } })
  vi.stubGlobal('AudioContext', class {
    sampleRate = 16000
    createMediaStreamSource() { return { connect: vi.fn() } }
    createScriptProcessor() { return processor }
    resume() {}
    close = close
  })
  const controller = new AbortController()
  const receive = vi.fn()
  await captureAnswer(controller.signal, receive)
  const feed = (amplitude: number, count: number) => {
    for (let i = 0; i < count; i++) processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(2048).fill(amplitude) } })
  }
  feed(0, 20)
  expect(receive).not.toHaveBeenCalled()
  feed(0.2, 3)
  feed(0, 4)
  feed(0.2, 2)
  expect(receive).not.toHaveBeenCalled()
  feed(0, 12)
  expect(receive).toHaveBeenCalledTimes(1)
  expect(receive.mock.calls[0][0].type).toBe('audio/wav')
  controller.abort()
  expect(stop).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
})

it('uses configured English transcription and preserves the spoken place name', async () => {
  saveVoiceSetting('server', 'http://localhost:9000/v1/')
  saveVoiceSetting('model', 'local-model')
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => Response.json({ text: ' Niger. ' }))
  vi.stubGlobal('fetch', fetch)
  expect(await transcribe(new Blob(), new AbortController().signal, 'Ouagadougou')).toBe('Niger')
  const [url, options] = fetch.mock.calls[0]
  expect(url).toBe('http://localhost:9000/v1/audio/transcriptions')
  const body = options.body as FormData
  expect(body.get('language')).toBe('en')
  expect(body.get('model')).toBe('local-model')
  expect(body.get('hotwords')).toContain('Ouagadougou')
})
