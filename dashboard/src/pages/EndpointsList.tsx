import React, { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import TryItPanel from '../components/TryItPanel'

interface Endpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  path: string
  function: string
}

interface FunctionInfo {
  name: string
  status: 'stopped' | 'running' | 'building' | 'error'
}

const METHODS: Endpoint['method'][] = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']
const GATEWAY_ORIGIN = window.location.protocol + '//' + window.location.hostname + ':3000'

export default function EndpointsList() {
  const queryClient = useQueryClient()
  const [endpoints, setEndpoints] = useState<Endpoint[]>([])
  const [hasChanges, setHasChanges] = useState(false)

  const [tryItIndex, setTryItIndex] = useState<number | null>(null)

  const [newMethod, setNewMethod] = useState<Endpoint['method']>('GET')
  const [newPath, setNewPath] = useState('')
  const [newFunction, setNewFunction] = useState('')

  const { data, isLoading, error } = useQuery<{ endpoints: Endpoint[] }>({
    queryKey: ['endpoints'],
    queryFn: async () => {
      const res = await api.get('/api/endpoints')
      if (!res.ok) throw new Error('Failed to fetch endpoints')
      return res.json()
    },
  })

  const { data: functions } = useQuery<FunctionInfo[]>({
    queryKey: ['functions'],
    queryFn: async () => {
      const res = await api.get('/api/functions')
      if (!res.ok) throw new Error('Failed to fetch functions')
      return res.json()
    },
  })

  const functionStatusMap= new Map(
    (functions ?? []).map((f) => [f.name, f.status])
  )

  useEffect(() => {
    if (data?.endpoints) {
      setEndpoints(data.endpoints)
      setHasChanges(false)
    }
  }, [data])

  const saveMutation = useMutation({
    mutationFn: async (eps: Endpoint[]) => {
      const res = await api.put('/api/endpoints', { endpoints: eps })
      if (!res.ok) throw new Error('Failed to save endpoints')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['endpoints'] })
      setHasChanges(false)
    },
  })

  const deployMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await api.post(`/api/functions/${name}/deploy`)
      if (!res.ok) throw new Error('Deploy failed')
      return res.json()
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['functions'] }),
  })

  const stopMutation = useMutation({
    mutationFn: async (name: string) => {
      const res = await api.delete(`/api/functions/${name}`)
      if (!res.ok) throw new Error('Stop failed')
      return res.json()
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['functions'] }),
  })

  const addEndpoint = () => {
    if (!newPath.trim() || !newFunction.trim()) return
    const updated = [...endpoints, { method: newMethod, path: newPath.trim(), function: newFunction.trim() }]
    setEndpoints(updated)
    setHasChanges(true)
    setNewPath('')
    setNewFunction('')
  }

  const removeEndpoint = (index: number) => {
    const updated = endpoints.filter((_, i) => i !== index)
    setEndpoints(updated)
    setHasChanges(true)
  }

  if (isLoading) {
    return <div className="loading-container"><div className="spinner" />Loading endpoints…</div>
  }

  if (error) {
    return <div className="error-container">Failed to load endpoints: {(error as Error).message}</div>
  }

  return (
    <>
      <div className="page-header">
        <h2>Endpoints</h2>
        <p>Configure API routing to your functions</p>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Add Endpoint</h3>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Method</label>
            <select value={newMethod} onChange={(e) => setNewMethod(e.target.value as Endpoint['method'])}>
              {METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label>Path</label>
            <input
              type="text"
              placeholder="/api/hello"
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addEndpoint()}
            />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label>Function</label>
            <select value={newFunction} onChange={(e) => setNewFunction(e.target.value)}>
              <option value="">Select a function…</option>
              {(functions ?? []).map((f) => (
                <option key={f.name} value={f.name}>{f.name}</option>
              ))}
            </select>
          </div>
          <button className="btn btn-primary" onClick={addEndpoint}>Add</button>
        </div>
      </div>

      <div className="table-container" style={{ marginTop: 16 }}>
        <div className="card-header" style={{ padding: '12px 16px' }}>
          <div className="toolbar">
            <h3>Routes</h3>
            {hasChanges && <span className="unsaved-badge">● Unsaved changes</span>}
          </div>
          <button
            className="btn btn-primary btn-sm"
            disabled={!hasChanges || saveMutation.isPending}
            onClick={() => saveMutation.mutate(endpoints)}
          >
            {saveMutation.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
        {endpoints.length === 0 ? (
          <div className="empty-state">
            <p>No endpoints configured yet.</p>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Method</th>
                <th>Path</th>
                <th>URL</th>
                <th>Function</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {endpoints.map((ep, i) => {
                const status = functionStatusMap.get(ep.function) ?? 'stopped'
                const fullUrl = `${GATEWAY_ORIGIN}${ep.path}`
                return (
                  <React.Fragment key={i}>
                  <tr>
                    <td><span className={`method-badge method-${ep.method}`}>{ep.method}</span></td>
                    <td><code>{ep.path}</code></td>
                    <td>
                      <code style={{ fontSize: '0.85em', userSelect: 'all', cursor: 'pointer' }}
                        title="Click to select, then copy">{fullUrl}</code>
                    </td>
                    <td>
                      <select
                        value={ep.function}
                        onChange={(e) => {
                          const updated = [...endpoints]
                          updated[i] = { ...ep, function: e.target.value }
                          setEndpoints(updated)
                          setHasChanges(true)
                        }}
                      >
                        <option value={ep.function}>{ep.function}</option>
                        {(functions ?? [])
                          .filter((f) => f.name !== ep.function)
                          .map((f) => (
                            <option key={f.name} value={f.name}>{f.name}</option>
                          ))}
                      </select>
                    </td>
                    <td><span className={`status-badge status-${status}`}>{status}</span></td>
                    <td>
                      <div className="btn-group">
                        {status !== 'running' && status !== 'building' && (
                          <button
                            className="btn btn-success btn-sm"
                            disabled={deployMutation.isPending}
                            onClick={() => deployMutation.mutate(ep.function)}
                          >
                            {deployMutation.isPending && deployMutation.variables === ep.function
                              ? 'Deploying…'
                              : 'Deploy'}
                          </button>
                        )}
                        {status === 'running' && (
                          <button
                            className="btn btn-danger btn-sm"
                            disabled={stopMutation.isPending}
                            onClick={() => stopMutation.mutate(ep.function)}
                          >
                            {stopMutation.isPending && stopMutation.variables === ep.function
                              ? 'Stopping…'
                              : 'Stop'}
                          </button>
                        )}
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => setTryItIndex(tryItIndex === i ? null : i)}
                        >
                          {tryItIndex === i ? 'Close' : 'Try'}
                        </button>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => removeEndpoint(i)}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                  {tryItIndex === i && (
                    <tr>
                      <td colSpan={6} style={{ padding: '0 16px 16px' }}>
                        <TryItPanel method={ep.method} url={fullUrl} />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}
