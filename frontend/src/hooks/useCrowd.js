import { useEffect, useRef } from 'react'
import * as hall from '../cinematic/hall'
import { crowdReaction, onMatchDart } from '../cinematic/crowdMood'

const RESTING = { dark: 0.5, beams: { a: 0.07, colours: ['#f2e6c6'], speed: 0.4 } }

// The crowd follows the match: it cheers, groans, and goes quiet for a finish.
// `getArena` gives the arena; `live` is false while something else is on.
export function useCrowd(game, live, getArena) {
  const before = useRef(null)
  const hushed = useRef(false)
  useEffect(() => {
    const prev = before.current
    before.current = game
    const arena = getArena()
    if (!live || !arena) { hushed.current = false; return undefined }
    const r = crowdReaction(prev, game)
    if (r) {
      arena.feel(r.mood, { fan: r.fan ?? null, hold: r.hold })
      hall.shout(r.sound, r.level)
      if (r.confetti) arena.cannon(['#f2e6c6', '#c4222e', '#17784a'], 90)
    }
    // Quiet, please: but let the last dart have its cheer first.
    const quiet = !!game?.checkout && !game.over
    if (!quiet) {
      if (hushed.current) { arena.set(RESTING); if (!r) arena.feel('chat') }
      hushed.current = false
      hall.murmur(0.55)
      return undefined
    }
    const timers = [setTimeout(() => {
      arena.feel('hush')
      arena.set({ dark: 0.66, beams: { a: 0.03, colours: ['#f2e6c6'], speed: 0.3 } })
      hall.murmur(0.12)
    }, r ? 1300 : 200)]
    if (!hushed.current && onMatchDart(game)) for (const n of [1, 2, 3]) timers.push(setTimeout(hall.heart, 1200 + n * 1050))
    hushed.current = true
    return () => timers.forEach(clearTimeout)
  }, [game, live, getArena])
}
