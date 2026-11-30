import type { FreeRecallMode } from './freeRecallSession'

export const FREE_RECALL_MODE_DEFINITIONS: readonly {
  id: FreeRecallMode
  label: string
  description: string
}[] = [
  { id: 'countries', label: 'Countries', description: 'Recall the Countries in any order.' },
  { id: 'countries-capitals', label: 'Countries + Capitals', description: 'Recall each Country, then its Capital.' },
]

export function getFreeRecallModeLabel(mode: FreeRecallMode): string {
  return FREE_RECALL_MODE_DEFINITIONS.find(candidate => candidate.id === mode)?.label ?? mode
}

export function getFreeRecallModeDescription(mode: FreeRecallMode): string {
  return FREE_RECALL_MODE_DEFINITIONS.find(candidate => candidate.id === mode)?.description ?? ''
}
