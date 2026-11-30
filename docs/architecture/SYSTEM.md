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

Feature-local work follows the feature overview to the relevant capability
and source. Load additional documents only for the boundaries in scope.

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
`WorldCountries.tsx` owns the feature hierarchy for three product destinations: Home (including Continent hubs, guided mastery and recorded Drill), Playground (Free Recall, Map Challenge and Country Shapes as independent non-recording activities), and Quiz (finite scored challenges). It publishes a compact feature-owned primary navigation through the existing PageLayout header slot only on destination screens; active workflows keep their workflow-owned exit controls and do not expose destination switching.

World Countries is the sole product feature. Direct composition supports its feature-owned destination navigation. A router or app-level product registry was rejected: it would create a second navigation owner and add an integration seam for a hierarchy that remains local to this feature.

## Top-level ownership

- `src/app/` owns composition, application chrome, global settings, page layout,
  and overlays.
- `src/core/` owns domain-neutral learning, mnemonics, scoring, storage helpers,
  and reusable UI.
- `src/features/` owns product-domain data, rules, workflows, and feature-local
  persistence adapters.

`src/app/dataMigrations/` owns startup gating and the app migration registry.
It completes pending restores before checking logical compatibility. Registry
entries call feature-owned converters through feature root barrels. App
composition blocks normal providers during recovery, offers retry, and
unmounts World Countries and its layout during live replacement. Restart
reinitializes providers from restored state. The recovery, version and
transaction rules live in [Persistence](PERSISTENCE.md).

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

The [global dependency rules](INVARIANTS.md#dependency-and-ownership) apply.
World Countries uses three narrow app-owned integration contracts, `SettingsContext`,
`PageLayoutContext`, and `Overlay`. Treat these as explicit exceptions to the
primary direction. Do not add another feature-to-app edge without reviewing
the ownership boundary here and in the affected feature document.

## PWA update ownership

The app coordinator in `src/app/settings/usePwaUpdate.ts` owns update and restart
authorization. Workbox generates the service worker and precaches offline assets.
Worker activation and the running application build have separate lifecycles.
An unsolicited replacement leaves the app running and requires explicit restart
authorization. A bounded update may reload after its intended worker activates
and, on a controlled page, takes control. Reloading on discovery or activation
alone could interrupt learning or restoration.

`main.tsx` invokes the coordinator's idempotent passive bootstrap before React
mounts the startup compatibility gate. Bootstrap captures the initial controller
(if any) and observes `controllerchange` so a replacement during restore or
migration remains detectable. It does not register a worker, check for updates,
activate a worker, authorize reload, or read learning data. Registration and
update/restart authorization remain gated by the mounted coordinator policy.

The same page-lifetime coordinator serves Settings and manual recovery from the
newer-data startup state. Startup application recovery is manual-only; normal
application composition derives automatic checking from the settings.offlineMode setting.
The coordinator grants synchronous, mutually exclusive ownership to application
updates and live restoration. Update ownership survives a reload request, and
restore ownership survives incomplete recovery and completion until restart.
Application update recovery cannot interrupt startup restore recovery or logical
migrations because the compatibility gate mounts the normal providers only after
those steps complete, and exposes manual update recovery only in the newer-data
state. React state displays progress and suspends the workflow. Using rendered
state for exclusion would allow both operations to start before React commits.
Restart always reloads through the normal compatibility gate.

## Feature inventory and public boundaries

| Feature | Responsibility | Public boundary |
| --- | --- | --- |
| `world-countries/` | Geography data, maps, mnemonics, learning, and workflows | `@/features/world-countries` |

Inside the feature, import directly from the owning module.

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
