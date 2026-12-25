import { useCallback, useEffect, useState } from 'react'
import { setArtStyle } from '../config/artStyle'
import { setGuests } from '../config/avatars'
import { learnGear } from '../config/gear'
import { load, store } from '../config/storage'

const KEY = 'phoneSession'
const NOT_JOINED = 4001   // the server's close code for a token it doesn't know

// This phone's place in the game: who it is, what the server last said, and how
// to ask for things. Everything goes to the address the page came from.
export function usePhone() {
  const [session, setSession] = useState(() => load(KEY, null))   // { token, name }
  const [state, setState] = useState(null)                        // see Party.phone_state()
  const [online, setOnline] = useState(true)

  const keep = useCallback((next) => { store(KEY, next); setSession(next); setState(null) }, [])
  const token = session?.token

  useEffect(() => {
    if (!token) return undefined
    let ws, retry
    let stopped = false
    const connect = () => {
      clearTimeout(retry)
      ws = new WebSocket(`ws://${window.location.host}/ws`)
      ws.onopen = () => ws.send(token)
      ws.onmessage = (e) => {
        let data
        try { data = JSON.parse(e.data) } catch { return }
        // Shared look of the main screen, set before anything is drawn with it.
        setGuests(data.characters)
        learnGear(data.party.decor.gear)
        setArtStyle(data.party.decor.art)
        setOnline(true)
        setState(data)
      }
      ws.onclose = (e) => {
        if (stopped) return
        if (e.code === NOT_JOINED) { keep(null); return }
        setOnline(false)
        retry = setTimeout(connect, 1500)
      }
    }
    // A phone that slept often holds a dead socket: start again when it wakes.
    const wake = () => {
      if (document.visibilityState !== 'visible' || ws.readyState === WebSocket.CONNECTING) return
      ws.onclose = null
      ws.close()
      connect()
    }
    connect()
    document.addEventListener('visibilitychange', wake)
    return () => {
      stopped = true
      clearTimeout(retry)
      document.removeEventListener('visibilitychange', wake)
      ws.close()
    }
  }, [token, keep])

  // Resolves to { data } or { error: text to show }.
  const ask = useCallback(async (path, body) => {
    try {
      const res = await fetch(`/api/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Phone-Token': token } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const data = await res.json().catch(() => null)
      if (res.ok) return { data }
      if (res.status === 401) keep(null)
      return { error: typeof data?.detail === 'string' ? data.detail : 'That didn’t work. Try again.' }
    } catch {
      return { error: 'Can’t reach the game. Check you’re on the home Wi-Fi.' }
    }
  }, [token, keep])

  return { session, setSession: keep, state, online, ask }
}
