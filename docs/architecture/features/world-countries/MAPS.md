# World Countries SVG maps

Start with the [feature overview](../WORLD_COUNTRIES.md). [Geography](GEOGRAPHY.md)
owns canonical identity and membership. [UI](UI.md) owns feature map-surface
composition. Maps report neutral interactions for callers to interpret.

## Map identity and authored composition

Map definitions own bundled assets and Continent applicability. Geography
owns membership. Putting map applicability on Country records would create
competing configuration. The map adapter translates Country IDs to SVG IDs,
and interaction groups derive from stable Continent and Subregion IDs.
Labels can change without changing group identity.

Authored Subregion learning frames are the authoritative teaching composition.
Each current Subregion has one applicable frame with finite positive bounds
inside the source coordinate system. Structural validation establishes
applicability and shape, independent of frame quality. Compact Countries
need a safe interior margin. Distributed, transcontinental and island
geography may require a partial extent or a wider window with surroundings.
Derived bounding boxes and adaptive framing were rejected because they
cannot infer this context and repeatedly over- or under-zoomed. A frame per
prompt would break repeated spatial orientation. Validated authored metadata
remains authoritative even when geometry helps author it.

Applicable active Today, Drill, Learning, Practice and Quiz requests use the
current Subregion frame across prompt, retry and answer-kind changes. Free Recall
uses a stable World or Continent overview for its committed scope and does
not follow an expected Country. Multi-Continent runs default to World and may
choose a participating Continent only as a transient viewing frame; that choice
does not change committed recall membership, matching candidates, outcomes or
answer entry. Setup, navigation, authoring and progress request overview or
explicit framing.
Neighbours and Country from Shape retain target-local and Country-fit intent,
respectively. An unresolvable authored frame falls back to the complete regional
map.

## Camera and layout

Workflow callers and `SvgMapView` supply one semantic request at a time:
default/overview, authored Subregion, Country fit or target-local neighbourhood.
`SvgMapController` applies the concrete viewBox. The loaded SVG's current
viewBox owns the applied frame, and the original source bounds support reset
and source-aspect fitting. Retained controller intent would duplicate that
state without a lifecycle consumer. Expansion, collapse and resize preserve
the exact frame. The expanded box fits the camera and uses contain alignment.
Fitting the camera to the slot would introduce resize-driven drift and
change authored composition. Standard sizing uses the source aspect.

Generic Country fit uses complete canonical bounds, supports padding and
overscan, and retains the frame when no usable geometry exists. Invalid
explicit bounds and unavailable required target-neighbourhood geometry take
the source reset path. Wrapped display copies are excluded from canonical
camera geometry. The stateless target-neighbourhood calculation chooses
stable relevant target components and bounded nearest neighbour geometry,
with a conservative bounds fallback and task-anchor padding. Components
retain authored order for proximity ties. An unreadable fragmented path
cannot masquerade as one complete component. With no context IDs and no task-anchor
selection, use the largest available component. Unusable context does not
erase other usable associations or a selected task anchor. It preserves
target containment and bounded window proportions. Fitting the full
neighbour extent would let a large neighbour dictate a tiny target's zoom.
Geometry and rendering remain separate.

Learning uses a flow-local mounted map host. For the same source, Continent,
effective population and intentional camera, workflow phases update Country
highlight, labels, hover and sequence declaratively. Remounting for a phase
would interrupt interaction and reintroduce loading.

## Controller and internal runtimes

`SvgMapController` owns SVG load and validation, source DOM and styles,
public lifecycle, rendering order, camera mutation and pointer/keyboard
interaction. Other renderers remain internal because independent public
controllers would compete over lifecycle, geometry and authored styling.

- `SvgTaskAssistanceRuntime` owns task-scoped candidate interaction points
  and representative target presentation.
- `SvgGroupOutlineRuntime` owns outline resources, visibility reconciliation
  and structural invalidation against current source paths.
- `SvgCountryInnerGlowRuntime` owns assignments, profiles, per-path source
  bounds caching, generated filters and invalidation.
- `svgTargetNeighbourhood.ts` calculates bounds without mutation.

The controller synchronizes task assistance, background, replaceable pattern
definitions and dirty glow filters before styling Countries and rendering
outlines. The controller restores authored styles and coordinates cleanup.
Runtime resources are scoped to the mounted SVG and independent of other
effects. Generic hidden IDs suppress Country geometry, labels, accessibility
description and interaction. Free Recall-specific CSS or DOM mutation would move
source ownership into the workflow. Selectable and hoverable membership
remain caller-controlled and separate from assistance.

## Task assistance and interaction

Only an explicit answer-selection task or intentional representative target
activates assistance. Generic selectable or hoverable IDs, progress, colors,
click handlers and map level are insufficient. Candidate geometry, not a
correct-answer allowlist, governs eligibility. Deriving it from answer
correctness would disclose the answer. Hard-coded workflow allowlists would
drift with assets.

Each candidate may have zero or more compact source-derived interaction
points. Authored synthetic dots replace the derived cloud where displayed
source geometry cannot provide a useful target. The representative task
target has at most one anchor, separate from candidate assistance, with
authored multi-dot metadata authoritative for that deliberate choice.
Synthetic geometry stays task-scoped and does not change canonical geometry,
ordinary discovery, styling, direct hits or bounds fitting.

The pointer resolver tests exact assisted source geometry, then the nearest
bounded assisted hit region, then ordinary selectable geometry. Direct
ordinary geometry first would make embedded microstates difficult to choose.
Increasing hit radius would add overlap without fixing precedence. A single
Country and optional component result drives hover and click. Only the
component under the pointer enlarges, since enlarging all dots would suggest
several local targets are active. Generated targets do not own pointer
identity. They project to root user space, use screen coordinates for hit
distance and sizing, and update with resize, camera and presentation. Hidden
Countries have no candidate points or task target.

## Outline, glow and pattern resources

Group outlines support ordinary outline, halo and outer-boundary with
underlay/overlay placement. Persistent edge underlays omit hidden and muted
Countries. Hover, selection and task treatments retain overlay precedence.
Ordinary outline geometry covers multipart and wrapped paths and is
pointer-transparent. Definition or eligibility changes invalidate affected
resources, while visibility changes reuse them. Persistent and transient
visibility are independent. Pending transient IDs can reconcile when
definitions arrive and survive map reload, while explicit clearing drops them.
Reload and destroy remove owned SVG resources.

World Continent hover uses a prebuilt luminance-masked exterior boundary
over source member paths, including muted members and excluding hidden
members. The mask removes internal borders. Keep the exterior stroke above
neighbouring fills so land frontiers remain visible. Mask content and
stroke concatenate paths by source-to-root transform. Promote each leading
relative moveto's first pair to absolute and keep subsequent implicit
linetos relative. Per-member clones inflate mounted path count. Separate
authored outlines would drift, morphology union rasterizes poorly at World
scale, and polygon union needs tolerance snapping because authored neighbour
vertices rarely coincide. Group-sized mask bounds plus stroke overscan avoid
world-sized rasters, with source-viewBox fallback for unavailable or transformed
bounds.

Capital's inward glow uses filters on authored geometry, shared by effective
profile across multipart and wrapped copies. Group halos face outward and
may merge neighbours, so they cannot replace a per-Country inward treatment.
Stacking clipped copies grew mounted geometry with progress. The filter
composites inside the Country and retains its semantic fill. Scale the requested
band against the camera, and cap it at 0.1 of each source path's short side so it does
not flood narrow shapes. Snap the cap for filter reuse while preserving a full
authored band when it fits. Rebuild on assignment, hidden/muted membership
or camera changes and reuse through ordinary hover. The controller controls
eligibility and restores source filters.

Caller-owned diagonal and crosshatch patterns use shared SVG definitions
over authored paths. Learning uses diagonal presentation. Hidden, muted,
task and focus treatments take precedence. Declarative renders restore
semantic pattern, edge and solid-fill treatments after interaction.

## Source anchors

- `src/features/world-countries/maps/mapDefinitions.ts`
- `src/features/world-countries/maps/countryMapIds.ts`
- `src/features/world-countries/maps/geographyMapAdapter.ts`
- `src/features/world-countries/maps/GeographyOverviewMap.tsx`
- `src/features/world-countries/maps/subregionLearningFrames.ts`
- `src/features/world-countries/maps/cameraIntent.ts`
- `src/features/world-countries/maps/SvgMapView.tsx`
- `src/features/world-countries/maps/SvgMapController.ts`
- `src/features/world-countries/maps/svgTargetNeighbourhood.ts`
- `src/features/world-countries/maps/svgGroupOutlines.ts`
- `src/features/world-countries/maps/svgCountryInnerGlows.ts`
- `src/features/world-countries/maps/svgTaskAssistance.ts`
- `src/features/world-countries/maps/learningAnchors.ts`
- `src/features/world-countries/maps/syntheticDots.ts`
- `src/features/world-countries/learning/CountryLearningMap.tsx`
