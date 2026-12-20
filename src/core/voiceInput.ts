import { readString, safeSet } from './storage'

export const voiceDefaults = {
  server: 'http://localhost:8005/v1',
  model: 'deepdml/faster-whisper-large-v3-turbo-ct2',
}

export function voiceSetting(key: keyof typeof voiceDefaults) {
  return readString('voice-input-' + key)?.trim() || voiceDefaults[key]
}

export function saveVoiceSetting(key: keyof typeof voiceDefaults, value: string) {
  safeSet('voice-input-' + key, value)
}


export async function transcribe(audio: Blob, signal: AbortSignal, hotwords: string, prompt?: string) {
  const body = new FormData()
  body.append('file', audio, 'answer.wav')
  body.append('model', voiceSetting('model'))
  body.append('language', 'en')
  body.append('temperature', '0.1')
  body.append('response_format', 'json')
  body.append('hotwords', hotwords)
  if (prompt) body.append('prompt', prompt)
  body.append('vad_filter', 'true')
  const endpoint = voiceSetting('server').replace(/\/+$/, '') + '/audio/transcriptions'
  let response: Response
  try {
    response = await fetch(endpoint, { method: 'POST', body, signal })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('Could not reach ' + endpoint + '. Check that the server is running and allows browser requests from ' + window.location.origin + '. ' + (error instanceof Error ? error.message : ''))
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error('Transcription server returned HTTP ' + response.status + (detail ? ': ' + detail.slice(0, 240) : ''))
  }
  const { text } = await response.json()
  if (typeof text !== 'string') throw new Error('Missing transcription')
  return text.trim().replace(/^[\s.,!?]+|[\s.,!?]+$/g, '')
}

function wav(frames: Float32Array[], rate: number) {
  const size = frames.reduce((sum, frame) => sum + frame.length * 2, 0)
  const buffer = new ArrayBuffer(44 + size)
  const view = new DataView(buffer)
  const label = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }
  label(0, 'RIFF')
  view.setUint32(4, size + 36, true)
  label(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  label(36, 'data')
  view.setUint32(40, size, true)
  let offset = 44
  for (const frame of frames) for (const value of frame) {
    view.setInt16(offset, Math.max(-1, Math.min(1, value)) * 32767, true)
    offset += 2
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

export async function captureAnswer(signal: AbortSignal, receive: (audio: Blob) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const stopTracks = () => stream.getTracks().forEach(track => track.stop())
  if (signal.aborted) { stopTracks(); return }
  signal.addEventListener('abort', stopTracks, { once: true })
  const context = new AudioContext()
  signal.addEventListener('abort', () => { void context.close() }, { once: true })
  const source = context.createMediaStreamSource(stream)
  const processor = context.createScriptProcessor(2048, 1, 1)
  let frames: Float32Array[] = []
  let speaking = false
  let quiet = 0
  processor.onaudioprocess = event => {
    if (signal.aborted) return
    const frame = event.inputBuffer.getChannelData(0)
    frames.push(frame.slice())
    const seconds = frame.length / context.sampleRate
    const rms = Math.sqrt(frame.reduce((sum, value) => sum + value * value, 0) / frame.length)
    if (rms > 0.012) { speaking = true; quiet = 0 } else quiet += seconds
    if (!speaking) frames = frames.slice(-Math.ceil(0.2 / seconds))
    if (speaking && (quiet >= 0.8 || frames.length * seconds >= 15)) {
      processor.onaudioprocess = null
      receive(wav(frames, context.sampleRate))
    }
  }
  source.connect(processor)
  processor.connect(context.destination)
  await context.resume()
}
