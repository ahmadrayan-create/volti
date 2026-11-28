import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { callAgent, ORDERED_AGENTS, type AgentName } from './lib/agents';
import { routeToAgent, type RouteToAgentRequest } from './lib/agents/orchestratorRunner';
import { getVoltiRepository } from './lib/supabaseClient';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT ?? 3000);

  app.use(express.json({ limit: '15mb' }));

  // 1. Health & repository mode check
  app.get('/api/health', (_req, res) => {
    const repo = getVoltiRepository();
    res.json({
      ok: true,
      service: 'volti-broker',
      storage_mode: repo.mode,
      agents_registered: ORDERED_AGENTS.map((a) => a.name),
      timestamp: new Date().toISOString(),
    });
  });

  // 2. Solar hosts joined with DISCO feeder metadata
  app.get('/api/hosts', async (_req, res) => {
    try {
      const repo = getVoltiRepository();
      const hosts = await repo.listSolarHosts();
      res.json({ mode: repo.mode, hosts });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load solar hosts',
      });
    }
  });

  app.patch('/api/hosts/:id', async (req, res) => {
    try {
      const hostId = req.params.id;
      const body = req.body as {
        is_available?: boolean;
        price_per_kwh_pkr?: number;
      };

      const patch: { is_available?: boolean; price_per_kwh_pkr?: number } = {};
      if (typeof body.is_available === 'boolean') {
        patch.is_available = body.is_available;
      }
      if (typeof body.price_per_kwh_pkr === 'number' && !Number.isNaN(body.price_per_kwh_pkr)) {
        patch.price_per_kwh_pkr = Math.min(45, Math.max(8.5, Number(body.price_per_kwh_pkr.toFixed(2))));
      }

      if (Object.keys(patch).length === 0) {
        res.status(400).json({ error: 'Provide is_available or price_per_kwh_pkr to update' });
        return;
      }

      const repo = getVoltiRepository();
      const updated = await repo.updateSolarHost(hostId, patch);
      if (!updated) {
        res.status(404).json({ error: 'Solar host not found' });
        return;
      }
      res.json({ mode: repo.mode, host: updated });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to update solar host',
      });
    }
  });

  // 3. DISCO feeders status & load-shedding schedule
  app.get('/api/feeders', async (_req, res) => {
    try {
      const repo = getVoltiRepository();
      const feeders = await repo.listFeeders();
      res.json({ mode: repo.mode, feeders });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load DISCO feeders',
      });
    }
  });

  // 4. Agent execution logs (drives Workspace D Mission Control)
  app.get('/api/logs', async (req, res) => {
    try {
      const sessionId =
        typeof req.query.session_id === 'string' ? req.query.session_id : undefined;
      const repo = getVoltiRepository();
      const logs = await repo.listAgentLogs(sessionId);
      res.json({ mode: repo.mode, logs });
    } catch (error) {
      res.status(500).json({
        error:
          error instanceof Error ? error.message : 'Failed to load agent execution logs',
      });
    }
  });

  // 5. Isolated agent invocation endpoint
  app.post('/api/agents/invoke', async (req, res) => {
    try {
      const { agent_name, input } = req.body as {
        agent_name?: AgentName;
        input?: Record<string, unknown>;
      };

      if (!agent_name) {
        res.status(400).json({ error: 'agent_name is required' });
        return;
      }

      const validAgents: AgentName[] = [
        'agent_0_orchestrator',
        'agent_1_vision_voice',
        'agent_2_arbitrage',
        'agent_3_escrow_guardian',
      ];
      if (!validAgents.includes(agent_name)) {
        res.status(400).json({ error: `Unsupported agent_name: ${agent_name}` });
        return;
      }

      const result = await callAgent(agent_name, (input ?? {}) as never);
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Agent invocation failed',
      });
    }
  });

  // 6. Agent 0 Orchestrator routing endpoint (Prompt 2 live pipeline)
  app.post('/api/orchestrator/route', async (req, res) => {
    try {
      const body = req.body as Partial<RouteToAgentRequest>;
      if (!body.agent_name || !body.action) {
        res.status(400).json({ error: 'agent_name and action are required' });
        return;
      }

      const outcome = await routeToAgent({
        agent_name: body.agent_name,
        action: body.action,
        step_order: body.step_order ?? 1,
        session_id: body.session_id ?? null,
        payload: body.payload ?? {},
      });

      if (outcome.status === 'error') {
        res.status(500).json(outcome);
        return;
      }

      res.json(outcome);
    } catch (error) {
      res.status(500).json({
        status: 'error',
        error: error instanceof Error ? error.message : 'Orchestrator route failed',
      });
    }
  });

  // 7. Rider Requests persistence (Prompt 2)
  app.get('/api/requests', async (_req, res) => {
    try {
      const repo = getVoltiRepository();
      const requests = await repo.listRiderRequests();
      res.json({ mode: repo.mode, requests });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load rider requests',
      });
    }
  });

  app.post('/api/requests', async (req, res) => {
    try {
      const body = req.body as {
        rider_name?: string;
        vehicle_model?: string;
        battery_chemistry?: string;
        detected_soc_pct?: number;
        urgency_level?: 'critical' | 'standard' | 'scheduled';
        origin_zone?: string;
        destination_zone?: string;
        raw_urdu_transcript?: string;
        vision_notes?: string;
      };

      if (
        typeof body.detected_soc_pct !== 'number' ||
        !body.vehicle_model ||
        !body.origin_zone ||
        !body.destination_zone
      ) {
        res.status(400).json({ error: 'Missing required rider_requests fields' });
        return;
      }

      const repo = getVoltiRepository();
      const created = await repo.insertRiderRequest({
        rider_name: body.rider_name ?? 'Demo Rider',
        vehicle_model: body.vehicle_model,
        battery_chemistry: body.battery_chemistry ?? 'lithium_ion',
        detected_soc_pct: body.detected_soc_pct,
        urgency_level: body.urgency_level ?? 'standard',
        origin_zone: body.origin_zone,
        destination_zone: body.destination_zone,
        raw_urdu_transcript: body.raw_urdu_transcript ?? '',
        vision_notes: body.vision_notes ?? '',
      });

      res.status(201).json({ mode: repo.mode, request: created });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to insert rider request',
      });
    }
  });

  // 8. Escrow Sessions listing (Prompt 3)
  app.get('/api/sessions', async (_req, res) => {
    try {
      const repo = getVoltiRepository();
      const sessions = await repo.listEscrowSessions();
      res.json({ mode: repo.mode, sessions });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to load escrow sessions',
      });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`VOLTI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
