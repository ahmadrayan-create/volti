# VOLTI — Autonomous Solar-to-EV Energy & Micro-Grid Broker

**Tagline:** *"Your roof powers their ride."*  
**Event:** DevFest Pakistan 2026 Buildathon ("Agents of Change")  
**Live Deployment:** `https://voltiev.vercel.app`

---

## Problem Statement (Multan Solar-to-EV Gap)

Across Multan (including the Air University / Bosan Road / Gulgasht corridor), delivery riders on electric bikes and cargo e-loaders face three simultaneous failures:
1. **Unpredictable DISCO Load-Shedding (MEPCO / LESCO / IESCO):** Grid-tied chargers go dead mid-charge during scheduled or sudden feeder outages.
2. **45°C+ Heatwave Thermal Stress:** High ambient temperatures degrade lithium-ion and lead-acid packs unless charging amperage is actively derated.
3. **Wasted Rooftop Solar Surplus:** Homeowners earn low NEPRA net-billing buyback rates while riders lack safe, earthed, load-shedding-immune Smart Socket charging nearby.

VOLTI bridges surplus rooftop solar (especially hybrid inverter + battery storage hosts) with EV riders through four coordinated AI agents and escrow-protected Smart Sockets.

---

## Architecture Overview

### 1. Agents & Tools (`/lib/agents/`)
- **`agent_0_orchestrator`** (*Mission Control Orchestrator* — Conductor & Trace Logger)
  - `route_to_agent`
  - `log_agent_execution`
- **`agent_1_vision_voice`** (*Vision & Urdu Voice Triage Agent* — Multimodal Perception)
  - `parse_dashboard_vision`
  - `transcribe_urdu_intent`
  - `estimate_remaining_range`
- **`agent_2_arbitrage`** (*Grid, Solar & Tariff Arbitrage Planner* — Reasoning & Host Ledger)
  - `query_nearby_solar_hosts`
  - `check_disco_feeder_schedule`
  - `calculate_net_arbitrage_score`
  - `query_host_ledger`
- **`agent_3_escrow_guardian`** (*Escrow Broker, Safety & Re-Route Guardian* — Settlement & Resilience)
  - `lock_escrow_session`
  - `issue_smart_socket_pin`
  - `trigger_autonomous_reroute`
  - `generate_urdu_voice_brief`

*(Autonomous Smart Socket outage recovery polls `GET /api/watchdog` every 3 seconds during active sessions and logs `watchdog_scan` events before invoking Agent 3 if a grid-tied host's feeder enters outage.)*

### 2. Supabase Tables (`/supabase/migrations/`)
| Table Name | Role |
| :--- | :--- |
| `disco_feeders` | MEPCO / LESCO / IESCO feeder status (`online`, `voltage_sag`, `outage`), load-shedding windows, and ambient temperature (`°C`) |
| `solar_hosts` | Rooftop & campus Smart Socket hosts, inverter class (`hybrid_storage` / `grid_tied`), surplus kW, PKR/kWh rate, connector types, earthing & amp limits |
| `rider_requests` | Multimodal Vision + Urdu/Roman-Urdu triage profiles created by Agent 1 |
| `escrow_sessions` | Smart Socket 4-digit PIN, kWh metering, 85% host / 15% platform fee split, refunds, and reroute state |
| `agent_execution_logs` | Mission Control & Judge Proof trace rows (`agent_name`, `step_order`, `tool_called`, `decision_output`, `latency_ms`) |

### 3. API Routes (`/server/app.ts` & `/api/index.ts`)
- `GET /api/health` — Live Supabase (all 5 tables) + Gemini API probe
- `GET /api/hosts`, `PATCH /api/hosts/:id` — Rooftop hosts joined with DISCO feeders
- `GET /api/feeders` — Live DISCO feeder status & outage schedules
- `GET /api/requests`, `POST /api/requests` — Persisted rider triage requests
- `GET /api/sessions` — Escrow session records
- `GET /api/logs` — Agent execution trace logs
- `POST /api/orchestrator/route`, `POST /api/agents/route`, `POST /api/agents/:agentName` — Server-side execution for Agents 0–3
- `POST /api/chaos-trip` — Sets a DISCO feeder to outage without calling Agent 3 directly
- `GET /api/watchdog` — Scans active sessions and triggers idempotent Agent 3 reroutes when needed
- `POST /api/demo-reset` — Resets feeders, sessions, and logs for clean demo runs
- `GET /api/judge-proof/audit` — Live server audit for `/judge-proof` (strictly flags fallback dependencies)

---

## Required Environment Variables

Configure these server-side environment variables locally (in `.env`, gitignored) and in Vercel Project Settings (names only — never commit secret values):

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`

See `.env.example` for the empty template. All API keys are read strictly on the server and never exposed in browser bundles.

---

## Running Locally

```bash
npm install
npm run dev
```

The Express + Vite dev server runs at `http://localhost:3000`.

To run the end-to-end verification suite against a running server:

```bash
npx tsx scripts/verify.ts http://localhost:3000
```

---

## Deploying to Vercel

1. Push the repository to GitHub and import it into Vercel.
2. `vercel.json` routes `/api/(.*)` to the serverless Express entrypoint `/api/index.ts` (which imports `/server/app.ts` and bundles `{server,lib}/**`), and routes all frontend paths to `/index.html`.
3. Add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `GEMINI_API_KEY` under **Vercel Project Settings -> Environment Variables**.
4. Deploy with build command `npm run build` and output directory `dist`. Verify `/api/health` returns `"supabase": "live"` and `"gemini": "live"`, then open `/judge-proof` to verify all 7 runtime checks.
