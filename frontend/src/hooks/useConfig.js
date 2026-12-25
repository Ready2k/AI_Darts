import { useState, useEffect, useCallback } from 'react'
import { API_URL, post } from '../config/api'

export function useConfig() {
  const [config, setConfig] = useState({
    source: 'autodarts', autodarts_url: 'ws://localhost:3180/api/events',
    autodarts_connected: false, offline: false,
  })

  // The poll doubles as a backend liveness probe: a failed fetch flips
  // `offline` so the app can say so instead of going quiet. It is fast enough
  // for throw / take-out states to feel live.
  useEffect(() => {
    const poll = () => {
      fetch(`${API_URL}/config`).then((r) => r.json())
        .then((d) => setConfig((c) => ({ ...c, ...d, offline: false })))
        .catch(() => setConfig((c) => ({ ...c, offline: true })))
    }
    poll()
    const t = setInterval(poll, 1500)
    return () => clearInterval(t)
  }, [])

  // Resolves to an error message, or null once saved.
  const save = useCallback(async (data) => {
    const res = await post('/config', data)
    if (!res) return 'The server could not be reached.'
    const d = await res.json()
    if (!res.ok) return typeof d.detail === 'string' ? d.detail : 'That could not be saved.'
    setConfig((c) => ({ ...c, ...d }))
    return null
  }, [])

  return [config, save]
}
