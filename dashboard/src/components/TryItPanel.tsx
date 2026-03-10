import { useState } from 'react'
import { api } from '../lib/api'

interface TryItPanelProps {
  method: string
  url: string
}

export default function TryItPanel({ method, url }: TryItPanelProps) {
  const [queryParams, setQueryParams] = useState<Array<{ key: string; value: string }>>([{ key: '', value: '' }])
  const [body, setBody] = useState('')
  const [response, setResponse] = useState<{ status: number; body: string; duration: number } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const showBody = ['POST', 'PUT', 'PATCH'].includes(method)

  const addParam = () => setQueryParams([...queryParams, { key: '', value: '' }])

  const updateParam = (index: number, field: 'key' | 'value', val: string) => {
    const updated = [...queryParams]
    updated[index] = { ...updated[index], [field]: val }
    setQueryParams(updated)
  }

  const removeParam = (index: number) => {
    setQueryParams(queryParams.filter((_, i) => i !== index))
  }

  const sendRequest = async () => {
    setLoading(true)
    setError('')
    setResponse(null)

    try {
      const params = queryParams.filter(p => p.key.trim())
      const qs = params.length > 0
        ? '?' + params.map(p => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`).join('&')
        : ''

      const targetUrl = `/gw${new URL(url).pathname}${qs}`
      const start = Date.now()

      let res: Response
      if (showBody && body.trim()) {
        res = await api.post(targetUrl, JSON.parse(body))
      } else {
        res = await fetch(targetUrl, { method })
      }

      const duration = Date.now() - start
      const text = await res.text()
      let formatted = text
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2)
      } catch {}

      setResponse({ status: res.status, body: formatted, duration })
    } catch (err: any) {
      setError(err.message || 'Request failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ padding: '16px', background: '#0f172a', borderRadius: '8px', marginTop: '8px' }}>
      <div style={{ marginBottom: '12px' }}>
        <label style={{ color: '#94a3b8', fontSize: '0.85em', display: 'block', marginBottom: '4px' }}>Query Parameters</label>
        {queryParams.map((p, i) => (
          <div key={i} style={{ display: 'flex', gap: '8px', marginBottom: '4px' }}>
            <input
              placeholder="key"
              value={p.key}
              onChange={(e) => updateParam(i, 'key', e.target.value)}
              style={{ flex: 1, fontSize: '0.85em' }}
            />
            <input
              placeholder="value"
              value={p.value}
              onChange={(e) => updateParam(i, 'value', e.target.value)}
              style={{ flex: 1, fontSize: '0.85em' }}
            />
            <button className="btn btn-danger btn-sm" onClick={() => removeParam(i)} style={{ padding: '2px 8px' }}>×</button>
          </div>
        ))}
        <button className="btn btn-outline btn-sm" onClick={addParam} style={{ fontSize: '0.8em', marginTop: '4px' }}>+ Add Param</button>
      </div>

      {showBody && (
        <div style={{ marginBottom: '12px' }}>
          <label style={{ color: '#94a3b8', fontSize: '0.85em', display: 'block', marginBottom: '4px' }}>Request Body (JSON)</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder='{"key": "value"}'
            style={{ width: '100%', minHeight: '80px', fontFamily: 'monospace', fontSize: '0.85em', background: '#1e293b', color: '#e2e8f0', border: '1px solid #334155', borderRadius: '4px', padding: '8px', boxSizing: 'border-box' }}
          />
        </div>
      )}

      <button className="btn btn-primary btn-sm" onClick={sendRequest} disabled={loading}>
        {loading ? 'Sending…' : 'Send Request'}
      </button>

      {error && <p style={{ color: '#ef4444', marginTop: '8px', fontSize: '0.85em' }}>{error}</p>}

      {response && (
        <div style={{ marginTop: '12px' }}>
          <div style={{ display: 'flex', gap: '12px', marginBottom: '8px', fontSize: '0.85em' }}>
            <span style={{ color: response.status < 400 ? '#22c55e' : '#ef4444', fontWeight: 600 }}>
              Status: {response.status}
            </span>
            <span style={{ color: '#94a3b8' }}>Duration: {response.duration}ms</span>
          </div>
          <pre style={{
            background: '#1e293b', color: '#e2e8f0', padding: '12px', borderRadius: '6px',
            overflow: 'auto', maxHeight: '300px', fontSize: '0.85em', margin: 0,
          }}>
            {response.body}
          </pre>
        </div>
      )}
    </div>
  )
}
