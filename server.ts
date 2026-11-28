import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { callAgent, ORDERED_AGENTS, type AgentName } from './lib/agents';
import { getVoltiRepository } from './lib/supabaseClient';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT ?? 3000);

  app.use(express.json({ limit: '10mb' }));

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

  // 5. Isolated agent invocation endpoint (stubbed in Prompt 1)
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
