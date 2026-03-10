import { Router } from 'express';
import type { DockerService } from '../services/docker.js';
import type { FunctionStore } from '../services/function-store.js';

interface FunctionsRouterDeps {
  dockerService: DockerService;
  functionStore: FunctionStore;
  templatesDir: string;
}

export function createFunctionsRouter({ dockerService, functionStore, templatesDir }: FunctionsRouterDeps): Router {
  const router = Router();

  // List all functions
  router.get('/', async (_req, res) => {
    try {
      const functions = await functionStore.listFunctions(dockerService);
      res.json(functions);
    } catch (err) {
      res.status(500).json({ error: 'Failed to list functions', details: String(err) });
    }
  });

  // Create a new function
  router.post('/', async (req, res) => {
    try {
      const { name, runtime, description, code, dependencies, entryPoint, files } = req.body;

      if (!name || !runtime) {
        res.status(400).json({ error: 'Name and runtime are required' });
        return;
      }

      if (!/^[a-zA-Z0-9-]+$/.test(name)) {
        res.status(400).json({ error: 'Name must be alphanumeric with hyphens only' });
        return;
      }

      if (runtime !== 'node' && runtime !== 'python') {
        res.status(400).json({ error: 'Runtime must be "node" or "python"' });
        return;
      }

      await functionStore.createFunction(name, runtime, description, code, dependencies, entryPoint, files);
      res.status(201).json({ message: 'Function created', name });
    } catch (err: any) {
      if (err.message?.includes('already exists')) {
        res.status(409).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to create function', details: String(err) });
    }
  });

  // Get function source code
  router.get('/:name/code', async (req, res) => {
    try {
      const result = await functionStore.getFunctionCode(req.params.name);
      res.json(result);
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to get code', details: String(err) });
    }
  });

  // Update function source code
  router.put('/:name/code', async (req, res) => {
    try {
      const { code } = req.body;
      await functionStore.updateFunctionCode(req.params.name, code);
      res.json({ message: 'Code updated' });
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to update code', details: String(err) });
    }
  });

  // Get function dependencies
  router.get('/:name/deps', async (req, res) => {
    try {
      const result = await functionStore.getFunctionDeps(req.params.name);
      res.json(result);
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to get dependencies', details: String(err) });
    }
  });

  // Update function dependencies
  router.put('/:name/deps', async (req, res) => {
    try {
      const { dependencies } = req.body;
      await functionStore.updateFunctionDeps(req.params.name, dependencies);
      res.json({ message: 'Dependencies updated' });
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to update dependencies', details: String(err) });
    }
  });

  // Get function environment variables
  router.get('/:name/env', async (req, res) => {
    try {
      const config = await functionStore.getFunctionConfig(req.params.name);
      if (!config) {
        res.status(404).json({ error: 'Function not found' });
        return;
      }
      res.json({ env: config.env ?? {} });
    } catch (err) {
      res.status(500).json({ error: 'Failed to get env vars', details: String(err) });
    }
  });

  // Update function environment variables
  router.put('/:name/env', async (req, res) => {
    try {
      const { env } = req.body;
      await functionStore.updateFunctionEnv(req.params.name, env ?? {});
      res.json({ message: 'Environment variables updated' });
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to update env vars', details: String(err) });
    }
  });

  // Update function resource limits
  router.put('/:name/resources', async (req, res) => {
    try {
      const { resources } = req.body;
      await functionStore.updateFunctionResources(req.params.name, resources ?? {});
      res.json({ message: 'Resource limits updated' });
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to update resources', details: String(err) });
    }
  });

  // Scale function replicas
  router.post('/:name/scale', async (req, res) => {
    try {
      const name = req.params.name;
      const { replicas } = req.body;

      if (typeof replicas !== 'number' || replicas < 0 || replicas > 10) {
        res.status(400).json({ error: 'Replicas must be a number between 0 and 10' });
        return;
      }

      const config = await functionStore.getFunctionConfig(name);
      if (!config) {
        res.status(404).json({ error: 'Function not found' });
        return;
      }

      await dockerService.ensureNetwork();
      await dockerService.scaleFunction(name, replicas, config);
      const currentReplicas = await dockerService.getReplicaCount(name);
      res.json({ message: `Function '${name}' scaled to ${currentReplicas} replicas`, replicas: currentReplicas });
    } catch (err) {
      res.status(500).json({ error: 'Failed to scale function', details: String(err) });
    }
  });

  // Get function replicas info
  router.get('/:name/replicas', async (req, res) => {
    try {
      const count = await dockerService.getReplicaCount(req.params.name);
      const ports = await dockerService.getFunctionPorts(req.params.name);
      res.json({ name: req.params.name, replicas: count, ports });
    } catch (err) {
      res.status(500).json({ error: 'Failed to get replicas', details: String(err) });
    }
  });

  // Get all function ports (for load balancing)
  router.get('/:name/ports', async (req, res) => {
    try {
      const ports = await dockerService.getFunctionPorts(req.params.name);
      res.json({ name: req.params.name, ports });
    } catch (err) {
      res.status(500).json({ error: 'Failed to get ports', details: String(err) });
    }
  });

  // List function files
  router.get('/:name/files', async (req, res) => {
    try {
      const files = await functionStore.getFunctionFiles(req.params.name);
      res.json({ files });
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to list files', details: String(err) });
    }
  });

  // Get a specific file
  router.get('/:name/files/:filename', async (req, res) => {
    try {
      const content = await functionStore.getFile(req.params.name, req.params.filename);
      res.json({ filename: req.params.filename, content });
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to get file', details: String(err) });
    }
  });

  // Create or update a file
  router.post('/:name/files/:filename', async (req, res) => {
    try {
      const { content } = req.body;
      await functionStore.writeFile(req.params.name, req.params.filename, content);
      res.json({ message: 'File saved', filename: req.params.filename });
    } catch (err: any) {
      if (err.message?.includes('not found')) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to save file', details: String(err) });
    }
  });

  // Delete a file
  router.delete('/:name/files/:filename', async (req, res) => {
    try {
      await functionStore.deleteFile(req.params.name, req.params.filename);
      res.json({ message: 'File deleted', filename: req.params.filename });
    } catch (err: any) {
      if (err.message?.includes('not found') || err.message?.includes('Cannot delete')) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to delete file', details: String(err) });
    }
  });

  // Set entry point
  router.put('/:name/entrypoint', async (req, res) => {
    try {
      const { entryPoint } = req.body;
      await functionStore.setEntryPoint(req.params.name, entryPoint);
      res.json({ message: 'Entry point updated', entryPoint });
    } catch (err: any) {
      if (err.message?.includes('not found') || err.message?.includes('does not exist')) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Failed to set entry point', details: String(err) });
    }
  });

  // Get function details
  router.get('/:name', async (req, res) => {
    try {
      const fn = await functionStore.getFunction(req.params.name, dockerService);
      if (!fn) {
        res.status(404).json({ error: 'Function not found' });
        return;
      }
      res.json(fn);
    } catch (err) {
      res.status(500).json({ error: 'Failed to get function', details: String(err) });
    }
  });

  // Deploy function (build + start)
  router.post('/:name/deploy', async (req, res) => {
    try {
      const name = req.params.name;
      const config = await functionStore.getFunctionConfig(name);
      if (!config) {
        res.status(404).json({ error: 'Function not found' });
        return;
      }

      const functionDir = await functionStore.getFunctionDir(name);
      if (!functionDir) {
        res.status(404).json({ error: 'Function directory not found' });
        return;
      }

      await dockerService.buildFunction(name, functionDir, config.runtime, templatesDir);
      await dockerService.ensureNetwork();
      const containerId = await dockerService.startFunction(name, config);

      res.json({ message: `Function '${name}' deployed successfully`, containerId });
    } catch (err) {
      res.status(500).json({ error: 'Failed to deploy function', details: String(err) });
    }
  });

  // Stop and remove function
  router.delete('/:name', async (req, res) => {
    try {
      await dockerService.stopFunction(req.params.name);
      res.json({ message: `Function '${req.params.name}' stopped and removed` });
    } catch (err) {
      res.status(500).json({ error: 'Failed to stop function', details: String(err) });
    }
  });

  // Get function logs
  router.get('/:name/logs', async (req, res) => {
    try {
      const tail = parseInt(req.query.tail as string) || 100;
      const logs = await dockerService.getFunctionLogs(req.params.name, tail);
      res.json({ logs });
    } catch (err) {
      res.status(500).json({ error: 'Failed to get logs', details: String(err) });
    }
  });

  // Get function status
  router.get('/:name/status', async (req, res) => {
    try {
      const status = await dockerService.getFunctionStatus(req.params.name);
      res.json({ name: req.params.name, status });
    } catch (err) {
      res.status(500).json({ error: 'Failed to get status', details: String(err) });
    }
  });

  // Get function published port (for local dev gateway routing)
  router.get('/:name/port', async (req, res) => {
    try {
      const port = await dockerService.getFunctionPort(req.params.name);
      if (port === null) {
        res.status(404).json({ error: 'Function not running or port not available' });
        return;
      }
      res.json({ name: req.params.name, port });
    } catch (err) {
      res.status(500).json({ error: 'Failed to get port', details: String(err) });
    }
  });

  return router;
}
