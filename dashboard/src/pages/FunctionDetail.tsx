import { useState, useMemo, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import CodeMirror from '@uiw/react-codemirror'
import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'

interface FunctionInfo {
  name: string
  runtime: 'node' | 'python'
  description?: string
  status: 'stopped' | 'running' | 'building' | 'error'
  containerId?: string
  directory: string
  resources?: { memoryMB?: number; cpuShares?: number }
  env?: Record<string, string>
  entryPoint?: string
}

interface FileEntry {
  filename: string
  isEntryPoint: boolean
}

export default function FunctionDetail() {
  const { name } = useParams<{ name: string }>()
  const queryClient = useQueryClient()

  const [activeFile, setActiveFile] = useState<string | null>(null)
  const [fileContent, setFileContent] = useState('')
  const [fileSaved, setFileSaved] = useState(false)
  const [depsValue, setDepsValue] = useState('')
  const [depsSaved, setDepsSaved] = useState(false)
  const [envVars, setEnvVars] = useState<Array<{ key: string; value: string }>>([])
  const [envDirty, setEnvDirty] = useState(false)
  const [memoryMB, setMemoryMB] = useState(128)
  const [cpuShares, setCpuShares] = useState(256)
  const [resourcesDirty, setResourcesDirty] = useState(false)
  const [newFileName, setNewFileName] = useState('')
  const [showNewFile, setShowNewFile] = useState(false)

  const { data: fn, isLoading, error } = useQuery<FunctionInfo>({
    queryKey: ['function', name],
    queryFn: async () => {
      const res = await api.get(`/api/functions/${name}`)
      if (!res.ok) throw new Error('Failed to fetch function')
      return res.json()
    },
  })

  const { data: filesData, refetch: refetchFiles } = useQuery<{ files: FileEntry[] }>({
    queryKey: ['files', name],
    queryFn: async () => {
      const res = await api.get(`/api/functions/${name}/files`)
      if (!res.ok) throw new Error('Failed to fetch files')
      return res.json()
    },
    enabled: !!name,
  })

  // Auto-select entry point file on first load
  useEffect(() => {
    if (filesData?.files && !activeFile) {
      const ep = filesData.files.find(f => f.isEntryPoint)
      if (ep) setActiveFile(ep.filename)
      else if (filesData.files.length > 0) setActiveFile(filesData.files[0].filename)
    }
  }, [filesData, activeFile])

  // Load file content when active file changes
  const { data: activeFileData } = useQuery<{ content: string }>({
    queryKey: ['file-content', name, activeFile],
    queryFn: async () => {
      const res = await api.get(`/api/functions/${name}/files/${activeFile}`)
      if (!res.ok) throw new Error('Failed to fetch file')
      return res.json()
    },
    enabled: !!name && !!activeFile,
  })

  useEffect(() => {
    if (activeFileData?.content != null) setFileContent(activeFileData.content)
  }, [activeFileData])

  const { data: depsData } = useQuery<{ dependencies: string }>({
    queryKey: ['deps', name],
    queryFn: async () => {
      const res = await api.get(`/api/functions/${name}/deps`)
      if (!res.ok) throw new Error('Failed to fetch deps')
      return res.json()
    },
    enabled: !!name,
  })

  useEffect(() => {
    if (depsData?.dependencies != null) setDepsValue(depsData.dependencies)
  }, [depsData])

  const { data: envData } = useQuery<{ env: Record<string, string> }>({
    queryKey: ['function-env', name],
    queryFn: async () => {
      const res = await api.get(`/api/functions/${name}/env`)
      if (!res.ok) throw new Error('Failed to fetch env')
      return res.json()
    },
    enabled: !!name,
  })

  useEffect(() => {
    if (envData?.env) {
      setEnvVars(Object.entries(envData.env).map(([key, value]) => ({ key, value })))
      setEnvDirty(false)
    }
  }, [envData])

  useEffect(() => {
    if (fn?.resources) {
      setMemoryMB(fn.resources.memoryMB ?? 128)
      setCpuShares(fn.resources.cpuShares ?? 256)
      setResourcesDirty(false)
    }
  }, [fn])

  const { data: logsData, refetch: refetchLogs } = useQuery<{ logs: string }>({
    queryKey: ['logs', name],
    queryFn: async () => {
      const res = await api.get(`/api/functions/${name}/logs?tail=50`)
      if (!res.ok) throw new Error('Failed to fetch logs')
      return res.json()
    },
    enabled: !!name,
  })

  const deployMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post(`/api/functions/${name}/deploy`)
      if (!res.ok) throw new Error('Deploy failed')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['function', name] })
      queryClient.invalidateQueries({ queryKey: ['functions'] })
    },
  })

  const stopMutation = useMutation({
    mutationFn: async () => {
      const res = await api.delete(`/api/functions/${name}`)
      if (!res.ok) throw new Error('Stop failed')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['function', name] })
      queryClient.invalidateQueries({ queryKey: ['functions'] })
    },
  })

  const saveFileMutation = useMutation({
    mutationFn: async () => {
      if (!activeFile) return
      const res = await api.post(`/api/functions/${name}/files/${activeFile}`, { content: fileContent })
      if (!res.ok) throw new Error('Failed to save file')
      return res.json()
    },
    onSuccess: () => {
      setFileSaved(true)
      setTimeout(() => setFileSaved(false), 2000)
      queryClient.invalidateQueries({ queryKey: ['file-content', name, activeFile] })
    },
  })

  const createFileMutation = useMutation({
    mutationFn: async (filename: string) => {
      const res = await api.post(`/api/functions/${name}/files/${filename}`, { content: '' })
      if (!res.ok) throw new Error('Failed to create file')
      return res.json()
    },
    onSuccess: (_data, filename) => {
      refetchFiles()
      setActiveFile(filename)
      setNewFileName('')
      setShowNewFile(false)
    },
  })

  const deleteFileMutation = useMutation({
    mutationFn: async (filename: string) => {
      const res = await api.delete(`/api/functions/${name}/files/${filename}`)
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to delete file')
      }
      return res.json()
    },
    onSuccess: (_data, filename) => {
      refetchFiles()
      if (activeFile === filename) {
        const remaining = filesData?.files.filter(f => f.filename !== filename)
        setActiveFile(remaining?.[0]?.filename ?? null)
      }
    },
  })

  const setEntryPointMutation = useMutation({
    mutationFn: async (entryPoint: string) => {
      const res = await api.put(`/api/functions/${name}/entrypoint`, { entryPoint })
      if (!res.ok) throw new Error('Failed to set entry point')
      return res.json()
    },
    onSuccess: () => {
      refetchFiles()
      queryClient.invalidateQueries({ queryKey: ['function', name] })
    },
  })

  const saveDepsMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put(`/api/functions/${name}/deps`, { dependencies: depsValue })
      if (!res.ok) throw new Error('Failed to save dependencies')
      return res.json()
    },
    onSuccess: () => {
      setDepsSaved(true)
      setTimeout(() => setDepsSaved(false), 2000)
      queryClient.invalidateQueries({ queryKey: ['deps', name] })
    },
  })

  const saveEnvMutation = useMutation({
    mutationFn: async () => {
      const env: Record<string, string> = {}
      envVars.filter(e => e.key.trim()).forEach(e => { env[e.key] = e.value })
      const res = await api.put(`/api/functions/${name}/env`, { env })
      if (!res.ok) throw new Error('Failed to save env vars')
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['function-env', name] })
      setEnvDirty(false)
    },
  })

  const saveResourcesMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put(`/api/functions/${name}/resources`, { resources: { memoryMB, cpuShares } })
      if (!res.ok) throw new Error('Failed to save resources')
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['function', name] })
      setResourcesDirty(false)
    },
  })

  const langExtension = useMemo(() => {
    if (!activeFile) return javascript()
    return activeFile.endsWith('.py') ? python() : javascript()
  }, [activeFile])

  if (isLoading) {
    return <div className="loading-container"><div className="spinner" />Loading…</div>
  }

  if (error || !fn) {
    return <div className="error-container">Failed to load function details.</div>
  }

  const files = filesData?.files ?? []

  return (
    <>
      <Link to="/" className="back-link">← Back to Functions</Link>

      <div className="page-header">
        <h2>{fn.name}</h2>
        <p>{fn.description || 'No description'}</p>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>Details</h3>
          <div className="btn-group">
            {fn.status !== 'running' && fn.status !== 'building' && (
              <button
                className="btn btn-success"
                disabled={deployMutation.isPending}
                onClick={() => deployMutation.mutate()}
              >
                {deployMutation.isPending ? 'Deploying…' : 'Deploy'}
              </button>
            )}
            {fn.status === 'running' && (
              <button
                className="btn btn-danger"
                disabled={stopMutation.isPending}
                onClick={() => stopMutation.mutate()}
              >
                {stopMutation.isPending ? 'Stopping…' : 'Stop'}
              </button>
            )}
          </div>
        </div>
        <div className="info-grid">
          <div className="info-item">
            <span className="info-label">Runtime</span>
            <span className="info-value">
              <span className="runtime-badge">{fn.runtime === 'node' ? '⬢' : '🐍'} {fn.runtime}</span>
            </span>
          </div>
          <div className="info-item">
            <span className="info-label">Status</span>
            <span className="info-value">
              <span className={`status-badge status-${fn.status}`}>{fn.status}</span>
            </span>
          </div>
          <div className="info-item">
            <span className="info-label">Entry Point</span>
            <span className="info-value" style={{ fontFamily: 'monospace' }}>
              {fn.entryPoint || (fn.runtime === 'node' ? 'handler.js' : 'handler.py')}
            </span>
          </div>
          <div className="info-item">
            <span className="info-label">Files</span>
            <span className="info-value">{files.length}</span>
          </div>
        </div>
      </div>

      {/* Multi-file editor */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <h3>Source Files</h3>
          <div className="btn-group">
            {fileSaved && <span className="save-feedback">✓ Saved!</span>}
            <button
              className="btn btn-outline btn-sm"
              onClick={() => setShowNewFile(true)}
            >
              + New File
            </button>
            <button
              className="btn btn-primary btn-sm"
              disabled={!activeFile || saveFileMutation.isPending}
              onClick={() => saveFileMutation.mutate()}
            >
              {saveFileMutation.isPending ? 'Saving…' : 'Save File'}
            </button>
          </div>
        </div>

        {/* File tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid #334155', overflowX: 'auto' }}>
          {files.map(f => (
            <div
              key={f.filename}
              style={{
                padding: '8px 16px',
                cursor: 'pointer',
                borderBottom: activeFile === f.filename ? '2px solid #3b82f6' : '2px solid transparent',
                background: activeFile === f.filename ? '#1e293b' : 'transparent',
                color: activeFile === f.filename ? '#e2e8f0' : '#94a3b8',
                fontFamily: 'monospace',
                fontSize: '0.85em',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
              }}
              onClick={() => setActiveFile(f.filename)}
            >
              {f.isEntryPoint && <span title="Entry point" style={{ color: '#22c55e' }}>●</span>}
              {f.filename}
              {!f.isEntryPoint && (
                <span
                  title="Set as entry point"
                  style={{ cursor: 'pointer', opacity: 0.5, fontSize: '0.8em' }}
                  onClick={(e) => { e.stopPropagation(); setEntryPointMutation.mutate(f.filename) }}
                >
                  ◎
                </span>
              )}
              {!f.isEntryPoint && (
                <span
                  title="Delete file"
                  style={{ cursor: 'pointer', opacity: 0.5, marginLeft: 4 }}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (confirm(`Delete ${f.filename}?`)) deleteFileMutation.mutate(f.filename)
                  }}
                >
                  ×
                </span>
              )}
            </div>
          ))}
        </div>

        {/* New file input */}
        {showNewFile && (
          <div style={{ padding: '8px 16px', display: 'flex', gap: '8px', borderBottom: '1px solid #334155' }}>
            <input
              type="text"
              placeholder="filename.js"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && newFileName) createFileMutation.mutate(newFileName) }}
              style={{ flex: 1, fontFamily: 'monospace', fontSize: '0.85em' }}
              autoFocus
            />
            <button className="btn btn-primary btn-sm" disabled={!newFileName} onClick={() => createFileMutation.mutate(newFileName)}>
              Add
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => { setShowNewFile(false); setNewFileName('') }}>
              Cancel
            </button>
          </div>
        )}

        {/* Code editor */}
        <div className="code-editor-wrapper">
          <CodeMirror
            value={fileContent}
            onChange={setFileContent}
            extensions={[langExtension]}
            theme="dark"
            minHeight="300px"
          />
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <h3>
            Dependencies
            <span className="section-subtitle">
              {fn.runtime === 'node' ? 'package.json' : 'requirements.txt'}
            </span>
          </h3>
          <div className="btn-group">
            {depsSaved && <span className="save-feedback">✓ Saved!</span>}
            <button
              className="btn btn-primary btn-sm"
              disabled={saveDepsMutation.isPending}
              onClick={() => saveDepsMutation.mutate()}
            >
              {saveDepsMutation.isPending ? 'Saving…' : 'Save Dependencies'}
            </button>
          </div>
        </div>
        <textarea
          className="deps-textarea"
          value={depsValue}
          onChange={(e) => setDepsValue(e.target.value)}
        />
      </div>

      {/* Environment Variables */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <h3>Environment Variables</h3>
          <button
            className="btn btn-primary btn-sm"
            disabled={!envDirty || saveEnvMutation.isPending}
            onClick={() => saveEnvMutation.mutate()}
          >
            {saveEnvMutation.isPending ? 'Saving…' : 'Save Env'}
          </button>
        </div>
        <div style={{ padding: '16px' }}>
          {envVars.map((env, i) => (
            <div key={i} style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
              <input
                placeholder="KEY"
                value={env.key}
                onChange={(e) => {
                  const updated = [...envVars]
                  updated[i] = { ...env, key: e.target.value }
                  setEnvVars(updated)
                  setEnvDirty(true)
                }}
                style={{ flex: 1, fontFamily: 'monospace' }}
              />
              <input
                placeholder="value"
                value={env.value}
                onChange={(e) => {
                  const updated = [...envVars]
                  updated[i] = { ...env, value: e.target.value }
                  setEnvVars(updated)
                  setEnvDirty(true)
                }}
                style={{ flex: 2, fontFamily: 'monospace' }}
              />
              <button className="btn btn-danger btn-sm" onClick={() => {
                setEnvVars(envVars.filter((_, idx) => idx !== i))
                setEnvDirty(true)
              }}>×</button>
            </div>
          ))}
          <button className="btn btn-outline btn-sm" onClick={() => {
            setEnvVars([...envVars, { key: '', value: '' }])
            setEnvDirty(true)
          }}>+ Add Variable</button>
        </div>
      </div>

      {/* Resource Limits */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <h3>Resource Limits</h3>
          <button
            className="btn btn-primary btn-sm"
            disabled={!resourcesDirty || saveResourcesMutation.isPending}
            onClick={() => saveResourcesMutation.mutate()}
          >
            {saveResourcesMutation.isPending ? 'Saving…' : 'Save Resources'}
          </button>
        </div>
        <div className="form-row" style={{ padding: '16px' }}>
          <div className="form-group">
            <label>Memory</label>
            <select value={memoryMB} onChange={(e) => { setMemoryMB(Number(e.target.value)); setResourcesDirty(true) }}>
              {[64, 128, 256, 512, 1024].map(m => (
                <option key={m} value={m}>{m} MB</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>CPU Shares</label>
            <select value={cpuShares} onChange={(e) => { setCpuShares(Number(e.target.value)); setResourcesDirty(true) }}>
              {[128, 256, 512, 1024].map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <p style={{ padding: '0 16px 16px', color: '#94a3b8', fontSize: '0.85em', margin: 0 }}>
          Changes take effect on next deploy.
        </p>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <h3>Logs</h3>
          <button className="btn btn-outline btn-sm" onClick={() => refetchLogs()}>
            Refresh Logs
          </button>
        </div>
        <div className="logs-container">
          {logsData?.logs || ''}
        </div>
      </div>
    </>
  )
}
