# Serverless Platform

A self-contained serverless platform with multi-language function support, Docker-based isolation, and a web dashboard.

## Features

- **Multi-language functions** — Write functions in JavaScript or Python
- **Docker isolation** — Each function runs in its own container
- **File-based convention** — Define functions in `functions/`, routes in `endpoints.yaml`
- **Web dashboard** — Manage, deploy, and monitor functions from a browser
- **Hot-reload routing** — Gateway picks up endpoint changes automatically

## Prerequisites

- [Node.js](https://nodejs.org/) >= 20
- [Docker](https://www.docker.com/) (running)

## Quick Start

```bash
# Install dependencies
npm install

# Start all services (API, Gateway, Dashboard)
# Terminal 1 — Platform API (port 3002)
npm run dev:api

# Terminal 2 — Gateway (port 3000)
npm run dev:gateway

# Terminal 3 — Dashboard (port 3001)
npm run dev:dashboard
```

Open **http://localhost:3001** to access the dashboard.

## Running with Docker

### Prerequisites

- [Docker](https://www.docker.com/) with Docker Compose

### Start the Platform

```bash
docker-compose up --build
```

This starts all three services:

| Service | URL | Description |
|---------|-----|-------------|
| Dashboard | http://localhost:3001 | Web UI for managing functions |
| Gateway | http://localhost:3000 | Routes requests to function containers |
| Platform API | http://localhost:3002 | REST API for function management |

### Usage

1. Open **http://localhost:3001** in your browser
2. Click **"Create Function"** to write a new function
3. Choose a runtime (Node.js or Python), write your code, and add dependencies
4. Click **"Deploy"** to build and start the function container
5. Access your function via the Gateway: `curl http://localhost:3000/api/hello`

### Managing Functions via API

```bash
# List functions
curl http://localhost:3002/api/functions

# Create a function
curl -X POST http://localhost:3002/api/functions \
  -H "Content-Type: application/json" \
  -d '{"name": "greet", "runtime": "node", "code": "module.exports = async (ctx) => ({ statusCode: 200, body: { hello: ctx.query.name } })"}'

# Deploy a function
curl -X POST http://localhost:3002/api/functions/greet/deploy

# Invoke via gateway
curl http://localhost:3000/api/greet?name=World
```

### Stopping

```bash
docker-compose down
```

### Notes

- The `functions/` directory is mounted into the API container, so functions created via the web UI persist on your host filesystem
- Function containers run on the `serveless-network` Docker network alongside the gateway
- The API container needs access to the Docker socket (`/var/run/docker.sock`) to manage function containers

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌───────────────────┐
│   Client     │────▶│   Gateway    │────▶│ Function Container│
│              │     │  :3000       │     │  (Docker)         │
└─────────────┘     └──────────────┘     └───────────────────┘
                           │
                    endpoints.yaml
                           │
┌─────────────┐     ┌──────────────┐
│  Dashboard   │────▶│ Platform API │───▶ Docker Engine
│  :3001       │     │  :3002       │
└─────────────┘     └──────────────┘
```

| Component | Port | Purpose |
|-----------|------|---------|
| Gateway | 3000 | Routes HTTP requests to function containers |
| Dashboard | 3001 | Web UI for managing functions |
| Platform API | 3002 | REST API for function lifecycle management |

## Defining Functions

Create a directory under `functions/` with a handler file and `function.yaml`:

### JavaScript Function

```
functions/my-func/
├── handler.js
└── function.yaml
```

**function.yaml:**
```yaml
name: my-func
runtime: node
description: My awesome function
```

**handler.js:**
```javascript
module.exports = async function handler(ctx) {
  return {
    statusCode: 200,
    body: { message: `Hello, ${ctx.query.name || 'World'}!` }
  };
};
```

### Python Function

```
functions/my-py-func/
├── handler.py
└── function.yaml
```

**function.yaml:**
```yaml
name: my-py-func
runtime: python
description: My Python function
```

**handler.py:**
```python
def handler(ctx):
    name = ctx.get("query", {}).get("name", "World")
    return {
        "statusCode": 200,
        "body": {"message": f"Hello, {name}!"}
    }
```

### Function Context

Your handler receives a context object with:

| Field | Type | Description |
|-------|------|-------------|
| `body` | any | Parsed request body |
| `query` | object | Query string parameters |
| `params` | object | URL path parameters (e.g., `:id`) |
| `headers` | object | Request headers |
| `method` | string | HTTP method |
| `path` | string | Request path |

### Function Response

Return an object with:

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `statusCode` | number | Yes | HTTP status code |
| `headers` | object | No | Response headers |
| `body` | any | No | Response body (serialized as JSON) |

## Defining Endpoints

Map HTTP routes to functions in `endpoints.yaml`:

```yaml
endpoints:
  - method: GET
    path: /api/hello
    function: hello-js

  - method: GET
    path: /api/users/:id
    function: get-user

  - method: POST
    path: /api/users
    function: create-user
```

Path parameters (`:param`) are extracted and available in `ctx.params`.

The gateway hot-reloads this file — changes take effect immediately.

## Dashboard

The web dashboard at **http://localhost:3001** lets you:

- **Functions** — View all functions, deploy/stop them, see status
- **Endpoints** — View and edit route mappings
- **Logs** — View real-time container logs for any function

## API Reference

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/functions` | List all functions |
| `GET` | `/api/functions/:name` | Get function details |
| `POST` | `/api/functions/:name/deploy` | Build & deploy a function |
| `DELETE` | `/api/functions/:name` | Stop & remove a function |
| `GET` | `/api/functions/:name/logs` | Get function logs |
| `GET` | `/api/functions/:name/status` | Get function status |
| `GET` | `/api/endpoints` | List all endpoints |
| `PUT` | `/api/endpoints` | Update endpoints |

## Project Structure

```
serveless-platform/
├── gateway/          # HTTP Gateway — routes requests to containers
├── api/              # Platform API — manages function lifecycle
├── dashboard/        # React Web UI
├── functions/        # User-defined functions
├── templates/        # Runtime templates (Dockerfiles + wrappers)
├── endpoints.yaml    # Route definitions
└── docker-compose.yaml
```

## License

MIT
