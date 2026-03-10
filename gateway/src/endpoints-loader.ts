import fs from 'node:fs';
import yaml from 'js-yaml';
import type { EndpointsFile } from './types.js';

export function loadEndpoints(filePath: string): EndpointsFile {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const parsed = yaml.load(content) as EndpointsFile | null;
    return parsed?.endpoints ? parsed : { endpoints: [] };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      console.warn(`Endpoints file not found: ${filePath}`);
      return { endpoints: [] };
    }
    throw err;
  }
}

export function watchEndpoints(
  filePath: string,
  onChange: (endpoints: EndpointsFile) => void,
): void {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  fs.watch(filePath, { persistent: false }, () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      try {
        const endpoints = loadEndpoints(filePath);
        onChange(endpoints);
      } catch (err) {
        console.error('Failed to reload endpoints:', err);
      }
    }, 100);
  });
}
