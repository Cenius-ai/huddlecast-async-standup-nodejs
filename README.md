# Huddlecast Async Standup — Node.js monitoring dashboard reference implementation

If you want a self-hosted monitoring dashboard without the vendor lock-in, **Huddlecast Async Standup** is ready to run. Built with Node.js and Apache-2.0-licensed, Huddlecast Async Standup ships complete — one clone, one install command. Huddlecast is a self-hosted, server-rendered async standup app that replaces Geekbot-style Slack bots: each squad has its own question set, IANA timezone, local deadline and active weekdays; members answer in the brow…. [Open Huddlecast Async Standup on cenius.ai](https://cenius.ai/marketplace/p/huddlecast-async-standup?ref=gh&utm_campaign=huddlecast-async-standup-nodejs) to customise it without touching a line of Huddlecast Async Standup code.


[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE) ![Stack](https://img.shields.io/badge/Stack-Node.js-3b82f6) [![Built with cenius.ai](https://img.shields.io/badge/Built%20with-cenius.ai-8b5cf6)](https://cenius.ai)

[![Open in cenius.ai](https://img.shields.io/badge/▶%20Open%20%26%20edit%20in-cenius.ai-8b5cf6?style=for-the-badge)](https://cenius.ai/marketplace/p/huddlecast-async-standup?ref=gh&utm_campaign=huddlecast-async-standup-nodejs)

> **▶ [Open & edit in cenius.ai](https://cenius.ai/marketplace/p/huddlecast-async-standup?ref=gh&utm_campaign=huddlecast-async-standup-nodejs)** — one click to an editable workspace: describe changes in plain English, get an instant preview, one-click deploy and host. Modifications made on the platform come with full rebrand & relicense rights.

_Local clone? See [Quick start](#quick-start) below. cenius.ai is the zero-setup path._

## Demo

![Huddlecast Async Standup demo — monitoring dashboard built with Node.js](.github/media/hero.gif)

📽 **[Demo video on cenius.ai](https://cenius.ai/marketplace/p/huddlecast-async-standup?ref=gh&utm_campaign=huddlecast-async-standup-nodejs)** — the complete run-through · [MP4](.github/media/demo.mp4)

## Screenshots

<img src=".github/media/shot-1.png" width="32%" alt="Huddlecast Async Standup monitoring dashboard screenshot 1"/> <img src=".github/media/shot-2.png" width="32%" alt="Huddlecast Async Standup monitoring dashboard screenshot 2"/> <img src=".github/media/shot-3.png" width="32%" alt="Huddlecast Async Standup monitoring dashboard screenshot 3"/>

## Features

- Seeded teammate sign-in
- Configurable question sets per squad
- Timezone-aware standup deadline
- Async standup submission
- Digest by squad and weekday
- Blocker escalation queue
- Four-week participation chart

## Quick start

```bash
./install.sh   # installs dependencies + seeds demo data
```

See [`INSTALL.md`](INSTALL.md) for full setup and usage instructions.

## Usage guide

Sign in at `/login` with `cenius@cenius.ai` / `cenius` (printed on the login card).
Cenius is the lead of **Platform Crew** (daily standup, `Europe/Berlin`, deadline
`09:30`) and a member of **Growth Guild** (`America/New_York`, deadline `10:00`,
Monday–Thursday).

### 1. Today — where does the standup stand?

`/` opens on the squad you should care about today. It shows:

- the squad name, your role badge, and the **deadline badge**: `Open` before the
  deadline, `Closed` after it, both rendered in the squad's own timezone;
- a **member table** with `submitted` / `pending` for today's squad-local date, plus a
  `late` badge for anyone who answered after the deadline;
- the primary button — **Submit standup** if you have not answered, **Edit your
  answers** if you have;
- four KPIs (submitted, pending, this week's rate, blockers in the queue);
- the **four-week participation chart** and the same numbers as a table;
- the top of the blocker queue.

Switch squads with the squad list in the left rail. On a weekday the squad does not
run (Growth Guild on a Friday) the page shows **No standup today** and names the next
active day — nothing is counted as missed.

### 2. Answering the standup

`/squads/:id/standup` renders one textarea per active question, in the squad's order,
plus the blockers box.

_Full guide: [`USAGE.md`](USAGE.md)_

## Architecture

A self-contained Node.js project (71 files): top-level directories include `data/`, `public/`, `scripts/`, `src/`, `tests/`, `views/`. `install.sh` wires up dependencies and loads seed records; after it runs the app has real data to show. For environment-specific setup, see [`INSTALL.md`](INSTALL.md).

## FAQ

### How do I get Huddlecast Async Standup running locally?

`git clone` + `./install.sh` gets you a running instance — the install script provisions dependencies and demo data. Full steps live in [`INSTALL.md`](INSTALL.md); nothing external is needed to try it.

### Can non-developers customise Huddlecast Async Standup?

Yes — [load it on cenius.ai](https://cenius.ai/marketplace/p/huddlecast-async-standup?ref=gh&utm_campaign=huddlecast-async-standup-nodejs), describe the change in plain English, and you get back a fresh build with your modification applied.

### Is white-labeling Huddlecast Async Standup allowed?

Yes. You can edit the source directly under the MIT license, or [remix it on cenius.ai](https://cenius.ai/marketplace/p/huddlecast-async-standup?ref=gh&utm_campaign=huddlecast-async-standup-nodejs) — the platform route grants full rebrand and relicense rights over your derivative.

### How is Huddlecast Async Standup built technically?

Huddlecast Async Standup is a Node.js application — and this repository holds the complete, runnable source, not a stripped-down sample. Highlights include configurable question sets per squad.

### Can I build a business on Huddlecast Async Standup?

Yes. The code is Apache-2.0-licensed — use it, modify it, and ship it commercially. See [LICENSE](LICENSE).

## License & rebranding

Released under the [Apache License 2.0](LICENSE) (© 2026 Cenius AI) — free for personal and commercial use. The Cenius name/logo are trademarks (see NOTICE).

**Need a customized version?** [Remix this app on cenius.ai](https://cenius.ai/marketplace/p/huddlecast-async-standup?ref=gh&utm_campaign=huddlecast-async-standup-nodejs) — modifications made on the platform come with **full rebrand & relicense rights** over your derivative.

## Built with cenius.ai

This entire application — code, design, seeded demo data — was generated on **[cenius.ai](https://cenius.ai)** from a plain-English description.

- 🚀 [Build your own app on cenius.ai](https://cenius.ai)
- 🎛️ [Remix Huddlecast Async Standup on the marketplace](https://cenius.ai/marketplace/p/huddlecast-async-standup?ref=gh&utm_campaign=huddlecast-async-standup-nodejs) — open it in a workspace, prompt for changes, and ship your own version.

More open-source apps: [the Cenius-ai catalog](https://github.com/Cenius-ai) · [showcase index](https://github.com/Cenius-ai/showcase)
