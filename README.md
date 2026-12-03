# Volti

**Your roof powers their ride.**

Volti is an energy-dispatch and micro-grid brokerage web application that connects electric two- and three-wheeler riders with rooftop solar charging sockets while accounting for distribution-company (DISCO) load-shedding schedules and high ambient temperatures.

Live demo: https://voltiev.vercel.app/

## Overview

Electric two- and three-wheeler riders in Pakistan (such as delivery riders and campus commuters using e-bikes and cargo e-loaders) face frequent mid-trip range anxiety, high retail public-charger rates (modeled at a `Rs 90/kWh` commercial baseline in code), unpredictable DISCO feeder load-shedding across utilities such as MEPCO, LESCO, and IESCO, and summer ambient temperatures exceeding `42°C–46°C` that stress lithium-ion and lead-acid battery packs. At the same time, rooftop solar owners face a low NEPRA net-billing buyback rate of `Rs 8.13/kWh` when exporting surplus generation back to the grid.

Volti addresses this gap with a four-agent server-side pipeline backed by Google Gemini, Supabase PostgreSQL, and a React single-page interface. Riders submit a dashboard or battery photo alongside an Urdu, Roman-Urdu, or English text/voice request; agents evaluate feeder outage windows and inverter backup capability (prioritizing `hybrid_storage` hosts over `grid_tied` hosts when outages threaten), lock an `85%` host / `15%` platform escrow allocation with a 4-digit Smart Socket PIN and temperature-based amperage derating, and automatically reroute active `grid_tied` sessions to verified `hybrid_storage` hosts if a feeder enters an outage mid-charge.

## Features

- **Rider Dispatch & Multimodal Intake (`Workspace A`)**: Accepts uploaded or preset EV dashboard/battery photos and Urdu, Roman-Urdu, or English text or recorded browser microphone audio (`MediaRecorder`), displays vehicle class selection (`E-Bike`, `E-Rickshaw-Loader`, `Compact EV`), estimates remaining range and energy needed to reach `85%` SoC, and provides a manual SoC fallback slider (`5%–95%`) when vision confidence drops below `0.5`.
- **Feeder-Aware Solar Arbitrage & Host Ledger Q&A (`Agent 2`)**: Ranks available, earthing-verified solar hosts, excludes `grid_tied` hosts facing active or imminent feeder outages, widens the search radius across cities if no local outage-free host qualifies, compares tariffs against `Rs 8.13/kWh` NEPRA net-billing and `Rs 90/kWh` commercial EV retail rates, and answers natural-language host earnings queries in English, Roman Urdu, or Urdu script.
- **Smart Socket Digital Twin & Escrow State Machine (`Workspace B`)**: Enforces `85%` host payout / `15%` platform fee accounting, checks `earthing_verified` before energizing a session, applies a server-enforced charging current cap (`8A` for `lead_acid`, `10A` max for other packs) when ambient temperature is `>= 42°C`, prevents double-booking a host with HTTP `409`, and plays Urdu/English audio briefs via Gemini TTS WAV output or browser `speechSynthesis` fallback.
- **Chaos Simulation & Watchdog Recovery**: Includes a Chaos Simulator that trips a DISCO feeder via `POST /api/chaos-trip` or triggers a host breaker fault; while a session is `active`, the client polls `GET /api/watchdog` every `3` seconds so Agent 3 idempotently prorates delivered energy, refunds unused escrow, and creates an active backup session on a `hybrid_storage` host (or declines rerouting with `hybrid_survived` when a hybrid host islands through an outage).
- **Host Portal (`Workspace C`)**: Lets operators switch between the 8 seeded hosts, toggle socket availability (`is_available`), adjust per-kWh tariffs within `Rs 9–42/kWh`, inspect a custom SVG NEPRA vs. P2P arbitrage chart, view feeder cards, and query settled session totals.
- **Mission Control & Telemetry Inspector (`Workspace D`)**: Collapsible drawer rendering a 4-agent execution stepper with status, latency, and real output badges, a live execution trace and raw JSON inspector, a custom SVG spatial radar of hosts/feeders/reroute vectors, and the latest `watchdog_scan` summary.
- **Judge Proof Self-Audit (`/judge-proof`)**: Queries `GET /api/judge-proof/audit` to evaluate 7 server-verified runtime checks (agent coverage, escrow reconciliation within `Rs 0.05`, reroute existence, 5-table reachability, logged Gemini latency, stored bilingual brief transcript, and Gemini API reachability), alongside a submission metadata form and Markdown/PDF export.
- **Choreographed 3-Minute Demo, Themes, and Localization**: Automated multi-beat walkthrough (`useDemoChoreographer`), three theme modes (`Obsidian`, `Sunlight`, `Auto`), and UI switching across English (`EN`), Urdu (`اردو` with RTL layout), and Roman Urdu (`Roman`).

## Architecture

```mermaid
flowchart LR
  UI["React SPA (src/App.tsx)<br/>Workspaces A–D, /judge-proof, 3s Watchdog Poller"]
  API["Express Server (server/app.ts)<br/>Local: server.ts | Vercel: api/index.ts"]
  A0["Agent 0: agent_0_orchestrator<br/>route_to_agent / log_agent_execution"]
  A1["Agent 1: agent_1_vision_voice<br/>Vision, Urdu Voice & Range Triage"]
  A2["Agent 2: agent_2_arbitrage<br/>Host Ranking & Ledger Query"]
  A3["Agent 3: agent_3_escrow_guardian<br/>Escrow, PIN, Reroute & TTS Brief"]
  GEM["Google Gemini API (@google/genai)<br/>gemini-3.8-flash, gemini-3.5-transcribe,<br/>gemini-3.8-flash-lite-tts, fallback gemini-2.5-flash"]
  REPO["Repository Layer (lib/supabaseClient.ts)<br/>Supabase Client + In-Memory Fallback (lib/mockData.ts)"]
  T1[("disco_feeders")]
  T2[("solar_hosts")]
  T3[("rider_requests")]
  T4[("escrow_sessions")]
  T5[("agent_execution_logs")]

  UI -->|"HTTP JSON /api/*"| API
  API -->|"POST /api/orchestrator/route & /api/agents/*"| A0
  API -->|"GET /api/watchdog"| A3
  A0 --> A1
  A0 --> A2
  A0 --> A3
  A0 <-->|"Function Calling"| GEM
  A1 <-->|"Multimodal Vision, STT, Tool Loop"| GEM
  A2 <-->|"Tool Loop (Hosts, Feeders, Ledger)"| GEM
  A3 <-->|"Safety Plan & Audio TTS"| GEM
  API --> REPO
  A0 --> REPO
  A1 --> REPO
  A2 --> REPO
  A3 --> REPO
  REPO --> T1
  REPO --> T2
  REPO --> T3
  REPO --> T4
  REPO --> T5
```

| Agent | Role | Inputs | Outputs | Tools |
| :--- | :--- | :--- | :--- | :--- |
| `agent_0_orchestrator` | Initializes dispatch pipeline and logs orchestration traces | `vehicle_model`, `origin_zone` | `pipeline_id`, `gemini_mode`, trace log | `route_to_agent`, `log_agent_execution` |
| `agent_1_vision_voice` | Parses EV dashboard/battery photos, transcribes/parses Urdu/Roman-Urdu/English requests, estimates range and safe amps | `image_base64`, `audio_base64`, `audio_or_text`, `vehicle_model`, `ambient_temp_c` | `soc_pct`, `battery_chemistry`, `connector_type`, `swelling_detected`, `heat_risk`, `confidence`, `range_km`, `safe_max_amps`, `kwh_needed_to_85`, `origin_zone`, `destination_zone`, `urgency_level` | `parse_dashboard_vision`, `transcribe_urdu_intent`, `estimate_remaining_range` |
| `agent_2_arbitrage` | Ranks solar hosts against DISCO outage windows and tariff economics; answers host ledger queries | `triage_profile`, `connector_type`, `ambient_temp_c`, or `host_id` + `natural_language_question` | `selected_host_id`, `ranked_hosts`, `excluded_hosts`, `widened_search_radius`, `agent_reasoning`, or `HostLedgerQueryResult` | `query_nearby_solar_hosts`, `check_disco_feeder_schedule`, `calculate_net_arbitrage_score`, `query_host_ledger` |
| `agent_3_escrow_guardian` | Drafts Urdu voice briefs, locks escrow, enforces thermal/earthing rules, verifies PINs, settles sessions, and reroutes outage sessions | `host_id`, `allocated_kwh`, `session_id`, `pin`, `delivered_kwh`, `ambient_temp_override`, `language` | `EscrowSession`, `unlock_pin`, `safe_max_amps`, `thermal_derated`, `UrduBriefAudioPayload`, `FeederOutageResult`, `CompleteSessionResult`, `HostFaultResult` | `lock_escrow_session`, `issue_smart_socket_pin`, `trigger_autonomous_reroute`, `generate_urdu_voice_brief` (plus `watchdog_scan` log entries from `/api/watchdog`) |

## Tech stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Frontend UI | React 19 (`react`, `react-dom`), TypeScript 7, Tailwind CSS v4 (`@tailwindcss/vite`), Motion (`motion`), Lucide React (`lucide-react`) | Single-page application with 4 workspaces, `/judge-proof`, custom SVG charts/radar, animations, and RTL Urdu support |
| Build & Bundling | Vite 8 (`vite`, `@vitejs/plugin-react`), `esbuild` | Client bundle build (`dist/`) and local dev Vite middleware integration |
| Backend API | Express 4 (`express`), `tsx`, `dotenv` | REST API routes (`/api/*`, `/healthz`), server-side agent dispatch, and static/SPA serving |
| AI / Multimodal | Google Gen AI SDK (`@google/genai`) | Multimodal vision, audio transcription, tool-calling loops, and audio TTS via Gemini models |
| Database | Supabase (`@supabase/supabase-js`), PostgreSQL (`pgcrypto`) | Persistent storage across 5 tables with an in-memory seed fallback when unconfigured or unreachable |
| Hosting & Runtime | Vercel Serverless Functions (`vercel.json`, `api/index.ts`), Node.js 22 (`Dockerfile`, `@types/node`) | Production serverless routing on Vercel and containerized/local Node execution |

## Project structure

```text
.
├── .dockerignore                  # Excludes build artifacts, git metadata, and .env files from Docker builds
├── .env.example                   # Template listing server-side and URL environment variable names
├── .gitignore                     # Ignores dependencies, build outputs, logs, and local .env* files
├── Dockerfile                     # Multi-stage Node 22 Slim image definition with /healthz healthcheck
├── README.md                      # Repository documentation
├── api/                           # Vercel serverless function entrypoint directory
│   └── index.ts                   # Re-exports the Express app from ../server/app.js for Vercel
├── bun.lock                       # Lockfile present in repository alongside package.json
├── index.html                     # SPA HTML shell loading Google Fonts (DM Sans, Plus Jakarta Sans, JetBrains Mono, Noto Nastaliq Urdu)
├── lib/                           # Shared server business logic, data layer, types, and agent definitions
│   ├── agents/                    # Agent declarations, tool schemas, runners, and legacy stub interface
│   ├── config/                    # Gemini model identifier constants (models.ts)
│   ├── config.ts                  # Tariff, platform fee, and thermal derating constants
│   ├── gemini/                    # @google/genai client wrapper, timeouts, model fallback, and health probe
│   ├── geminiClient.ts            # Barrel re-export of lib/gemini/client.ts helpers
│   ├── mockData.ts                # Deterministic fallback seed records and outage window helpers
│   ├── supabaseClient.ts          # Repository abstraction, DB-to-TS mappers, retries, and health/reset handlers
│   └── types.ts                   # Shared TypeScript interfaces for feeders, hosts, requests, sessions, and logs
├── metadata.json                  # App metadata manifest (name and description)
├── package.json                   # Package manifest, scripts (dev, build, start, lint), and dependencies
├── public/                        # Static public assets served directly
│   ├── assets/                    # Static generated/runtime public asset directory
│   └── favicon.svg                # Application SVG favicon
├── scripts/                       # Standalone CLI utility scripts
│   └── verify.ts                  # End-to-end HTTP verification script testing 6 live API checks
├── server/                        # Express application definition directory
│   └── app.ts                     # Express middleware, /healthz, and all /api/* route handlers
├── server.ts                      # Local HTTP entry point mounting Vite dev middleware or dist/ static assets
├── src/                           # Frontend React + TypeScript source tree
│   ├── App.tsx                    # Root layout, workspace state, fallback banner, and initial API hydration
│   ├── assets/                    # Static frontend image assets bundled by Vite
│   ├── components/                # UI panels, digital twin, charts, radar, drawer, and judge-proof components
│   ├── contexts/                  # Theme (Obsidian/Sunlight/Auto) and language (EN/UR/Roman) context provider
│   ├── hooks/                     # Dispatch state, Smart Socket telemetry/watchdog polling, and 3-min demo hooks
│   ├── i18n/                      # English, Urdu, and Roman-Urdu translation dictionaries
│   ├── index.css                  # Tailwind CSS v4 import and dual-theme CSS variables
│   ├── main.tsx                   # React root mount wrapped in VoltiPreferencesProvider
│   └── vite-env.d.ts              # Vite client ambient type declarations
├── supabase/                      # Database schema and seed SQL migrations
│   └── migrations/                # Initial 5-table schema SQL and seed data SQL migrations
├── tsconfig.json                  # TypeScript compiler configuration (ES2022, bundler resolution, noEmit)
├── vercel.json                    # Vercel function file inclusion ({server,lib}/**) and SPA/API rewrites
└── vite.config.ts                 # Vite configuration, path alias (@), HMR disabled, and VITE_DEPLOYED_URL injection
```

## Database

The PostgreSQL schema is defined in `supabase/migrations/20261128000001_initial_schema.sql` using `pgcrypto` (`gen_random_uuid()`). All database queries run strictly on the server via `lib/supabaseClient.ts` using `SUPABASE_SERVICE_ROLE_KEY`.

### `disco_feeders`

Stores regional DISCO feeder status, load-shedding windows, and ambient temperature telemetry.

- `feeder_code` (`TEXT PRIMARY KEY`): Feeder identifier (e.g., `MEPCO-F14`, `MEPCO-F08`).
- `disco_name` (`TEXT`): One of `'MEPCO'`, `'LESCO'`, `'IESCO'`.
- `zone_name` (`TEXT`): Geographic corridor description.
- `current_status` (`TEXT`): SQL constraint `'online' | 'outage' | 'voltage_sag'` (mapped in `lib/supabaseClient.ts` to `'online' | 'scheduled_outage' | 'voltage_sag'`).
- `next_outage_start`, `next_outage_end` (`TIMESTAMPTZ`): Scheduled load-shedding window boundaries.
- `ambient_temp_c` (`DOUBLE PRECISION`): Ambient temperature in Celsius used for thermal derating.

### `solar_hosts`

Stores rooftop and campus charging host metadata, inverter resilience class, tariffs, and safety flags.

- `id` (`UUID PRIMARY KEY`): Host identifier.
- `host_name`, `city`, `zone_area`, `lat`, `lng`: Host name, city, neighborhood, and coordinates.
- `feeder_code` (`TEXT REFERENCES disco_feeders(feeder_code)`): Linked DISCO feeder.
- `inverter_type` (`TEXT`): `'hybrid_storage'` or `'grid_tied'`.
- `solar_surplus_kw`, `price_per_kwh_pkr`: Available solar surplus power and per-kWh tariff.
- `connector_types` (`TEXT[]`): Supported connectors (e.g., `'3pin_15a'`, `'type2'`).
- `earthing_verified` (`BOOLEAN`), `max_safe_amps` (`DOUBLE PRECISION`), `is_available` (`BOOLEAN`): Electrical safety verification, amperage limit, and host availability toggle.

### `rider_requests`

Persists multimodal rider triage records submitted during dispatch.

- `id` (`UUID PRIMARY KEY`): Request identifier.
- `rider_name`, `vehicle_model`, `battery_chemistry`: Rider and EV metadata.
- `detected_soc_pct` (`DOUBLE PRECISION`, `0–100`): State of Charge detected from vision or manual input.
- `urgency_level` (`TEXT`): SQL `'critical' | 'standard' | 'scheduled'` (mapped in `lib/supabaseClient.ts` to `'critical' | 'medium' | 'low'`).
- `origin_zone`, `destination_zone`, `raw_urdu_transcript`, `vision_notes`, `created_at`: Route intent and perception notes.

### `escrow_sessions`

Tracks Smart Socket reservations, 4-digit unlock PINs, energy metering, fee splits, and outage reroutes.

- `id` (`UUID PRIMARY KEY`), `request_id` (`UUID REFERENCES rider_requests(id)`), `host_id` (`UUID REFERENCES solar_hosts(id)`).
- `unlock_pin` (`TEXT`, length 4): Smart Socket activation PIN.
- `allocated_kwh`, `delivered_kwh`, `rate_pkr`: Reserved energy, metered energy delivered, and locked PKR/kWh rate.
- `escrow_total_pkr`, `platform_fee_pkr`: Locked total and `15%` platform fee (`85%` host share).
- `status` (`TEXT`): `'reserved' | 'active' | 'completed' | 'rerouted' | 'refunded'`.
- `reroute_reason` (`TEXT`), `created_at` (`TIMESTAMPTZ`): Outage/fault explanation and timestamp.

### `agent_execution_logs`

Stores an immutable trace of agent executions, tool calls, latency, and JSON decision outputs for Mission Control and Judge Proof audits.

- `id` (`UUID PRIMARY KEY`), `session_id` (`UUID`, nullable): Log and optional session identifier.
- `agent_name` (`TEXT`), `step_order` (`INT`), `tool_called` (`TEXT`), `input_summary` (`TEXT`): Chronological execution metadata.
- `decision_output` (`JSONB`): Structured result (also embeds `reasoning_summary` when stored in PostgreSQL).
- `latency_ms` (`INT`), `created_at` (`TIMESTAMPTZ`): Execution duration and timestamp.

### Seed data and loading

`supabase/migrations/20261128000002_seed_data.sql` seeds **4 DISCO feeders** (`MEPCO-F14`, `MEPCO-F08`, `LESCO-F22`, `IESCO-F05`) and **8 solar hosts** (6 in Multan, 1 in Lahore, 1 in Islamabad), leaving `rider_requests`, `escrow_sessions`, and `agent_execution_logs` empty initially. An alternative in-memory fallback dataset (`lib/mockData.ts`) provides 6 feeders, 8 hosts, 1 rider request, and 2 completed sessions when Supabase is unconfigured or unreachable.

To initialize a Supabase project database, execute both SQL files in order in the Supabase SQL Editor (or via `supabase db push` after linking your project):
1. `supabase/migrations/20261128000001_initial_schema.sql`
2. `supabase/migrations/20261128000002_seed_data.sql`

## Environment variables

| Variable | Required | Used by | Placeholder value |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Optional (falls back to deterministic mode if missing) | `lib/gemini/client.ts` | `<YOUR_GEMINI_API_KEY>` |
| `SUPABASE_URL` | Optional (falls back to in-memory store if missing) | `lib/supabaseClient.ts` | `<YOUR_SUPABASE_PROJECT_URL>` |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (falls back to in-memory store if missing) | `lib/supabaseClient.ts` | `<YOUR_SUPABASE_SERVICE_ROLE_KEY>` |
| `PORT` | Optional (defaults to `3000`) | `server.ts`, `Dockerfile` | `3000` |
| `NODE_ENV` | Optional (`production` serves built `dist/`) | `server.ts`, `package.json`, `Dockerfile` | `development` |
| `VERCEL` | Automatically set by Vercel | `server.ts` | `1` |
| `VITE_VERCEL_URL` | Optional (build-time fallback for `VITE_DEPLOYED_URL`) | `vite.config.ts` | `voltiev.vercel.app` |
| `VERCEL_URL` | Automatically set by Vercel at build time | `vite.config.ts` | `voltiev.vercel.app` |
| `APP_URL` | Optional (build-time fallback for `VITE_DEPLOYED_URL`) | `vite.config.ts`, `.env.example` | `https://your-app.example.com` |
| `VITE_DEPLOYED_URL` | Optional (injected by `vite.config.ts`; defaults to `https://voltiev.vercel.app`) | `src/components/JudgeProofDashboard.tsx`, `vite.config.ts` | `https://voltiev.vercel.app` |
| `VOLTI_URL` | Optional (defaults to `http://localhost:3000`) | `scripts/verify.ts` | `http://localhost:3000` |
| `npm_package_version` | Automatically set by npm (defaults to `1.0.0`) | `server/app.ts` | `1.0.0` |

`.env.example` in the repository defines the core configuration keys (leave values blank or fill locally in `.env`, which is gitignored):

```env
# GEMINI_API_KEY: Required for server-side Gemini AI multimodal vision, Urdu/Roman-Urdu intent parsing, and Gemini TTS voice briefs.
GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>

# SUPABASE_URL: Supabase project URL for persistent Postgres storage (falls back to in-memory seed store if unset).
SUPABASE_URL=<YOUR_SUPABASE_PROJECT_URL>

# SUPABASE_SERVICE_ROLE_KEY: Supabase service-role key used strictly server-side with SUPABASE_URL.
SUPABASE_SERVICE_ROLE_KEY=<YOUR_SUPABASE_SERVICE_ROLE_KEY>

# PORT: HTTP listen port for local Express development server (default 3000).
PORT=3000

# APP_URL: Optional public base URL of the deployed app.
APP_URL=https://voltiev.vercel.app
```

## Getting started

### Prerequisites

- Node.js 22 (matches `@types/node` `^22.14.0` and `Dockerfile` base image `node:22-slim`) and npm.
- Optional: A Supabase project (with the two migrations applied) and a Google Gemini API key. Without them, the application runs using deterministic agent fallbacks and the in-memory seed store.

### Installation and local development

1. Install dependencies:

```bash
npm install
```

2. Create a local environment file from `.env.example` and add your keys if using live services:

```bash
cp .env.example .env
```

3. Start the Express + Vite development server on port `3000`:

```bash
npm run dev
```

4. Open `http://localhost:3000` in a browser (and `http://localhost:3000/judge-proof` for runtime verification).

### Verification and production build locally

- Run TypeScript typechecking:

```bash
npm run lint
```

- Build the frontend bundle and start in production mode:

```bash
npm run build
npm start
```

- Run the end-to-end verification suite against a running local or deployed instance:

```bash
npx tsx scripts/verify.ts http://localhost:3000
```

## Deployment

### Vercel (configured production target)

The repository is configured for Vercel via `vercel.json` and `api/index.ts`:

1. Import the repository into Vercel with the default Vite build command (`npm run build`) and output directory (`dist`).
2. `vercel.json` configures:
   - `"functions": { "api/index.ts": { "includeFiles": "{server,lib}/**" } }` so the serverless function bundles `server/` and `lib/` ESM modules.
   - Rewrites mapping `/api/(.*)` to `/api` (`api/index.ts`, which exports the Express app from `server/app.ts`) and all non-API paths to `/index.html`.
3. `server.ts` skips `app.listen()` whenever `process.env.VERCEL` is set, so Express runs purely as a serverless handler on Vercel.
4. Configure `GEMINI_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` in **Vercel Project Settings -> Environment Variables**.
5. After deployment, verify `GET /api/health` returns `"supabase": "live"` and `"gemini": "live"`, or run:

```bash
npx tsx scripts/verify.ts https://voltiev.vercel.app
```

### Docker

A multi-stage `Dockerfile` (`node:22-slim`) is present in the root directory, exposing port `3000` with a `/healthz` healthcheck and running `npm start`. See **Roadmap and Known Limitations** regarding a missing `COPY` line for `server/` in `Dockerfile`.

## Live workflow

1. **Dispatch Initialization & Multimodal Triage**: From Workspace A (`/`), the rider selects a vehicle class, attaches or picks an EV dashboard photo, enters or records an Urdu/Roman-Urdu/English request, and runs the pipeline. The client posts sequentially to `POST /api/orchestrator/route` for `agent_0_orchestrator.init`, `agent_1_vision_voice.vision`, and `agent_1_vision_voice.voice` (or `triage`), saving the request via `POST /api/requests`.
2. **Feeder-Safe Host Arbitrage**: `agent_2_arbitrage.arbitrage` queries `solar_hosts` and `disco_feeders`, excludes unavailable/un-earthed hosts and `grid_tied` hosts with active or imminent outages, computes net arbitrage scores, and returns the recommended host plus ranked alternatives. `agent_3_escrow_guardian.draft_brief` prepares an Urdu/Roman-Urdu dispatch brief and TTS audio.
3. **Escrow Lock & PIN Activation**: Confirming a host invokes `agent_3_escrow_guardian.lock_escrow`, which checks for conflicting `reserved`/`active` sessions on that host (`409` if busy), computes `85%`/`15%` escrow totals, applies `>= 42°C` thermal amp derating, issues a 4-digit `unlock_pin`, and transitions the UI to Workspace B (Smart Socket). Submitting the PIN runs `verify_pin`, verifies `earthing_verified`, and transitions the session to `active`.
4. **Telemetry Simulation & Watchdog Outage Recovery**: While `active`, the browser animates 230V AC telemetry and increments delivered kWh until `allocated_kwh` completes (`complete_session`), while polling `GET /api/watchdog` every `3` seconds. Triggering `POST /api/chaos-trip` sets the host's feeder to `outage` (`scheduled_outage`) without calling Agent 3 directly; on the next watchdog poll, `/api/watchdog` invokes `runAgent3FeederOutage`, which either declines rerouting for `hybrid_storage` hosts (`hybrid_survived`) or prorates the `grid_tied` session, refunds unused escrow, and activates a new session on a verified `hybrid_storage` backup host.
5. **Host Portal & Reset**: In Workspace C, hosts toggle availability or update tariffs via `PATCH /api/hosts/:id` and query `agent_2_arbitrage.host_ledger_query`. `POST /api/demo-reset` restores feeders to `online`, recomputes the `MEPCO-F14` window in `Asia/Karachi`, and clears `escrow_sessions` and `agent_execution_logs`.

## Observability

- **Health Endpoints**: `GET /healthz` and `GET /api/health` return `supabase` status (`live` or `fallback`), 5-table row counts, `gemini` status (`live` or `fallback`, 60-second cached probe), version, and error details if degraded.
- **Persistent Execution Trace**: Every agent call, tool invocation, `watchdog_scan` poll, and chaos recovery writes a row to `agent_execution_logs` with `step_order`, `tool_called`, `input_summary`, `decision_output`, and `latency_ms`, fetched via `GET /api/logs`.
- **Mission Control Drawer (`Workspace D`)**: Displays live node status (`idle`, `running`, `done`, `error`), `local` badges when fallback occurred, real output badges extracted from `agent_execution_logs`, `Last check: HH:MM:SS N sessions checked M rerouted`, a `TelemetryInspector` with live trace and raw JSON views, and `MicroGridRadar`.
- **Judge Proof Audit & Verification CLI**: `GET /api/judge-proof/audit` powers `/judge-proof` with 7 live server checks (marked `PASS`, `PENDING`, `FAIL`, or `FALLBACK (not counted)`). `scripts/verify.ts` executes 6 automated API assertions against a live URL, including `409` duplicate-lock protection, feeder-trip rerouting via `/api/watchdog`, refund math reconciliation, and `/api/demo-reset`.

## Fallback behaviour

Volti is structured so neither a Gemini outage nor a Supabase outage blocks UI rendering or agent progression:

- **Gemini Model & Deterministic Fallbacks (`lib/gemini/client.ts`, `lib/agents/orchestratorRunner.ts`, `lib/agents/agent3Runner.ts`)**:
  - `callGemini` uses `gemini-3.8-flash` (`AGENT_MODEL`) and `gemini-3.5-transcribe` (`TRANSCRIBE_MODEL`) with a `15s` request timeout. If a non-audio call fails with `404` / not found, `503` / `UNAVAILABLE` / high demand, or timeout, it retries once against `gemini-2.5-flash`.
  - `checkGeminiHealth` uses a `4.5s` primary probe and falls back to `ai.models.get({ model: 'gemini-2.5-flash' })` within a `10s` total budget, caching results for `60s`.
  - If `GEMINI_API_KEY` is missing, invalid, or all Gemini calls fail, Agents 0–3 fall back to deterministic local parsers and scoring rules, and TTS (`gemini-3.8-flash-lite-tts`) degrades to text transcripts + browser `window.speechSynthesis`.
- **Supabase Fallback (`lib/supabaseClient.ts`, `lib/mockData.ts`)**:
  - Every repository method retries once after `180ms` on transient Supabase failure and then falls back to the in-memory `mockStore` seeded from `lib/mockData.ts`, flagging fallback records with `fallback: true`.
- **Client & Hardware Input Fallbacks**:
  - If `App.tsx` fails initial fetches, it retains seeded mock state and sets the top `"Running on local fallback"` banner naming the degraded dependency (`Gemini: fallback` and/or `Supabase: fallback`).
  - If dashboard vision confidence is `< 0.5`, `RequestComposer` reveals a manual SoC `%` slider (`5%–95%`).
  - If microphone permissions or `navigator.mediaDevices.getUserMedia` are unavailable, voice intake switches automatically to the Urdu preset chip with a dismissible notice.
  - On `/judge-proof`, any fallback dependency causes affected checks to display `FALLBACK (not counted)` rather than `PASS`.

## Security

- **Server-Side Secret Isolation**: `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are read exclusively in server modules (`lib/gemini/client.ts`, `lib/supabaseClient.ts`). Client components communicate only with internal `/api/*` routes and never connect to Gemini or Supabase directly.
- **Repository & Build Hygiene**: `.gitignore` and `.dockerignore` exclude `.env` and `.env.*` (keeping only `.env.example` tracked).
- **Server-Enforced Financial & Electrical Guardrails**: `agent3Runner.ts` calculates `85%`/`15%` escrow splits server-side, blocks double-booking a host with HTTP `409`, halts and refunds if `host.earthing_verified` is false, enforces `>= 42°C` thermal current caps regardless of client requests, and enforces idempotency so non-`active` sessions cannot be rerouted twice. `PATCH /api/hosts/:id` clamps `price_per_kwh_pkr` server-side to `Rs 9–42/kWh`.
- **Access Control Caveat**: The application currently does not implement user authentication or role-based access control; operational endpoints (`/api/hosts/:id`, `/api/chaos-trip`, `/api/demo-reset`) are open for interactive demonstration (see **Roadmap and Known Limitations**).

## Roadmap and known limitations

- **Simulated Smart Socket Hardware & Telemetry**: The Smart Socket relay, 230V AC waveform, amperage draw, and kWh delivery (`0.08 kWh` every `650ms` in `src/hooks/useSmartSocketSession.ts`) are browser-side simulations rather than physical IoT hardware telemetry; `earthing_verified` checks a static boolean on `solar_hosts`.
- **No Real Payment Processing**: Escrow totals, `85%`/`15%` splits, and refunds are database ledger records only, without mobile-wallet or payment-gateway integration.
- **No Authentication or Authorization**: There is no user login, session auth, or role separation between riders, solar hosts, and operators.
- **Client-Driven Watchdog Polling**: `GET /api/watchdog` runs on a `3s` browser interval only while an `active` Smart Socket session tab is open, rather than as an independent server daemon or scheduled cron job.
- **Ephemeral In-Memory Fallback State**: When Supabase is unavailable on serverless platforms like Vercel, `mockStore` lives in process memory per function instance and does not persist across cold starts or separate instances.
- **Dockerfile Build Copy Omission**: `Dockerfile` copies `dist/`, `public/`, `lib/`, `server.ts`, and `tsconfig.json` into the runner stage, omitting the `server/` directory (`server/app.ts`) required by `server.ts`; `COPY --from=builder /app/server ./server` is needed before running the Docker image.
- **SQL Migration vs. In-Memory Seed Differences**: `supabase/migrations/20261128000001_initial_schema.sql` and `20261128000002_seed_data.sql` differ in several column names/types and feeder codes from `lib/mockData.ts` (bridged at runtime by mapper functions in `lib/supabaseClient.ts`).
- **Legacy Agent Stub Present**: `lib/agents/index.ts` still exports an unused Prompt-1 `callAgent()` stub alongside the live `route_to_agent()` pipeline in `lib/agents/orchestratorRunner.ts`.
- **Limited Automated Test Coverage**: There is no unit/component test suite (`npm test` is not defined); verification relies on `npm run lint` (`tsc --noEmit`), `npm run build`, and `scripts/verify.ts`.

## License

MIT (update if different).

## Acknowledgements

- [Google AI Studio](https://aistudio.google.com/)
- [Google Gemini API](https://ai.google.dev/)
- [Supabase](https://supabase.com/)
- [Vercel](https://vercel.com/)

Built for hackathon submissions.
