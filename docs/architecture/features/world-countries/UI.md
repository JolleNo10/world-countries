# World Countries shared UI

Start with the [feature overview](../WORLD_COUNTRIES.md). [System](../../SYSTEM.md#top-level-ownership)
owns PageLayout geometry, [Maps](MAPS.md) owns the SVG and camera, and
[Learning](LEARNING.md#readiness-established-layers-and-progress) owns status
and proficiency meanings.

## Rails and map activities

App PageLayout owns layout geometry and responsive presentation. World
Countries workflows own semantic rail slots. Standard map activity uses
the left rail for geographic context and the right rail for workflow status
and tools. The center carries the map, immediate cue and interaction. On the Home/Continent hub, Playground landing page and Quiz setup, World Countries publishes compact product navigation through `useLayoutHeader` and the existing PageLayout header slot. It carries only Home, Playground and Quiz destination choices and an accessible current state. Active Learning, Review, Progress, Drill, Practice, Free Recall and Quiz session/result views do not publish it; workflow titles, breadcrumbs and active-session chrome remain owned by their existing surfaces. A feature-owned slot was retained instead of restoring a duplicate app-level header or adding a router, so navigation does not alter PageLayout geometry or workflow ownership.
Quiz setup is challenge-first: its native radio cards, scope summary, question count and Start Quiz action are central, while GeographySelectionRail remains the only geographic selection owner and the map is an optional disclosure. The seven challenge cards use product labels and concrete execution IDs.


Active Drill, Practice, Free Recall, Today Review and map-backed Learning use
one feature-local task/activity presentation seam. Workflows provide direction
when useful, a single task cue, compact hidden-rail context and meaningful
progress. Setup, overview, readiness and completion own their own
presentation. One task and answer-kind treatment serve both the surface and
dock. A repeated answer-kind badge duplicates the task. Country- and
Capital-answer treatments stay consistent across workflows and distinct from
setup, progress, status and result palettes.

`MapSurface` owns the feature's expand/collapse control, lightweight task
context, optional map metadata, relative feedback overlay and dock placement.
It publishes transient expanded-center state through PageLayout and keeps
the map and task interaction mounted. A workflow-local breakout would
duplicate layout ownership. Expansion resets on unmount or below the desktop
breakpoint. Expanded layout reserves the entire task row and contains the
SVG in the remaining slot. It promotes essential task context and optional
compact progress without rebuilding the rails or creating a second title.
Drill promotes run position and step progress into that context. Neighbours
keeps task progress, map and answer/checkpoint dock without a secondary
workflow companion.

The dock provides navigation, checkpoints, forms, hints and completion
actions. Checkpoint and completion status and actions stay together. Typed
Practice, Final recall and typed Drill keep answer entry below the map to
avoid obscuring labels. Map Challenge is the exception: all three concrete cues
use map clicks and keep the expected Country out of labels and target
highlights until submission. The Flag cue reuses bundled CountryFlag artwork
with neutral alternative text and a neutral map label. It has no representative
target assistance before submission; candidate interaction assistance and
geographic context remain available. The Flag stays visible through existing
map feedback and advancement. Review traversal can overlay the map, and
location click or multiple choice can attach below it. Desktop overlays fall
back to normal flow on smaller screens. Activity owners decide which state and
controls to supply.

Map-backed Learning keeps the context rail registered across walkthrough,
practice and Final recall. Walkthrough gives authoring and mnemonic support,
with full order and Set context. Active phases retain quiet, read-only orientation.
Set-local phases emphasize the current Set, distinguish preceding and
upcoming items, and retain the full sequence. The walkthrough map uses
full-order labels while the active Set is the unmuted working scope. Combined phases show the
cumulative population and Final recall shows the complete scope. Only
multi-Set runs need Set numbering. Scheduler progress uses task context
rather than duplicating the rail. The author's draft and committed sequence
contract belongs to [Geography](GEOGRAPHY.md#contextual-authoring).

## Status surfaces

Home and Drill setup share one map surface/header, scope title, optional
qualifier and status legend. The dock owns primary workflow actions. Drill
settings stay in the rails. Separate setup composition was rejected because
it displaced the map and relegated the primary action. Use the shared
learning-complete predicate for legend composition and accessible Country
descriptions. Learning shows Not learned, Countries learned with a real
diagonal swatch, and Learned. Recall health shows Weak, Developing, Strong
and Mastered. Progress displays established counts and recall distributions
for Countries, Capitals and Flags alongside the conjunctive primary Country
status. `WorldCountriesRecallBar` renders required Countries, Capitals and Flags tracks in that order using the existing progress states for aggregate geographic recall. Its compact track order is explained once per surface. The combined scope headline and count retain primary status behavior until every active Country is mastered in Countries and Capitals, then show Mastered+ percentage and count from current Flag mastery. Flags retain their independent third progress distribution. The map remains two-dimensional: Country fill and Capital inner glow; Mastered+ adds no map encoding. The third track stays in the accompanying presentation because applying a third map encoding would change the Country fill and Capital edge contract.

The Home and Continent Journey rail presents three dimension rows with
establishment, the planner's recommended emphasis and accessible per-track
actions. It labels primary Country-and-Capital completion separately from
all-curriculum completion. The hub's general Journey card follows the
recommended dimension, and the rail provides independent Flag launch.

## Typed answers and accessibility

`WorldCountriesTypedAnswer` owns prompt-scoped input and feedback. The
provided prompt key clears stale value and feedback. An explicit accessible
label describes the answer separately from visual placeholder text. Enter,
Check and native submit share one deduplicated path and reject blank answers.

Exact, fuzzy, incorrect and revealed feedback use the shared centered
overlay over the active map or artwork. The dock owns answer entry and
answerable-state actions, including workflow-owned Review delayed-retry Skip
and Free Recall capital Skip. Exact feedback lasts **500 ms**. Incorrect and revealed
feedback lasts **1800 ms**. Resolved prompts advance after the relevant
dwell without a generic Continue/Next action. Free Recall uses a local repeated-entry
form: incorrect answers retry without disclosure, accepted Countries return to
unordered entry, and a Capital can be skipped without ending the run.
The shared quiz frame hosts a floating feedback card for all challenges.
Resolved questions advance after feedback when voice answers are enabled and require explicit continuation otherwise. In multi-answer questions,
interim feedback stays in the overlay until the next guess or the question
resolves.

Free Recall uses the same feedback dwell but owns an unordered repeated-entry form. Its final accepted Country or Capital remains visible through feedback before results; Country-to-Capital entry and input focus are restored only after the enabled phase commits. Finish and Skip are disabled during feedback, and the center dock keeps Finish and result actions available when responsive layout suppresses rails.

By default, accepted fuzzy feedback enters inline spelling practice that
requires two consecutive exact spellings. Focus moves to the spelling input
and then to Continue when remediation completes. Remediation writes no
evidence. Workflow owners provide classification, disclosure, evidence,
advancement and repair. Multi-answer Practice reuses the feedback lifecycle
while owning repeated-answer state.

Learning Review arrows traverse only and stop at boundaries. Safe Enter
targets the single visible primary action in non-editing states. Native
controls keep their own key behavior. Workflow shortcuts are suppressed for
modifiers, repeated keys, editable controls, overlays, unavailable or
disabled actions and timer-owned feedback. Ready/gate status uses polite
accessible semantics and focuses the primary action after transition.


Guided Learning may show an optional fact for the Country currently being introduced in the context rail; its fact category follows the active Countries, Capitals or Flags track.

Previous-answer facts in Review and Strengthen remain optional, transient session context. They may describe only the most recently resolved prior answer and must be suppressed whenever that Country is the current prompt, so they never disclose its answer.
## Flag presentation

`CountryFlag` renders bundled artwork for a Country in the space supplied
by the caller. It preserves original proportions and nonrectangular shapes
and shows a visible fallback for missing artwork. The workflow owns answer
disclosure. In Quiz, an unanswered flag prompt has a neutral image label
and selection buttons have neutral numbered labels. Correction and results
may identify the shown flags by Country.

\`FlagSelectionQuestion\` renders the committed options as native buttons and
owns prompt-local answer locking, correctness against the supplied target,
reveal and the shared feedback dwell and cleanup. It reports the selected
Country or reveal with correctness and elapsed time. The caller keys each
prompt and owns advancement, scoring and evidence policy. Sharing the UI
through a Quiz-specific answer type would couple other callers to Quiz
scoring.

Flag Learning uses the same walkthrough and checkpoint controls and gives
each recognition occurrence its own selection component. The context rail
shows geography, Set and practice progress. Flag Learning omits the Country
order list and authoring controls to keep the committed answer sequence out
of typed Recall, Mix and Final recall.

`StagedLearningTypedQuestion` owns the typed-answer adapter and invokes the
shared feedback, spelling and transition lifecycle. Country and Capital
presentation supply map cues and use map-mounted feedback. Flag
presentation supplies neutral flag cues and attaches the same feedback over
the artwork. Before submission the Country answer is absent from labels,
headings and rails. Recreating typed answer handling in Flag presentation
would duplicate remediation, latency and evidence behavior.

Today Review and Strengthen use the same typed-answer lifecycle for map
and Flag cues in one block. Flag prompts show neutral artwork and keep
geographic scope in the Today rails. Feedback overlays the flag. The map
surface and its layout registration unmount when the next cue is a flag.
Today and Flag Drill share the non-map Flag activity surface, which owns only
neutral artwork, task context, feedback overlay and answer dock. Flag Drill
keeps geographic scope and session progress in the rails and hides
Country/Capital mnemonic assistance so it cannot disclose the expected answer.

## Source anchors

- `src/app/layout/PageLayoutContext.tsx`
- `src/features/world-countries/ui/MapSurface.tsx`
- `src/features/world-countries/ui/TaskDockMessage.tsx`
- `src/features/world-countries/ui/GeographySelectionRail.tsx`
- `src/features/world-countries/ui/WorldCountriesMapHeader.tsx`
- `src/features/world-countries/ui/WorldCountriesRecallBar.tsx`
- `src/features/world-countries/ui/WorldCountriesTypedAnswer.tsx`
- `src/features/world-countries/ui/CountryFlag.tsx`
- `src/features/world-countries/ui/FlagSelectionQuestion.tsx`
- `src/features/world-countries/ui/WorldCountriesAnswerFeedback.tsx`
- `src/features/world-countries/ui/WorldCountriesAnswerSemantics.ts`
- `src/features/world-countries/learning/flows/GuidedLearningRails.tsx`
- `src/features/world-countries/learning/flows/LearningMapSurface.tsx`

Typed geography sessions own a transient voice toggle across prompt changes.
The answer control captures one utterance at a time and submits the transcript
through its workflow evaluator with fuzzy credit disabled. Transcription uses
a device-configured English speech service. Hotwords use the full activity
scope and requested answer kind. Expected answers come first, followed by
the other names alphabetically. The prompt describes the answer kind and
the narrowest shared geography of the valid answers (subregion, continent
or world). This gives recognition context even in a mixed quiz.
Pools below ten names expand to the represented continents, then to the
active population if still small.
Before grading, voice input can normalize a unique close spelling or sound
variant in this vocabulary. Exact names and aliases worldwide take precedence,
and competing matches prevent correction. Correction uses the full vocabulary
independently of hotword order to avoid favoring the expected answer.
