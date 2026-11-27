# World Countries

World Countries is a dedicated offline geography learning application. Use its
interactive maps to learn where countries are, recall their capitals, and
review what you have learned. The app runs entirely in your browser and
requires no account or backend. Enable offline support in Settings to use the
app without a connection after it has cached its files.

## Learning and practice

- Start at **Home** to see World mastery, explore the map and Continent hubs,
  and find a suggested next step. **Journey** guides you through Countries and
  Capitals by Subregion. **Review** and **Strengthen** help reinforce recall.
- Open **Playground** for configurable recorded **Drill**, non-recording
  **Practice**, or authored-sequence **Recite**. Run a **Quiz** on capitals,
  countries from capitals, or land neighbours. Quiz sessions leave durable
  progress intact.
- Customize geography order and add personal mnemonics where you learn.
  Available answer controls depend on the activity.

Settings, authored geography order, progress, recall evidence, and mnemonic
records are stored in your browser using localStorage and IndexedDB. Settings
offers a complete World Countries data export and separate geography order
backup controls.

## Deployment and data transfer

Deploy World Countries on a dedicated browser origin separate from Memo. When
moving from the temporary development app, use a fresh origin. A different URL
path on the same origin shares browser storage. The temporary origin can hold
World Countries milestones in localStorage alongside recall evidence in Memo's
IndexedDB database. Reusing that origin can pair those milestones with an
empty standalone attempt store.

The app opens its own `world-countries` database. Transfer between apps uses
the portable full-data export and import. Keep your existing export for
restoration when the standalone full-data import is available in Phase 6.

## Development and verification

Use Node.js 24 and npm, as in CI.

```bash
npm ci
npm run dev
npm run lint
npm test
npm run build
```

Vite serves development at `http://localhost:5173`. The production build
type-checks the project and writes the static application to `dist/`.

### Docker fallback

```bash
docker compose up --build
```

Compose serves the development app at `http://localhost:8080`. Rebuild the
image after changing the package manifest or lockfile. Use `docker compose down`
to stop development.

To run automated tests in the Compose image, mount the full checkout so the
architecture tests can read the documentation. The Compose volume keeps
container dependencies under `/app/node_modules`.

```bash
docker compose run --rm -v "${PWD}:/app" app npm test
```

To build and serve the production image using Docker:

```bash
docker build -t world-countries .
docker run --rm -p 8080:80 world-countries
```

## Repository map

| Path | Purpose |
| --- | --- |
| `src/app/` | Startup, composition, page layout, and settings |
| `src/core/` | Shared learning, mnemonics, scoring, persistence, and UI infrastructure |
| `src/features/world-countries/` | Geography data, maps, learning, and recall workflows |
| [Architecture](docs/architecture/SYSTEM.md) | Current ownership, dependencies, and conventions |
| [Domain glossary](CONTEXT.md) | World Countries terminology |
