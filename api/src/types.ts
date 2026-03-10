export interface FunctionContext {
  body: unknown;
  query: Record<string, string>;
  params: Record<string, string>;
  headers: Record<string, string>;
  method: string;
  path: string;
}

export interface FunctionResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body?: unknown;
}

export type Runtime = 'node' | 'python';

export interface ResourceConfig {
  memoryMB?: number;
  cpuShares?: number;
}

export interface FunctionConfig {
  name: string;
  runtime: Runtime;
  description?: string;
  env?: Record<string, string>;
  resources?: ResourceConfig;
  entryPoint?: string;
}

export interface FunctionInfo extends FunctionConfig {
  status: 'stopped' | 'running' | 'building' | 'error';
  containerId?: string;
  directory: string;
  code?: string;
  dependencies?: string;
}

export interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path: string;
  function: string;
}

export interface EndpointsFile {
  endpoints: Endpoint[];
}
