import { useMemo, type ReactNode } from 'react'
import { useRails } from '@/app/layout/PageLayoutContext'
import type { Continent } from './data/countries'
import { GeographyBreadcrumbs } from '@/features/world-countries/ui/GeographyBreadcrumbs'
import { WorldCountriesPanel } from '@/features/world-countries/ui/WorldCountriesPanel'
import type { WorldCountriesPracticeMode } from '@/features/world-countries/practice/practiceModes'

export function Playground({
  navigation,
  scopeLabel,
  scopeContinent,
  onBack,
  onOpenFreeRecall,
  onOpenPractice,
}: {
  navigation?: ReactNode
  scopeLabel: string
  scopeContinent?: Continent
  onBack: () => void
  onOpenFreeRecall: () => void
  onOpenPractice: (mode: WorldCountriesPracticeMode) => void
}) {
  const rails = useMemo(() => ({
    left: <WorldCountriesPanel className="space-y-4"><GeographyBreadcrumbs items={[{ label: 'World', onSelect: scopeContinent ? undefined : onBack }, ...(scopeContinent ? [{ label: scopeLabel, onSelect: onBack }] : []), { label: 'Playground', current: true }]} /><div><p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Playground</p><h2 className="mt-1 text-lg font-bold text-zinc-100">Choose an activity</h2></div><div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3"><p className="text-xs uppercase tracking-wider text-zinc-500">Current scope</p><p className="mt-1 text-sm font-semibold text-zinc-200">{scopeLabel}</p></div></WorldCountriesPanel>,
    leftLabel: 'Playground',
  }), [onBack, scopeContinent, scopeLabel])
  useRails(rails)

  return (
    <>
      {navigation}
      <section className="space-y-4 animate-fade-in" aria-labelledby="world-countries-play-heading">
        <div className="space-y-1"><p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">World Countries · Playground</p><h1 id="world-countries-play-heading" className="text-2xl font-black text-zinc-100">What do you feel like doing?</h1><p className="text-sm text-zinc-500">Practice geography independently.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <PlayCard activity="free-recall" title="Free Recall" description="Reconstruct geography from memory." onClick={onOpenFreeRecall} />
          <PlayCard activity="map-challenge" title="Map Challenge" description="Locate countries using their names, capitals, or flags." onClick={() => onOpenPractice('locate-countries')} />
          <PlayCard activity="country-shapes" title="Country Shapes" description="Recognise countries by their geographic outlines." onClick={() => onOpenPractice('country-from-shape')} />
        </div>
      </section>
    </>
  )
}

function PlayCard({ activity, title, description, onClick }: { activity: string; title: string; description: string; onClick: () => void }) {
  return <button type="button" data-play-activity={activity} onClick={onClick} className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-left transition-colors hover:border-cyan-500 hover:bg-zinc-800"><span className="block text-sm font-semibold text-zinc-100">{title}</span><span className="mt-1 block text-xs leading-relaxed text-zinc-500">{description}</span><span className="mt-3 block text-xs font-semibold text-cyan-300">Open {title} →</span></button>
}
