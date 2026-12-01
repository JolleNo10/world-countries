# World Countries

## Agent loading

Use this feature overview after [SYSTEM.md](../SYSTEM.md). Read the capability
document for the behavior you are changing. For work crossing capabilities,
load only the additional contracts at those boundaries.

| Change area | Capability |
| --- | --- |
| Canonical membership, Country IDs, active population, geographic scope, ordering, contextual authoring | [Geography](world-countries/GEOGRAPHY.md) |
| Evidence, mastery, readiness, progress, scheduling, Learning Sets and staged flows | [Learning](world-countries/LEARNING.md) |
| Home, Continent hubs, Review and Strengthen coordination, Journey, derived Progress | [Today](world-countries/TODAY.md) |
| Shared setup, Drill, Practice, Quiz, Free Recall, launch snapshots | [Activities](world-countries/ACTIVITIES.md) |
| SVG, map IDs, camera, geometry, rendering, task assistance and map interaction | [Maps](world-countries/MAPS.md) |
| Shared controls, map surfaces, rails, typed-answer lifecycle and accessibility | [UI](world-countries/UI.md) |

For stored identities, schema, migrations, reset or transfer, also read
[PERSISTENCE.md](../PERSISTENCE.md). For mixed feature/core or system boundary
changes, follow the routing in [SYSTEM.md](../SYSTEM.md).

## Product and composition

World Countries opens on map-centered **Home**, the stable guided root. The World map and mastery context support a map-attached **Next Step** hub, and the **Continent hub** is the same guided Home destination over a Continent population. **Progress** remains a derived supporting view entered from the geography rail.

The feature has three product destinations. **Home** owns guided learning, Review, Strengthen, Journey, Progress and recorded Custom Drill. **Playground** is an independent landing page containing Free Recall, Map Challenge and Country Shapes; Map Challenge groups the existing non-recording `locate-countries`, `countries-from-capitals` and `countries-from-flags` map-click modes, while Country Shapes retains its existing answer-mode behavior. The Flag cue reuses the `flag-to-country` skill, remains non-recording, uses independent Flag proficiency for proficiency-backed scope, and applies shared flag ambiguity rules to its transient eligible population. **Quiz** opens directly into the existing finite scored Quiz setup, including reverse-Capital recall. The compact primary navigation is owned by `WorldCountries.tsx`, uses the existing PageLayout header slot on destination screens only, preserves the originating World/Continent hub, and is absent during active sessions. A router, generic activity registry, and persisted or app-level destination state were rejected because the destination hierarchy and workflow boundaries remain feature-owned. Map Challenge is a product grouping rather than a new durable mode or skill; its selected cue is transient setup state. The shared `WorldCountriesDrillInitialScope` contract lives at the feature root so Today can launch contextual Drill without importing sibling workflow internals or duplicating the scope type.
Guided Review and Strengthen record typed recall for Countries, Capitals
and Flags in mixed blocks. Guided Flag Learning records acquisition
evidence. Learning flows own their milestones. The geographical Journey
recommends Countries, Capitals and Flags in order within a Subregion. Its focused
Journey rail also supports independent Flag Learning. Progress shows all
three curriculum dimensions alongside one combined status that promotes to
Mastered+ only after all active Countries reach primary Countries-and-Capitals
mastery.
Geography and mnemonic editing live in existing workflow context.

`WorldCountries.tsx` owns feature navigation and resolves the active Country
population at the feature boundary. App composition mounts World Countries
through its root barrel. The app owns layout geometry, application settings
and overlay infrastructure. The feature supplies workflow semantics through
the three integration seams defined in [SYSTEM.md](../SYSTEM.md).

## Capability ownership

| Directory | Responsibility |
| --- | --- |
| `data/` | Canonical geography, classification, flag references, Capital answers and land-border graph |
| `geography/` | Active-population policy, effective order, scope and semantic authoring |
| `learning/` | Recall identity, matching, evidence, progress, review spacing, readiness, temporary scheduling and reusable session mechanics |
| `learning/flows/` | Guided Country, Capital and Flag Learning, staged presentation and completion |
| `today/` | Guided hub planning, scope data, active workflows, completion and Journey |
| `drill/` | Shared Geography/proficiency setup, recorded Drill and setup order editing |
| `practice/` | Fixed non-recording Practice and transient Quiz workflows |
| `freeRecall/` | Unordered, transient Free Recall setup, sessions, results and retained legacy-record boundary |
| `maps/` | SVG applicability and identity adaptation, presentation, camera and neutral map interaction |
| `mnemonics/` | Geography mnemonic identity, presentation, contextual editing and adapters over core |
| `ui/` | Shared feature presentation, task surfaces, rails, typed-answer lifecycle and draft controls |

## Dependency and feature invariants

- The feature root `@/features/world-countries` is the external boundary.
  Internal modules import their concrete owners. [Global invariants](../INVARIANTS.md)
  govern the app/core/feature dependency direction.
- Canonical data underpins geography and learning. Geography resolves active
  membership and order. Maps and mnemonic adapters may consume geography and
  canonical data. UI owns workflow-neutral feature presentation and actions.
- Workflow entry points compose capability APIs and shared UI. Drill and Practice
  consume geography, learning, maps and UI. Today also composes geography,
  learning, maps and UI and delegates to Learning flows. Drill setup
  delegates non-recording execution to Practice. Free Recall uses shared
  geography, matching, maps and UI seams. Workflow folders do not import
  sibling workflow internals.
- Learning flows may use geography, maps and mnemonics without depending on
  Drill internals. Today consumes Learning semantics and owns only guided
  orchestration.
- Mounted consumers subscribe to the geography, Subregion Learning and
  mnemonic revisions they derive. Generic workflow version counters would
  duplicate those feature-owned signals.
- Active runs own their committed scope and any execution order required by
  the activity; Free Recall deliberately has no authored recall order. Live
  settings, geography edits and unsaved drafts cannot change a running
  session's membership contract.
- Stable feature identities outlive presentation and selection. Derived
  membership, proficiency, schedules and presentation are not additional
  durable authorities. Persistence operations stay within their owned data.
- Keep semantics in capability directories. Broad `domain/`, `persistence/`
  and `common/` layers, a separate `quiz/` package and compatibility
  wrappers for obsolete authoring workflows would duplicate ownership.

## Entry-point source anchors

- Feature entry and public boundary
  - `src/features/world-countries/index.ts`
  - `src/features/world-countries/WorldCountries.tsx`
- Guided and freeform entry
  - `src/features/world-countries/today/WorldCountriesToday.tsx`
  - `src/features/world-countries/Playground.tsx`
  - `src/features/world-countries/drill/WorldCountriesDrill.tsx`
- App composition
  - `src/app/App.tsx`
