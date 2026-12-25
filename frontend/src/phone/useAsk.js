import { useState } from 'react'

// For buttons that ask the server for something: `send(path, body)` resolves to
// whether it worked, and `error` holds what to tell the player if it didn't.
export function useAsk(ask) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const send = async (path, body = {}) => {
    setBusy(true)
    const { error: problem } = await ask(path, body)
    setBusy(false)
    setError(problem ?? null)
    return !problem
  }
  return { busy, error, send }
}
