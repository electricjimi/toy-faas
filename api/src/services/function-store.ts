import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import type { DockerService } from './docker.js';
import type { FunctionConfig, FunctionInfo, ResourceConfig } from '../types.js';

export class FunctionStore {
  constructor(private functionsDir: string) {}

  async listFunctions(dockerService: DockerService): Promise<FunctionInfo[]> {
    if (!fs.existsSync(this.functionsDir)) {
      return [];
    }

    const entries = fs.readdirSync(this.functionsDir, { withFileTypes: true });
    const functions: FunctionInfo[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const config = await this.getFunctionConfig(entry.name);
      if (!config) continue;

      const status = await dockerService.getFunctionStatus(config.name);
      const dir = path.join(this.functionsDir, entry.name);

      functions.push({
        ...config,
        status,
        directory: dir,
      });
    }

    return functions;
  }

  async getFunction(name: string, dockerService: DockerService): Promise<FunctionInfo | null> {
    const config = await this.getFunctionConfig(name);
    if (!config) return null;

    const status = await dockerService.getFunctionStatus(name);
    const dir = path.join(this.functionsDir, name);

    return {
      ...config,
      status,
      directory: dir,
    };
  }

  async getFunctionDir(name: string): Promise<string | null> {
    const dir = path.join(this.functionsDir, name);
    if (!fs.existsSync(dir)) return null;
    return dir;
  }

  async getFunctionConfig(name: string): Promise<FunctionConfig | null> {
    const configPath = path.join(this.functionsDir, name, 'function.yaml');

    if (!fs.existsSync(configPath)) return null;

    const content = fs.readFileSync(configPath, 'utf-8');
    const config = yaml.load(content) as FunctionConfig;

    return config;
  }

  async createFunction(
    name: string,
    runtime: 'node' | 'python',
    description?: string,
    code?: string,
    dependencies?: string,
    entryPoint?: string,
    additionalFiles?: Array<{ filename: string; content: string }>,
  ): Promise<void> {
    const dir = path.join(this.functionsDir, name);
    if (fs.existsSync(dir)) {
      throw new Error(`Function '${name}' already exists`);
    }

    fs.mkdirSync(dir, { recursive: true });

    const defaultHandler = runtime === 'node' ? 'handler.js' : 'handler.py';
    const ep = entryPoint || defaultHandler;

    const config: FunctionConfig = {
      name,
      runtime,
      ...(description && { description }),
      ...(ep !== defaultHandler && { entryPoint: ep }),
    };
    fs.writeFileSync(path.join(dir, 'function.yaml'), yaml.dump(config), 'utf-8');

    const defaultCode =
      runtime === 'node'
        ? `module.exports = async function handler(ctx) {\n  return { statusCode: 200, body: { message: 'Hello from ${name}' } };\n};`
        : `def handler(ctx):\n    return {"statusCode": 200, "body": {"message": "Hello from ${name}"}}`;

    fs.writeFileSync(path.join(dir, ep), code ?? defaultCode, 'utf-8');

    if (dependencies) {
      if (runtime === 'node') {
        const parsed = JSON.parse(dependencies);
        fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(parsed, null, 2), 'utf-8');
      } else {
        fs.writeFileSync(path.join(dir, 'requirements.txt'), dependencies, 'utf-8');
      }
    }

    if (additionalFiles) {
      for (const file of additionalFiles) {
        const filePath = path.join(dir, file.filename);
        const fileDir = path.dirname(filePath);
        if (!fs.existsSync(fileDir)) fs.mkdirSync(fileDir, { recursive: true });
        fs.writeFileSync(filePath, file.content, 'utf-8');
      }
    }
  }

  async getFunctionCode(name: string): Promise<{ code: string; filename: string }> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const defaultFile = config.runtime === 'node' ? 'handler.js' : 'handler.py';
    const filename = config.entryPoint || defaultFile;
    const filePath = path.join(this.functionsDir, name, filename);
    const code = fs.readFileSync(filePath, 'utf-8');
    return { code, filename };
  }

  async updateFunctionCode(name: string, code: string): Promise<void> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const defaultFile = config.runtime === 'node' ? 'handler.js' : 'handler.py';
    const filename = config.entryPoint || defaultFile;
    fs.writeFileSync(path.join(this.functionsDir, name, filename), code, 'utf-8');
  }

  async getFunctionDeps(name: string): Promise<{ dependencies: string; filename: string }> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const filename = config.runtime === 'node' ? 'package.json' : 'requirements.txt';
    const filePath = path.join(this.functionsDir, name, filename);

    let dependencies = '';
    if (fs.existsSync(filePath)) {
      dependencies = fs.readFileSync(filePath, 'utf-8');
    }
    return { dependencies, filename };
  }

  async updateFunctionDeps(name: string, deps: string): Promise<void> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const filename = config.runtime === 'node' ? 'package.json' : 'requirements.txt';
    fs.writeFileSync(path.join(this.functionsDir, name, filename), deps, 'utf-8');
  }

  async updateFunctionEnv(name: string, env: Record<string, string>): Promise<void> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const updated = { ...config, env };
    const configPath = path.join(this.functionsDir, name, 'function.yaml');
    fs.writeFileSync(configPath, yaml.dump(updated), 'utf-8');
  }

  async updateFunctionResources(name: string, resources: ResourceConfig): Promise<void> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const updated = { ...config, resources };
    const configPath = path.join(this.functionsDir, name, 'function.yaml');
    fs.writeFileSync(configPath, yaml.dump(updated), 'utf-8');
  }

  // Multi-file management

  private readonly META_FILES = new Set(['function.yaml', 'package.json', 'requirements.txt', 'node_modules']);

  async getFunctionFiles(name: string): Promise<Array<{ filename: string; isEntryPoint: boolean }>> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const dir = path.join(this.functionsDir, name);
    const defaultEp = config.runtime === 'node' ? 'handler.js' : 'handler.py';
    const entryPoint = config.entryPoint || defaultEp;

    const files: Array<{ filename: string; isEntryPoint: boolean }> = [];
    const walk = (currentDir: string, prefix: string) => {
      const entries = fs.readdirSync(currentDir, { withFileTypes: true });
      for (const entry of entries) {
        if (this.META_FILES.has(entry.name)) continue;
        if (entry.name.startsWith('.')) continue;
        const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          walk(path.join(currentDir, entry.name), relPath);
        } else {
          files.push({ filename: relPath, isEntryPoint: relPath === entryPoint });
        }
      }
    };
    walk(dir, '');
    return files;
  }

  async getFile(name: string, filename: string): Promise<string> {
    const dir = path.join(this.functionsDir, name);
    if (!fs.existsSync(dir)) throw new Error(`Function '${name}' not found`);

    const filePath = path.join(dir, filename);
    if (!filePath.startsWith(dir)) throw new Error('Invalid file path');
    if (!fs.existsSync(filePath)) throw new Error(`File '${filename}' not found`);

    return fs.readFileSync(filePath, 'utf-8');
  }

  async writeFile(name: string, filename: string, content: string): Promise<void> {
    const dir = path.join(this.functionsDir, name);
    if (!fs.existsSync(dir)) throw new Error(`Function '${name}' not found`);

    if (this.META_FILES.has(filename)) {
      throw new Error(`Cannot write meta file '${filename}' via this endpoint`);
    }

    const filePath = path.join(dir, filename);
    if (!filePath.startsWith(dir)) throw new Error('Invalid file path');

    const fileDir = path.dirname(filePath);
    if (!fs.existsSync(fileDir)) fs.mkdirSync(fileDir, { recursive: true });

    fs.writeFileSync(filePath, content, 'utf-8');
  }

  async deleteFile(name: string, filename: string): Promise<void> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const defaultEp = config.runtime === 'node' ? 'handler.js' : 'handler.py';
    const entryPoint = config.entryPoint || defaultEp;
    if (filename === entryPoint) {
      throw new Error('Cannot delete the entry point file');
    }

    const dir = path.join(this.functionsDir, name);
    const filePath = path.join(dir, filename);
    if (!filePath.startsWith(dir)) throw new Error('Invalid file path');
    if (!fs.existsSync(filePath)) throw new Error(`File '${filename}' not found`);

    fs.unlinkSync(filePath);
  }

  async setEntryPoint(name: string, entryPoint: string): Promise<void> {
    const config = await this.getFunctionConfig(name);
    if (!config) throw new Error(`Function '${name}' not found`);

    const dir = path.join(this.functionsDir, name);
    const filePath = path.join(dir, entryPoint);
    if (!fs.existsSync(filePath)) {
      throw new Error(`File '${entryPoint}' does not exist`);
    }

    const updated = { ...config, entryPoint };
    const configPath = path.join(this.functionsDir, name, 'function.yaml');
    fs.writeFileSync(configPath, yaml.dump(updated), 'utf-8');
  }
}
