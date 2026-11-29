# How importGeographyMnemonics works

`importGeographyMnemonics(json)` returns imported mnemonic row count. It writes mnemonic entries and supplied Geography ordering metadata; v1 imports mnemonic-only data. Code starts at `importGeographyMnemonics`. JSON, shape, target, or metadata validation errors end before writes; IndexedDB absence skips each mnemonic put.

This walkthrough follows parsing, decoding, and persistence through the import. For mnemonic parsing and notifications, see **Geography Mnemonics**; for order metadata stores, see **Geography Organization**; for shared persistence, see **Core**. For export flow, see **How exportGeographyMnemonics works**; for capital backfill, see **How applyWorldCountriesCapitalBackfill works**; for map highlighting, see **How SvgMapController.toggleHighlighted works**.

## At a glance

1. Parse envelope -> pass normalized mnemonic rows and optional metadata sections.
2. Validate and decode mnemonic rows -> pass Geography-targeted records.
3. Store mnemonics -> pass each record to IndexedDB and publish revision.
4. Merge Subregion and Continent order rows -> write localStorage metadata and publish geography revision.
5. Normalize and store World order -> publish geography revision and return mnemonic count.

**Import data flow**

```mermaid
flowchart LR
  A[JSON string] -->|json| B[Parse envelope]
  B -->|mnemonic rows| C[Validate & decode]
  B -->|Subregion / Continent / World metadata| D[Normalized payload]
  C -->|MnemonicRecord[]| E[Mnemonic store]
  E -->|record| F[IndexedDB]
  E -->|revision| G[Mnemonic listeners]
  D -->|order rows| H[Geography metadata stores]
  H -->|serialized metadata| I[localStorage]
  H -->|revision| J[Geography listeners]
  E -->|mnemonic count| K[Caller]
```

## Parse the export envelope

Input JSON string loses one leading BOM before `JSON.parse`. Version 1 selects `mnemonics` only and supplies empty metadata sections; versions 2 and 3 require feature `world-countries`, mnemonic and Subregion arrays, and normalize optional Continent and World sections. Output carries parsed mnemonic rows plus metadata; invalid JSON, non-object input, unsupported envelope, or missing required arrays throws before import writes. `normalizeWorldMetadata` validates and de-duplicates `continentOrder` without consulting membership. `src/features/world-countries/mnemonics/geographyMnemonics.ts:216-247`

## Validate and decode mnemonic rows

Rows enter as `unknown`; `parseMnemonicExport` normalizes them via a synthesized v1 payload. Each target must be a Geography mnemonic ID, Subregion entries receive validation, and blank text with no image data URL is skipped. Subregion `countryIds` are de-duplicated when array-valued; decoded entries become `MnemonicRecord[]` handed to the importer. Any parse, target, or validation error throws before writes. `src/features/world-countries/mnemonics/geographyMnemonics.ts:199-214`

## Store mnemonic entries

Each `MnemonicRecord` enters `putWorldCountriesMnemonic`, which calls `putMnemonic` then notifies mnemonic listeners. Empty text with no image deletes the target record; otherwise, absent IndexedDB returns without a write. With IndexedDB, the record is put in `MNEMONIC_STORE`, with existing `updatedAt` or `Date.now()`. The importer awaits each record in sequence before metadata stages. `src/core/mnemonics/mnemonicStore.ts:19-32`

## Merge Subregion and Continent orders

Non-empty Subregion and Continent arrays select their respective import stages; each merges rows into stored metadata by ID, with later imported duplicate IDs replacing earlier values. Existing rows are read from localStorage, malformed persisted rows are ignored, and each incoming row is normalized with duplicate order values removed. Each merged array is JSON-written through `safeSet`, then geography listeners are notified. `src/features/world-countries/geography/subregionMetadataStore.ts:119-125`

## Store World order and return count

Non-null World metadata selects final metadata stage. `importWorldMetadata` calls `setWorldMetadata`, which normalizes metadata, JSON-writes it through `safeSet`, then notifies geography listeners. The operation returns `parsed.mnemonics.length`; metadata row counts do not affect return value. This write follows mnemonic and optional order writes. `src/features/world-countries/geography/worldMetadataStore.ts:37-41`

## Other ways it ends

| When | What happens | Where |
|---|---|---|
| JSON invalid, BOM aside | `JSON.parse` throws; no import writes | `src/features/world-countries/mnemonics/geographyMnemonics.ts:222-223` |
| Envelope invalid or required arrays missing | Throws validation error before writes | `src/features/world-countries/mnemonics/geographyMnemonics.ts:228-233` |
| Mnemonic row invalid | Throws on target or entry validation before writes | `src/features/world-countries/mnemonics/geographyMnemonics.ts:202-206` |
| Mnemonic empty after decoding | Row omitted; remaining rows continue | `src/features/world-countries/mnemonics/geographyMnemonics.ts:207-211` |
| IndexedDB unavailable | Mnemonic put returns without storing that record | `src/core/mnemonics/mnemonicStore.ts:24-25` |
| v1 envelope | Metadata sections empty; metadata stages skipped | `src/features/world-countries/mnemonics/geographyMnemonics.ts:225-227` |

## Where to read next

- **Geography Mnemonics**: parsing, decoding, mnemonic storage and revision listeners.
- **Geography Organization**: order metadata normalization, merging and persistence.
- **Core**: shared mnemonic persistence and JSON storage helpers.
- **How exportGeographyMnemonics works**: corresponding export operation.
