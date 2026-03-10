import { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './App.css'
import Layout from './components/Layout'
import Login from './components/Login'
import FunctionsList from './pages/FunctionsList'
import CreateFunction from './pages/CreateFunction'
import FunctionDetail from './pages/FunctionDetail'
import EndpointsList from './pages/EndpointsList'
import Logs from './pages/Logs'
import Metrics from './pages/Metrics'
import { getApiKey, clearApiKey } from './lib/api'

function App() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)

  useEffect(() => {
    // Check if auth is required by probing the API
    fetch('/api/functions', {
      headers: getApiKey() ? { 'Authorization': `Bearer ${getApiKey()}` } : {},
    }).then(res => {
      if (res.ok) {
        setAuthenticated(true)
      } else if (res.status === 401) {
        clearApiKey()
        setAuthenticated(false)
      } else {
        // API might be down but no auth needed
        setAuthenticated(true)
      }
    }).catch(() => {
      // Can't reach API, show app anyway
      setAuthenticated(true)
    })
  }, [])

  if (authenticated === null) {
    return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#0f172a', color: '#94a3b8' }}>Loading…</div>
  }

  if (authenticated === false) {
    return <Login onLogin={() => setAuthenticated(true)} />
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<FunctionsList />} />
          <Route path="/functions/new" element={<CreateFunction />} />
          <Route path="/functions/:name" element={<FunctionDetail />} />
          <Route path="/endpoints" element={<EndpointsList />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/metrics" element={<Metrics />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
