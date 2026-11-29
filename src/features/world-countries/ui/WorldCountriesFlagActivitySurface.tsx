import type { ReactNode } from 'react'
import type { CountryId } from '@/features/world-countries/data/countries'
import { CountryFlag } from './CountryFlag'
import { WorldCountriesTaskContext, type WorldCountriesActivityTask } from './WorldCountriesActivity'

/** Shared non-map presentation for typed Flag → Country recall. */
export function WorldCountriesFlagActivitySurface({
  task,
  countryId,
  feedbackOverlay,
  answerDock,
}: {
  task: WorldCountriesActivityTask
  countryId: CountryId
  feedbackOverlay?: ReactNode
  answerDock?: ReactNode
}) {
  return (
    <div className="space-y-3 animate-fade-in" data-world-countries-flag-activity>
      <WorldCountriesTaskContext task={task} />
      <div className="relative">
        <CountryFlag countryId={countryId} alt="Flag to identify" className="mx-auto h-48 w-full max-w-sm sm:h-64" />
        {feedbackOverlay && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center p-2">{feedbackOverlay}</div>
        )}
      </div>
      {answerDock}
    </div>
  )
}
