import type { Endpoint } from './types.js';

interface MatchResult {
  endpoint: Endpoint;
  params: Record<string, string>;
}

interface CompiledRoute {
  endpoint: Endpoint;
  paramNames: string[];
  regex: RegExp;
}

function compileRoute(endpoint: Endpoint): CompiledRoute {
  const paramNames: string[] = [];
  const pattern = endpoint.path
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) {
        paramNames.push(segment.slice(1));
        return '([^/]+)';
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');

  return {
    endpoint,
    paramNames,
    regex: new RegExp(`^${pattern}$`),
  };
}

export class Router {
  private routes: CompiledRoute[] = [];

  constructor(endpoints: Endpoint[]) {
    this.updateEndpoints(endpoints);
  }

  updateEndpoints(endpoints: Endpoint[]): void {
    this.routes = endpoints.map(compileRoute);
  }

  getEndpointCount(): number {
    return this.routes.length;
  }

  match(method: string, path: string): MatchResult | null {
    const upperMethod = method.toUpperCase();

    for (const route of this.routes) {
      if (route.endpoint.method !== upperMethod) continue;

      const match = route.regex.exec(path);
      if (!match) continue;

      const params: Record<string, string> = {};
      route.paramNames.forEach((name, i) => {
        params[name] = match[i + 1];
      });

      return { endpoint: route.endpoint, params };
    }

    return null;
  }
}
