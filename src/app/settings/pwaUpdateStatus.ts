import type { PwaUpdateStatus } from './usePwaUpdate'

export const PWA_UPDATE_STATUS_LABELS = {
  'not-checked': 'Not checked',
  checking: 'Checking\u2026',
  installing: 'Installing update\u2026',
  applying: 'Applying update\u2026',
  'up-to-date': 'Up to date',
  'update-ready': 'Update ready',
  'restart-required': 'Restart required',
  failed: 'Check/update failed',
} satisfies Record<PwaUpdateStatus, string>
