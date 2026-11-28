# System architecture

## Agent loading

This file is the architecture entry point and context router. Load only the
next document required by the task:

| Change area | Load next |
| --- | --- |
| Shared behavior or `src/core/` placement | [CORE.md](CORE.md) |
| Persisted state, schemas, migrations, backup/import/export | [PERSISTENCE.md](PERSISTENCE.md) |
| World Countries | [features/WORLD_COUNTRIES.md](features/WORLD_COUNTRIES.md) |
| A global rule itself | [INVARIANTS.md](INVARIANTS.md) |

Do not load every linked document. A feature-local change normally needs only
that feature document and relevant source.

This layer is the only current-state authority. `docs/archive/` holds retired
decision records and delivery specs; it is frozen history, excluded from
default search, and is never loaded during normal work. See `AGENTS.md` for
the working agreement and `INVARIANTS.md` for the global rules.

## Runtime model

World Countries is a client-only React 19 and TypeScript single-page application
built by Vite. There is no backend or router. Browser localStorage and
IndexedDB hold user state; bundled TypeScript and SVG files supply
reference content. `src/app/main.tsx` mounts the startup gate and providers.
`src/app/App.tsx` owns application chrome, settings, and composition. It
mounts World Countries directly inside `PageLayout` as the application root.
`WorldCountries.tsx` owns navigation between Home, Continent hubs, Playground,
and the geography workflows.

World Countries is the sole product feature. Direct composition supports its
feature-owned navigation. A single-entry generic mode registry would add a
second navigation layer. Keeping unrelated product modules was rejected
because they add maintenance and dependency surface to the standalone app.

## Top-level ownership

- `src/app/` owns composition, application chrome, global settings, page layout,
  and overlays.
- `src/core/` owns domain-neutral learning, mnemonics, scoring, storage helpers,
  and reusable UI.
- `src/features/` owns product-domain data, rules, workflows, and feature-local
  persistence adapters.

`src/app/dataMigrations/` owns one application-wide logical user-data version,
its ordered migration registry, and the startup gate. The gate opens IndexedDB
and completes any pending full-data restore before checking the logical version.
`src/app/dataMigrations/fullDataRestore.ts` owns restore orchestration and
strict localStorage recovery. Core commits the IndexedDB replacement and
its recovery journal together.
The startup gate blocks normal providers and learning workflows during recovery and exposes a
retry when recovery fails. The app mounts normal providers after recovery and
after the persisted logical model reaches `CURRENT_DATA_MODEL_VERSION`.
During a live restore App unmounts World Countries and its layout before
replacement. A completed restore requires a reload so Home and all providers
initialize from restored data.
Registry entries may call feature-owned converters through feature root
barrels. World Countries owns the semantics of its conversions. Future
conversions extend the same application registry.
Per-feature startup gates and version flags were rejected because they duplicate
orchestration, allow mixed logical models in one running app, and repeat costly
compatibility work during ordinary feature entry. This logical version is
separate from IndexedDB schema initialization and upgrades, which remain owned
by `core/persistence/database.ts`.

`PageLayout` provides a standard fixed-center layout with optional side rails
and one transient expanded-center presentation. In standard presentation the
center remains 42rem / 672px at `xl+`, with the existing symmetric rail gutters
and responsive drawers. In expanded-center presentation the same center uses
the available page width, while PageLayout suppresses the registered layout
header, both rail columns, and their drawer/toggle presentation. The semantic
default for those regions is:

- left rail — feature-local navigation context, scope, state, progress, and
  sequence;
- center — the active task and focal content;
- right rail — supporting material and tools.

Feature workflow state determines the current rail composition. Feature-owned
rail composition publishes the appropriate capabilities through `useRails`, and
the current view may publish the generic transient presentation through
`usePageLayoutPresentation`. `PageLayout` owns center geometry, rail geometry,
responsive presentation, and presentation cleanup; it remains unaware of
feature workflow concepts such as recall or learning phases. Expanded-center is
not browser fullscreen and is not persisted.

Expansion is one semantic mode switch, not a set of independent flags such as
`wide`, `hideLeftRail`, and `fullscreen`. The 42rem standard center is retained
deliberately: it keeps content aligned and preserves ordinary reading density, so
expansion stays explicit and transient rather than becoming the default width.
The browser Fullscreen API was rejected for this — the requirement is an
expanded application layout inside the existing window, and fullscreen
lifecycle and permission handling would add complexity without addressing
layout ownership. Mode-level width was part of the ownership conflict that
`PageLayout` exists to resolve and cannot express transient expansion inside a
mounted workflow; a feature-specific wide layout is equally excluded, because
`PageLayout` remains feature- and workflow-agnostic.
The layout slot context separates read access (used by `PageLayout`) from the
stable write channel used by `useRails`, `useLayoutHeader`, and
`usePageLayoutPresentation`, so publishing a slot cannot re-render the
component that publishes it. Publishers still pass
stable dependency values to avoid unnecessary re-registration; provider-boundary
tests cover accidental dependency recreation and real feature transitions.

Unless a diagram says otherwise, an arrow means the source depends on or uses
the target. The primary dependency direction is:

```mermaid
flowchart LR
    App["app/"] --> Core["core/"]
    App --> Features["features/"]
    Features --> Core
```

`core/` must not import `app/` or feature modules. World Countries
uses three narrow app-owned integration contracts, `SettingsContext`,
`PageLayoutContext`, and `Overlay`. Treat these as explicit exceptions to the
primary direction. Do not add another feature-to-app edge without reviewing
the ownership boundary here and in the affected feature document.

## Feature inventory and public boundaries

| Feature | Responsibility | Public boundary |
| --- | --- | --- |
| `world-countries/` | Geography data, maps, mnemonics, learning, and workflows | `@/features/world-countries` |

External consumers import a feature through its barrel. Internal code imports
directly from the owning module. Keep barrels small and add exports only for a
demonstrated external consumer. Architecture checks prohibit sibling-feature
imports.

## Decision and escalation rules

- Feature-local UI or behavior stays in the feature unless it changes a shared
  contract.
- A proposed generic abstraction requires [CORE.md](CORE.md) and at least one
  concrete cross-feature consumer or an explicit architectural reason.
- Any persistence, schema, migration, reset, import, or export change requires
  [PERSISTENCE.md](PERSISTENCE.md).
- Changing app/core/feature ownership, a feature barrel, an app integration
  seam, or a cross-feature edge requires this file plus affected feature docs.
- Changing a documented invariant requires [INVARIANTS.md](INVARIANTS.md).
- If current source contradicts these documents, inspect the smallest relevant
  implementation slice and correct the document. Do not reconstruct
  architecture from archived records or by scanning sibling features.

## Source anchors

- `src/app/main.tsx`
- `src/app/App.tsx`
- `src/app/dataMigrations/fullDataRestore.ts`
- `src/features/world-countries/WorldCountries.tsx`
- `src/core/learning/index.ts`
- `src/core/mnemonics/index.ts`
- `src/core/persistence/database.ts`
- `src/features/*/index.ts`

## Historical rationale

The package-by-feature and composition boundaries were decided in ADR 0001 and
ADR 0002; the documentation and context-loading model in ADR 0012, ADR 0021,
and ADR 0034. Those records are archived under `docs/archive/adr/` and are
history, not current authority. Read one only to understand how a rule came
about, never to establish what is true now.
