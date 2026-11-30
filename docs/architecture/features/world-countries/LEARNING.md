# World Countries Learning and recall

Start with the [feature overview](../WORLD_COUNTRIES.md). [Today](TODAY.md)
owns queue eligibility and hub planning. [Persistence](../../PERSISTENCE.md)
owns stored identities, migration and compatibility.

## Atomic identity and evidence

\`recallTargets.ts\` defines three skill relationships.

- Primary mastery counts the two core skills, \`location-to-country\` and
  \`country-to-capital\`. Adding Flag recall would change established completion
  requirements.
- Curriculum includes both primary skills plus \`flag-to-country\` and governs
  acquisition evidence. Flag proficiency is available through its atomic
  skill. Guided Learning offers Countries, Capitals and Flags.
- Supplementary mastery aggregates performance-only skills outside primary
  mastery and the curriculum, currently \`shape-to-country\` and
  \`capital-to-country\`. Including Flag recall in this rollup would classify
  a curriculum skill as performance-only.

A stable Country and skill identify an atomic target. Mode labels, source SVG
IDs and activity names do not identify targets. A multi-skill run records each
answered atomic prompt independently.

The feature constructs opaque recall IDs for `core/learning` and interprets
retained evidence. New feature evidence distinguishes `recall` from `recognition`
and records the learner-local date at answer time. Histories may contain
missing or unknown evidence kinds and provenance. Preserve those values
until the evaluator interprets them. Casting old records to current writer
types would misstate their provenance.

- Explicit `learning` provenance identifies guided acquisition or
  reacquisition for all curriculum skills, including Flag recall. It can
  establish the Learned floor and supplies no mastery dates. Learning
  evidence is excluded when calculating performance proficiency and lapses.
- `review`, `strengthen` and `drill` are performance evidence and can
  advance a target independently of guided Learning. Flag → Country
  receives recorded performance evidence from Review, Strengthen and Drill.
  Its atomic proficiency uses the same evaluator as the two primary
  skills. Primary mastery still counts Countries and Capitals.
- Without explicit Learning provenance, the first legacy effective-local-day
  cluster is acquisition-equivalent for core skills. Later clusters use
  performance interpretation. Once explicit Learning exists, all Legacy,
  untyped and unknown rows use performance interpretation. Consuming a
  second acquisition cluster would suppress genuine retained performance.
  This inference is limited to the two historical core skills. Flag recall
  requires explicit `learning` provenance for acquisition. Legacy evidence
  for Flags, shapes and reverse Capital recall has performance interpretation.
- `legacy` records migration uncertainty and is reserved for compatibility. Guessing whether historical
  evidence was Review, Strengthen or Drill would invent distinctions with
  identical proficiency effect.

Grouped recall history and its atomic projections form a coherent
`RecallSnapshot` for an active population and evidence revision. The same
evaluator supplies optional diagnostic traces of classification and projected
status. Independent derivations would repeat history processing and could
disagree. Persisted proficiency caches would compete with retained evidence.
Subregion milestones publish their own feature-local revision.

## Flag recognition

\`flagRecognition.ts\` owns indistinguishable-flag exclusions and option
generation from caller-supplied populations with artwork. It tries preferred
distractors before fallback, excludes conflicts across the whole option list
and returns randomized choices only when at least one distractor is usable.
Keeping these rules with each activity would let flag eligibility and option
generation diverge. Callers own population, committed options and session
policy.

## Performance projection and spacing

Learned is the floor. Weak requires a performance failure. Developing and
Strong reflect performance progression beyond Learned. The mastery finish
line is successful, qualifying explicit performance recall on three distinct
learner-local dates after the applicable failure boundary. Recognition and
missing or unknown kinds cannot supply those dates. `hasEverMastered` tracks
historical qualification even when current proficiency drops.

An isolated failure drops one band from Mastered to Strong. A same-day
retry remains Strong. The first later qualifying explicit recall date restores
Mastered. Another processed failure before recovery cancels that acceleration
and restores normal three-date post-failure progression. Later Learning does
not alter that timeline. Deriving Weak from a milestone would treat newly
taught items as failed recall and add a competing status authority.

Review spacing derives from the same retained history. The interval ladder is
`1, 3, 7, 14, 30, 60` days. Clean typed-recall days advance it. An isolated
lapse regresses one level and repeated difficulty regresses two. Multiple
attempts on one local date count as one event in the spacing projection.
Two clean recall days clear difficulty. Persisting a schedule, difficulty
flag or `nextReviewAt` would let the derived schedule drift from evidence.
Today uses the schedule's reason in aggregate and per-prompt explanations.

## Readiness, established layers and progress

Durable readiness projects independent `countriesLearnedAt` and
`capitalsLearnedAt` milestones for the applicable membership into
`NOT_LEARNED`, `COUNTRIES_LEARNED` and
`COUNTRIES_AND_CAPITALS_LEARNED`. An early Capitals fact survives without
creating a Capitals-only readiness state. Countries are the foundation.
Completing Capitals never clears or fabricates Countries evidence or
completion. Standalone Capital Learning can still run at its intended
non-Today entry points.

The established-layer projection in `learningReadiness.ts` provides
independent Country ID sets for Countries, Capitals and Flags over the
applicable active membership. A layer accepts a matching durable milestone
or historical mastery of its curriculum skill for **every** active Country
in the Subregion. Capitals can be established independently, while combined
primary readiness is Country-first. Today derives that readiness from the
same projection it supplies to planning, Journey and Progress. Country
establishment unlocks the Capital recommendation and Location → Country
Review. Combined readiness gates Country → Capital Review. Introduction,
partial practice and incidental work on another skill are insufficient.
Historical qualification sets no milestone.
Later failures change current proficiency and Review urgency while curriculum
remains established. Drill setup has a separate display-only Countries readiness
bridge when all active Countries have current Location → Country
proficiency of Developing or better. That bridge writes neither milestone
nor evidence and has no Today planning authority.

One Country status model drives Home, Drill setup, Practice setup and Drill
results. Per-activity ladders were rejected because the same status would
mean different things across surfaces. The primary status gates recall
health until both layers are established. The status map uses neutral
Not learned and diagonal Countries learned presentation until the handoff,
including during active Capital Learning. After handoff, Country recall
drives polygon fill and Capital recall drives the inward edge on the same
geometry. Both use Learned, Weak, Developing, Strong and Mastered. The
internal two-layer milestone adds no third Learning pattern or display mode.
See [UI](UI.md) for legend and accessible presentation.

Per-skill distributions gate each track against its own layer when readiness
is supplied. Below that layer the track reports `NOT_LEARNED`. Drill
setup deliberately omits readiness gating for the distributions so that
recorded progress remains visible. Complete-Country recall status is
conjunctive across the two skills. The highest reached rung supplies scope
status, in order: Not learned, Countries learned, Learned, Weak, Developing,
Strong, Mastered. The first three are milestones without percentages or rung
promotion. A fully reached recall rung below Mastered promotes to the next
at 0%. A reached share never rounds down to 0%. Always headlining Mastered
hid intermediate progress, while using the weaker of the atomic tracks for
this rung described no actual set of Countries.

The primary mastery percentage, where shown, is the strict minimum of the
current Country and Capital mastered ratios over the active population. The
scope headline preserves its existing rung and count behavior until every
active Country is currently primary mastered; it then derives Mastered+ and
its percentage from the current Flag-mastered Country count. This promotion is
a current projection over CountryProgress and atomic Flag proficiency, not a
persisted status or additional proficiency level. Replacing primary mastery
with three-skill mastery was rejected because it would change existing
geographical achievement and completion semantics.
The fully mastered Country count is the strict overlap of the two mastered
sets, which can be smaller. Separate atomic distributions may show Mastered
segments even when no Country is Mastered on both tracks. A progress surface
may pass the scope rung to the shared summary in place of its default mastery
headline. Drill setup centers scope and launch rather than a mastery summary.

Flag establishment is independent. The applicable `flagsLearnedAt`
milestone or historical Flag mastery for every active Country in the
Subregion establishes that layer. Historical establishment writes no
milestone. Flag Review and Strengthen use this independent layer as their
eligibility gate. All-curriculum completion requires all three established
layers. The primary Country-and-Capital
readiness, mastery and status map retain their own completion rules.

Scope progress counts established Flag Countries from the applicable
Subregion projection and uses every active Country in the denominator.
Current mastery and the Flag state distribution use the existing
`flag-to-country` proficiency. An unestablished Country at the atomic
Learned floor displays as Not learned, while actual recall performance can
be visible before the entire Subregion is established. Historic mastery
can therefore establish the Flag layer even after current recall has
declined. Scope totals are derived from the same Today evidence snapshot
and milestones.

## Sets, staged flows and completion

Countries, Capitals and Flags share the staged flow model, scheduler,
ordered Final recall and `useStagedLearningFlow` lifecycle. Country Find and
Flag Select use one recognition scheduler. Capital Learning proceeds
directly from Meet to typed Recall. Separate track engines would duplicate
readiness and completion rules.

The maximum new items per Set is captured at multi-Subregion launch and
applied independently to each Subregion. Partition committed effective
Country order into bounded Sets without a one-item tail. Country Learning
uses Meet, Find and typed Recall. Flag Learning uses Meet, Select and typed
Flag-to-Country Recall. Each Select occurrence commits choices from the
current Set and falls back to the launch population with artwork. The
scheduler receives measured latency and correctness after feedback. A reveal
counts as unsuccessful recognition. A Set with a target that has no usable
distractor proceeds to typed Recall.
After the second and later Sets, cumulative Mix/Combined practice precedes
the next Set. A multi-Set run requires full-scope Combined practice before
Final recall. A one-Set scope has no duplicate Combined stage. An authoring
draft can override the rail/map preview, but session scope and restart use
committed run order.

Every temporary recognition, typed Recall or Mix scope starts a fresh
scheduler session through the feature-owned round scheduler. Acquisition
advances on correctness, spacing and hint eligibility, not answer speed. The
scheduler receives measured latency only to preserve invalid-latency handling;
it has no configurable speed threshold. `sessionUnmasteredShare` controls the
batch-relative need weights. Temporary stages never write evidence or
milestones and are not persisted.

The inherited generic core scoring boundary was retired because World Countries
was its only production consumer and the temporary scheduler implements this
feature's acquisition policy. Its configurable speed requirement was also
retired: Learning had supplied an infinite threshold solely to disable it.
Durable mastery and review scheduling remain separate feature-owned projections
of retained evidence; no generic spaced-repetition replacement is introduced.

Whole-scope ordered Final recall requires a clean pass with repair. Each
session assigns a transient sequence to its prompt occurrences. Every
accepted answer that leads to another prompt advances that sequence,
including repeated errors at the same repair position. Typed answer state
resets by occurrence. The Country ID continues to identify the evidence
target.

Normal forward action after the final practice checkpoint starts it
directly. Jump to Final recall from the initial walkthrough opens the same
gate without asserting completion. The gate also offers explicitly confirmed
`Skip as completed`. Run completion is attributed to the launched membership,
not live Settings. A proficiency launch freezes its scope and cannot grant a
partial Subregion milestone.

| Run | Answered Final recall evidence | Milestone permission |
| --- | --- | --- |
| Curriculum | One `recall` attempt per answered prompt with `learning` provenance when enabled | Owning layer over launched Subregion membership |
| Today Relearn | Same acquisition evidence from answered prompts | Keeps existing completion and writes no milestone |
| Temporary proficiency scope | Uses the flow's evidence permission independently of completion | No Subregion milestone |

Confirmed skip asserts one successful `learning`-provenance `recall`
attempt per launched Country with non-finite latency only when it establishes
a permitted milestone. A skip that writes no milestone asserts no evidence.
Flag Final recall records `flag-to-country` acquisition evidence with
measured latency for answered prompts and learner-local dates. Its own
membership-scoped milestone is independent of Country and Capital completion.
Ordinary milestone writes do not synthesize answers. Repetition in
Meet, Find, Select, Recall or Mix is evidence-free because it would make a single
acquisition session drive performance proficiency. Historical reconstruction
is a separate [storage compatibility contract](../../PERSISTENCE.md#migration-and-isolation-rules).

The shared Learning lifecycle records at most one answer per permitted Final
recall occurrence. Exit, completion navigation and continuation lock the
run and wait for its accepted evidence writes to settle. This keeps the hub
refresh and the next launch behind those writes while preserving best-effort
attempt persistence and independent milestone writes. Replacing the run
invalidates its pending navigation.

## Source anchors

- `src/features/world-countries/learning/recallTargets.ts`
- `src/features/world-countries/learning/flagRecognition.ts`
- `src/features/world-countries/learning/recallHistory.ts`
- `src/features/world-countries/learning/recallMastery.ts`
- `src/features/world-countries/learning/recallProgress.ts`
- `src/features/world-countries/learning/reviewSchedule.ts`
- `src/features/world-countries/learning/learningReadiness.ts`
- `src/features/world-countries/learning/scopeProgress.ts`
- `src/features/world-countries/learning/scopeStatus.ts`
- `src/features/world-countries/learning/countryStatusMap.ts`
- `src/features/world-countries/learning/stagedLearningPlan.ts`
- `src/features/world-countries/learning/stagedLearningFlow.ts`
- `src/features/world-countries/learning/roundScheduler.ts`
- `src/features/world-countries/learning/schedulerLearningSession.ts`
- `src/features/world-countries/learning/orderedRecallSession.ts`
- `src/features/world-countries/learning/finalRecallEvidence.ts`
- `src/features/world-countries/learning/flows/useStagedLearningFlow.ts`
