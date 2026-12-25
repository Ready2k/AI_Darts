import { useState } from 'react'
import Caricature from '../art/Caricature'
import { LOOKS } from '../config/looks'
import { load, store } from '../config/storage'

export default function Join({ ask, onJoined }) {
  // The QR code carries the join code after the #, where it stays out of logs.
  const [code, setCode] = useState(() => window.location.hash.slice(1).toUpperCase())
  const [scanned] = useState(() => !!code)
  const [name, setName] = useState(() => load('phoneName', ''))
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const join = async (e) => {
    e.preventDefault()
    setBusy(true)
    const { data, error: problem } = await ask('join', { code, name })
    setBusy(false)
    if (problem) { setError(problem); return }
    store('phoneName', data.name)
    onJoined(data)
  }

  return (
    <main className="min-h-dvh max-w-xl mx-auto px-4 py-5 flex flex-col gap-5">
      <div className="rounded-lg overflow-hidden h-[34dvh] bg-[#e3b04b]">
        <Caricature look={LOOKS.hammer} pose="aim" className="w-full h-full pt-3" />
      </div>
      <h1 className="title">Join the darts</h1>
      <form onSubmit={join} className="flex flex-col gap-4">
        {(!scanned || error) && (
          <label className="flex flex-col gap-1 font-semibold">Code on the main screen
            <input id="join-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required maxLength={8}
              autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
              className="field min-h-14 font-score text-3xl tracking-[0.12em]" />
          </label>
        )}
        <label className="flex flex-col gap-1 font-semibold">Your name
          <input id="join-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={14}
            autoComplete="given-name" className="field min-h-14 text-xl" />
        </label>
        {error && <p role="alert" className="font-semibold">{error}</p>}
        <button className="btn-go" disabled={busy}>{busy ? 'Joining…' : 'Join'}</button>
        <p className="text-mute">Played here before? Use the same name and your player and stats come back.</p>
      </form>
    </main>
  )
}
