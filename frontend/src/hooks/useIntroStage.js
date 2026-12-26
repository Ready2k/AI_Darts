import { useEffect, useEffectEvent, useRef } from 'react'
import { post } from '../config/api'

// Tells the server what this screen shows before the first dart ("cards",
// "spin", or null once play has begun), so phones can offer to move it on, and
// whose walk-on it is (`player`). "show" is a celebration during the match, which
// only the computer waits for.
// `go` is the server's count of phones doing that; `onGo` runs when it rises.
// `gameKey` tells games apart, so a new one is reported even at the same stage.
export function useIntroStage(stage, go, onGo, gameKey = '', player = null) {
  const told = useRef(null)
  useEffect(() => {
    if (!stage && !told.current) return
    told.current = stage
    post('/game/intro', { stage, player })
  }, [stage, gameKey, player])
  useEffect(() => () => {
    if (told.current) post('/game/intro', { stage: null })
    told.current = null
  }, [])

  const seen = useRef(go)
  const moveOn = useEffectEvent(() => { if (stage && stage !== 'show') onGo() })
  useEffect(() => {
    const before = seen.current
    seen.current = go
    if (before != null && go > before) moveOn()
  }, [go])
}
