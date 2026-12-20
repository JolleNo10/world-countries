import { useMemo, type ReactNode } from 'react'
import { useRails } from '@/app/layout/PageLayoutContext'
import { WorldCountriesFeedbackOverlayHost } from '@/features/world-countries/ui/WorldCountriesAnswerFeedback'
import { WorldCountriesSessionProgressBar } from '@/features/world-countries/ui/WorldCountriesActivity'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'

export function getQuizContinueLabel(position: number, total: number) {
  return position === total ? 'See results' : 'Next question'
}

export function QuizSessionFrame({ challenge, scope, position, total, completed, correct, scoringRule = 'Each correct answer earns one point. Revealed answers count as misses.', tools, onExit, children }: {
  challenge: string
  scope: string
  position: number
  total: number
  completed: number
  correct: number
  scoringRule?: string
  tools?: ReactNode
  onExit?: () => void
  children: ReactNode
}) {
  const rails = useMemo(() => ({
    left: (
      <WorldCountriesPanel aria-label="Quiz progress">
        <h2 className="font-bold text-zinc-100">Quiz progress</h2>
        <p className="mt-1 text-sm text-zinc-400">{challenge} · {scope}</p>
        <dl className="mt-4 space-y-2 text-sm tabular-nums text-zinc-300">
          <div className="flex justify-between gap-2"><dt>Answered</dt><dd>{completed} / {total}</dd></div>
          <div className="flex justify-between gap-2"><dt>Correct</dt><dd className="text-green-300">{correct}</dd></div>
          <div className="flex justify-between gap-2"><dt>Missed</dt><dd className="text-rose-300">{completed - correct}</dd></div>
        </dl>
      </WorldCountriesPanel>
    ),
    leftLabel: 'Quiz progress',
    right: (
      <div className="space-y-3">
        <WorldCountriesPanel aria-label="Quiz controls">
          <h2 className="font-bold text-zinc-100">Quiz controls</h2>
          <p className="mt-2 text-sm text-zinc-400">{scoringRule}</p>
          {onExit && <button type="button" onClick={onExit} className="mt-3 w-full rounded-lg border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-300 hover:border-cyan-500 hover:text-zinc-100">Exit Quiz</button>}
        </WorldCountriesPanel>
        {tools}
      </div>
    ),
    rightLabel: 'Quiz controls',
  }), [challenge, scope, completed, total, correct, scoringRule, tools, onExit])
  useRails(rails)

  return (
    <WorldCountriesFeedbackOverlayHost>
      <section className="mx-auto w-full space-y-4 py-4">
        <header className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-4 py-3">
          <p data-quiz-active-challenge className="text-xs font-bold uppercase tracking-wider text-violet-300">{challenge}</p>
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm font-semibold tabular-nums">
            <span className="text-zinc-200">Question {position} / {total}</span>
            <span className="text-green-300">{correct} correct</span>
          </div>
          <WorldCountriesSessionProgressBar progressPercent={total > 0 ? completed / total * 100 : 0} label="Questions answered" />
        </header>
        {children}
      </section>
    </WorldCountriesFeedbackOverlayHost>
  )
}
