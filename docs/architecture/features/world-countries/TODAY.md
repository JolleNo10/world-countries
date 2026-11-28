# World Countries Today and Journey

Start with the [feature overview](../WORLD_COUNTRIES.md). Load
[Learning](LEARNING.md) when changing projections, evidence or curriculum
semantics. Today owns how the hubs consume those contracts.

## Scope and orchestration

World Home and the Continent hub share one scope-data lifecycle that loads
retained evidence and derives the scope's recall snapshot, plan and Progress. Planning and presentation consume the same derived established Learning Readiness projection.
A second persisted or globally cached model would need independent
invalidation and duplicate evidence authority.

Hub focus and action priority are pure derivatives of scope data and explicit
learner selection. One discriminated activity surface owns transitions,
refresh and completion feedback. Child workflows own queues, session
mechanics and durable evidence or milestone writes. Independent active flags
would allow conflicting workflows. Obsolete async completions cannot publish
feedback into another scope. A separate cancellable World-wide Continent
completion lookup supplies World Journey context unavailable to the current
Continent snapshot.

A Learning run commits its track, launch purpose, Subregion, Continent and
ordered Country entries together. Countries, Capitals and Flags share this
activity and return path. Curriculum can grant the track's milestone for an
eligible whole-Subregion launch. Relearn retains existing completion.
Treating Flags as a separate activity kind would duplicate the launch and
return lifecycle.

## Review and Strengthen

- Only core skills with their corresponding established Learning layer are
  eligible. Introduction by successful evidence helps curriculum planning
  but is insufficient to qualify for Review or consolidation. Consolidation
  uses established, non-mastered eligible targets and the guided typed free
  recall and evidence path. Established layers, rather than a separate
  introduction predicate, provide the eligibility gate.
- At least three due targets qualify a scheduled Review opportunity. When
  below that threshold, the planner can offer bounded Strengthen from
  unfinished core recall. Curriculum is independently derived. All due work
  remains visible to urgency/count derivation, while the launch block has at
  most eight candidates.
- Priority is latest failure, then missing successful typed recall, then
  scheduled or overdue review. Within a tier, prefer unseen Countries and
  different Continents, Subregions and skills. Where several candidates
  remain equally suitable, the chooser samples the rank-ordered pool.
  Variety cannot override urgency.
- A five-minute planning cooldown runs from the newer of the latest attempt
  and applicable Learning milestone. Successful qualifying explicit recall
  on the current learner-local date gives that target consolidation rest
  for the date. These filters change no evidence, schedule or proficiency.
- Blocks are repeatable choices with no daily or visit gate. On completion,
  refresh retained evidence and rederive eligibility. Remaining eligible
  work can produce another block immediately. A remembered list of targets
  from the last Strengthen block would disagree with reload and remount.
  The active Review queue owns delayed retry. Plans, blocks, retries and
  checkpoints are transient. Blocks never auto-chain or start another mode.

## Hub focus and action priority

For each active Subregion, recommend Countries when any Country remains
unintroduced or the Country layer is unestablished. Then recommend Capitals
if that layer is unestablished. Take the first applicable recommendation in effective order. Explicit
valid geographic selection wins over planner focus. The same focus drives
rail selection, Journey context, map outline and local Learning launch.
World Home associates that Subregion with its Continent row. Ignore or clear
selection when it leaves the active scope. If curriculum is complete, the
first incomplete core-recall Subregion can orient recall without appearing
as unfinished Journey. Review block order never selects geography.

The Next Step hub chooses in this order:

1. Scheduled Review.
2. Strengthen under high consolidation pressure.
3. Journey.
4. Ordinary Strengthen.
5. Contextual freeform action.

The hub prefers the selected Subregion's available Learning action. A
completed Subregion may remain selected while the hub offers unfinished
Journey elsewhere. The default freeform destination is Playground. In a
Continent hub, an explicitly focused learned Subregion can instead offer
direct scoped Drill. Supporting rails show status, counts, orientation and
feedback. The map-attached hub owns primary Review and Strengthen actions.

Other options offers Learn flags or Relearn flags for the focused Subregion.
The action launches its active Countries in effective order without requiring
Country or Capital completion. Today loads Flag evidence for the independent
establishment check. Flag completion or exit returns to the originating hub
and refreshes evidence, with the existing geographic focus retained while it
remains applicable.

## Journey and completion

Journey is derived from Countries → Capitals → Region learned. Long-term
Mastery can continue to develop after both curriculum layers are established.
The optional Continent preference biases only World curriculum while that Continent has unfinished
Journey work. It leaves Review and per-Subregion readiness unchanged. When exhausted, it clears and normal
effective order resumes. Reordering authored geography would permanently
change navigation merely to express a temporary learning-path preference.
Journey steps, active Subregion, navigation and planner focus remain transient.
Flag Learning stays outside automatic recommendations and completion handoffs.
Adding Flags to Journey would change the established Countries and Capitals
path.

Durable Learning completion writes first, then Today observes the Learning
revision and reads the latest recommendation for an optional same-focus
Country-to-Capital or later Journey handoff. Continuation requires an
explicit action and there is always a return to the current hub. Learning
waits for its accepted Final recall writes before invoking either destination.
If no next Journey exists, return to the current hub. Review and Strengthen
remain distinct choices. Caller-owned Learning outside Today receives no
fabricated handoff.

Relearn keeps durable completion and can celebrate again without a next-region
handoff. Continent celebration and badge derive from every active Country in
the run's Continent having both layers established. Reordering Subregions or
finishing the last item in authored order cannot imply completion. Otherwise
celebration is Subregion-level. When a complete Continent has no next World
recommendation, the badge omits the optional next-Continent action. When the
independent World planner still recommends work inside the supposedly complete
Continent, suppress the badge and its handoff.

## Derived Progress

World Progress summarizes Continents and Continent Progress summarizes
Subregions. It combines strict complete-Country counts, separate atomic
distributions, Subregion Journey and Continent core-recall completion rollups.
Progress reads [Learning's projections](LEARNING.md#readiness-established-layers-and-progress)
and has no evidence or scheduling authority. Progress rails explain scope and
state without choosing Hub actions. Checkpoint docks narrate completion and
next action, while maps keep geographic context. Completed Review counters
remain transient Home feedback.

## Source anchors

- `src/features/world-countries/today/WorldCountriesToday.tsx`
- `src/features/world-countries/today/useTodayScopeData.ts`
- `src/features/world-countries/today/todayHubModel.ts`
- `src/features/world-countries/today/useTodayActivity.ts`
- `src/features/world-countries/today/useTodayContinentCompletion.ts`
- `src/features/world-countries/today/todayPlan.ts`
- `src/features/world-countries/today/journeyPresentation.ts`
- `src/features/world-countries/today/TodayReviewSession.tsx`
- `src/features/world-countries/today/reviewInterleaving.ts`
- `src/features/world-countries/today/WorldCountriesProgressView.tsx`
- `src/features/world-countries/today/journeyPreferenceStore.ts`
