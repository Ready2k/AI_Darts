import { useState, useEffect } from 'react'
import { WS_URL } from '../config/api'
import { setGuests } from '../config/avatars'

// Live game state pushed over the WebSocket, reconnecting when it drops.
export function useGame() {
  const [game, setGame] = useState(null)

  useEffect(() => {
    let stopped = false
    let ws
    let retry

    const connect = () => {
      ws = new WebSocket(WS_URL)
      ws.onmessage = (e) => {
        let data
        try { data = JSON.parse(e.data) } catch { return }
        setGuests(data.characters)   // before anything draws them
        setGame(data)
      }
      ws.onclose = () => { if (!stopped) retry = setTimeout(connect, 1000) }
      ws.onerror = () => ws.close()
    }
    connect()

    return () => { stopped = true; clearTimeout(retry); if (ws) ws.close() }
  }, [])

  return game
}
