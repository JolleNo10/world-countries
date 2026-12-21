# World Countries activities

Start with the [feature overview](../WORLD_COUNTRIES.md). See [Geography](GEOGRAPHY.md)
for scope and order, [Learning](LEARNING.md) for skill and proficiency meanings,
and [UI](UI.md) for shared answer handling.

## Setup and launch

Home owns recorded Drill entry from its Next Step hub and learned-Subregion shortcuts. Playground is a separate destination for the non-recording Practice modes and Free Recall; it selects the activity before setup. Quiz is a separate destination that opens directly into its existing finite scored setup. `WorldCountries.tsx` supplies the feature-owned navigation and keeps the originating World or Continent context for destination returns; active sessions do not publish that navigation.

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

Free Recall setup and results remain transient; the retained legacy Recite record is owned only by the transfer boundary.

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
Drill/Practice coordinator; Today Learning, Quiz, and Free Recall keep their own
lifecycle contracts. Later settings and evidence changes apply only to
subsequent runs.
Random versus ordered Drill scheduling is separate from authored order.

## Drill and Practice

Recorded Drill accepts any nonempty selection of Countries, Capitals and Flags,
in that order per Country. Countries and Capitals are selected by default.
A separate combined option would duplicate the individual selections. Flags is typed Flag → Country recall and
is independently learnable. Each answered step writes its atomic skill record.
Recording Shape → Country or Capital → Country as peer Drill modes would
misrepresent progress toward the core finish line. Active Drill hides progress
treatments during recall and restores them in feedback.

Flag proficiency uses the independent established Flag layer and atomic
`flag-to-country` proficiency. It does not require Country or Capital
establishment. Setup and launch use the same membership-aware eligibility
rules; the primary Country-and-Capital status map is omitted from Flags-only
results because it does not represent Flag performance.

Playground Practice is non-recording and offers Map Challenge and Country Shapes; Free Recall is the separate unordered memory-reconstruction activity. Map Challenge groups the existing `locate-countries`, `countries-from-capitals` and `countries-from-flags` concrete modes. All three use the shared geography/proficiency setup and always answer by clicking the map. Their atomic skills are `location-to-country` for Country name, `capital-to-country` for Capital and the existing `flag-to-country` skill for Flag. The Flag cue remains non-recording and creates no new mastery track or identity. Proficiency-backed Flag scope uses independently established Flags and atomic Flag proficiency without requiring Country or Capital establishment.

The selected concrete mode is transient coordinator state; it controls setup copy, proficiency membership, launch, interaction and restart. The cue is not saved and Map Challenge does not create a `map-challenge` identity. Flag targets use shared artwork and ambiguity rules: targets without bundled artwork are ineligible, and both indistinguishable targets are excluded when they share a Continent in the resolved answer population. Practice owns this transient eligibility; it changes neither geography nor other Flag activities. This rejects a third execution engine or a persisted product-level preference for the grouping.

Country Shapes uses the fixed `shape-to-country` mode and preserves the global
answer-mode behavior, including typed and multiple-choice recall. It fits
isolated source geometry, then incorrect feedback reveals the active Subregion
and highlights the target on the same map. Capital Practice and typed reverse-
Capital Practice are no longer Playground activities: country-to-capital and
capital-to-country recall remain available through recorded Home Drill and
Quiz respectively. The earlier choice to keep typed and map-click interactions
under Countries from Capitals is retired because Map Challenge is now
map-click only; the three map cues remain separate concrete modes.

Practice, Quiz and Free Recall keep answers, progress, accuracy, retries and results
transient. Free Recall writes no durable progress; the legacy Recite record remains untouched and transfer-compatible. Practice
and Quiz write no evidence, milestones, Drill progress or activity history. Recorded Drill remains Home-owned and writes its accepted evidence
before external navigation.

## Quiz

Quiz is the independent finite, randomized, non-recording destination. Its
seven product challenges use these execution directions:
**Capitals** (Country → Capital), **Reverse Capitals** (Capital → Country),
**Identify Flags** (flag → Country), **Match Flags** and **Similar Flags**
(both Country → flag), **Construct the Flag** (Country → outline and colours),
and **Neighbours** (multi-answer land-border recall).
`QUIZ_TYPE_DEFINITIONS` owns the product labels.

The Quiz coordinator opens directly into a challenge-first setup. Native
challenge selection, question count and a compact scope summary are central;
`GeographySelectionRail` remains the owner of geographic membership and
an optional map disclosure is only a supporting editor. World and Continent
entry are contextual, while all selection remains transient and editable.
Question eligibility and count normalization use the selected concrete type,
active population and land-border/flag rules. Quiz runs snapshot Countries,
scope, generated flag options, question order and the current fuzzy-matching
setting. Active sessions use that committed configuration; retry preserves the
relevant snapshot, while a new quiz samples again from current valid setup.

Ordinary recall, Neighbours and Construct the Flag keep their separate session engines.
All challenges compose the Practice-owned quiz session and results frames for
question progress, both rails, and the score. A correct question earns one
point. Neighbours counts a target only when all neighbours are named without
hints or errors, using the same criterion for the score and Retry missed.
Challenges supply their prompts, answer controls, and review details. Separate
challenge layouts would duplicate the progress, scoring presentation and exit
controls. The shared quiz session frame hosts feedback over the top of the
question column. The challenge engines supply outcomes and continuation actions.
Challenge-local feedback placement was rejected because it can diverge across
engines. Quiz advances after a resolved question through explicit continuation or automatically after feedback with voice answers enabled.
Quiz exits from an active run to its local setup, and results expose Retry missed, New quiz
and Change setup in that order when misses exist (New quiz first when none do).
Results summarize the finite run and never present accuracy or review as
mastery. Quiz writes no evidence, milestones, schedules, scores or history.

Flag targets come from active Countries in the selected launch scope
independently of map applicability. Quiz owns target sampling, run snapshots,
scoring, advancement and retry. It passes the full selected scope and active
population fallback to the shared Learning flag recognition mechanics and
commits the generated choices per question. Retry missed preserves that pool
and generates fresh target and option orders. Quiz translates results from
the shared flag selection UI into its own answer outcomes.

Similar Flags uses Quiz-owned groups of bundled flags that share visible
design elements. Geographic scope selects the targets. Every option comes
from the target's group and the snapshotted active population, so comparisons
can cross geographic scope. The shared ambiguity check applies to every pair
in the grid. A target with no usable group partner is ineligible. Adding
unrelated fallback flags would remove the visual comparison this mode tests.
The existing flag selection direction, scoring and retry lifecycle serve both
Match Flags and Similar Flags.

Construct the Flag owns a Quiz-local answer catalog keyed by canonical Country ID. Its curated colour families determine scoring and its samples map bundled artwork to progressive colour reveals. The default run asks for primary flag colours; emblem-only colours are neutral and do not affect score or completion. The optional Include emblem colours setting restores the full-colour challenge, and the run snapshots that setting with eligible targets. Declarative base-shape previews hide emblem details where needed, while full-art flags retain their raster preview with emblem-only colour families masked until primary colours are complete. Treating each SVG paint value as a separate answer would make grading depend on shading and artwork implementation. A wrong primary guess or explicit reveal counts as a miss, and advancement is explicit after resolution.

Neighbours has a Practice-owned multi-answer session because one target
accepts multiple Countries. The shared World-wide Subregion scope supplies
candidates. The canonical land-border graph filtered by active population
supplies required answers. Launch snapshots unique targets, Country records
and effective neighbours. Found progress, hints, reveal and secondary review
belong to session tools. The checkpoint dock summarizes resolved neighbours
and exposes the sole explicit advancement. No completion timer advances it.

## Free Recall

Free Recall is the Playground activity for unordered, non-recording memory
reconstruction. Setup snapshots the selected active Country records, applicable
active population, selected Subregion identities, scope label, one of two modes
(countries or countries-capitals) and the fuzzy-matching preference. The
session stores only recalled Country IDs, Capital outcomes keyed by CountryId,
the pending Capital, and active/completed phase. It derives counts, missing
membership and map presentation from that state.

Countries may be entered in any order. Answers resolve against the committed
active population before scope membership is checked; duplicate, outside-scope,
ambiguous, unrecognized and fuzzy outcomes remain distinct. In combined mode
an accepted Country enters the Capital phase only after its accepted Country
feedback dwell; the Capital can be answered, retried or skipped before
unrestricted Country recall resumes. A skipped Capital is not recalled and
never prevents another Country answer. The active view owns the feedback and
focus lifecycle, while the coordinator owns the single session-to-results
transition after the final accepted feedback has settled. Explicit Finish is
guarded by that same lifecycle.

The active map progressively reveals recalled Countries while hiding
unrecalled geometry and keeping the committed scope authoritative. It uses a
stable World or Continent overview and never supplies an authored order, target
location, expected answer or historical status. A multi-Continent run defaults
to World; its transient map-view control can inspect participating Continents
without changing committed membership, matching candidates, outcomes or answer
entry. Results use the same independent view choice and reveal missed
Countries and Capital associations only after completion or explicit Finish &
reveal missing answers. Recall again creates a fresh run from revalidated
setup; if the configured active scope is empty it returns to setup. Change
setup preserves the editable configuration. Free Recall writes no evidence,
milestones, schedules, history or new progress records.

A sequential prompt queue was rejected as the session authority: it would
constrain the learner's valid recall order and create a second expected-answer
state. The membership sets and pending Capital above are the sole transient
session authority. The old world-countries-recite-progress record is retained
only as historical transfer data and is not read or written by Free Recall.

## Source anchors

- `src/features/world-countries/drill/WorldCountriesDrill.tsx`
- `src/features/world-countries/drill/DrillSetup.tsx`
- `src/features/world-countries/drill/drillSessionLaunch.ts`
- `src/features/world-countries/drill/drillProficiencyScope.ts`
- `src/features/world-countries/practice/PracticeSession.tsx`
- `src/features/world-countries/practice/WorldCountriesQuiz.tsx`
- `src/features/world-countries/learning/recallSession.ts`
- `src/features/world-countries/freeRecall/WorldCountriesFreeRecall.tsx`
- `src/features/world-countries/freeRecall/FreeRecallSessionView.tsx`
- `src/features/world-countries/freeRecall/FreeRecallSessionRails.tsx`
- `src/features/world-countries/freeRecall/freeRecallSession.ts`
- `src/features/world-countries/practice/QuizResults.tsx`
- `src/features/world-countries/practice/NeighboursQuizResults.tsx`
