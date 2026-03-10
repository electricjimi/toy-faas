import Dockerode from 'dockerode';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { createReadStream } from 'fs';
import tar from 'tar-fs';
import type { Runtime, FunctionConfig } from '../types.js';

const NETWORK_NAME = 'serveless-network';
const IMAGE_PREFIX = 'serveless-func-';
const CONTAINER_PREFIX = 'func-';

export class DockerService {
  private docker: Dockerode;

  constructor() {
    this.docker = new Dockerode();
  }

  async ensureNetwork(): Promise<void> {
    const networks = await this.docker.listNetworks({
      filters: { name: [NETWORK_NAME] },
    });

    const exists = networks.some((n) => n.Name === NETWORK_NAME);
    if (!exists) {
      await this.docker.createNetwork({ Name: NETWORK_NAME, Driver: 'bridge' });
    }
  }

  async buildFunction(
    functionName: string,
    functionDir: string,
    runtime: Runtime,
    templatesDir: string,
  ): Promise<void> {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `serveless-build-${functionName}-`));

    try {
      const templateDir = path.join(templatesDir, runtime);
      fs.cpSync(templateDir, tmpDir, { recursive: true });

      const functionDest = path.join(tmpDir, 'function');
      fs.mkdirSync(functionDest, { recursive: true });
      fs.cpSync(functionDir, functionDest, { recursive: true });

      const imageName = `${IMAGE_PREFIX}${functionName}`;

      const tarStream = tar.pack(tmpDir);
      const buildStream = await this.docker.buildImage(tarStream, { t: imageName });

      // Wait for the build to complete
      await new Promise<void>((resolve, reject) => {
        this.docker.modem.followProgress(buildStream, (err: Error | null) => {
          if (err) reject(err);
          else resolve();
        });
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  async startFunction(functionName: string, config?: FunctionConfig): Promise<string> {
    // Stop all existing replicas first
    await this.stopFunction(functionName);

    return this.startReplica(functionName, 1, config);
  }

  private async startReplica(functionName: string, replicaIndex: number, config?: FunctionConfig): Promise<string> {
    const containerName = `${CONTAINER_PREFIX}${functionName}-${replicaIndex}`;
    const imageName = `${IMAGE_PREFIX}${functionName}`;

    // Remove existing container if it exists
    try {
      const existing = this.docker.getContainer(containerName);
      const info = await existing.inspect();
      if (info.State.Running) await existing.stop();
      await existing.remove();
    } catch {}

    const envArray: string[] = [];
    if (config?.env) {
      for (const [key, value] of Object.entries(config.env)) {
        envArray.push(`${key}=${value}`);
      }
    }

    const memoryBytes = (config?.resources?.memoryMB ?? 128) * 1024 * 1024;
    const cpuShares = config?.resources?.cpuShares ?? 256;

    const container = await this.docker.createContainer({
      Image: imageName,
      name: containerName,
      Env: envArray.length > 0 ? envArray : undefined,
      ExposedPorts: { '8080/tcp': {} },
      HostConfig: {
        PortBindings: { '8080/tcp': [{ HostPort: '0' }] },
        Memory: memoryBytes,
        CpuShares: cpuShares,
        RestartPolicy: { Name: 'on-failure', MaximumRetryCount: 3 },
      },
      Healthcheck: {
        Test: ['CMD-SHELL', 'wget -qO- http://localhost:8080/health || exit 1'],
        Interval: 10_000_000_000,
        Timeout: 3_000_000_000,
        Retries: 3,
        StartPeriod: 5_000_000_000,
      },
      NetworkingConfig: {
        EndpointsConfig: {
          [NETWORK_NAME]: {},
        },
      },
    });

    await container.start();
    return container.id;
  }

  async scaleFunction(functionName: string, targetReplicas: number, config?: FunctionConfig): Promise<void> {
    const currentCount = await this.getReplicaCount(functionName);

    if (targetReplicas > currentCount) {
      // Scale up
      await this.ensureNetwork();
      for (let i = currentCount + 1; i <= targetReplicas; i++) {
        await this.startReplica(functionName, i, config);
      }
    } else if (targetReplicas < currentCount) {
      // Scale down - remove from highest index
      for (let i = currentCount; i > targetReplicas; i--) {
        const containerName = `${CONTAINER_PREFIX}${functionName}-${i}`;
        try {
          const container = this.docker.getContainer(containerName);
          const info = await container.inspect();
          if (info.State.Running) await container.stop();
          await container.remove();
        } catch {}
      }
    }
  }

  async getReplicaCount(functionName: string): Promise<number> {
    const containers = await this.docker.listContainers({ all: true });
    const prefix = `/${CONTAINER_PREFIX}${functionName}-`;
    return containers.filter(c => c.Names.some(n => n.startsWith(prefix))).length;
  }

  async getFunctionPorts(functionName: string): Promise<number[]> {
    const containers = await this.docker.listContainers({ all: false });
    const prefix = `/${CONTAINER_PREFIX}${functionName}-`;
    const ports: number[] = [];

    for (const c of containers) {
      if (!c.Names.some(n => n.startsWith(prefix))) continue;
      const portInfo = c.Ports.find(p => p.PrivatePort === 8080 && p.PublicPort);
      if (portInfo) ports.push(portInfo.PublicPort);
    }
    return ports;
  }

  async stopFunction(functionName: string): Promise<void> {
    const containers = await this.docker.listContainers({ all: true });
    const prefix = `/${CONTAINER_PREFIX}${functionName}-`;
    const legacyName = `/${CONTAINER_PREFIX}${functionName}`;

    for (const c of containers) {
      const matchesReplica = c.Names.some(n => n.startsWith(prefix));
      const matchesLegacy = c.Names.some(n => n === legacyName);
      if (!matchesReplica && !matchesLegacy) continue;

      try {
        const container = this.docker.getContainer(c.Id);
        if (c.State === 'running') await container.stop();
        await container.remove();
      } catch {}
    }
  }

  async getFunctionStatus(functionName: string): Promise<'running' | 'stopped' | 'error'> {
    const containers = await this.docker.listContainers({ all: true });
    const prefix = `/${CONTAINER_PREFIX}${functionName}-`;
    const legacyName = `/${CONTAINER_PREFIX}${functionName}`;

    const matching = containers.filter(c =>
      c.Names.some(n => n.startsWith(prefix)) || c.Names.some(n => n === legacyName)
    );

    if (matching.length === 0) return 'stopped';
    if (matching.some(c => c.State === 'running')) return 'running';
    if (matching.some(c => c.Status?.includes('Exited (0)'))) return 'stopped';
    return 'error';
  }

  async getFunctionLogs(functionName: string, tail: number = 100): Promise<string> {
    const containers = await this.docker.listContainers({ all: true });
    const prefix = `/${CONTAINER_PREFIX}${functionName}-`;
    const legacyName = `/${CONTAINER_PREFIX}${functionName}`;

    const matching = containers.filter(c =>
      c.Names.some(n => n.startsWith(prefix)) || c.Names.some(n => n === legacyName)
    );

    if (matching.length === 0) throw new Error('No containers found');

    const allLogs: string[] = [];
    for (const c of matching) {
      try {
        const container = this.docker.getContainer(c.Id);
        const name = c.Names[0]?.replace(/^\//, '') ?? c.Id.slice(0, 12);
        const logs = await container.logs({ stdout: true, stderr: true, tail: Math.ceil(tail / matching.length), follow: false });
        allLogs.push(`=== ${name} ===\n${logs.toString()}`);
      } catch {}
    }
    return allLogs.join('\n');
  }

  async getFunctionPort(functionName: string): Promise<number | null> {
    const ports = await this.getFunctionPorts(functionName);
    return ports.length > 0 ? ports[0] : null;
  }

  async listFunctionContainers(): Promise<Array<{ name: string; status: string; id: string }>> {
    const containers = await this.docker.listContainers({ all: true });

    return containers
      .filter((c) => c.Names.some((n) => n.match(new RegExp(`^/${CONTAINER_PREFIX}.+-\\d+$`)) || n.startsWith(`/${CONTAINER_PREFIX}`)))
      .map((c) => ({
        name: c.Names[0]?.replace(/^\//, '') ?? '',
        status: c.State,
        id: c.Id,
      }));
  }
}
