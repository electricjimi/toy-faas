const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

// Read entry point from function.yaml, default to handler.js
let entryPoint = 'handler.js';
try {
  const configPath = path.join(__dirname, 'function', 'function.yaml');
  if (fs.existsSync(configPath)) {
    const config = yaml.load(fs.readFileSync(configPath, 'utf-8'));
    if (config && config.entryPoint) {
      entryPoint = config.entryPoint;
    }
  }
} catch (e) {
  console.error('Warning: Could not read function.yaml, using default entry point');
}

const modulePath = './function/' + entryPoint.replace(/\.js$/, '');
const handler = require(modulePath);

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = url.parse(req.url);

    // Health check endpoint for Docker healthcheck
    if (parsedUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const query = Object.fromEntries(new URLSearchParams(parsedUrl.query || ''));

    const body = await new Promise((resolve, reject) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString();
        if (!raw) return resolve(undefined);
        try {
          resolve(JSON.parse(raw));
        } catch {
          resolve(raw);
        }
      });
      req.on('error', reject);
    });

    // If the request is a proxied FunctionContext from the gateway,
    // use the forwarded context fields instead of raw HTTP request data.
    let ctx;
    if (body && typeof body === 'object' && 'method' in body && 'path' in body && 'query' in body && 'headers' in body) {
      ctx = {
        body: body.body,
        query: body.query || {},
        params: body.params || {},
        headers: body.headers || {},
        method: body.method,
        path: body.path,
      };
    } else {
      ctx = {
        body,
        query,
        params: {},
        headers: req.headers,
        method: req.method,
        path: parsedUrl.pathname,
      };
    }

    const result = await handler(ctx);

    // Return the full FunctionResponse envelope so the gateway proxy
    // can extract statusCode, body, and headers.
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      statusCode: result.statusCode || 200,
      body: result.body,
      headers: result.headers || {},
    }));
  } catch (err) {
    console.error('Handler error:', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
  }
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`Function listening on port ${PORT}`);
});
