import { Router } from 'express';
import fs from 'fs';
import yaml from 'js-yaml';
import type { EndpointsFile } from '../types.js';

interface EndpointsRouterDeps {
  endpointsFilePath: string;
}

export function createEndpointsRouter({ endpointsFilePath }: EndpointsRouterDeps): Router {
  const router = Router();

  // Get all endpoints
  router.get('/', (_req, res) => {
    try {
      if (!fs.existsSync(endpointsFilePath)) {
        res.json({ endpoints: [] });
        return;
      }

      const content = fs.readFileSync(endpointsFilePath, 'utf-8');
      const data = yaml.load(content) as EndpointsFile;
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: 'Failed to read endpoints', details: String(err) });
    }
  });

  // Update endpoints
  router.put('/', (req, res) => {
    try {
      const data: EndpointsFile = req.body;
      const content = yaml.dump(data);
      fs.writeFileSync(endpointsFilePath, content, 'utf-8');
      res.json({ message: 'Endpoints updated successfully', ...data });
    } catch (err) {
      res.status(500).json({ error: 'Failed to update endpoints', details: String(err) });
    }
  });

  return router;
}
