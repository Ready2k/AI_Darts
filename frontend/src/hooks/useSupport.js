import { useEffect, useRef } from 'react'
import { sound } from '../cinematic/audio'
import { pickLine } from '../cinematic/commentary'
import { supportFor } from '../cinematic/support'
import { lastThrower } from '../gameInfo'

// The commentator gets behind whoever has just thrown, but not every time.
export function useSupport(game, ready = true) {
  const prev = useRef(null)
  const quiet = useRef(false)   // just spoke up, so let the next visit go by
  useEffect(() => {
    const before = prev.current
    prev.current = game
    if (!ready || !before || !((game?.dart_seq ?? 0) > (before.dart_seq ?? 0)) || game.turn?.length) return
    const event = quiet.current ? null : supportFor(before, game)
    quiet.current = !!event
    if (event) {
      sound.remark(pickLine(event, { name: game.players[lastThrower(game)].name }),
        { delivery: event === 'supportGood' || event === 'supportChase' ? 'excited' : 'warm' })
    }
  }, [game, ready])
}
