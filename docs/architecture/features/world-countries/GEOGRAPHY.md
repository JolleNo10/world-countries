# World Countries geography

Start with the [feature overview](../WORLD_COUNTRIES.md). See [Persistence](../../PERSISTENCE.md)
for storage and compatibility, and [Maps](MAPS.md) when a change affects SVG identity or interaction.

## Canonical records and active population

`COUNTRY_RECORDS` owns stable Country identity, direct authored `SubregionId`
membership and canonical Country sequence. `SUBREGION_DEFINITIONS` owns
Subregion labels and their parent Continent membership. Runtime labels and
Country Continent membership derive from the authored Subregion ID. IDs for
Countries, Subregions and Continents are intrinsic domain identities. Deriving
them from labels, array positions or SVG IDs would make presentation or assets
control identity. Repeating Continent membership on Countries would create a
second source of truth. `Country.capital` is the canonical Capital answer.
The reviewed land-border graph owns static Country pairs and queries for the
effective, active-population-filtered neighbour set. Feature data owns
references to locally bundled flag artwork keyed by `CountryId`, the sole
geographical identity for flags. A separate Flag identity and membership
dataset would duplicate Country authority.

Canonical data carries geopolitical classification, while `geography/countrySet`
interprets selectable entity groups and resolves effective membership once
at the feature boundary. Canonical flags such as `countsTowardWorldMastery`
would mix product policy into reference data. Per-workflow interpretation would
allow active populations to diverge. A Country-set change preserves atomic
target identities and evidence. Map definitions own asset applicability.


## Supplementary educational facts

`data/countryFacts.json` is bundled, read-only educational content keyed by canonical `CountryId`. `COUNTRY_RECORDS` remains authoritative for geographical identity, membership, answer names and flag selection; supplementary facts have no authority over those decisions. Local content keeps facts available offline and behavior deterministic, independent of external service availability. The typed `data/countryFacts.ts` access module exposes category lookup without introducing Capital or Flag identities.
## Effective order and scope

`geography/` projects the active population through effective World Continent,
Subregion and Country order. User-authored order can reorder stable members
but cannot add members or change canonical membership. Saving a visible
Country order preserves hidden Countries for future re-enablement. Country
order is independent of the membership fingerprint used for Learning
completion.

The shared scope seam normalizes, toggles, counts, labels and resolves a
World-wide set of stable Subregion IDs. Continent-wide selection is a bulk
operation over those IDs. Opening or leaving a Continent is navigation.
Geography and proficiency launch policy belongs to [Activities](ACTIVITIES.md).

`geography/orderAuthoring` is the semantic write seam for contextual editors.
Successful metadata mutations publish the feature-owned geography revision.
Mounted consumers subscribe directly.

## Contextual authoring

- Drill's World rail edits Continent order, and its Continent rail edits
  Subregion order. Country-order editing belongs to the Learning Subregion
  walkthrough rail. Drill offers guidance without a second Country editor.
- Editing transforms the visible rail in place. A separate modal, drawer or
  rail would detach authoring from the hierarchy being edited. Map-backed
  Learning keeps the committed order visible as read-only orientation. Flag
  Learning uses committed order and displays scope and Set context.
- `InlineOrderEditor` owns one click-order sequence shared by the map and
  rail. Click mode starts empty over the full draft. Selected Countries
  receive contiguous one-based positions. A complete sequence covers each
  member once and becomes the full draft. Returning to drag/drop discards an
  incomplete click sequence. The map is the primary pointer surface and the
  rail remains a synchronized keyboard-accessible secondary surface.
- The map receives all authoring members plus semantic positions, even when
  the active Learning Set is smaller. Overview and Learning maps report
  neutral clicks and hover. Callers decide navigation, selection and authoring.
  Sequence labels are presentation. Overview custom hierarchy order remains
  visible in rails, and maps never persist it.
- Draft Reset and map auto-order require explicit Save. Cancel or unmount
  discards the draft. A detected failed write preserves the draft and editor
  with a recoverable error. Storage failure reporting follows the persistence
  API in use. Saving order does not start an activity or write evidence,
  proficiency, milestones, activity preferences or mnemonic data.
- The staged Learning model owns committed run order. Draft order can drive
  authoring presentation, while session scope and restart use committed
  order. See [Learning](LEARNING.md) for Set and run semantics.

## Geography mnemonics

The feature's `mnemonics/` adapters construct and interpret stable Geography
target IDs, provide read presentation and publish their own revision over the
shared mnemonic store. The Learning walkthrough rail edits the existing
Subregion mnemonic in context. Read-only, active recall and completion surfaces
do not author it. Backup formats and namespace compatibility belong to
[Persistence](../../PERSISTENCE.md).

## Source anchors

- `src/features/world-countries/data/countries.ts`
- `src/features/world-countries/data/countryFlags.ts`
- `src/features/world-countries/data/subregions.ts`
- `src/features/world-countries/data/landBorders.ts`
- `src/features/world-countries/geography/countrySet.ts`
- `src/features/world-countries/geography/effectiveOrder.ts`
- `src/features/world-countries/geography/subregionScope.ts`
- `src/features/world-countries/geography/orderAuthoring.ts`
- `src/features/world-countries/geography/geographyRefresh.ts`
- `src/features/world-countries/ui/InlineOrderEditor.tsx`
- `src/features/world-countries/mnemonics/GeographyMnemonicEditor.tsx`
