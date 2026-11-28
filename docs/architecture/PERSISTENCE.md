# Persistence architecture

## Agent loading

Load this document for any persisted state, browser schema, migration,
reset/delete behavior, stable persisted identifier, or backup/import/export
change. Also load the owning feature architecture. Load [SYSTEM.md](SYSTEM.md)
if ownership or a cross-feature boundary changes and [CORE.md](CORE.md) when a
shared persistence API changes.

## Storage systems and ownership

The application is client-only and uses two browser storage systems:

- localStorage for small synchronous settings, authored order, and progress;
- IndexedDB for append-heavy attempts and user-authored mnemonic images/text.

`src/core/storage.ts` supplies guarded localStorage helpers but does not own
feature keys or record schemas. The module that defines a key owns that state.

## IndexedDB: one connection and version owner

`src/core/persistence/database.ts` owns the independent `world-countries`
database and IndexedDB schema version `2`. Capabilities use its
cached connection through `getDb()` and reuse its transaction helpers. The
module contains the schema and domain-neutral database primitives.

```mermaid
flowchart TD
    Owner["core/persistence/database.ts\nDB world-countries v2"] --> Attempts["attempts"]
    Owner --> Mnemonics["mnemonics"]
    Owner --> RestoreJournal["restoreJournal"]
    Learning["core/learning/attempts.ts"] --> Owner
    Restore["core/persistence/restoreStore.ts"] --> Owner
    AppRestore["app/dataMigrations/fullDataRestore.ts"] --> Restore
    SharedMnemonic["core/mnemonics/mnemonicStore.ts"] --> Owner
```

Schema version 2 adds `restoreJournal` and retains both version 1 data stores
and their indexes.

Learning persistence translates `AttemptEntry.itemId` to the persisted
`key` and back. Attempts retain their evidence values and opaque metadata.
The auto-incremented `id` stays database-local, and `id`, `key`, and
`itemId` are reserved against metadata overrides. Mnemonic records are
owned by `core/mnemonics/mnemonicStore.ts`.

| Store | Schema and records |
| --- | --- |
| `attempts` | Auto-incrementing `id` key path with `by_key` (`key`), `by_at` (`at`), and `by_key_at` (`[key, at]`) indexes. Answer evidence keeps its timestamps, latency, outcome, and optional `evidenceKind`, learner-local `localDate`, and opaque `attemptType` provenance. World Countries uses `world-countries:<skill>:<CountryId>` through `core/learning`. |
| `restoreJournal` | `id` key path for a single pending restore containing the validated localStorage writes. Clear it after every write succeeds. |
| `mnemonics` | `targetId` key path for records with text, image, `updatedAt`, and optional feature metadata. World Countries uses opaque `geo:*` target IDs. |

Schema upgrades belong in the single `onupgradeneeded` handler. Increment
`DB_VERSION` for schema changes, guard store creation, and verify upgrades.
Reuse `getDb()` from consuming adapters.

### Browser origin and data ownership

Deploy the standalone app on a dedicated browser origin separate from Memo.
Transition from the temporary development app on a fresh origin, because
its localStorage can contain World Countries milestones whose attempts are
in the old database. The standalone app opens only `world-countries` and does
not read, write, copy, or delete data in Memo's `major-system` database or
run the inherited localStorage attempt bootstrap. Transfer is explicit
through the portable data contract. Reusing or automatically migrating the
Memo database was rejected because the applications have independent
lifecycles, browser origins, and data ownership.

## localStorage ownership

Architecturally significant groups are:

| Owner | Keys/state |
| --- | --- |
| `core/scoring` | `world-countries-typing-speed` and `world-countries-typing-speed-digit` hold the independent word and digit tracks. |
| `core/ui` | `world-countries-answer-mode` and `world-countries-hide-options` hold answer preferences. |
| `app/settings` | `world-countries-settings` holds offline mode, fuzzy matching, raw included entity-group strings, the maximum new items per Set (`3`, `4`, `5`, or `all`), active `sessionUnmasteredShare`, and legacy `masteryLatencyFactor`. |
| `app/dataMigrations` | `world-countries-data-model-version` holds the application-wide logical user-data version. |
| World Countries | `world-countries-world-metadata`, `world-countries-continent-metadata`, `world-countries-subregion-metadata`, `world-countries-subregion-learning`, `world-countries-subregion-learning-membership`, `world-countries-recite-progress`, `world-countries-drill-preferences`, and `world-countries-journey-preference`. |

Other view preferences follow their defining module and feature namespace.
Feature-owned keys and stored shapes keep their existing contracts. The app
loads and saves only the canonical settings fields under its standalone key.
`masteryLatencyFactor` remains a legacy serialized compatibility field while
`sessionUnmasteredShare` remains the active World Countries Learning scheduler
preference. The latency field stays serialized because a pending full-data
restore journal is validated against the exact canonical settings string.
Persisted entity-group values are structurally normalized as strings by app
settings, preserving unknown IDs while discarding non-strings and duplicates;
the World Countries country-set boundary semantically validates known IDs
before resolving effective membership.

## App logical data-model version

`src/app/dataMigrations/` owns the single monotonically increasing logical
data-model marker in localStorage, `world-countries-data-model-version`. A
missing or malformed marker is version `0`. The registered idempotent World
Countries provenance migration advances the model to the current version,
`1`, and also succeeds on a fresh origin with no data. The logical model
version evolves independently of the IndexedDB schema version owned by
`src/core/persistence/database.ts` and the settings in
`world-countries-settings`.

The app gate completes any pending full-data restore before it reads the logical
version or offers a registered conversion. Normal providers mount after
recovery and logical compatibility checks succeed. The gate advances the marker
only after the corresponding logical migration succeeds and the strict marker
write completes. A failure leaves the
last successfully persisted version in place, so retry resumes at that step;
converters must be idempotent/resumable within an individual step. A stored
version newer than the running application's current version is never
downgraded, and normal application code remains gated until a compatible app is
used. Independent feature migration-version keys were rejected because
the World Countries model spans both storage systems and needs a single
compatibility boundary before normal application composition.

## Stable identities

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
  order }` shape and retain every valid selected Subregion across Continents.
  Invalid or missing modes fall back to `countries-capitals`.
- World Countries atomic Drill and Today review evidence uses the existing
  shared `attempts` store through `core/learning`. The feature constructs opaque IDs in the
  `world-countries:<skill>:<CountryId>` namespace, where the skill is one of
  `location-to-country`, `shape-to-country`, `country-to-capital`, or
  `capital-to-country`. `shape-to-country` is an additional skill and is not
  part of the core World-mastery finish line.
  Countries + Capitals writes two atomic records when both steps are answered;
  its mode name is not part of either ID. Capitals Drill records
  `country-to-capital` evidence. New World Countries attempts carry feature-owned
  `attemptType` provenance: `learning`, `review`, `strengthen`, `drill`, or
  `legacy`; `legacy` is migration/compatibility provenance and is never
  deliberately written by interactive activities. New recorded attempts also
  preserve whether the interaction was recall or recognition and the local
  calendar date at answer time.
- World Countries Today reads retained evidence for active core targets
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
  feature architecture allows it. Resets must preserve unrelated stored data,
  including legacy records.
- World Countries country-set policy changes are routine scope changes: the
  existing settings record stores optional group IDs only, never resolved
  Country IDs. Attempts and atomic target identities remain untouched.
  Subregion Learning completion rows preserve `countriesLearnedAt` and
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
- Ordinary attempt recording retains complete evidence. Automatic age-based
  and per-target count pruning is unsupported because durable geography
  proficiency and review spacing depend on historical recall evidence.
  Configurable default pruning inherited from Memo was rejected because no
  active consumer needs it and an accidental default could delete required
  evidence. Explicit full-data import can replace owned evidence under the
  backup and recovery rules below.
- Best-effort telemetry/attempt writes may swallow storage failures. Authored
  mnemonic writes propagate failures so editors can report quota problems.
- Learning persistence provides a strict append API for durable migrations
  and an atomic per-item rewrite that preserves record IDs. Interactive writes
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
- World Countries owns a version-3 feature envelope containing Geography
  mnemonics plus World, Continent, and Subregion ordering metadata, and accepts
  the earlier version-2 (mnemonics plus Subregion metadata) and mnemonic-only
  formats. The complete payload is parsed before writes begin. Settings also
  exposes order-only export/import and a reset action in the same version-3
  JSON family; order restore/reset replaces or clears the complete saved
  World/Continent/Subregion metadata collections and never writes mnemonics,
  progress, attempts, or app settings.
- World Countries owns a portable transfer envelope identified by
  `feature: "world-countries"`, `format: "full-data-transfer"`, and `version: 1`.
  The format version evolves independently of the app logical data-model version
  (recorded as `sourceDataModelVersion`) and the IndexedDB schema version.
  `exportedAt` is an ISO timestamp. The export uses strict reads and fails
  if required storage or mnemonic image encoding fails.
  Settings imports version 1 backups exported by Memo or the standalone
  application with source logical data-model version 1. The feature validates
  the entire envelope and decodes mnemonic images before confirmation and
  persistence. The destination completes its own logical migration before
  importing a backup and retains its current data-model marker.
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
  absent. Raw reads and restores preserve empty strings, hidden authored order,
  and all retained membership snapshots. Owning stores interpret those values.
  The app supplies only included entity groups, fuzzy matching, new items per set,
  offline mode, answer mode, and the source logical data-model version. The
  feature continues to resolve active Country membership from the stored group
  IDs at its normal runtime boundary.
  Geography order and mnemonic backups remain separate for narrower restoration
  workflows.
- Full-data import replaces feature-owned attempts, mnemonics, raw keys, and
  the transferred preferences. `core/persistence/restoreStore.ts` verifies
  that the journal is empty, removes records matched by feature-owned
  predicates, and inserts all supplied attempts in source order with fresh IDs. It commits
  the attempts, mnemonics, and pending journal together. Appends and merges
  were rejected because source attempts lack globally unique event IDs.
- IndexedDB and localStorage offer separate transaction boundaries. Unprotected
  sequential writes were rejected because interruption could leave evidence,
  milestones, and settings from different backups. After the IndexedDB commit,
  the app validates the journal and uses strict localStorage writes. Removals
  and shrinking replacements run before growing replacements to free space. A
  failed write leaves the journal available for idempotent retry. The settings
  write retains canonical field order and legacy `masteryLatencyFactor`; changing
  that serialization could strand an existing pending journal. Completion requires
  committing the journal deletion. Startup recovers remaining writes before
  normal application use. Live restore suspends current learning workflows and
  requires a restart after completion. Close other World Countries tabs before
  starting a restore.
- Geography order backup/import/export/reset does not include or modify
  `world-countries-journey-preference`; the authored Continent order and the
  temporary learning-path preference remain separate persisted responsibilities.

## Source anchors

- `src/core/persistence/database.ts`
- `src/core/persistence/restoreStore.ts`
- `src/core/learning/attempts.ts`
- `src/app/dataMigrations/fullDataRestore.ts`
- `src/features/world-countries/dataTransfer.ts`
- `src/core/storage.ts`
- `src/core/mnemonics/mnemonicStore.ts`
- `src/core/mnemonics/backup.ts`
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
