# Shared core architecture

## Agent loading

Load this document before modifying `src/core/`, extracting behavior from a
feature, or changing a shared learning, mnemonic, scoring, storage, or UI
contract. Also load:

- [PERSISTENCE.md](PERSISTENCE.md) for persisted evidence, IndexedDB, storage
  keys, migrations, or backup formats;
- the architecture and concrete source for every affected feature consumer;
- [SYSTEM.md](SYSTEM.md) if ownership or a public/cross-feature boundary moves.

## Placement test

A module belongs in `core/` only when all of these are true:

1. it contains no feature-domain semantics;
2. the abstraction is genuinely feature-independent;
3. it has a concrete cross-feature use or an explicit reason to share now;
4. it does not depend on `app/` or `features/`.

Code that merely looks reusable stays with its owning feature until a real
shared contract exists. Country, Capital, and Subregion semantics stay in
World Countries.

## Infrastructure used by World Countries

- `learning/` owns the opaque `RecallItemId` identity, atomic evidence
  contracts and evidence persistence. `Attempt` is atomic evidence and
  `AttemptEntry` associates that evidence with an opaque recall item ID.
  Evidence may carry optional `evidenceKind` (`recall` or `recognition`),
  learner-local `localDate`, and opaque activity provenance (`attemptType`).
  Features own identity construction and interpret historical provenance.
- `mnemonics/` owns generic text-plus-image records, image processing, shared
  persistence access, single-target and Blob URL hooks, and transport encoding,
  parsing, and decoding. Feature adapters own namespace validation and actual
  import/export orchestration, including feature metadata and backup envelopes.
- `scoring/` supplies the within-session round scheduler and its active
  batch-relative configuration defaults. Feature callers provide effective
  latency thresholds and retain their own learning policy.
- `shuffleItems.ts` owns domain-neutral Fisher-Yates shuffling for an immutable
  copy. Learning, Drill, Practice, and Quiz share it; separate implementations
  in scoring and feature code were retired because these workflows need the same
  ordering primitive.
- `core/persistence/` provides the shared IndexedDB connection, schema, and
  transaction primitives in `database.ts`, and atomic multi-store replacement
  and journal operations in `restoreStore.ts`. This directory is scoped to
  shared database infrastructure. Feature stores and restore policy stay
  with their respective owners.
- `storage.ts` provides guarded localStorage reads/writes; it does not assign
  ownership of keys or schemas.
- `ui/` owns reusable answer controls and primitives. It must remain free of
  feature concepts. `overlayGuard.ts` is domain-neutral coordination used to
  suppress global answer shortcuts while an app overlay is open.

## Decision rules

- Feature adapters translate domain IDs to `RecallItemId` or
  `MnemonicTargetId`. Core treats those strings as opaque.
- Atomic learning evidence may be shared. Feature milestones, workflow phases,
  and instructional policy stay feature-local.
- `core/learning/attempts.ts` is the canonical evidence persistence API. It
  translates opaque item IDs at the IndexedDB boundary, retains complete
  history, and provides best-effort interactive APIs and strict operations for
  durable work. A separate raw-attempt API was rejected because it duplicated
  the learning interface and obscured responsibility for evidence persistence.
- `getMnemonicsOrThrow` uses the shared IndexedDB connection and propagates
  unavailable storage and read failures. `getMnemonics` remains best-effort
  and returns an empty list on failure.
- `core/persistence/restoreStore.ts` uses validated records, opaque identity
  predicates and app-supplied storage writes. The replacement and recovery
  contract belongs to [Persistence](PERSISTENCE.md#backup-import-and-export).
- World Countries owns its proficiency policy, progress models, geographic
  scope aggregation and long-term review scheduling. Core owns domain-neutral
  evidence contracts and persistence. Retaining generic mastery and scheduling
  algorithms was rejected because they have no demonstrated production consumer
  and create competing learning semantics.
- The within-session scheduler in `scoring/` consumes effective configuration
  from its caller, including the latency threshold. Each feature owns its
  scheduling policy and supplies that threshold; core does not derive it from
  application preferences. Feature-specific eligibility, batching, and completion
  rules stay in the feature caller.
- No generic spaced-repetition abstraction is added to `scoring/` until a
  concrete cross-feature contract exists. World Countries derives its review
  spacing from retained raw attempts inside the feature on purpose; one
  feature needing an interval ladder is not a shared contract.
- A reusable UI component accepts data and callbacks. It must not import a
  feature store or encode workflow policy.
- `safeSet`/`safeRemove` make localStorage failure non-fatal. User-authored
  IndexedDB writes may deliberately propagate quota errors so the UI can report
  them.

Unless stated otherwise, arrows mean dependency:

```mermaid
flowchart TD
    Feature["Feature semantics and adapters"] --> Learning["core/learning"]
    Feature --> Mnemonics["core/mnemonics"]
    Feature --> Scoring["core/scoring"]
    Feature --> UI["core/ui"]
    Learning --> Database["core/persistence/database"]
    Mnemonics --> Database
    Feature --> Restore["core/persistence/restoreStore"]
    Restore --> Database
    Restore --> Learning
```

The database module owns only domain-neutral connection and schema lifecycle.
An evidence store owning the database, mnemonic schema, and recovery workflow
was rejected because those responsibilities have independent consumers.

Scope progress derives from atomic evidence rather than separate scope
attempts. Generic mnemonic records may carry feature metadata, which only
feature adapters interpret. See [global invariants](INVARIANTS.md) for
dependency and identity rules.

## Source anchors

- `src/core/learning/index.ts`
- `src/core/learning/types.ts`
- `src/core/learning/attempts.ts`
- `src/core/mnemonics/index.ts`
- `src/core/shuffleItems.ts`
- `src/core/mnemonics/types.ts`
- `src/core/scoring/roundScheduler.ts`
- `src/core/persistence/database.ts`
- `src/core/persistence/restoreStore.ts`
- `src/core/mnemonics/mnemonicStore.ts`
- `src/core/storage.ts`
- `src/core/ui/`
