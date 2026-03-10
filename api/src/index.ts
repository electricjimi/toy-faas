import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { DockerService } from './services/docker.js';
import { FunctionStore } from './services/function-store.js';
import { createFunctionsRouter } from './routes/functions.js';
import { createEndpointsRouter } from './routes/endpoints.js';
import { authMiddleware } from './middleware/auth.js';

const __filename= fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const projectRoot = path.resolve(__dirname, '..', '..');
const functionsDir = path.join(projectRoot, 'functions');
const templatesDir = path.join(projectRoot, 'templates');
const endpointsFilePath = path.join(projectRoot, 'endpoints.yaml');

const dockerService = new DockerService();
const functionStore = new FunctionStore(functionsDir);

const app = express();

app.use(cors());
app.use(express.json());

// Health check (no auth required)
const startTime = Date.now();
app.get('/health', async (_req, res) => {
  const uptimeMs = Date.now() - startTime;
  try {
    const functions = await functionStore.listFunctions(dockerService);
    res.json({
      status: 'ok',
      uptime: `${Math.floor(uptimeMs / 1000)}s`,
      functions: functions.length,
      running: functions.filter(f => f.status === 'running').length,
    });
  } catch {
    res.json({ status: 'ok', uptime: `${Math.floor(uptimeMs / 1000)}s` });
  }
});

app.use(authMiddleware);

app.use('/api/functions',createFunctionsRouter({ dockerService, functionStore, templatesDir }));
app.use('/api/endpoints', createEndpointsRouter({ endpointsFilePath }));

app.post('/api/gateway/reload', (_req, res) => {
  res.json({ message: 'Gateway reload triggered (file watching handles updates)' });
});

const port = parseInt(process.env.API_PORT ?? '3002', 10);

app.listen(port, () => {
  console.log(`[API] Serverless Platform API running on port ${port}`);
  console.log(`[API] Functions directory: ${functionsDir}`);
  console.log(`[API] Templates directory: ${templatesDir}`);
  console.log(`[API] Endpoints file: ${endpointsFilePath}`);
});
