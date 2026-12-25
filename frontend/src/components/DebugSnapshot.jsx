import { useState } from 'react'
import { Bug } from 'lucide-react'
import { post } from '../config/api'

// Saves the current camera frames and log on the server for later diagnosis.
export default function DebugSnapshot() {
  const [status, setStatus] = useState(null)
  const snap = async () => {
    setStatus('Saving…')
    const res = await post('/debug/snapshot')
    const d = res?.ok ? await res.json() : null
    setStatus(d ? `Saved ${d.ts}` : 'Snapshot failed')
    setTimeout(() => setStatus(null), 4000)
  }
  return (
    <button type="button" onClick={snap} className="btn">
      <Bug className="w-4 h-4" /> <span role="status">{status ?? 'Save a debug snapshot'}</span>
    </button>
  )
}
