import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { loadEndpoints, watchEndpoints } from './endpoints-loader.js';
import { Router } from './router.js';
import { proxyToFunction } from './proxy.js';
import { getMetrics } from './metrics.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ENDPOINTS_FILE = process.env.ENDPOINTS_FILE || path.resolve(__dirname, '..', '..', 'endpoints.yaml');
const GATEWAY_PORT = parseInt(process.env.GATEWAY_PORT || '3000', 10);

const endpointsFile = loadEndpoints(ENDPOINTS_FILE);
const router = new Router(endpointsFile.endpoints);
console.log(`Loaded ${endpointsFile.endpoints.length} endpoint(s) from ${ENDPOINTS_FILE}`);

watchEndpoints(ENDPOINTS_FILE, (updated) => {
  router.updateEndpoints(updated.endpoints);
  console.log(`Hot-reloaded ${updated.endpoints.length} endpoint(s)`);
});

const app = express();
app.use(express.json());

const gwStartTime = Date.now();
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    uptime: `${Math.floor((Date.now() - gwStartTime) / 1000)}s`,
    endpoints: router.getEndpointCount?.() ?? endpointsFile.endpoints.length,
  });
});

app.get('/metrics', (_req, res) => {
  res.json(getMetrics());
});

app.all('/{*splat}', async (req, res) => {
  const result = router.match(req.method, req.path);

  if (result) {
    console.log(`${req.method} ${req.path} -> function '${result.endpoint.function}'`);
    await proxyToFunction(result.endpoint.function, req, res, result.params);
  } else {
    console.log(`${req.method} ${req.path} -> no match`);
    res.status(404).json({ error: 'No endpoint matched' });
  }
});

app.listen(GATEWAY_PORT, () => {
  console.log(`Gateway listening on port ${GATEWAY_PORT}`);
});
