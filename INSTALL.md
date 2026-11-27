# Installing Huddlecast

Huddlecast has one runtime dependency: Node.js. The database is an embedded SQLite
file, so there is no database server to install and nothing to configure.

## Prerequisites

| Requirement | Version | Notes |
| --- | --- | --- |
| Node.js | 20 LTS or newer | `node --version` must print `v20`, `v22` or later |
| npm | 9 or newer | Ships with Node.js |
| Build toolchain (rarely needed) | — | `better-sqlite3` ships prebuilt binaries for common platforms. If npm has to compile it, you need `python3`, `make` and a C++ compiler (`build-essential` on Debian/Ubuntu, Xcode command line tools on macOS). |

No external services, API keys or accounts are required. The app never makes an
outbound network call at runtime.

## Install

Run these from the project root, in order.

### 1. Install dependencies, create the schema and seed the demo data

```bash
sh install.sh
```

`install.sh` is non-interactive: it runs `npm install`, writes a `.env` with a
generated `SESSION_SECRET` if one does not exist, creates the SQLite schema and
seeds two demo squads with four weeks of standups. It exits when it is done — it does
**not** start the server.

Prefer to do it by hand? The same steps:

```bash
npm install
npm run migrate     # create tables/indexes (idempotent)
npm run seed        # demo squads, users, four weeks of history (idempotent)
```

### 2. Run it in development

```bash
npm run dev
```

The server prints `listening on http://0.0.0.0:3000`. Open <http://localhost:3000> and
sign in with `cenius@cenius.ai` / `cenius`.

### 3. Run the tests

```bash
npm test
```

The suite uses its own database file (`data/test-huddlecast.db`) and removes it when
it finishes, so it never touches your demo data.

## Production-ish run

```bash
npm start
```

Set `SESSION_SECRET` (a long random string) so sessions survive restarts, and put the
process behind a TLS-terminating reverse proxy. If the proxy terminates TLS and you
want `Secure` cookies, set `NODE_ENV=production` and `COOKIE_SECURE=true`.

## Rebuilding the demo database

```bash
npm run db:reset
```

Deletes `data/huddlecast.db` and re-seeds it. Everything you created while trying the
app is removed.
