import type { Request, Response } from 'express';
import type { FunctionContext, FunctionResponse } from './types.js';
import { recordInvocation } from './metrics.js';
import { getNextIndex } from './lb.js';

const DEFAULT_URL_PATTERN = 'http://func-{name}:8080';
const DEFAULT_TIMEOUT_MS = 30_000;
const CONTAINER_PREFIX = 'func-';

async function getFunctionUrl(functionName: string): Promise<string> {
  const pattern = process.env.FUNCTION_URL_PATTERN || DEFAULT_URL_PATTERN;

  // In local dev / auto mode, resolve via API (supports replicas)
  if (pattern === 'auto' || pattern === 'localhost') {
    const apiUrl = process.env.API_URL || 'http://localhost:3002';
    try {
      // Try multi-port endpoint first (replicas)
      const portsRes = await fetch(`${apiUrl}/api/functions/${functionName}/ports`);
      if (portsRes.ok) {
        const data = (await portsRes.json()) as { ports: number[] };
        if (data.ports.length > 0) {
          const index = getNextIndex(functionName, data.ports.length);
          return `http://localhost:${data.ports[index]}`;
        }
      }
    } catch {
      // fall through
    }
    return `http://localhost:8080`;
  }

  // Docker network mode — use round-robin across replicas
  if (pattern.includes('{name}')) {
    const apiUrl = process.env.API_URL || 'http://api:3002';
    try {
      const replicasRes = await fetch(`${apiUrl}/api/functions/${functionName}/replicas`);
      if (replicasRes.ok) {
        const data = (await replicasRes.json()) as { replicas: number };
        if (data.replicas > 0) {
          const index = getNextIndex(functionName, data.replicas);
          return `http://${CONTAINER_PREFIX}${functionName}-${index + 1}:8080`;
        }
      }
    } catch {
      // fall through to single-container pattern
    }
    return pattern.replace('{name}', functionName);
  }

  return pattern;
}

function getTimeoutMs(): number {
  const envVal = process.env.FUNCTION_TIMEOUT;
  if (envVal) {
    const parsed = parseInt(envVal, 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }
  return DEFAULT_TIMEOUT_MS;
}

export async function proxyToFunction(
  functionName: string,
  req: Request,
  res: Response,
  params: Record<string, string>,
): Promise<void> {
  const baseUrl = await getFunctionUrl(functionName);
  const startTime = Date.now();

  const context: FunctionContext = {
    body: req.body,
    query: req.query as Record<string, string>,
    params,
    headers: req.headers as Record<string, string>,
    method: req.method,
    path: req.path,
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), getTimeoutMs());

    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(context),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const responseBody = (await response.json()) as FunctionResponse;
    const durationMs = Date.now() - startTime;
    const isError = (responseBody.statusCode ?? response.status) >= 400;
    recordInvocation(functionName, durationMs, isError);

    if (responseBody.headers) {
      for (const [key, value] of Object.entries(responseBody.headers)) {
        res.setHeader(key, value);
      }
    }

    res.status(responseBody.statusCode ?? response.status).json(responseBody.body);
  } catch (err) {
    const durationMs = Date.now() - startTime;
    recordInvocation(functionName, durationMs, true);

    if (err instanceof DOMException && err.name === 'AbortError') {
      res.status(504).json({ error: `Function '${functionName}' timed out` });
      return;
    }

    console.error(`Proxy error for function '${functionName}':`, err);
    res.status(502).json({
      error: `Bad Gateway: unable to reach function '${functionName}'`,
    });
  }
}
