import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'

interface FunctionInfo {
  name: string
  runtime: 'node' | 'python'
  description?: string
  status: 'stopped' | 'running' | 'building' | 'error'
  containerId?: string
  directory: string
}

export default function FunctionsList() {
  const { data: functions, isLoading, error } = useQuery<FunctionInfo[]>({
    queryKey: ['functions'],
    queryFn: async () => {
      const res = await api.get('/api/functions')
      if (!res.ok) throw new Error('Failed to fetch functions')
      return res.json()
    },
  })

  if (isLoading){
    return <div className="loading-container"><div className="spinner" />Loading functions…</div>
  }

  if (error) {
    return <div className="error-container">Failed to load functions: {(error as Error).message}</div>
  }

  return (
    <>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h2>Functions</h2>
          <p>Manage your serverless functions</p>
        </div>
        <Link to="/functions/new" className="btn btn-primary">+ Create Function</Link>
      </div>

      {!functions || functions.length === 0 ? (
        <div className="card empty-state">
          <p>No functions found. Add functions to your platform to get started.</p>
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Runtime</th>
                <th>Description</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {functions.map((fn) => (
                <tr key={fn.name}>
                  <td>
                    <Link to={`/functions/${fn.name}`} style={{ color: '#6366f1', fontWeight: 500 }}>
                      {fn.name}
                    </Link>
                  </td>
                  <td>
                    <span className="runtime-badge">
                      {fn.runtime === 'node' ? '⬢' : '🐍'} {fn.runtime}
                    </span>
                  </td>
                  <td>{fn.description || '—'}</td>
                  <td>
                    <span className={`status-badge status-${fn.status}`}>{fn.status}</span>
                  </td>
                  <td>
                    <Link to={`/functions/${fn.name}`} className="btn btn-outline btn-sm">
                      View
                    </Link>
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
