import type { ReactNode } from 'react'
import { QuizResultActions } from './QuizResultActions'

export function QuizResultsFrame({ challenge, scope, correct, total, scoringRule, details, children, onRetryMissed, onNewQuiz, onChangeSetup }: {
  challenge: string
  scope: string
  correct: number
  total: number
  scoringRule?: string
  details?: ReactNode
  children: ReactNode
  onRetryMissed: () => void
  onNewQuiz: () => void
  onChangeSetup: () => void
}) {
  const accuracy = total > 0 ? Math.round(100 * correct / total) : 0
  return (
    <section className="mx-auto w-full space-y-5 py-6" aria-labelledby="quiz-results-heading">
      <header className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900 p-5 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">{challenge} · {scope}</p>
        <h1 id="quiz-results-heading" className="text-3xl font-black text-zinc-100">Quiz complete</h1>
        <p className="text-2xl font-bold tabular-nums text-zinc-100">{correct} / {total} correct</p>
        <p className="text-sm font-semibold tabular-nums text-zinc-300">{accuracy}% accuracy · {total - correct} missed</p>
        {scoringRule && <p className="text-sm text-zinc-400">{scoringRule}</p>}
      </header>
      {details}
      <QuizResultActions missedCount={total - correct} onRetryMissed={onRetryMissed} onNewQuiz={onNewQuiz} onChangeSetup={onChangeSetup} />
      {children}
    </section>
  )
}
