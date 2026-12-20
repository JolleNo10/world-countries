# Quiz answer feedback

- Fixing the feedback card to the viewport bottom separated it from the
  question and answer, especially on tall screens. The follow-up anchored
  feedback to the answer controls, which still put it below the requested
  area. Anchor the card to the top of the recall quiz column so it overlays
  the progress and prompt region marked in the screenshot.
- The placement correction reached only recall because Construct the Flag
  and Neighbours rendered their feedback independently. Put shared placement
  in the quiz frame and check every session engine when changing quiz feedback.

# Restore startup and settings boundaries

- Adding a feature runtime import to the low-level settings module pulled the
  World Countries runtime tree into settings persistence. Keep that dependency
  type-only and validate versioned transfer choices in the transfer parser.
- Reusing a modal instance from startup checking through migration left focus
  on the dialog after the action appeared. Remount the startup modal when
  moving between recovery and compatibility screens so focus enters the new UI.
- A restore test used an ID outside the canonical catalogue in a retained
  membership fingerprint. Use a canonical optional entity when testing how the
  membership reader interprets restored history.

- Applying replacement strings in file order could exhaust quota before a
  smaller replacement freed space. Apply removals and shrinking replacements
  first so retry can finish when the final state fits.
- A service worker refresh initiated before restore could reload the app while
  recovery was active. Suppress automatic reload callbacks during restore
  suspension and require the explicit restart after completion.

# Async UI test synchronization

- A single event-loop tick is not evidence that an asynchronous `FileReader` operation and its React state update have rendered. Synchronize test helpers with the expected observable DOM state, keep the asynchronous yielding inside `act(...)`, and use a timeout only as a failure guard.

# Recite map source ownership

- A performance optimization forced multi-continent Random Recite onto the World SVG, which dropped regional microstate geometry and task assistance. Map asset selection must follow the active target Country's Continent; optimize source switching separately from target framing.

# Adaptive target framing

- The adaptive regional scale check used the full Country bounding box even when target-centric selection had chosen a representative task component. Keep legibility checks aligned with `TargetComponentSelection`, while retaining full geometry only as the fallback for ordinary targets without a semantic selection.

# Map test fixtures

- Synthetic SVG map fixtures must wrap each Country path and its label in a separate parent element. `SvgMapController` deliberately ignores a wrapper containing multiple paths, so that markup cannot exercise Country interaction.

# Shared API regression tests

- The attempt-write option removal missed a Final recall spy because the
  expectation used a generic matcher for the third argument. When changing
  shared API arity, search for mocks of the function as well as the removed
  option name.
- A retention assertion used `Array.at()`, which ran in Vitest but failed
  TypeScript's configured library check. The Quiz advancement guard repeated
  this mistake. Use indexed access at this target and run the build for
  changes to shared contracts. The flag construction pass also used
  `Array.at()` and `Object.hasOwn()` against the older configured library.
  Check `compilerOptions.lib` before using newer built-ins, even when the
  host Node runtime supports them.
- A Flag Quiz test awaited fake IndexedDB transactions with fake feedback
  timers active, stalling the storage scheduler. Use real timers for the
  storage reads before and after advancing the feedback timers.
- A feedback cleanup test counted every pending timer. Check cancellation
  of the feedback timer handle since the surrounding layout can own timers.
- A deterministic Quiz retry test shuffled only sampled Countries into the
  first option slots. Seed the shuffle to place an unsampled scope member
  in range before asserting that the original pool is available.

# Answer mode test fixtures

- Use the canonical `AnswerMode` values from `src/core/types.ts` (`multiple-choice` or `typing`) in component tests. A Today test initially used the informal value `typed`, which passed at runtime because that prop is currently unused there but failed repository typechecking.

# Verifying claims about the codebase

A review of this repository asserted four things that were false. All four came
from the same error: treating the limit of a query as the limit of reality. Tools
return exactly what is asked for, so a complete-looking result proves nothing
about what was outside the request.

- Never infer a file's length from a ranged read. A read of the first 101 lines of `src/architecture/dependencyRules.ts` was mistaken for the whole file, producing a false report that an exported function was missing; the file is 135 lines and exports it. Get the line count first, or read the file whole.
- Treat the workspace structure listing as truncated. Counting `docs/archive/adr/` entries from that elided tree gave 46 ADRs; there are 31. Count with `Get-ChildItem docs/archive/adr -File -Filter '0*.md'`.
- A `catch` block's location is not evidence that an error is swallowed. Read the handler body and confirm whether its state reaches the DOM. `GeographyMnemonicEditor` and `InlineOrderEditor` both keep the draft and render `role="alert"`, and were wrongly reported as failing silently.
- `grep_search` can miss matches that exist on disk. When a negative result is load-bearing, confirm with `Select-String` against the files themselves.
- Negative and counting claims need exhaustive evidence, not a sample. State the command that establishes such a claim; if there is none, the claim is not established.
- Findings from a subagent are leads, not evidence. Re-verify first-hand before any of it is reported.
- Evidence has a short shelf life here. Other agents and RepoWise edit the worktree mid-session, so re-check load-bearing claims against the current worktree before reporting, and check `git status` and file mtimes before trusting a test failure.
- `Test-Path 'src/features/*/index.ts'` returns `True` through glob expansion and cannot show that a literal path exists. Use it only on concrete paths.
- Prefer encoding a checkable claim as a test over asserting it in prose. `src/architecture/docCitations.test.ts` re-verifies every source path cited by current-state documentation on every run.
- Do not recursively list `.repowise/` during configuration discovery; it contains large generated databases and vector-index trees. Read known small configuration files such as `.repowise/config.yaml`, or list only the directory's immediate children.

# Current mastery is not historical Learning

- A World Countries fallback initially used current post-failure mastery to decide whether a learner had already established a Learning layer, so a later mistake reopened the Journey. The root cause was conflating a current proficiency boundary with the historical fact that the two-date explicit free-recall requirement had been met before.
- Keep cumulative Learning/Journey evidence and current Mastery/Review evidence as separate derived facts. Test both sides of every failure transition, including the recognition-only and same-day exclusions.

# Expanded map layout: five fixes that each missed the cause

Expanding the World Countries map left the map as a short band with the dock
ballooned below it. Five consecutive commits reshaped the flex chain from
`[data-map-surface-presentation="expanded"]` down to the `<svg>` without fixing
it, because each assumed the map was sized wrongly. The map was sized correctly
and starved by a sibling: `[data-map-surface-dock-row] > [data-map-surface-dock]`
(specificity 0,3,0) beat `[data-map-surface-dock]` (0,2,0), so the dock carried
`flex: 1 1 auto` and split the free space with the map.

- `display: contents` removes an element's box but not its place in the DOM tree. Selectors still match through it, so a rule written for a wrapper's layout keeps applying after that wrapper stops generating a box. Two rules that "obviously" cannot both apply is the shape of this bug.
- A feature no caller uses still runs. `expandedCompanion` was dead in production, which is exactly why its CSS was never exercised and never noticed as wrong. Deleting the dead branch removed the bug; scoping the selectors around it would have preserved the trap.
- `src/app/index.css` is imported by no test, and jsdom computes no heights. Every one of the five attempts shipped a green suite against a visibly broken screen. For a layout defect, assert the structural contract (what is a child of what) in jsdom and confirm the pixels in a browser; a passing suite is not evidence either way.
- Sizing a descendant through a chain of `flex: 1 1 0%` wrappers encodes an exact DOM depth. `GeographyOverviewMap` nests one level, `DrillSession` and `PracticeSession` two, so the same CSS collapsed the map to zero height on those screens. Absolute positioning alone does not fix it either: a `position: relative` wrapper captures the box as its containing block. Take the wrapper chain out of box generation (`*:has(.world-map-svg) { display: contents }`) so depth cannot matter.
- Before re-adding a mechanism, check whether it was already removed. The slot-measuring camera fit proposed for this bug was `getMapSlotAspect()`, deleted hours earlier in `ba1d314`; it also would not have enlarged the map, because `fitViewBoxToAspect` only expands the viewBox and `preserveAspectRatio="meet"` renders the result at the same scale. Size the box to the camera, not the camera to the box.

# Shared feedback contracts

- A reverse Quiz reveal test initially expected a session-specific sentence,
  but the shared typed-answer overlay renders the canonical answer with its
  generic `Answer revealed` status. The test was corrected to assert the
  stable semantic output instead; reuse shared feedback components by testing
  their established contract rather than inventing workflow-specific copy.

# Windows npm command entry points

- PowerShell blocked the first focused verification command because `npx` resolved to the disabled `npx.ps1` shim. Use the host `npx.cmd` entry point for npm-backed commands when the repository is run under this execution policy.

# PowerShell command separators

- An amend command was rejected before execution because PowerShell does not
  support `&&` as a statement separator in this session. Run sequential Git
  operations as separate tool calls, or use PowerShell-compatible control flow.

# Celebration wiring tests

- A first pass used the unavailable `toHaveAttribute` matcher and one repeated
  patch context placed the combined-ready assertion in a Set-ready test. Use
  the repository's native DOM assertions and anchor repeated edits on the
  enclosing test name or a unique nearby assertion.

# Positional proxies for state predicates

- The Continent completion badge did not re-fire when a learner relearned a
  Subregion of an already-complete Continent. The Relearn path asked "is this
  the last Subregion in the effective Continent order?"
  (`completedRunIsFinalContinentSubregion`) instead of "is this Continent fully
  learned?", even though the curriculum path next to it already used the real
  readiness predicate. A positional proxy is wrong in both directions: no
  celebration for any other Subregion of a complete Continent, and the big
  Continent celebration for the last Subregion of an incomplete one. Derive
  milestone semantics from the state they describe; authored order carries no
  completion meaning.
- Two fix attempts failed because the tests encoded the proxy. `'uses the
  Subregion celebration for a non-final Relearn in a fully learned Continent'`
  asserted the defect as intended behaviour, so every correct fix turned it red
  and every green fix preserved the bug. When a test names a proxy
  (`non-final`, `last`, `first`) rather than the condition it stands for,
  re-express the test before changing the code, and confirm a new regression
  test fails against the unfixed source.

# Windows text transport

- A multiline PowerShell-to-Python edit converted some non-ASCII arrows and
  separators to literal question marks or mojibake in displayed output. The
  root cause was relying on the shell transport for Unicode literals. Use
  `chr(...)` for non-ASCII characters in direct-edit scripts, then inspect
  codepoints in the resulting file before verification.

# App-wide logical data migrations

World Countries attempt-provenance conversion was attached to the feature
composition boundary, so normal feature entry repeatedly reconsidered and
could re-execute compatibility work. The root cause was treating a logical
data-model migration as ongoing feature behavior rather than a versioned
application upgrade; retaining historical Country-population memberships
then made active-membership-only reruns part of the design. Logical persisted
data migrations must use the single app-level versioned registry and gate,
convert the complete persisted model owned by each converter, remain
retry-safe within a step, and advance the global version only after success.
Normal feature entry must never decide whether an old logical model still
needs conversion.

# Development performance diagnostics

- **What happened:** A temporary World Countries diagnostic ran from an
  automatic React effect and evaluated detailed status traces for every
  Country/core-skill target in scope.
- **Why it was a problem:** Evaluator traces cost substantially more than
  ordinary status derivation and ran whenever Today dependencies changed.
  That made development performance less representative and could mask the
  actual runtime bottleneck.
- **Prevention:** Keep heavy traces explicit/on-demand. Automatic DEV
  instrumentation should time existing work with lightweight timers and small
  summaries rather than derive whole-dataset state just for logging.

# Incremental World Countries map hover

- **What happened:** The incremental-hover fix removed the full render, but
  World Continent hover still used `feMorphology` across 40 to 50+ Countries.
  It also labeled a nested-`requestAnimationFrame` measurement `paint`, though
  that callback does not prove rasterization is visible.
- **Root cause:** We measured JavaScript/DOM work without accounting for the
  browser cost of large filtered groups; the log name overstated what an
  animation-frame callback guarantees.
- **Prevention:** Choose transient effects whose browser cost scales with the
  semantic shape. Name animation-frame timings as frame opportunities, not
  completed paint.

# World Countries map cost lived in generated geometry

- **What happened:** Three rounds of World map performance work tuned the
  transient effect (`feMorphology`, then a luminance mask, then retaining the
  result) while the dominant cost stayed untouched: the presentation
  pre-materialized a clone of every member Country path. Outer boundaries
  cloned each member twice per Continent and inner glows cloned each Country
  path 37 times, so the 209-path World map carried well over a thousand
  generated complex paths before any interaction.
- **Root cause:** The effects were reviewed as pictures rather than as element
  counts, and the DEV timers only measured JavaScript. Setting inline styles
  and appending nodes marks work for the browser's later style, layout and
  raster phases, so `performance.now()` deltas around that work systematically
  under-report it and made the instrumentation look innocent.
- **Prevention:** For map presentation, count the generated elements and the
  geometry they duplicate before tuning the effect, and check whether the
  count scales with Country population or learner progress. Do not treat a
  JavaScript timer as evidence that DOM-producing work is cheap.

# Concatenating authored SVG path data

- **What happened:** Combining member Country paths into one path initially
  promoted a leading lowercase `m` by uppercasing the whole command.
- **Root cause:** A path's first moveto is absolute even when authored
  lowercase, but only its *first coordinate pair* is. Any further pairs in
  that command are implicit relative linetos, and `M`'s implicit lineto is
  absolute, so uppercasing turned them into absolute coordinates. 158 of the
  209 World paths are authored lowercase.
- **Prevention:** When concatenating authored path data, promote only the
  leading coordinate pair and move the remainder into an explicit `l`. Verify
  geometry transforms numerically against the real asset - evaluating every
  absolute point of the combined path against the members rendered separately
  catches this, while a rendered screenshot may not.

# A status that another layer overwrote

- **What happened:** World Countries carried an `unpractised` proficiency,
  shown as "Early recall", that was effectively unreachable: finishing guided
  Learning wrote acquisition evidence which immediately pushed the band to
  `weak`. The status only ever surfaced as a data gap, and `weak` silently
  conflated "just taught" with "keeps failing".
- **Root cause:** The state machine's floor and the thing that set its
  starting value lived in different concerns, so adding the floor was not
  enough to make it reachable. Nothing tested the transition *into* the floor,
  only the transitions out of it.
- **Prevention:** When a state is added to an ordered scale, assert the entry
  transition, not just the exits. If a state cannot be produced by any
  ordinary sequence of user actions, it is not a status - it is either a
  data-gap marker that should be named as one, or dead.

# A test helper outside the TypeScript target

- **What happened:** The transfer UI test passed in Vitest but failed typechecking
  when it used Promise.withResolvers.
- **Root cause:** Host Node supports the helper, while the TypeScript project
  declares an ES2020 library baseline.
- **Prevention:** Use the existing Promise constructor pattern for deferred
  test results and verify new tests with the project typecheck.

# A malformed test edit from PowerShell array parsing

- **What happened** — An edit to the dependency fixture malformed an assertion
  and dropped the layout seam case. Diff inspection caught both before testing.
- **Root cause** — Nested PowerShell argument arrays combined regex substitutions
  with ungrouped string concatenation.
- **Prevention** — Use structured exact-replacement pairs for multiline edits,
  then inspect the diff before running tests.

# Windows documentation edits

- PowerShell replaced non-ASCII characters when it piped a documentation
  editing script to Node. Use ASCII source with escapes where needed for
  scripts sent through the Windows PowerShell pipeline, and inspect the
  saved diff for encoding damage.

# A stale Today read overwrote the current scope

- **What happened.** The scope check discarded a late read's history after it
  had already replaced the current scope's ready state. Today could stay
  loading, and a late rejection could show an error for the wrong scope.
- **Root cause.** The scope check guarded snapshot derivation, while async
  results could still update state after a newer read started.
- **Prevention.** Publish a read's result only while its loading state is
  current. Test late successes and failures after a scope change.

# Today Hub action fixtures

Historical Learning milestones made first recall due in a Strengthen fixture,
and a later same-day successful recall kept those targets out of consolidation.
For a consolidation-only fixture, use recent milestones old enough to clear
the eligibility cooldown and omit successful recall on the current date.

# A late activity return published in a new Today scope

A Review could finish refreshing after a scope change and publish its old
completion in the new hub. The evidence request guard covered history only.
Guard activity side effects by refresh identity and invalidate pending returns
when the new scope commits. When a child waits for its final write, use the
latest committed scope's loader for the return refresh.

# Cumulative Learning test fixtures

Returning zero on every scheduler draw kept some targets from reaching the
Combined checkpoint in the test. Use a seeded sequence for multi-target
scheduler tests so draws are varied and repeatable.

A three-Set test used a maximum of two, which runs in Vitest but falls
outside LearningSetMaximum. Use a supported maximum and enough Countries
to reach the intended stage.

# Mounted Learning runs retain membership and order

Country completion used live Settings membership, which could grant a milestone
to unlearned Countries. Capture the full active population at launch and use it
for both milestone writers. Keep the committed sequence in the flow itself.
Clearing an authoring draft previously exposed the old launch order to display
and restart.

# Shared typed Learning extraction

The initial extraction passed measured latency to the existing map Final
recall transition, which takes only correctness. Its callback contract test
caught the extra argument. Adapt the shared typed result at the map boundary
and keep latency on the evidence callback.

A scripted edit also wrote shell-escaped template delimiters into the staged
plan source. Use literal delimiters in direct file edits and inspect the actual
generated lines before running verification.

# Journey launch recommendation

Extracting the shared Journey confirmation path initially left it reading
the hub's recommendation from its closure. Typecheck caught the nullable
value. Use the recommendation passed by the caller so a focused rail and
the hub both confirm the action the learner selected.

# Review return during a pending attempt

Review checked exit before waiting for the last attempt write. An explicit
exit during that wait could publish alongside completion. Check the same
session state after the write and close the session before publishing either
return. Invalidate it on unmount.

The Flag lapse integration fixture initially expected one delayed retry after
three consecutive misses. The queue counts already inserted retries as
intervening prompts. Exercise the pending retries through the shared queue
when checking completion after consecutive misses.

# PWA worker replacement and restore ownership

The first lifecycle fix discarded replacement information when a check ended
and used rendered busy state to guard restoration. A worker can activate after
authorization expires, and a second operation can start before React commits.
Observe worker identity for the page lifetime and acquire update or restoration
ownership synchronously. Model activation and controller changes separately in
tests, including uncontrolled clients and delayed activation.

# Windows text editing

- A line-oriented PowerShell rewrite temporarily corrupted UTF-8 text in `ReciteSetup.tsx`. Restore from the repository blob when an edit goes wrong, then use raw UTF-8 reads/writes and inspect the diff before testing.
- PowerShell encoded non-ASCII text passed to Node on stdin as question marks in the country facts. Use Unicode escapes or a UTF-8 script file for generated edits and check decoded fact text for encoding damage before committing.
# Step 2 consolidation edits

- A PowerShell replacement helper initially conflicted with the built-in `R` alias and used literal `\n` text in a few exact replacements. Rename helpers descriptively, use here-strings for multiline replacements, and inspect the edited region before testing.
- A broad test-string replacement changed a typed Capital recall assertion while updating Map Challenge copy. Scope replacements to the surrounding test block and rerun the focused suite immediately after presentation changes.

# Step 3 Free Recall edits

- A direct-edit attempt used unavailable Python and shell-escaped multiline replacements, so the first documentation command failed before changing files. Prefer the host Node toolchain on this Windows workspace, use literal here-strings, and inspect each changed region immediately.
# Step 4 Quiz and Free Recall edits

- A scripted architecture replacement accidentally omitted the new Free Recall section and inserted the section-index number before Source anchors. Rebuild document sections with explicit anchors and inspect the complete resulting region before testing.
- Direct text rewrites temporarily changed line endings and dropped a UTF-8 BOM in an edited test. Compare edited-file encoding and newline bytes with the repository blob before handoff.

# Similar Flags Quiz tests

- New UI tests destructured the plain Quiz fixture as though it returned the rerenderable fixture object. Check each fixture helper’s return type before writing its callers.
