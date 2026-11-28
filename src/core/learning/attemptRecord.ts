import type { Attempt, RecallItemId } from './types'

/** Build a stored value with the supplied target, omitting reserved identity metadata. */
export function toStoredAttempt(
  itemId: RecallItemId,
  { id: _id, key: _key, itemId: _itemId, ...evidence }: Attempt & Partial<Record<'id' | 'key' | 'itemId', unknown>>,
): Attempt & { key: RecallItemId } {
  return { ...evidence, key: itemId }
}
