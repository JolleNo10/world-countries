import { useLayoutHeader } from '@/app/layout/PageLayoutContext'

export type WorldCountriesProductDestination = 'home' | 'playground' | 'quiz'

export function WorldCountriesNavigation({
  destination,
  onHome,
  onPlayground,
  onQuiz,
}: {
  destination: WorldCountriesProductDestination
  onHome: () => void
  onPlayground: () => void
  onQuiz: () => void
}) {
  useLayoutHeader(
    <nav aria-label="World Countries product navigation" className="flex items-center justify-center gap-1 border-b border-zinc-800/80 px-1 py-2 sm:gap-2">
      <NavigationButton label="Home" current={destination === 'home'} onClick={onHome} />
      <NavigationButton label="Playground" current={destination === 'playground'} onClick={onPlayground} />
      <NavigationButton label="Quiz" current={destination === 'quiz'} onClick={onQuiz} />
    </nav>,
  )
  return null
}

function NavigationButton({ label, current, onClick }: { label: string; current: boolean; onClick: () => void }) {
  return <button type="button" aria-current={current ? 'page' : undefined} onClick={onClick} className={`min-w-0 flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 sm:flex-none sm:px-4 ${current ? 'bg-cyan-500/15 text-cyan-100' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'}`}>{label}</button>
}