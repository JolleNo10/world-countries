# Persistence architecture

## Agent loading

Load this document for any persisted state, browser schema, migration,
reset/delete behavior, stable persisted identifier, or backup/import/export
change. Also load the owning feature architecture. Load [SYSTEM.md](SYSTEM.md)
if ownership or a cross-feature boundary changes and [CORE.md](CORE.md) when a
shared persistence API changes.

## Storage systems and ownership

The application is client-only and uses two browser storage systems:

- localStorage for small synchronous settings, progress, schedules, histories,
  and layered editable dictionaries;
- IndexedDB for append-heavy attempts and user-authored mnemonic images/text.

`src/core/storage.ts` supplies guarded localStorage helpers but does not own
feature keys or record schemas. The module that defines a key owns that state.

## IndexedDB: one connection and version owner

`src/core/scoring/attemptStore.ts` is the single owner of the `major-system`
database, currently version 4. All capabilities using this database call its
`getDb()` and transaction helpers. Never call `indexedDB.open('major-system',
...)` elsewhere: competing connections or versions can block upgrades and hang
runtime work even when typechecks and ordinary tests pass.

The diagram shows ownership; arrows mean "owns":

```mermaid
flowchart TD
    Owner["core/scoring/attemptStore.ts\nDB major-system · v4"] --> Attempts["attempts"]
    Owner --> Mnemonics["mnemonics"]
    Owner --> LegacyPi["pi_stories · legacy"]
    Learning["core/learning/attempts.ts"] --> Owner
    SharedMnemonic["core/mnemonics/mnemonicStore.ts"] --> Owner
    PiLegacyAdapter["pi/shared/story/piStories.ts"] --> Owner
```

Significant object stores:

| Store | Purpose and identity |
| --- | --- |
| `attempts` | Append-heavy answer evidence keyed by an auto ID and indexed by opaque string `key` and time. Records may include `evidenceKind` (`recall` or `recognition`), a recorded learner-local `localDate`, and opaque `attemptType` provenance; older records omit these fields and are legacy/unknown. Existing namespaces include `enc:NN`, `dec:NN`, `pi:<position>`, `piseg:<segment>`, and `pi:pair:<position>`; `core/learning` exposes the same store as opaque recall-item evidence. |
| `mnemonics` | Shared user-authored `{targetId, text, image, updatedAt, ...featureMetadata}` records keyed by feature-owned `targetId`. Current namespaces include `pi:segment:<index>` and `geo:*`. |
| `pi_stories` | Legacy Pi records keyed by zero-based `seg`. Retained for lazy read migration; new writes go to `mnemonics`. |

To add an object store, change `attemptStore.ts`, increment `DB_VERSION`, create
the store in the single `onupgradeneeded` handler behind an
`objectStoreNames.contains()` guard, and test upgrade/idempotence-relevant
behavior. Reuse `getDb()` from the consuming adapter. Do not make a
feature-owned version constant or connection.

## localStorage ownership

Architecturally significant groups are:

| Owner | Keys/state |
| --- | --- |
| `core/scoring` | `major-item-data`, `major-attempts-migrated`, typing-speed state; schemas support Major/Pi scoring consumers. |
| `core/ui` and `app/settings` | global answer/UI preferences and `major-settings`, including the World Countries `worldCountriesIncludedEntityGroups` group-ID selection and `worldCountriesNewItemsPerSet` (`3`, `4`, `5`, or `all`). Settings are app-owned even when features consume them. |
| `app/dataMigrations` | `major-data-model-version`, the application-wide logical user-data version. |
| Major System | `major-word-*`, `major-soundkey-*`, sequence/speed preferences. Layered word and sound-key records use `createWordStore`. |
| Cards | `major-cardword-*`, `major-pao-*`, deck-memo histories, drill/suit/range preferences. Themed and PAO stores are independent even when PAO seeds Person values from Themed. |
| Pi | `major-pi-*` session, selection, memoed/flawless, anchor, story-era, and maintenance state. Exact keys are defined beside their owners. |
| World Countries | `world-countries-world-metadata`, `world-countries-continent-metadata`, `world-countries-subregion-metadata`, `world-countries-subregion-learning`, `world-countries-subregion-learning-membership`, `world-countries-recite-progress`, and `world-countries-journey-preference`. |

Small view preferences need not be catalogued here. Their ownership still
follows the defining module and feature namespace.

## App logical data-model version

`src/app/dataMigrations/` owns the single monotonically increasing logical
data-model marker in localStorage, `major-data-model-version`. Missing or
invalid legacy state
is version `0`; the current model after the World Countries provenance
conversion is version `1`. This marker is separate from user preferences in
`major-settings` and from the IndexedDB schema version
(`DB_VERSION = 4`) owned by `src/core/scoring/attemptStore.ts`. Low-level
IndexedDB schema upgrades and storage bootstrap remain persistence concerns,
not logical user-data migrations.

The app gate runs registered conversions in order before normal providers
mount. It advances the marker only after each corresponding logical migration
succeeds, including a strict successful marker write. A failure leaves the
last successfully persisted version in place, so retry resumes at that step;
converters must be idempotent/resumable within an individual step. A stored
version newer than the running application's current version is never
downgraded, and normal application code remains gated until a compatible app is
used. Independent feature migration-version keys were rejected because
application data can span multiple features and storage systems, requiring one
compatibility boundary before normal application composition.

## Stable identities

- Major System number keys are fixed-width `00`–`99`; attempt item keys use
  explicit namespaces.
- Pi segment indices are zero-based while pair positions are one-based. Do not
  exchange `pi:<position>`, `piseg:<segment>`, `pi:pair:<position>`, and
  `pi:segment:<segment>` merely because they contain similar numbers; they
  represent different contracts.
- World Countries persists `CountryId`, `SubregionId`, and `ContinentId`. SVG IDs
  and display labels are not persistence identity.
- Shared mnemonic target IDs are opaque to core. Feature adapters own namespace
  construction and import validation.
- World Countries Drill preferences use the small localStorage key
  `world-countries-drill-preferences` and contain only `{ subregionIds, mode,
  order }`: a World-wide stable Subregion-ID selection, Drill mode, and
  Country order (`ordered` or `random`). They do not persist transient setup
  navigation, derived Continent state, counts, or flattened Country
  membership. Reads accept the legacy `{ continent, subregionIds, mode,
  order }` shape and retain every valid selected Subregion across Continents;
  no second key or reset migration is used.
- World Countries atomic Drill and Today review evidence uses the existing
  shared `attempts` store through `core/learning`. The feature constructs opaque IDs in the
  `world-countries:<skill>:<CountryId>` namespace, where the skill is one of
  `location-to-country`, `shape-to-country`, `country-to-capital`, or
  `capital-to-country`. `shape-to-country` is an additional skill and is not
  part of the core World-mastery finish line.
  Countries + Capitals writes two atomic records when both steps are answered;
  its mode name is not part of either ID. The Capitals Drill helper is
  deliberately non-recording: its answers do not write atomic evidence or
  change durable progress. New World Countries attempts carry feature-owned
  `attemptType` provenance: `learning`, `review`, `strengthen`, `drill`, or
  `legacy`; `legacy` is migration/compatibility provenance and is never
  deliberately written by interactive activities. New recorded attempts also
  preserve whether the interaction was recall or recognition and the local
  calendar date at answer time.
- World Countries Today reads retained raw attempts for active core targets
  through `learning/recallHistory.ts`. Its temporal schedule, due queue,
  delayed retry state, and checkpoints are derived/transient; no Today key,
  schedule record, or IndexedDB version change exists. Learning milestones
  remain owned by the existing whole-Subregion Learning flows:
  `countriesLearnedAt` / `capitalsLearnedAt` may be established by ordinary
  Final recall completion or by the learner's explicitly confirmed `Skip as
  completed` action at the Final recall gate. When the skip establishes the
  milestone it also writes one asserted atomic Learning attempt per Country;
  the asserted attempt uses recall evidence and non-finite latency.
- World Countries Recite progress uses the localStorage key
  `world-countries-recite-progress`. Its versioned record stores the latest
  completed outcome and timestamp independently for each `(ReciteMode,
  CountryId)` pair. Setup preferences, prompt history, incomplete sessions,
  and flattened authored/session Country sequences remain transient; Recite
  does not write the shared Drill-attempt namespace.
- World Countries Today uses `world-countries-journey-preference` for one
  optional stable `ContinentId`. It biases only the World curriculum
  recommendation while that Continent has unfinished Journey Learning. The
  preference is cleared when that Journey work is exhausted; it never changes
  authored order, Review scheduling, Learning milestones, or per-Subregion
  readiness. Malformed or unknown IDs are ignored.

## Migration and isolation rules

- A feature migration may touch only its owned keys/records plus explicitly
  delegated shared records. Never call `localStorage.clear()` in production.
- World Countries structural work may reset World Countries state when its
  feature architecture allows it, but must not alter Pi or other feature state.
- World Countries country-set policy changes are routine scope changes: the
  existing settings record stores optional group IDs only, never resolved
  Country IDs. Attempts and atomic target identities remain untouched.
  Subregion Memo completion rows preserve `countriesLearnedAt` and
  `capitalsLearnedAt` independently. The learning store records a canonical
  Country-membership fingerprint separately. Mismatched completion rows are
  hidden for the current population but retained by fingerprint so switching
  back can restore their applicability; both completion dimensions still
  describe the current Country set. User-authored Country order is not part of
  that fingerprint and therefore does not invalidate completion.
- Recite progress is mode-specific and latest-completed-run based. A completed
  Recite run may replace a prior outcome for the same mode and Country; backing
  out of an incomplete run cannot replace it. Recite progress is not imported
  into Drill proficiency or Learning Readiness.
- User-authored Country order stores stable IDs for the canonical Subregion;
  reads project that order over the active population, and saving an active
  projection preserves hidden IDs for later re-enablement.
- IndexedDB upgrade work must preserve all existing stores. Store creation is
  idempotent because users can arrive from different historical versions.
- `world-countries:<skill>:<CountryId>` attempts are currently exempt from both
  age-based and per-target count pruning. Generic retention remains unchanged
  for Major System, Pi, and every other namespace.
- Pi story reads lazily copy legacy `pi_stories` records to `mnemonics`; explicit
  deletion removes both so deleted content cannot reappear.
- Best-effort telemetry/attempt writes may swallow storage failures. Authored
  mnemonic writes propagate failures so editors can report quota problems.
- The attempt store also exposes a strict throwing append seam through
  `core/learning` for durable migrations. Ordinary interactive attempt writes
  remain best-effort, but the World Countries provenance migration uses the
  strict writer for synthetic Learning rows and does not report completion when
  one of those required writes fails. Strict `OrThrow` reads and writes treat
  an unavailable IndexedDB backend as a persistence failure rather than an
  empty or no-op store; best-effort APIs retain their non-fatal fallback.
  The app-owned logical model version advances only after its registered
  migration and the strict marker write succeed. Partial feature conversion
  remains retry-safe so the same step can resume from its last committed app
  version.
- The app-owned logical migration `0 -> 1` invokes the World Countries
  feature-owned provenance converter once for the complete persisted World
  Countries model, including the current membership snapshot and all retained
  Subregion membership-history snapshots. It rewrites only recognized
  `world-countries:<skill>:<CountryId>` attempts, preserves valid typed rows,
  classifies other untyped history as `legacy`, and synthesizes a missing
  Learning row only from a persisted completion milestone. The global logical
  model marker records successful completion; later active Country-set changes
  do not rerun this compatibility conversion. The migration uses the existing
  attempt object store in place, so optional attempt metadata adds no object
  store, index, or IndexedDB version bump.
- The exported World Countries Capital evidence reconstruction uses the same
  strict durable writer. It reports a row as written only after persistence
  succeeds, and remains idempotent/resumable after a partial failure.

## Backup, import, and export

- `core/mnemonics/backup.ts` owns generic version-1 mnemonic encoding, including
  Blob/data-URL conversion, but feature adapters validate target namespaces.
- Pi exports shared mnemonic format and accepts both it and the legacy Pi story
  array format.
- World Countries owns a version-3 feature envelope containing Geography
  mnemonics plus World, Continent, and Subregion ordering metadata, and accepts
  the earlier version-2 (mnemonics plus Subregion metadata) and mnemonic-only
  formats. The complete payload is parsed before writes begin. Settings also
  exposes order-only export/import and a reset action in the same version-3
  JSON family; order restore/reset replaces or clears the complete saved
  World/Continent/Subregion metadata collections and never writes mnemonics,
  progress, attempts, or app settings.
- World Countries owns a read-only portable transfer envelope identified by
  `feature: "world-countries"`, `format: "full-data-transfer"`, and `version: 1`.
  The format version evolves independently of the app logical data-model version
  (recorded as `sourceDataModelVersion`) and the IndexedDB schema version.
  `exportedAt` is an ISO timestamp. The export uses strict reads and fails
  if required storage or mnemonic image encoding fails.
  World Countries initializes the shared database during startup before this
  Settings action uses it.
- The transfer includes retained evidence for all four World Countries recall
  skills in stored order, with repeats, optional evidence metadata, and
  non-finite latency encoded as `"Infinity"`, `"-Infinity"`, or `"NaN"`.
  Database-local IDs are excluded. Geography mnemonic entries retain feature
  metadata, image content and MIME type, and the original `updatedAt`.
  Raw evidence and durable milestones are authoritative. Derived proficiency
  and schedules are excluded.
- Transfer storage is limited to the World, Continent, and Subregion metadata,
  both Subregion learning records, Recite progress, Drill preferences, and
  Journey preference. Each key maps to its raw stored string or `null` when
  absent. Raw reads preserve hidden authored order and all retained membership
  snapshots without reconciling them against the active population. The app
  supplies only included entity groups, fuzzy matching, new items per set,
  offline mode, answer mode, and the source logical data-model version.
  Geography order and mnemonic backups remain separate for narrower restoration
  workflows.
- Geography order backup/import/export/reset does not include or modify
  `world-countries-journey-preference`; the authored Continent order and the
  temporary learning-path preference remain separate persisted responsibilities.
- Dictionary CSV import/export remains owned by each layered store/parser;
  browser exports never rewrite bundled repository CSV files.

## Source anchors

- `src/core/scoring/attemptStore.ts`
- `src/core/storage.ts`
- `src/core/mnemonics/mnemonicStore.ts`
- `src/core/mnemonics/backup.ts`
- `src/features/pi/shared/story/piStories.ts`
- `src/features/world-countries/geography/subregionMetadataStore.ts`
- `src/features/world-countries/geography/continentMetadataStore.ts`
- `src/features/world-countries/geography/countrySet.ts`
- `src/features/world-countries/geography/worldMetadataStore.ts`
- `src/features/world-countries/learning/subregionLearningStore.ts`
- `src/features/world-countries/learning/recallHistory.ts`
- `src/features/world-countries/learning/recallProgress.ts`
- `src/features/world-countries/today/journeyPreferenceStore.ts`
- `src/features/world-countries/today/todayPlan.ts`
- `src/features/world-countries/drill/drillPreferences.ts`
- `src/features/world-countries/recite/reciteProgress.ts`

## Historical rationale

The shared learning and mnemonic persistence boundaries were decided in
ADR 0005 and ADR 0006, and exposing the single IndexedDB owner as mandatory
agent context in ADR 0012. Those records are archived under
`docs/archive/adr/` and explain how the rules above came about; they do not
restate them.
