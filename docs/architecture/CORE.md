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

- `learning/` models domain-neutral recall IDs/scopes, atomic attempts,
  derived item/scope progress, mastery policy, and next-item selection.
  Attempts may carry optional `evidenceKind` (`recall` or `recognition`),
  learner-local `localDate`, and opaque activity provenance (`attemptType`).
  Core preserves these values but does not interpret feature-specific values;
  features own ID construction, provenance meanings, and the meaning of a
  scope.
- `mnemonics/` owns generic text-plus-image records, image processing, hooks,
  persistence access, and generic JSON encoding. Feature adapters own target
  namespaces, validation, feature metadata, and backup envelopes.
- `scoring/` supplies attempt logging, timing adjustment, round scheduling,
  and statistics helpers. `scoring/attemptStore` owns the standalone
  `world-countries` IndexedDB connection and its schema version. Version 2
  includes `attempts`, `mnemonics`, and `restoreJournal`. The attempt store also owns
  attempt-history retention and the `AttemptWriteOptions` contract. Learning
  callers may forward those options. Scoring owns their persistence policy.
- `storage.ts` provides guarded localStorage reads/writes; it does not assign
  ownership of keys or schemas.
- `ui/` owns reusable answer controls and primitives. It must remain free of
  feature concepts. `overlayGuard.ts` is domain-neutral coordination used to
  suppress global answer shortcuts while an app overlay is open.

## Retained legacy infrastructure

Dormant core modules and tests remain pending a separate cleanup. They
include the card primitives, CSV helpers, layered word store, and legacy
per-item scoring. The attempt store uses `itemStore.ts` for retention
constants and item-key convenience APIs. Shared contracts in `types.ts` remain
available to the application and core.

## Decision rules

- Feature adapters translate domain IDs to `RecallItemId`, `LearningScopeId`,
  or `MnemonicTargetId`; core treats those strings as opaque.
- Atomic learning evidence may be shared. Feature milestones, workflow phases,
  and instructional policy stay feature-local.
- `core/learning` exposes both best-effort `getAllAttempts` and throwing
  `getAllAttemptsOrThrow`; consumers that must distinguish storage failure from
  an empty evidence set use the latter while the attempt store remains the
  persistence owner.
- `getMnemonicsOrThrow` uses the shared IndexedDB connection and propagates
  unavailable storage and read failures. `getMnemonics` remains best-effort
  and returns an empty list on failure.
- Bulk restore accepts validated records, predicates for the caller's opaque
  identities, and app-supplied storage writes. It checks for a pending restore,
  replaces matching records, inserts the complete attempt history in input order
  without retention pruning, and commits the journal in the same transaction.
  Request errors and synchronous failures abort the replacement. Core exposes
  strict journal read and deletion operations. The caller owns journal
  validation, applies the strict localStorage writes, and clears the journal
  after those writes succeed.
- Feature-specific mastery may derive directly from retained raw attempts when
  aggregate `ItemProgress` cannot express the feature policy. The generic
  mastery policy remains available and unchanged for existing consumers.
- `learning/` owns the domain-neutral evidence and progress API.
  `scoring/` owns the IndexedDB connection, attempt retention, and generic
  scoring and scheduling mechanisms. A change spanning both needs affected
  consumer tests and [PERSISTENCE.md](PERSISTENCE.md).
- Scheduling constants and algorithms used by existing drills stay in
  `scoring/`; feature-specific eligibility, batching, and completion rules stay
  in the feature caller.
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
    Learning --> AttemptStore["scoring/attemptStore"]
    Mnemonics --> AttemptStore
    Scoring --> Storage["core/storage"]
```

The `learning` and `mnemonics` dependencies on `attemptStore` are persistence
reuse, not ownership transfer: `attemptStore.ts` remains the database/version
owner.

## Invariants

- No `core/` import from `app/` or `features/`.
- Core identities are opaque strings; feature meaning is not parsed in core.
- Scope progress is derived from atomic item evidence rather than separate
  scope attempts.
- The shared learning layer preserves evidence metadata without interpreting
  feature concepts such as Country, Capital, activity provenance, or
  feature-specific mastery. The shared `Attempt` contract may carry optional
  opaque `attemptType?: string` metadata; feature-specific attempt types stay
  in the owning feature.
- Shared mnemonic records have generic fields; feature-specific metadata may
  pass through but is interpreted only by feature adapters.
- Existing shared APIs are expanded only for a concrete cross-feature need.

## Source anchors

- `src/core/learning/index.ts`
- `src/core/learning/types.ts`
- `src/core/mnemonics/index.ts`
- `src/core/mnemonics/types.ts`
- `src/core/scoring/roundScheduler.ts`
- `src/core/scoring/attemptStore.ts`
- `src/core/scoring/itemStore.ts`
- `src/core/createWordStore.tsx`
- `src/core/storage.ts`
- `src/core/ui/`

## Historical rationale

The shared-learning boundary was decided in ADR 0005 and the shared mnemonic
boundary in ADR 0006, both archived under `docs/archive/adr/`. The rules above
are authoritative; the records only explain how they came about.
