import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

interface FunctionMetrics {
  invocations: number
  errors: number
  totalDurationMs: number
  avgDurationMs: number
  lastInvokedAt: string | null
}

export default function Metrics() {
  const { data: metrics, isLoading, error } = useQuery<Record<string, FunctionMetrics>>({
    queryKey: ['metrics'],
    queryFn: async () => {
      const res = await api.get('/gw/metrics')
      if (!res.ok) throw new Error('Failed to fetch metrics')
      return res.json()
    },
    refetchInterval: 5000,
  })

  if (isLoading) {
    return <div className="loading-container"><div className="spinner" />Loading metrics…</div>
  }

  if (error) {
    return <div className="error-container">Failed to load metrics: {(error as Error).message}</div>
  }

  const entries = Object.entries(metrics ?? {})

  return (
    <>
      <div className="page-header">
        <h2>Metrics</h2>
        <p>Function invocation metrics (auto-refreshes every 5s)</p>
      </div>

      {entries.length === 0 ? (
        <div className="card empty-state">
          <p>No metrics yet. Invoke some endpoints to see data here.</p>
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Function</th>
                <th>Invocations</th>
                <th>Errors</th>
                <th>Error Rate</th>
                <th>Avg Duration</th>
                <th>Last Invoked</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(([name, m]) => (
                <tr key={name}>
                  <td style={{ fontWeight: 500 }}>{name}</td>
                  <td>{m.invocations}</td>
                  <td style={{ color: m.errors > 0 ? '#ef4444' : 'inherit' }}>{m.errors}</td>
                  <td>
                    <span style={{ color: m.errors / m.invocations > 0.1 ? '#ef4444' : '#22c55e' }}>
                      {m.invocations > 0 ? ((m.errors / m.invocations) * 100).toFixed(1) : '0.0'}%
                    </span>
                  </td>
                  <td>{m.avgDurationMs}ms</td>
                  <td style={{ color: '#94a3b8', fontSize: '0.9em' }}>
                    {m.lastInvokedAt ? new Date(m.lastInvokedAt).toLocaleTimeString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
