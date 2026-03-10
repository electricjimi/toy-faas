const roundRobinCounters = new Map<string, number>();

export function getNextIndex(functionName: string, totalReplicas: number): number {
  if (totalReplicas <= 0) return 0;
  const current = roundRobinCounters.get(functionName) ?? 0;
  const next = (current + 1) % totalReplicas;
  roundRobinCounters.set(functionName, next);
  return current;
}

export function resetCounter(functionName: string): void {
  roundRobinCounters.delete(functionName);
}
