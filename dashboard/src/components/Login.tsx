import { useState } from 'react'
import { setApiKey } from '../lib/api'

export default function Login({ onLogin }: { onLogin: () => void }) {
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    
    try {
      const res = await fetch('/api/functions', {
        headers: { 'Authorization': `Bearer ${key}` },
      })
      if (res.ok) {
        setApiKey(key)
        onLogin()
      } else {
        setError('Invalid API key')
      }
    } catch {
      setError('Cannot reach API server')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: '100vh', background: '#0f172a',
    }}>
      <form onSubmit={handleSubmit} style={{
        background: '#1e293b', padding: '2rem', borderRadius: '12px',
        width: '100%', maxWidth: '400px', textAlign: 'center',
      }}>
        <h2 style={{ color: '#f8fafc', marginBottom: '0.5rem' }}>⚡ Serverless Platform</h2>
        <p style={{ color: '#94a3b8', marginBottom: '1.5rem', fontSize: '0.9rem' }}>Enter your API key to continue</p>
        {error && <p style={{ color: '#ef4444', marginBottom: '1rem', fontSize: '0.9rem' }}>{error}</p>}
        <input
          type="password"
          placeholder="API Key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          style={{ width: '100%', marginBottom: '1rem', boxSizing: 'border-box' }}
          autoFocus
        />
        <button type="submit" className="btn btn-primary" disabled={loading || !key.trim()} style={{ width: '100%' }}>
          {loading ? 'Verifying…' : 'Sign In'}
        </button>
      </form>
    </div>
  )
}
