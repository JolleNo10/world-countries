import {
  getWorldCountriesSkillStatusColor,
  getWorldCountriesSkillStatusLabel,
  WORLD_COUNTRIES_SKILL_STATUSES,
  type WorldCountriesSkillStatus,
} from '@/features/world-countries/learning/progressPresentation'

export interface WorldCountriesDualRecallBarProps {
  totalCountries: number
  countryCounts: Readonly<Record<WorldCountriesSkillStatus, number>>
  capitalCounts: Readonly<Record<WorldCountriesSkillStatus, number>>
  flagCounts?: Readonly<Record<WorldCountriesSkillStatus, number>>
  className?: string
}

function trackSummary(
  label: string,
  counts: Readonly<Record<WorldCountriesSkillStatus, number>>,
): string {
  return `${label} recall: ${[...WORLD_COUNTRIES_SKILL_STATUSES]
    .reverse()
    .map(state => `${getWorldCountriesSkillStatusLabel(state)} ${counts[state]}`)
    .join(', ')}`
}

function renderSegments(
  counts: Readonly<Record<WorldCountriesSkillStatus, number>>,
  totalCountries: number,
) {
  return [...WORLD_COUNTRIES_SKILL_STATUSES].reverse().map(state => {
    const count = counts[state]
    if (count <= 0) return null
    return (
      <span
        key={state}
        data-progress-state={state}
        aria-hidden="true"
        className="block h-full shrink-0"
        style={{ width: `${(count / Math.max(1, totalCountries)) * 100}%`, backgroundColor: getWorldCountriesSkillStatusColor(state) }}
      />
    )
  })
}

function RecallTrack({ track, counts, totalCountries }: {
  track: 'country' | 'capital' | 'flag'
  counts: Readonly<Record<WorldCountriesSkillStatus, number>>
  totalCountries: number
}) {
  return (
    <div
      data-recall-track={track}
      aria-hidden="true"
      className="flex min-h-0 min-w-0 flex-1"
    >
      {renderSegments(counts, totalCountries)}
    </div>
  )
}

export function WorldCountriesDualRecallBar({ totalCountries, countryCounts, capitalCounts, flagCounts, className }: WorldCountriesDualRecallBarProps) {
  const classNames = ['flex h-4 flex-col overflow-hidden rounded-full bg-zinc-800', className].filter(Boolean).join(' ')
  return (
    <div
      role="group"
      aria-label={flagCounts ? "Country, Capital and Flag recall distribution" : "Country and Capital recall distribution"}
      className={classNames}
      data-testid="world-countries-dual-recall-bar"
    >
      <p className="sr-only">
        {trackSummary('Country', countryCounts)}. {trackSummary('Capital', capitalCounts)}. {flagCounts && `${trackSummary('Flag', flagCounts)}.`}
      </p>
      <RecallTrack track="country" counts={countryCounts} totalCountries={totalCountries} />
      <RecallTrack track="capital" counts={capitalCounts} totalCountries={totalCountries} />
      {flagCounts && <RecallTrack track="flag" counts={flagCounts} totalCountries={totalCountries} />}
    </div>
  )
}
