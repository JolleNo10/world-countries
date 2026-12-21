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
| `core/ui` | `world-countries-answer-mode` and `world-countries-hide-options` hold answer preferences. |
| `app/settings` | `world-countries-settings` holds offline mode, fuzzy matching, raw included entity-group strings, the default-primary `worldCountriesFlagColours` preference (omitted when default for legacy canonical restore compatibility), the maximum new items per Set (`3`, `4`, `5`, or `all`), active `sessionUnmasteredShare`, and legacy `masteryLatencyFactor`. |
| `app/dataMigrations` | `world-countries-data-model-version` holds the application-wide logical user-data version. |
| World Countries | `world-countries-world-metadata`, `world-countries-continent-metadata`, `world-countries-subregion-metadata`, `world-countries-subregion-learning`, `world-countries-subregion-learning-membership`, `world-countries-recite-progress`, `world-countries-drill-preferences`, and `world-countries-journey-preference`. |

The retired World Countries keys `world-countries-typing-speed` and
`world-countries-typing-speed-digit` may remain in existing localStorage, but
are inert: this cleanup performs no migration, removal, or other cleanup write.
Their values are not part of active storage ownership. Other view preferences
follow their defining module and feature namespace. Feature-owned keys and
stored shapes keep their existing contracts.
The standalone settings record serializes canonical fields in this order:
`masteryLatencyFactor`, `offlineMode`, `sessionUnmasteredShare`,
`worldCountriesFuzzyAnswerMatching`, `worldCountriesNewItemsPerSet`,
`worldCountriesIncludedEntityGroups`. Pending restore journal validation
depends on the exact canonical string. `masteryLatencyFactor` defaults to
`1.4` and stays serialized for compatibility. The active
`sessionUnmasteredShare` defaults to `0.5`; new items per Set defaults to
`3`. Persisted entity-group strings retain unknown IDs while normalization
discards non-strings and duplicates. [Geography](features/world-countries/GEOGRAPHY.md)
resolves known groups into the active population without storing resolved IDs.

## App logical data-model version

`src/app/dataMigrations/` owns the single monotonically increasing logical
data-model marker in localStorage, `world-countries-data-model-version`. A
missing or malformed marker is version `0`. The registered idempotent World
Countries provenance migration advances the model to the current version,
`1`, and also succeeds on a fresh origin with no data. The logical model
version evolves independently of the IndexedDB schema version owned by
`src/core/persistence/database.ts` and the settings in
`world-countries-settings`.

The app gate opens IndexedDB and completes any pending full-data restore
before it reads the logical version or offers a registered conversion. Normal
providers mount after recovery and logical compatibility checks succeed. The
same page-lifetime PWA coordinator serves Settings and manual-only recovery from
the newer-data compatibility state; it cannot interrupt restore recovery or
logical migrations, and restart always passes through this gate. `main.tsx` first starts its
passive lifecycle observation, which only captures the initial controller and
observes replacements. It performs no registration, update check, activation,
reload authorization, or learning-data access. Gated initialization later reuses
that controller baseline, so a replacement activated while the gate is blocked
survives into manual newer-data recovery without requiring another update check.
The logical version marker advances only after its migration and strict storage
write succeed. A failure leaves the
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
  Mode joins the selected IDs in curriculum order (`countries`, `capitals`,
  `flags`) with hyphens. Invalid or missing modes fall back to
  `countries-capitals`; no schema migration is required.
- World Countries constructs `world-countries:<skill>:<CountryId>` IDs.
  The [atomic recall skills](features/world-countries/LEARNING.md#atomic-identity-and-evidence)
  are `location-to-country`, `country-to-capital`, `shape-to-country`,
  `capital-to-country`, and `flag-to-country`. The Flag target uses the
  same Country identity and attempt store. Flag Quiz directions write no
  attempts. `core/learning/attempts.ts` stores atomic records, including
  interaction kind, learner-local date and provenance when supplied.
  Activity names and Drill modes do not enter the stored ID. Core
  retains unknown provenance without interpreting it during ordinary reads
  and writes.
- Whole-Subregion Learning flows own independent `countriesLearnedAt`,
  `capitalsLearnedAt` and `flagsLearnedAt` milestones under the existing
  Learning and membership keys. Any one field is sufficient to retain a row.
  Completion writes against the canonical membership supplied at launch,
  even if Settings changes during the run.
  Final recall attempts are independently permissioned. The explicit,
  confirmed `Skip as completed` exception writes one successful acquisition
  recall with non-finite latency per Country in the launched run only when the
  flow grants its milestone. Fabricated performance evidence is outside this
  contract. See [Learning completion](features/world-countries/LEARNING.md#sets-staged-flows-and-completion).
- The legacy World Countries Recite record uses the localStorage key
  `world-countries-recite-progress`. It is retained historical data, not active
  Free Recall progress. Its versioned raw record stores the latest completed
  outcome and timestamp independently for each historical `(ReciteMode,
  CountryId)` pair. Free Recall does not read, write, convert or depend on this
  record; `src/features/world-countries/freeRecall/legacyReciteProgress.ts`
  owns only the feature transfer/persistence boundary so the exact key, raw
  values and portable transfer shape remain unchanged.
- `world-countries-journey-preference` holds one optional stable
  `ContinentId` and ignores malformed or unknown IDs. This is Today's only
  durable state. Plans, schedules, queues, retries and checkpoints remain
  derived or transient. [Today](features/world-countries/TODAY.md#journey-and-completion)
  owns preference application and exhaustion.

## Migration and isolation rules

- Follow [global storage isolation](INVARIANTS.md#identity-and-persistence)
  during migrations and resets, including preservation of unrelated legacy records.
- World Countries country-set policy changes are routine scope changes: the
  existing settings record stores optional group IDs only, never resolved
  Country IDs. Attempts and atomic target identities remain untouched.
  Current rows and historical snapshots preserve each completion field
  independently. Clearing a field preserves other completion facts. The
  learning store records a canonical Country-membership fingerprint separately.
  Mismatched completion rows are retained by fingerprint and become applicable
  again when the same membership returns. Country order leaves that fingerprint
  unchanged.
- User-authored Country order stores stable IDs. Reads and writes use the
  active projection contract in [Geography](features/world-countries/GEOGRAPHY.md#effective-order-and-scope).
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
- The app-owned logical migration `0 -> 1` invokes the feature provenance
  converter for the current membership snapshot and all retained
  `history[fingerprint]` snapshots. A valid fingerprint contains canonical
  Country IDs belonging to its Subregion. The converter touches only the
  four historical World Countries skills and preserves valid typed rows. Without
  an existing Learning row, it reclassifies the latest matching untyped or
  unrecognized-provenance success, excluding recognition and requiring the
  same effective local date as the milestone and an attempt timestamp at or
  before completion. Other rows with absent or unrecognized provenance
  become `legacy`. Without a recoverable row, it inserts a single
  successful untimed Learning recall at the earliest valid milestone per
  Country/skill. Later active-population changes do not rerun conversion.
  Optional metadata uses the existing store and indexes without a schema bump.
  This migration reconstructs no Flag milestones or evidence.
- Historical evidence reconstruction is owned by the registered provenance
  migration described above. The separate manual Capital plan/apply backfill was
  retired to avoid competing evidence reconstruction paths; no replacement repair
  API or additional migration step is introduced.

## Backup, import, and export

- `core/mnemonics/backup.ts` owns shared mnemonic transport encoding, parsing,
  and decoding, including Blob/data-URL conversion. Feature adapters own actual
  import/export orchestration, namespace validation, and feature envelopes.
- World Countries owns a version-3 feature envelope containing Geography
  mnemonics plus World, Continent, and Subregion ordering metadata, and accepts
  the earlier version-2 (mnemonics plus Subregion metadata) and mnemonic-only
  formats. The complete payload is parsed before writes begin. Settings also
  exposes order-only export/import and a reset action in the same version-3
  JSON family. Export returns raw saved metadata without materializing
  canonical rows. Order restore/reset replaces or clears the complete saved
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
- Version 1 transfer includes retained evidence for all recognized World
  Countries recall skills, including `flag-to-country`, in stored order,
  with repeats, optional evidence metadata, and non-finite latency encoded
  as `"Infinity"`, `"-Infinity"`, or `"NaN"`. Restore validates each skill
  against the destination's recognized identities. A backup containing
  Flag evidence needs a destination that recognizes `flag-to-country`.
  Database-local IDs are excluded. Geography mnemonic entries retain feature
  metadata, image content and MIME type, and the original `updatedAt`.
  Raw evidence and durable milestones are authoritative. Derived proficiency
  and schedules are excluded.
- Transfer storage is limited to the World, Continent, and Subregion metadata,
  both Subregion learning records, the retained legacy Recite record, Drill preferences, and
  Journey preference. Each key maps to its raw stored string or `null` when
  absent. Raw reads and restores preserve empty strings, hidden authored order,
  and all retained membership snapshots, including Flags-only and mixed
  completion rows. Version-1 backups remain valid without `flagsLearnedAt`.
  An absent field carries no Flag completion. Owning stores interpret those
  values.
  The app supplies only included entity groups, fuzzy matching, new items per set,
  offline mode, answer mode, and the source logical data-model version. The
  feature continues to resolve active Country membership from the stored group
  IDs at its normal runtime boundary. Destination-local settings outside the
  envelope, including the legacy latency factor and scheduler share, survive
  replacement.
  Geography order and mnemonic backups remain separate for narrower restoration
  workflows.
- Full-data import replaces feature-owned attempts, mnemonics, raw keys, and
  the transferred preferences. `core/persistence/restoreStore.ts` verifies
  that the journal is empty, removes records matched by feature-owned
  predicates, and inserts all supplied attempts in source order with fresh IDs.
  It commits the attempts, mnemonics, and pending journal together. Request
  errors or synchronous failures abort the transaction. Appends and merges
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
  requires a restart after completion. Gated PWA registration and update/restart
  authorization do not begin during restore recovery or logical migration states;
  passive lifecycle observation may already be active, but it performs no update
  operation and never authorizes a reload. Startup update recovery is manual-only
  after the gate establishes that saved data is newer, and a no-update result
  keeps the app gated without changing data or markers.
  Close other World Countries tabs before starting a restore.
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
- `src/features/world-countries/learning/attemptTypeMigration.ts`
- `src/app/settings/settings.ts`
- `src/features/world-countries/today/journeyPreferenceStore.ts`
- `src/features/world-countries/drill/drillPreferences.ts`
- `src/features/world-countries/freeRecall/legacyReciteProgress.ts`
