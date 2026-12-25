import { useState, useEffect } from 'react'

const STUCK_AFTER = 12   // seconds without progress during a take-out

// Live Autodarts board-manager status. Reads the status pushed with the game
// state and ticks once a second, so a board stuck mid-takeout is obvious
// instead of a silent hang.
export default function AutodartsStatus({ status }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!status) return null

  const age = status.ts ? Math.max(0, Math.floor(now / 1000 - status.ts)) : null
  const ev = (status.event || '').toLowerCase()
  // "Takeout finished" stays the latest event until the next throw, so it must
  // read as ready, not as a take-out still in progress.
  const takeout = status.awaiting_takeout || (/take ?out/.test(ev) && !ev.includes('finished'))
  let dot = 'bg-[#4fb37a]', label = 'Board ready'
  if (!status.connected) { dot = 'bg-treble'; label = 'Board offline' }
  else if (takeout) { dot = 'bg-[#e2c044]'; label = 'Take out your darts' }
  else if (ev.includes('throw')) label = 'Throw detected'
  else if (ev.includes('reset')) label = 'Board reset'

  const stuck = status.connected && takeout && age != null && age >= STUCK_AFTER
  return (
    <span title="Autodarts board manager"
      className={`inline-flex items-center gap-2 px-3 min-h-9 rounded-md font-semibold ${stuck ? 'bg-treble text-white' : 'text-mute'}`}>
      <span className={`w-2.5 h-2.5 rounded-full ${stuck ? 'bg-white' : dot}`} />
      {stuck ? `Stuck? ${label} (${age}s)` : label}
    </span>
  )
}
