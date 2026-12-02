import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GEMINI_REASONING_MODEL, isGeminiConfigured } from './lib/gemini/client.js';
import { getRepositoryStatus } from './lib/supabaseClient.js';
import app from './server/app.js';

const PORT = Number(process.env.PORT || 3000);

function logStartupDiagnostics() {
  const repoStatus = getRepositoryStatus();
  const geminiLive = isGeminiConfigured();

  if (!geminiLive) {
    console.warn(
      '[VOLTI] WARNING: GEMINI_API_KEY is missing or placeholder — switching all agents (0–3) to deterministic local fallback mode.',
    );
  } else {
    console.log(
      `[VOLTI] Gemini AI configured (${GEMINI_REASONING_MODEL}) — server-side agent execution is LIVE.`,
    );
  }

  console.log(
    `[VOLTI] Storage mode: ${repoStatus.mode === 'supabase' ? 'live (Supabase)' : 'fallback (in-memory)'}`,
  );
}

async function startLocalServer() {
  if (process.env.VERCEL) {
    return;
  }

  logStartupDiagnostics();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const publicDir = path.resolve(process.cwd(), 'public');
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VOLTI server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startLocalServer().catch((err) => {
    console.error('Failed to start VOLTI server:', err);
    process.exit(1);
  });
}
