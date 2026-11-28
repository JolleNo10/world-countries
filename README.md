# World Countries

World Countries is a dedicated offline geography learning application. Use its
interactive maps to learn where countries are, recall their capitals, and
review what you have learned. The app runs entirely in your browser and
requires no account or backend.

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

The app stores preferences, authored geography order, progress, recall history,
and mnemonics in your browser. Ordinary recording keeps your full recall
history for proficiency and review scheduling. Settings offers complete data
export and import, plus a separate backup for geography order.

## Deployment and data transfer

Run `npm run build` and serve the contents of `dist/` at the root of a dedicated
HTTPS origin for World Countries. A subpath on Memo's origin shares its browser
storage and is unsupported. For Docker deployments, terminate HTTPS at the
hosting platform or reverse proxy.

Learning data belongs to the browser origin (scheme, hostname, and port).
Each local address below has independent learning data. The recommended local
development origin is `http://localhost:5174`. Use `localhost` consistently
because `127.0.0.1` is a separate origin, even on the same port.

Before moving to another port or hostname, choose **Export complete data** in
Settings on the old origin and save the backup. On the new origin, close any
other World Countries tabs, choose **Import complete data** in Settings,
select the backup, and confirm the restore. Import replaces the destination's
World Countries data and requires a restart. Use the same workflow to move
World Countries data from Memo.

### Installation and offline use

Open the production app online so its service worker can cache the application
and maps. Use the browser's install option to install World Countries where
supported. Once the files are cached, the app can run offline with or without
installation. The **Offline mode** preference suppresses proactive update
checks. Service-worker caching and manual update controls are available with
either setting.

## Development and verification

Use Node.js 24 and npm, as in CI.

```bash
npm ci
npm run dev
npm run lint
npm test
npm run build
```

Vite development uses `http://localhost:5174`. The production build type-checks
the project and writes the static application to `dist/`. After building, use
`npm run preview` at `http://localhost:4174` to try the production build locally.
Both Vite commands fail if their configured port is occupied, so the app keeps
a predictable origin for browser storage.

World Countries and Memo can run at the same time using their default ports.
The World Countries Docker development project is named `world-countries`.

### Docker development

```bash
docker compose up --build
```

Compose serves the development app at `http://localhost:8081`. Rebuild the
image after changing the package manifest or lockfile. Use `docker compose down`
to stop development.

To run automated tests in the Compose image, mount the full checkout so the
architecture tests can read the documentation. The Compose volume keeps
container dependencies under `/app/node_modules`.

```bash
docker compose run --rm -v "${PWD}:/app" app npm test
```

### Docker production

Build and serve the production image locally at `http://localhost:8082`.

```bash
docker build -t world-countries .
docker run --rm -p 8082:80 world-countries
```

## Repository map

| Path | Purpose |
| --- | --- |
| `src/app/` | Startup, composition, page layout, and settings |
| `src/core/` | Shared learning, mnemonics, scoring, persistence, and UI infrastructure |
| `src/features/world-countries/` | Geography data, maps, learning, and recall workflows |
| [Architecture](docs/architecture/SYSTEM.md) | Current ownership, dependencies, and conventions |
| [Domain glossary](CONTEXT.md) | World Countries terminology |
