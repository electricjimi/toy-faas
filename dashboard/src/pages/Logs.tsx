import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'

interface FunctionInfo {
  name: string
  runtime: 'node' | 'python'
  status: string
}

const TAIL_OPTIONS = [50, 100, 200, 500]

export default function Logs() {
  const [selectedFn, setSelectedFn] = useState('')
  const [tailLines, setTailLines] = useState(200)
  const [autoRefresh, setAutoRefresh] = useState(false)

  const { data: functions } = useQuery<FunctionInfo[]>({
    queryKey: ['functions'],
    queryFn: async () => {
      const res = await api.get('/api/functions')
      if (!res.ok) throw new Error('Failed to fetch functions')
      return res.json()
    },
  })

  const { data: logsData, refetch, isFetching } = useQuery<{ logs: string }>({
    queryKey: ['logs', selectedFn, tailLines],
    queryFn: async () => {
      const res = await api.get(`/api/functions/${selectedFn}/logs?tail=${tailLines}`)
      if (!res.ok) throw new Error('Failed to fetch logs')
      return res.json()
    },
    enabled: !!selectedFn,
  })

  useEffect(() => {
    if (!autoRefresh || !selectedFn) return
    const interval = setInterval(() => refetch(), 3000)
    return () => clearInterval(interval)
  }, [autoRefresh, selectedFn, refetch])

  // Auto-select first function when list loads
  useEffect(() => {
    if (functions?.length && !selectedFn) {
      setSelectedFn(functions[0].name)
    }
  }, [functions, selectedFn])

  return (
    <>
      <div className="page-header">
        <h2>Logs</h2>
        <p>View function execution logs</p>
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="form-group">
            <label>Function</label>
            <select value={selectedFn} onChange={(e) => setSelectedFn(e.target.value)}>
              <option value="">Select a function…</option>
              {functions?.map((fn) => (
                <option key={fn.name} value={fn.name}>{fn.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Tail Lines</label>
            <select value={tailLines} onChange={(e) => setTailLines(Number(e.target.value))}>
              {TAIL_OPTIONS.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>

          <div className="toolbar-right">
            <label className="toggle-label">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
              />
              Auto-refresh (3s)
            </label>

            <button
              className="btn btn-outline btn-sm"
              onClick={() => refetch()}
              disabled={!selectedFn || isFetching}
            >
              {isFetching ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      <div className="logs-container" style={{ marginTop: 16 }}>
        {!selectedFn
          ? 'Select a function to view logs'
          : logsData?.logs || ''}
      </div>
    </>
  )
}
