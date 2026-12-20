import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { runFullSolvePipeline } from './src/utils/seatingEngine.ts';
import type { SeatingState, SolveResponse } from './src/types/seating.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);

const AWS_API_GATEWAY_URL = process.env.AWS_API_GATEWAY_URL?.trim() || '';
const executionStore = new Map<string, SolveResponse>();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Health & engine mode metadata (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: AWS_API_GATEWAY_URL ? 'aws' : 'local',
      awsConfigured: Boolean(AWS_API_GATEWAY_URL),
      region: process.env.AWS_REGION || 'us-east-1',
      timestamp: new Date().toISOString(),
    });
  });

  // Main seating optimization endpoint (proxies to AWS Step Functions API Gateway when configured)
  app.post('/api/solve', async (req, res) => {
    const body = req.body as {
      state?: SeatingState;
      timeoutMs?: number;
      simulateNetworkError?: boolean;
    };

    if (body.simulateNetworkError) {
      res.status(503).json({
        error: 'Simulated backend network interruption. Previous valid seating chart preserved.',
      });
      return;
    }

    if (!body?.state || !Array.isArray(body.state.guests) || !Array.isArray(body.state.tables)) {
      res.status(400).json({
        error: 'Invalid request body. Expected { state: { guests, families, tables, rules } }.',
      });
      return;
    }

    // Proxy to live AWS Step Functions API Gateway if configured
    if (AWS_API_GATEWAY_URL) {
      try {
        const upstream = await fetch(`${AWS_API_GATEWAY_URL.replace(/\/$/, '')}/solve`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state: body.state,
            timeoutMs: Math.min(Math.max(Number(body.timeoutMs ?? 4500), 100), 10000),
          }),
        });
        const data = await upstream.json();
        res.status(upstream.status).json(data);
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AWS API Gateway request failed';
        res.status(502).json({
          error: `AWS Step Functions proxy error: ${message}`,
        });
        return;
      }
    }

    // Real local deterministic 4-stage pipeline matching the AWS Step Functions ASL workflow
    const timeoutMs = Math.min(Math.max(Number(body.timeoutMs ?? 4500), 100), 10000);
    const result = runFullSolvePipeline(body.state, {
      mode: 'local',
      timeoutMs,
    });

    executionStore.set(result.summary.executionId, result);
    // Keep memory bounded
    if (executionStore.size > 50) {
      const oldestKey = executionStore.keys().next().value;
      if (oldestKey) executionStore.delete(oldestKey);
    }

    res.json(result);
  });

  // Step Functions execution status polling endpoint
  app.get('/api/status/:executionId', async (req, res) => {
    const { executionId } = req.params;

    if (AWS_API_GATEWAY_URL) {
      try {
        const upstream = await fetch(
          `${AWS_API_GATEWAY_URL.replace(/\/$/, '')}/status/${encodeURIComponent(executionId)}`,
        );
        const data = await upstream.json();
        res.status(upstream.status).json(data);
        return;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AWS status check failed';
        res.status(502).json({ error: message });
        return;
      }
    }

    const found = executionStore.get(executionId);
    if (!found) {
      res.status(404).json({ error: `Execution ${executionId} not found.` });
      return;
    }
    res.json(found);
  });

  // Mount Vite middleware in dev, serve built assets in production
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `SeatSutra AI server listening on http://localhost:${PORT} [engine=${
        AWS_API_GATEWAY_URL ? 'aws' : 'local'
      }]`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start SeatSutra AI server:', err);
  process.exit(1);
});
