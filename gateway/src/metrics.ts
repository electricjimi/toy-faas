interface FunctionMetrics {
  invocations: number;
  errors: number;
  totalDurationMs: number;
  lastInvokedAt: string | null;
}

const metricsStore = new Map<string, FunctionMetrics>();

export function recordInvocation(functionName: string, durationMs: number, isError: boolean): void {
  const existing = metricsStore.get(functionName) ?? {
    invocations: 0,
    errors: 0,
    totalDurationMs: 0,
    lastInvokedAt: null,
  };

  existing.invocations++;
  if (isError) existing.errors++;
  existing.totalDurationMs += durationMs;
  existing.lastInvokedAt = new Date().toISOString();

  metricsStore.set(functionName, existing);
}

export function getMetrics(): Record<string, FunctionMetrics & { avgDurationMs: number }> {
  const result: Record<string, FunctionMetrics & { avgDurationMs: number }> = {};
  for (const [name, m] of metricsStore) {
    result[name] = {
      ...m,
      avgDurationMs: m.invocations > 0 ? Math.round(m.totalDurationMs / m.invocations) : 0,
    };
  }
  return result;
}

export function resetMetrics(): void {
  metricsStore.clear();
}
