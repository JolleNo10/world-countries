export function QuizResultActions({ missedCount, onRetryMissed, onNewQuiz, onChangeSetup }: {
  missedCount: number
  onRetryMissed: () => void
  onNewQuiz: () => void
  onChangeSetup: () => void
}) {
  const hasMissed = missedCount > 0
  return (
    <div className="space-y-2">
      {hasMissed && <button type="button" data-primary-action autoFocus onClick={onRetryMissed} className="w-full rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">Retry missed ({missedCount})</button>}
      <button type="button" data-primary-action={!hasMissed} autoFocus={!hasMissed} onClick={onNewQuiz} className="w-full rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">New quiz</button>
      <button type="button" onClick={onChangeSetup} className="w-full rounded-xl bg-zinc-800 px-4 py-3 text-sm font-semibold text-zinc-300 hover:bg-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">Change setup</button>
    </div>
  )
}