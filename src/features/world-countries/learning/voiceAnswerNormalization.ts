import { countries } from '../data/countries'
import { editDistance, normalizePlaceName } from './answerMatching'

function compactName(text: string) {
  return normalizePlaceName(text).replace(/ /g, '')
}

// Common English transcription variants, including "Wagadugu" for "Ouagadougou".
function soundKey(name: string) {
  return name
    .replace(/^oua/, 'wa')
    .replace(/ou/g, 'u')
    .replace(/oo/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/c(?=[aou])/g, 'k')
    .replace(/(.)\1+/g, '$1')
}

const vocabulary = countries.flatMap(place =>
  (['country', 'capital'] as const).flatMap(kind => {
    const aliases = kind === 'country' ? place.countryAliases : place.capitalAliases
    return [place[kind], ...(aliases ?? [])].map(name => {
      const key = compactName(name)
      return { kind, canonical: place[kind], key, sound: soundKey(key) }
    })
  }),
)

// Resolve against all places first so the scope cannot break a tie or override a valid answer.
export function normalizeVoiceAnswer(text: string, kind: 'country' | 'capital', scope: ReadonlySet<string>): string {
  const input = compactName(text)
  if (input.length < 5 || vocabulary.some(entry => entry.key === input)) return text

  const sound = soundKey(input)
  const matches = new Set<string>()
  for (const entry of vocabulary) {
    const length = Math.min(input.length, entry.key.length)
    const limit = length >= 9 ? 2 : 1
    const sameSound = length >= 5 && sound === entry.sound
    if (!sameSound && (Math.abs(input.length - entry.key.length) > limit || editDistance(input, entry.key) > limit)) continue
    if (length < 5 || entry.kind !== kind || !scope.has(entry.canonical)) return text
    matches.add(entry.canonical)
    if (matches.size > 1) return text
  }
  return [...matches][0] ?? text
}
