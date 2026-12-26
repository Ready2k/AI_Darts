import { useEffect, useState } from 'react'
import { reactionTo } from '../gameInfo'

const WAIT = 1200    // ms: lets the dart land on the main screen first
const LASTS = 2600   // ms

function momentIn(prev, game) {
  if (!prev?.players || !game?.players || game.practice) return null
  if (game.over) return prev.over || game.winner == null ? null : { kind: 'win', name: game.winner }
  const r = reactionTo(prev, game)
  const kind = r?.pose === 'celebrate' ? (/wins the set/.test(game.message || '') ? 'set' : 'leg')
    : { proud: '180', wince: 'bust' }[r?.pose]
  return kind ? { kind, name: game.players[r.index].name } : null
}

// The big moments a phone fills its screen with: a 180, a bust, a leg, a set, the win. `moment`
// is { kind, name } while one shows. `winning` stays true from the winning dart
// until its moment is over, so the result doesn't give it away.
export function useMoment(game) {
  const [seen, setSeen] = useState(game)
  const [next, setNext] = useState(null)   // { kind, name, showing }
  if (game !== seen) {
    setSeen(game)
    const found = momentIn(seen, game)
    if (found) setNext({ ...found, showing: false })
    else if (next && (game?.dart_seq ?? 0) < (seen?.dart_seq ?? 0)) setNext(null)
  }
  useEffect(() => {
    if (!next) return undefined
    const timer = setTimeout(() => setNext(next.showing ? null : { ...next, showing: true }), next.showing ? LASTS : WAIT)
    return () => clearTimeout(timer)
  }, [next])
  return { moment: next?.showing ? next : null, winning: next?.kind === 'win' }
}
