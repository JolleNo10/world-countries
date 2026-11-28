# World Countries task bootstrap

## Required context — load before inspecting implementation

Before inspecting or modifying a feature implementation, read the
[World Countries overview](../../../docs/architecture/features/WORLD_COUNTRIES.md)
and load the relevant capability documents it routes to. For cross-capability
work, load the additional contracts at the boundaries being changed.
Follow [SYSTEM.md](../../../docs/architecture/SYSTEM.md) for shared core,
system or app integration work and
[PERSISTENCE.md](../../../docs/architecture/PERSISTENCE.md) for durable data
work. Use only current-state documentation.

## Scope and starting points

Normally remain inside `src/features/world-countries/` plus direct dependencies.

Start with `index.ts`, `WorldCountries.tsx`, and the owner directory named in
the feature architecture (`today/` for Today orchestration). Persistence tasks start from the defining store;
map tasks start from `maps/SvgMapController.ts` or the relevant adapter.

Do not recreate removed `quiz/`, broad `domain/` or `persistence/` layers,
generic `common/`, or compatibility wrappers for obsolete internal paths.

## Validation

Follow the root `AGENTS.md` for risk-proportionate verification and browser or
manual verification policy. Anchor discovery in the owning capability and
avoid unrelated workflow, bundled SVG or generated-data inspection.

## Known traps

- Country IDs and SVG IDs are different; translation belongs in `maps/`.
- User-authored Country order cannot change canonical membership.
- Asset tests exercise both synthetic markup and bundled SVG contents.
- Temporary workflow state stays local unless durable domain state is required.
- World Countries resets must preserve all unrelated stored data, including legacy records.
