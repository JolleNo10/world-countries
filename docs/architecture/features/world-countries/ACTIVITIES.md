# World Countries activities

Start with the [feature overview](../WORLD_COUNTRIES.md). See [Geography](GEOGRAPHY.md)
for scope and order, [Learning](LEARNING.md) for skill and proficiency meanings,
and [UI](UI.md) for shared answer handling.

## Setup and launch

Home owns recorded Drill entry from its Next Step hub and learned-Subregion shortcuts. Playground is a separate destination for the non-recording Practice modes and Recite; it selects the activity before setup. Quiz is a separate destination that opens directly into its existing finite scored setup. `WorldCountries.tsx` supplies the feature-owned navigation and keeps the originating World or Continent context for destination returns; active sessions do not publish that navigation.

`WorldCountriesDrill` coordinates recorded Drill and fixed non-recording Practice
setup, active runs and results. Practice owns its execution. Drill setup and
active recall are separate phases. Contextual Drill entry accepts World,
Continent or Subregion scope. World and Continent entry initializes every active
Subregion in that scope; an explicit Subregion initializes only that Subregion.
This initial membership and visible setup breadth stay aligned, remain editable,
and do not overwrite saved Drill mode or order preferences. `Change setup` for
Drill, Practice and Quiz stays within the local setup; explicit exit returns to
the owning Home or Playground destination. Accepted recorded Drill writes still
settle before an external destination transition.

Recite setup remains transient.

Geography and proficiency are mutually exclusive **launch sources**. One
explicit Countries control selects the active source. Each source retains its
own selection across source changes, and only the active source contributes
membership. Clearing the inactive source would discard work and could write
that loss to Drill preferences. The switch belongs alongside mode and order.
Putting it in the geography rail would duplicate the picker or hide navigation.

Proficiency searches the currently open setup breadth, World or Continent.
A separate breadth picker would duplicate geography navigation. Weak and
Developing scope uses the worst relevant skill health for the selected mode
or activity after both Learning layers are complete in existing primary Drill
and Practice modes. Flags use independent Flag establishment. Proficiency
selections
and resolved membership are transient. Geography-backed Drill, Practice and
guided Learning can span Continents. Ordered launches use effective World
hierarchy order. Guided Learning delegates with the active Continent of each
selected Subregion. Active Drill and Practice queues retain their launched
membership and ordering. Compatible population changes do not rebuild the
queue. If a population change removes a Country required by an active Drill
or Practice session, the shared coordinator discards that incompatible
session and returns to setup. This exception belongs to the shared
Drill/Practice coordinator; Today Learning, Quiz, and Recite keep their own
lifecycle contracts. Later settings and evidence changes apply only to
subsequent runs.
Random versus ordered Drill scheduling is separate from authored order.

## Drill and Practice

Recorded Drill has four modes: Countries + Capitals, Countries, Capitals,
and Flags. It covers the three curriculum recall skills, with Countries +
Capitals remaining the primary mode. Flags is typed Flag → Country recall and
is independently learnable. Each answered step writes its atomic skill record.
Recording Shape → Country or Capital → Country as peer Drill modes would
misrepresent progress toward the core finish line. Active Drill hides progress
treatments during recall and restores them in feedback.

Flag proficiency uses the independent established Flag layer and atomic
`flag-to-country` proficiency. It does not require Country or Capital
establishment. Setup and launch use the same membership-aware eligibility
rules; the primary Country-and-Capital status map is omitted from Flags-only
results because it does not represent Flag performance.

Playground Practice is non-recording and offers three product activities:
Recite, Map Challenge and Country Shapes. Map Challenge is the product-facing
grouping of the existing `locate-countries` and `countries-from-capitals`
concrete modes. Both use the shared geography/proficiency setup, always answer
by clicking the map, and retain their existing atomic skills:
`location-to-country` for a Country-name cue and `capital-to-country` for a
Capital cue. The selected concrete mode is transient coordinator state; it
controls setup copy, proficiency membership, launch, interaction and restart.
The cue is not saved and Map Challenge does not create a `map-challenge`
identity. This rejects adding a third execution engine or persisting a
product-level preference merely to represent the grouping.

Country Shapes uses the fixed `shape-to-country` mode and preserves the global
answer-mode behavior, including typed and multiple-choice recall. It fits
isolated source geometry, then incorrect feedback reveals the active Subregion
and highlights the target on the same map. Capital Practice and typed reverse-
Capital Practice are no longer Playground activities: country-to-capital and
capital-to-country recall remain available through recorded Home Drill and
Quiz respectively. The earlier choice to keep typed and map-click interactions
under Countries from Capitals is retired because Map Challenge is now
map-click only; the two map cues remain separate concrete modes.

Practice and Quiz keep answers, progress, accuracy, retries and results
transient. Recite retains its existing progress storage and persistence. Practice
and Quiz write no evidence, milestones, Drill progress or activity history. Recorded Drill remains Home-owned and writes its accepted evidence
before external navigation.

## Quiz

Capitals randomizes Country → Capital and Countries from Capitals randomizes
Capital → Country. Countries from Flags shows a flag for typed Country
recall. Flags from Countries asks the learner to select the flag of a named
Country. All four are non-recording and share the finite Country/direction
cursor, Geography setup, scoring, miss review, Retry missed, New quiz and
Change setup. Flag-to-Country uses its atomic recall skill. Country-to-Flag
selection has no separate durable mastery identity.

Flag targets come from active Countries in the selected launch scope
independently of map applicability. Quiz owns target sampling, run snapshots,
scoring, advancement and retry. It passes the full selected scope and active
population fallback to the shared Learning flag recognition mechanics and
commits the generated choices per question. Retry missed preserves that pool
and generates fresh target and option orders. Quiz translates results from
the shared flag selection UI into its own answer outcomes.

Neighbours has a Practice-owned multi-answer session because one target
accepts multiple Countries. The shared World-wide Subregion scope supplies
candidates. The canonical land-border graph filtered by active population
supplies required answers. Launch snapshots unique targets, Country records
and effective neighbours. Found progress, hints, reveal and secondary review
belong to session tools. The checkpoint dock summarizes resolved neighbours
and exposes the sole explicit advancement. No completion timer advances it.

## Recite

Recite has exactly three ordered typed modes: Countries, Countries + Capitals
and Countries from Capitals. Launch snapshots effective Subregion and Country
order, mode and map assistance. Only prompt controls advance the run.
A multi-Continent run follows the current Country's Continent on the
non-interactive map and read-only rail, preserving effective hierarchy order.

- `recalled`: every required prompt correct on first submission.
- `recovered`: a retry was needed, with no reveal.
- `revealed`: any required prompt used Reveal / Skip.
- `unrecited`: no persisted outcome.

Multi-prompt Countries use the worst outcome. Current-run status supersedes
history during a run. Only completed runs replace outcomes, independently per
mode and Country. Countries setup projects the stronger of latest Countries
and Countries + Capitals outcomes, while the other modes remain isolated.
A latest-outcome record lets setup status survive restart without accumulating
run history. Reusing Drill evidence would give ordered practice unintended
proficiency and scheduling effects. Recite writes no Learning milestones,
readiness, Drill or Maintenance evidence.

An incorrect answer hides the expected answer and refocuses the same prompt
after the correction dwell. Reveal / Skip resolves and advances after that
dwell. The [shared UI contract](UI.md#typed-answers-and-accessibility) owns
feedback timing and interaction guards.

## Source anchors

- `src/features/world-countries/drill/WorldCountriesDrill.tsx`
- `src/features/world-countries/drill/DrillSetup.tsx`
- `src/features/world-countries/drill/drillSessionLaunch.ts`
- `src/features/world-countries/drill/drillProficiencyScope.ts`
- `src/features/world-countries/practice/PracticeSession.tsx`
- `src/features/world-countries/practice/WorldCountriesQuiz.tsx`
- `src/features/world-countries/learning/recallSession.ts`
- `src/features/world-countries/recite/WorldCountriesRecite.tsx`
- `src/features/world-countries/recite/reciteSession.ts`
