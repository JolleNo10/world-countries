import { useMemo } from 'react'
import { useRails } from '@/app/layout/PageLayoutContext'
import type { Continent } from '@/features/world-countries/data/countries'
import { GeographyBreadcrumbs } from '@/features/world-countries/ui/GeographyBreadcrumbs'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'
import { PreviousAnswerFactsPanel, type PreviousAnswerReference } from '@/features/world-countries/ui/PreviousAnswerFactsPanel'
import type { WorldCountriesTodayReviewPromptKind } from './reviewQueue'

export type WorldCountriesGuidedRecallMode = 'review' | 'consolidation'

export function TodayReviewRails({
  continent,
  subregion,
  promptKind,
  cursor,
  promptCount,
  blockSize,
  reviewed,
  reviewReason,
  mode = 'review',
  previousAnswer,
  onExit,
}: {
  continent: Continent
  subregion: string
  promptKind: WorldCountriesTodayReviewPromptKind
  cursor: number
  promptCount: number
  blockSize: number
  reviewed: number
  reviewReason: string
  mode?: WorldCountriesGuidedRecallMode
  previousAnswer: PreviousAnswerReference | null
  onExit: () => void
}) {
  const currentPrompt = Math.min(cursor + 1, promptCount)
  const progressPercent = promptCount > 0 ? Math.round((currentPrompt / promptCount) * 100) : 0
  const isConsolidation = mode === 'consolidation'
  const sessionLabel = isConsolidation ? 'Weak-spot practice' : 'Guided review'
  const sessionTitle = isConsolidation ? 'Strengthen weak spots' : 'Review geography'
  const progressLabel = isConsolidation ? 'Practice progress' : 'Review progress'
  const progressCountLabel = isConsolidation ? 'First pass' : 'Initial reviews'
  const exitLabel = isConsolidation ? 'Exit practice' : 'Exit Review'

  const rails = useMemo(() => ({
    left: (
      <div className="space-y-4">
      <WorldCountriesPanel className="space-y-4" aria-labelledby="world-countries-today-review-geography-heading">
        <GeographyBreadcrumbs items={[{ label: 'World' }, { label: continent }, { label: subregion, current: true }]} />
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">{sessionLabel}</p>
          <h2 id="world-countries-today-review-geography-heading" className="mt-1 text-lg font-bold text-zinc-100">{sessionTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">Current prompt is within this Subregion.</p>
        </div>
      </WorldCountriesPanel>
      {previousAnswer && <PreviousAnswerFactsPanel key={previousAnswer.occurrence} previousAnswer={previousAnswer} />}
      </div>
    ),
    right: (
      <WorldCountriesPanel className="space-y-4" aria-labelledby="world-countries-today-review-session-heading">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-400">{isConsolidation ? 'Practice' : 'Review'}</p>
          <h2 id="world-countries-today-review-session-heading" className="mt-1 text-lg font-bold text-zinc-100">{sessionTitle}</h2>
        </div>
        <section aria-labelledby="world-countries-today-review-progress-heading" aria-live="polite" className="rounded-lg border border-zinc-800 bg-zinc-900 p-3">
          <p id="world-countries-today-review-progress-heading" className="text-xs uppercase tracking-wider text-zinc-500">{progressLabel}</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-zinc-200">Prompt {currentPrompt} / {promptCount}</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800" aria-hidden="true">
            <div className="h-full rounded-full bg-cyan-500" style={{ width: `${Math.max(2, progressPercent)}%` }} />
          </div>
          <p className="mt-2 text-xs tabular-nums text-zinc-500">{progressCountLabel} {Math.min(reviewed, blockSize)} / {blockSize}</p>
          {promptKind === 'retry' && <p className="mt-2 text-xs font-semibold text-amber-300">Delayed retry · answerable now</p>}
        </section>
        <section className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3 text-sm" aria-labelledby="world-countries-today-review-why-heading">
          <p id="world-countries-today-review-why-heading" className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Why now</p>
          <p className="mt-1 font-semibold text-zinc-200">{reviewReason}</p>
        </section>
        <button type="button" onClick={onExit} className="w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm font-medium text-zinc-300 hover:border-zinc-500 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">{exitLabel}</button>
      </WorldCountriesPanel>
    ),
    leftLabel: 'Geography',
    rightLabel: sessionLabel,
  }), [blockSize, continent, currentPrompt, exitLabel, isConsolidation, onExit, progressCountLabel, promptCount, promptKind, progressLabel, progressPercent, reviewed, reviewReason, sessionLabel, sessionTitle, subregion, previousAnswer])
  useRails(rails)

  return null
}
