# Pokr — Texas Hold'em

Private No-Limit Texas Hold'em for casual home games.

## Stack

- **Engine** (`packages/engine`) — pure TypeScript NLHE state machine, CSPRNG shuffle, 7-card evaluator, side pots
- **Protocol** (`packages/protocol`) — Zod WebSocket/REST schemas
- **Server** (`apps/server`) — Express + native `ws`, Redis-optional KV (sessions with TTL), file/Postgres hand history
- **Web** (`apps/web`) — Next.js 15, React 19, Tailwind, Framer Motion
- **Android** (`apps/android`) — Jetpack Compose client (lobby, online WS table, offline engine)

## Prerequisites

- Node.js 20+ (repo includes `.nvmrc` → 22)

```bash
nvm use
npm install
```

## Develop

```bash
# Terminal 1 — game server (REST + WS on :4000)
npm run dev:server

# Terminal 2 — web UI (:3000)
npm run dev:web
```

Open http://localhost:3000 — sign up or sign in with a username and password, create a table, share the invite code.

### Page headings, sidebar, and mobile bar

Edit [`config/site-chrome.json`](config/site-chrome.json). Array order is display order.

- `pages.*.heading` / `subtitle` — lobby page titles
- `sidebar` — label, `access` (`players` or `hidden`), and order. `hidden` removes the link and 404s the page for players. Home stays available.
- `mobileBottomBar` — label, short label, access, and order. Home stays first and Profile stays last. At most 3 shortcuts between them are shown; the rest stay in More.
- `games` — `access` for each game

The web app, middleware, and page headings read this file from the client bundle. Restart the Next.js dev server (or rebuild) after editing so the new copy is picked up.

### Bot chat / table banter LLM (optional)

Lobby **Bots** (`/chat`) and seated-bot table banter use OpenAI-compatible chat completions. You can point **lobby chat** and **table banter** at different hosts (e.g. Cohere for `/chat`, OpenAI for table lines). When unset, table bots use phrase templates and `/chat` returns unavailable.

**Recommended for the Oracle VM (no GPU):** a hosted API. Nest already sends the BanterBot system prompt; only the model id changes.

```bash
# On the VM `.env` (then restart server — no web rebuild needed):
BANTER_LLM_BASE_URL=https://api.openai.com
BANTER_LLM_API_KEY=sk-...
BANTER_LLM_MODEL=gpt-4o-mini
BOT_CHAT_MODEL=gpt-4o-mini
BANTER_LLM_PATH=/v1/chat/completions
BANTER_LLM_TIMEOUT_MS=8000
BOT_CHAT_TIMEOUT_MS=60000
```

Same pattern works with OpenRouter, Together, Fireworks, etc. (set `BANTER_LLM_BASE_URL` + model id for that host).

**Cohere for lobby `/chat` + a hosted API for table banter:**

```bash
# .env — restart server only (no web rebuild)
BOT_CHAT_LLM_BASE_URL=https://api.cohere.ai/compatibility/v1
BOT_CHAT_LLM_API_KEY=your-cohere-api-key
BOT_CHAT_MODEL=command-r-plus-08-2024

BANTER_LLM_BASE_URL=https://api.openai.com
BANTER_LLM_API_KEY=sk-...
BANTER_LLM_MODEL=gpt-4o-mini
```

When `BANTER_LLM_MODEL` is unset, table banter uses `BOT_CHAT_MODEL`, then `command-r-plus-08-2024`.

### Contests (tournaments)

Lobby **Contests** tab (web) or Contests panel (Android):

1. **Chips** — 2–9 players, equal starting stacks, no top-ups; busted players are eliminated; last stack standing wins. Blinds stay fixed at the contest's configured level.
2. **Rounds** — 2–9 players, equal start stacks, top-ups allowed when broke; after a fixed number of hands (or if fewer than two stacks remain), standings are by chip count and the chip leader wins.

Create with optional friend invites and bot fill. Share the contest code, or open from the lobby. Friends see invites under **Friends → Invites**. Contest page shows registration, progress/standings, and routes you to your assigned table when play starts.

## Tests

```bash
npm test
```

## Load testing (`apps/loadtest`)

A standalone service with an admin dashboard that load-tests the REST API and `/ws` socket of an allowlisted target, then writes an HTML + JSON report per run. It talks to the target only over public HTTP/WS, so it can run on another VM.

```bash
# .env (see .env.example): same LOADTEST_TOKEN on the target server and here,
# LOADTEST_ADMIN_TOKEN for the dashboard, LOADTEST_TARGETS=name=apiUrl|wsUrl
npm run loadtest:up            # docker compose --profile loadtest → http://localhost:4100
npm run dev:loadtest           # or run from source
```

Scenarios (pick one or more per run; each gets `vus` virtual users):

- **api** — weighted mix of `/health`, `/api/site`, `/api/tables`, `/api/contests`, `/api/me`, `/api/users/:username`, `POST /api/ticket`. Closed model (think time) or open model at a target req/s.
- **socket-basic** — connect, lobby sync, auth, ping/pong; reconnects on drop.
- **socket-rooms** — private tables (seated players + spectators) with chat; measures chat fan-out latency and delivery.
- **gameplay** — real players ready up and act on their turns (check/call, occasional min raise); measures action → state latency and hands/min.
- **mixed** — `api` plus one socket scenario.

Accounts `lt_<tag>_<n>` are created once per target and cached in the reports volume, so later runs reuse them. The target server skips rate limits only for requests carrying `x-loadtest-token` equal to its `LOADTEST_TOKEN`; leave that blank in production when not testing. Only one run executes at a time, and `LOADTEST_MAX_VUS` caps the total.

## Deploy (Docker)

No cloud credentials are required for local/LAN deploy:

```bash
docker compose up -d --build
```

- Web UI: http://localhost:3000  
- API / WS: http://localhost:4000 (`/health`, `/ws`)

Stop with `docker compose down`. Hand history persists in the `poker-data` volume.

For a public URL (Vercel/Railway/Fly), you’ll need accounts + `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL` pointed at the reachable game server (WSS). Rebuild web after changing those build args.

## Environment

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `4000` | Game server port |
| `WEB_ORIGIN` | `http://localhost:3000` | Extra CORS origins (comma-separated; `pokr.site` always allowed) |
| `DATABASE_URL` | unset → file stores | **Postgres** for users, social, hand history (and sessions when Redis is unset) |
| `REDIS_URL` | unset | Optional Redis: auth sessions, WS tickets and email tokens (native key TTL), table snapshots, pub/sub. Local: `npm run redis:up` → `redis://127.0.0.1:6379`; prod: managed `rediss://` URL. Needs persistence — a flush signs everyone out |
| `DATA_DIR` | `./data` | File fallback when Postgres is unset; also schema.sql dump |
| `NEXT_PUBLIC_SITE_URL` | `https://pokr.site` (Docker) | Canonical site URL (metadata, sitemap, OG, JSON-LD). Required for `next build` |
| `SITE_ENV` | `production` for builds, `staging` for `next dev` | `production` is indexable; `staging` sends `X-Robots-Tag: noindex, nofollow`. Production builds ignore `SITE_ENV` and `NEXT_PUBLIC_SITE_URL` in the repo-root `.env`; pass them in the shell or as Docker build args |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Absolute API host (SSR + rewrite target fallback) |
| `API_REWRITE_TARGET` | same as `NEXT_PUBLIC_API_URL` | Next.js `/api` proxy upstream (Docker: `http://server:4000`) |
| `NEXT_PUBLIC_WS_URL` | `ws://localhost:4000/ws` | Browser → WebSocket |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | unset | GA4 measurement id (`G-…`); production only unless `NEXT_PUBLIC_GA_ENABLE_IN_DEV=1` |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | unset | Google Search Console HTML tag content |
| `NEXT_PUBLIC_BING_SITE_VERIFICATION` | unset | Bing Webmaster `msvalidate.01` content |
| `NEXT_PUBLIC_YANDEX_VERIFICATION` | unset | Yandex site verification content |
| `BANTER_LLM_BASE_URL` | unset | Table banter hosted OpenAI-compatible API (e.g. `https://api.openai.com`). Unset → template banter only |
| `BANTER_LLM_API_KEY` | unset | Bearer for the table banter API |
| `BANTER_LLM_MODEL` | unset | Table banter model id (falls back to `BOT_CHAT_MODEL`, then `command-r-plus-08-2024`) |
| `BOT_CHAT_LLM_BASE_URL` | unset | Lobby `/chat` only (e.g. Cohere compatibility API). Falls back to `BANTER_LLM_BASE_URL` |
| `BOT_CHAT_LLM_API_KEY` | unset | Lobby `/chat` API key (falls back to `BANTER_LLM_API_KEY`) |
| `BOT_CHAT_MODEL` | unset | Lobby model id (Cohere default when `BOT_CHAT_LLM_BASE_URL` set: `command-r-plus-08-2024`) |
| `BOT_CHAT_LLM_PATH` | auto | `/chat/completions` for Cohere; else `/v1/chat/completions` |
| `BANTER_LLM_PATH` | `/v1/chat/completions` | Chat completions path |
| `BANTER_LLM_TIMEOUT_MS` | `8000` | Table-banter LLM timeout |
| `BOT_CHAT_TIMEOUT_MS` | `60000` | Lobby `/chat` LLM timeout |
| `LOG_DB_QUERIES` | on | Log every SQL query with duration and row count. `0` hides successful queries; failed and slow queries always log |
| `LOG_DB_PARAMS` | off | Include query param values in DB logs (they contain password hashes, tokens, emails — debug only) |
| `DB_SLOW_QUERY_MS` | `500` | Queries at or above this duration log as warnings |
| `LOG_REQUESTS` | on outside production | One log line per HTTP request; `1` forces it on in production |
| `LOADTEST_TOKEN` | unset | Shared secret: server skips rate limits for requests with a matching `x-loadtest-token` header; the load-test service sends it. Blank → no bypass |
| `LOADTEST_ADMIN_TOKEN` | unset | Load-test dashboard sign-in secret (≥ 12 chars; service refuses to start without it) |
| `LOADTEST_TARGETS` | `local=http://server:4000\|ws://server:4000/ws` | Allowlisted targets, comma-separated `name=apiUrl\|wsUrl` (`\|wsUrl` optional) |
| `LOADTEST_MAX_VUS` | `500` | Cap on VUs × scenarios per run |

### Search consoles (external)

1. Verify ownership: set the env vars above (or DNS TXT) for [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters).
2. Submit sitemap: `https://pokr.site/sitemap.xml`
3. Spot-check structured data: [Rich Results Test](https://search.google.com/test/rich-results) on `/`
4. Spot-check social cards: paste `/` into an Open Graph debugger after deploy
5. `WEB_ORIGIN` may list extra CORS origins; `https://pokr.site` is always allowed. Browser HTTP uses same-origin `/api` (Next rewrite) so JOIN/POST is not blocked by CORS.

### Local Postgres

```bash
# Start Postgres 16 (optional Compose profile — not used by default `docker compose up`)
npm run db:up

# Copy env; for local docker DB use:
# DATABASE_URL=postgres://poker:poker@127.0.0.1:5432/poker
# Production / Oracle: Supabase Session pooler URI in `.env`
cp .env.example .env

# Server + web
npm run dev:server
npm run dev:web
```

Default local URL: `postgres://poker:poker@127.0.0.1:5432/poker`

With `DATABASE_URL` set the server uses Postgres for accounts, sessions/tickets, friends/groups, and hand history. Without it, those fall back to JSON files under `DATA_DIR`.

## Android

Open `apps/android` in Android Studio (JDK 17, SDK 35). Defaults point at production Render:

```bash
cd apps/android
./gradlew :app:assembleDebug
```

See [apps/android/README.md](apps/android/README.md).

## Deploy

GitHub Actions CI/CD deploys to the Oracle VM after green `main` builds (or via **Actions → Deploy → Run workflow**). See [docs/DEPLOY.md](docs/DEPLOY.md).

## Architecture notes

- Authoritative server: clients send action intents; hole cards are private per seat.
- Identity: unique username + password (argon2 hash), opaque session Bearer tokens for HTTP, short-lived WS tickets.
- Persistence: Postgres when `DATABASE_URL` is set (users, auth sessions/tickets, social, hand history); otherwise files under `DATA_DIR`.
- Action messages require `handId` + monotonic `actionSeq`.
- Turn timeouts auto-check or auto-fold.
- Contests are orchestrated in-memory by `TournamentManager` on top of cash `Room`s (no rebuy on knockout; Ready consensus between hands).
- See `apps/server/data/schema.sql` (written on boot) for Postgres DDL.
