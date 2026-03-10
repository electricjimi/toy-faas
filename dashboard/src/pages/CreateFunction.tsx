import { useState, useMemo } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { api } from '../lib/api'
import CodeMirror from '@uiw/react-codemirror'
import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'

const NODE_TEMPLATE = `module.exports = async function handler(ctx) {
  const name = ctx.query.name || 'World';
  return {
    statusCode: 200,
    body: { message: \`Hello, \${name}!\` }
  };
};`

const PYTHON_TEMPLATE = `def handler(ctx):
    name = ctx.get("query", {}).get("name", "World")
    return {
        "statusCode": 200,
        "body": {"message": f"Hello, {name}!"}
    }`

const NODE_DEPS = `{
  "name": "function",
  "version": "1.0.0",
  "dependencies": {}
}`

const PYTHON_DEPS = `# Add pip packages here, one per line\n`

type Runtime = 'node' | 'python'

interface FileTab {
  filename: string
  content: string
  isEntryPoint: boolean
}

export default function CreateFunction() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [runtime, setRuntime] = useState<Runtime>('node')
  const [description, setDescription] = useState('')
  const [deps, setDeps] = useState(NODE_DEPS)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [nameError, setNameError] = useState('')
  const [multiFile, setMultiFile] = useState(false)

  // Single-file mode
  const [code, setCode] = useState(NODE_TEMPLATE)

  // Multi-file mode
  const [files, setFiles] = useState<FileTab[]>([
    { filename: 'handler.js', content: NODE_TEMPLATE, isEntryPoint: true }
  ])
  const [activeFileIdx, setActiveFileIdx] = useState(0)
  const [newFileName, setNewFileName] = useState('')
  const [showNewFile, setShowNewFile] = useState(false)

  const activeFile = files[activeFileIdx] || files[0]

  const langExtension = useMemo(() => {
    if (multiFile && activeFile) {
      return activeFile.filename.endsWith('.py') ? python() : javascript()
    }
    return runtime === 'node' ? javascript() : python()
  }, [runtime, multiFile, activeFile])

  const handleRuntimeChange = (newRuntime: Runtime) => {
    setRuntime(newRuntime)
    const defaultFile = newRuntime === 'node' ? 'handler.js' : 'handler.py'
    const defaultCode = newRuntime === 'node' ? NODE_TEMPLATE : PYTHON_TEMPLATE
    setCode(defaultCode)
    setDeps(newRuntime === 'node' ? NODE_DEPS : PYTHON_DEPS)
    setFiles([{ filename: defaultFile, content: defaultCode, isEntryPoint: true }])
    setActiveFileIdx(0)
  }

  const validateName = (value: string) => {
    if (value && !/^[a-zA-Z0-9-]+$/.test(value)) {
      setNameError('Only alphanumeric characters and hyphens allowed')
    } else {
      setNameError('')
    }
  }

  const addFile = () => {
    if (!newFileName) return
    setFiles([...files, { filename: newFileName, content: '', isEntryPoint: false }])
    setActiveFileIdx(files.length)
    setNewFileName('')
    setShowNewFile(false)
  }

  const removeFile = (idx: number) => {
    if (files[idx].isEntryPoint) return
    const updated = files.filter((_, i) => i !== idx)
    setFiles(updated)
    if (activeFileIdx >= updated.length) setActiveFileIdx(updated.length - 1)
  }

  const setEntryPoint = (idx: number) => {
    setFiles(files.map((f, i) => ({ ...f, isEntryPoint: i === idx })))
  }

  const updateFileContent = (content: string) => {
    const updated = [...files]
    updated[activeFileIdx] = { ...updated[activeFileIdx], content }
    setFiles(updated)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || nameError) return

    setSubmitting(true)
    setError('')

    try {
      let body: Record<string, unknown>

      if (multiFile) {
        const entryFile = files.find(f => f.isEntryPoint)!
        const additionalFiles = files
          .filter(f => !f.isEntryPoint)
          .map(f => ({ filename: f.filename, content: f.content }))

        body = {
          name, runtime, description,
          code: entryFile.content,
          dependencies: deps,
          entryPoint: entryFile.filename,
          files: additionalFiles,
        }
      } else {
        body = { name, runtime, description, code, dependencies: deps }
      }

      const res = await api.post('/api/functions', body)

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || `Failed to create function (${res.status})`)
      }

      navigate(`/functions/${name}`)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Link to="/" className="back-link">← Back to Functions</Link>

      <div className="page-header">
        <h2>Create Function</h2>
        <p>Define a new serverless function</p>
      </div>

      <form className="create-form" onSubmit={handleSubmit}>
        <div className="card">
          <div className="card-header">
            <h3>Configuration</h3>
          </div>

          <div className="form-group">
            <label>Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                validateName(e.target.value)
              }}
              placeholder="my-function"
              required
            />
            {nameError && (
              <span style={{ color: '#ef4444', fontSize: 12 }}>{nameError}</span>
            )}
          </div>

          <div className="form-group">
            <label>Runtime</label>
            <select
              value={runtime}
              onChange={(e) => handleRuntimeChange(e.target.value as Runtime)}
            >
              <option value="node">⬢ Node.js</option>
              <option value="python">🐍 Python</option>
            </select>
          </div>

          <div className="form-group">
            <label>Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description"
            />
          </div>

          <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              id="multi-file"
              checked={multiFile}
              onChange={(e) => setMultiFile(e.target.checked)}
              style={{ width: 'auto' }}
            />
            <label htmlFor="multi-file" style={{ margin: 0 }}>Multi-file function</label>
          </div>
        </div>

        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-header">
            <h3>Source Code</h3>
            {multiFile && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowNewFile(true)}>
                + New File
              </button>
            )}
          </div>

          {multiFile && (
            <>
              {/* File tabs */}
              <div style={{ display: 'flex', borderBottom: '1px solid #334155', overflowX: 'auto' }}>
                {files.map((f, i) => (
                  <div
                    key={f.filename}
                    style={{
                      padding: '8px 16px',
                      cursor: 'pointer',
                      borderBottom: activeFileIdx === i ? '2px solid #3b82f6' : '2px solid transparent',
                      background: activeFileIdx === i ? '#1e293b' : 'transparent',
                      color: activeFileIdx === i ? '#e2e8f0' : '#94a3b8',
                      fontFamily: 'monospace',
                      fontSize: '0.85em',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      whiteSpace: 'nowrap',
                    }}
                    onClick={() => setActiveFileIdx(i)}
                  >
                    {f.isEntryPoint && <span title="Entry point" style={{ color: '#22c55e' }}>●</span>}
                    {f.filename}
                    {!f.isEntryPoint && (
                      <span
                        title="Set as entry point"
                        style={{ cursor: 'pointer', opacity: 0.5, fontSize: '0.8em' }}
                        onClick={(e) => { e.stopPropagation(); setEntryPoint(i) }}
                      >
                        ◎
                      </span>
                    )}
                    {!f.isEntryPoint && (
                      <span
                        title="Remove file"
                        style={{ cursor: 'pointer', opacity: 0.5, marginLeft: 4 }}
                        onClick={(e) => { e.stopPropagation(); removeFile(i) }}
                      >
                        ×
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {showNewFile && (
                <div style={{ padding: '8px 16px', display: 'flex', gap: '8px', borderBottom: '1px solid #334155' }}>
                  <input
                    type="text"
                    placeholder={runtime === 'node' ? 'utils.js' : 'utils.py'}
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addFile() } }}
                    style={{ flex: 1, fontFamily: 'monospace', fontSize: '0.85em' }}
                    autoFocus
                  />
                  <button type="button" className="btn btn-primary btn-sm" disabled={!newFileName} onClick={addFile}>
                    Add
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => { setShowNewFile(false); setNewFileName('') }}>
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}

          {!multiFile && (
            <div style={{ padding: '0 16px 8px', color: '#94a3b8', fontSize: '0.85em' }}>
              {runtime === 'node' ? 'handler.js' : 'handler.py'}
            </div>
          )}

          <div className="code-editor-wrapper">
            <CodeMirror
              value={multiFile ? activeFile?.content ?? '' : code}
              onChange={multiFile ? updateFileContent : setCode}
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
                {runtime === 'node' ? 'package.json' : 'requirements.txt'}
              </span>
            </h3>
          </div>
          <textarea
            className="deps-textarea"
            value={deps}
            onChange={(e) => setDeps(e.target.value)}
            placeholder={
              runtime === 'node'
                ? 'Enter package.json contents'
                : 'One pip package per line, e.g.\nrequests\nnumpy==1.24.0'
            }
          />
        </div>

        {error && (
          <div style={{ color: '#ef4444', marginTop: 12, fontSize: 14 }}>{error}</div>
        )}

        <div style={{ marginTop: 16 }}>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || !name || !!nameError}
          >
            {submitting ? 'Creating…' : 'Create Function'}
          </button>
        </div>
      </form>
    </>
  )
}
