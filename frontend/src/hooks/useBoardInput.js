import { useState } from 'react'
import { post } from '../config/api'

// Undo, "correct a dart" and manual scoring, shared by the scoreboard and
// broadcast views. `onPick` is null when a click on the board means nothing.
export function useBoardInput(game, config) {
  const [seq, setSeq] = useState(null)   // number of the dart being corrected
  // Nothing is watching the board, so clicks on it are the only way to score.
  const manual = config.source === 'autodarts' ? !config.autodarts_connected : config.cameras_present === false
  const visits = game?.visits ?? []
  const canCorrect = visits.length > 0 && (!game.over || !!game.practice)   // a drill isn't final
  // Undone, or two visits ago by now: stop, rather than correct another dart.
  const visit = canCorrect ? visits.find((v) => v.darts.some((d) => d.seq === seq)) : undefined
  const correcting = !!visit
  const humanToThrow = !!game && !game.over && !game.paused && !game.review && !game.players?.[game.current]?.is_ai

  const correct = (body) => {
    setSeq(null)
    post('/game/correct', { seq, ...body })
  }
  const throwDart = (x_mm, y_mm) => post('/debug/simulate_hit', { x_mm, y_mm })

  return {
    manual,
    canCorrect,
    correcting,
    visits,
    // While correcting: the dart, and the visit to show on the board.
    chosen: visit?.darts.find((d) => d.seq === seq),
    visit: visit && { player: visit.player, darts: visit.darts.map((d) => ({ ...d, picked: d.seq === seq })) },
    choose: setSeq,
    toggleCorrect: () => setSeq(correcting ? null : visits.at(-1).darts.at(-1).seq),
    remove: () => correct({ remove: true }),
    undo: () => { setSeq(null); post('/game/undo') },
    onPick: correcting ? (x_mm, y_mm) => correct({ x_mm, y_mm }) : manual && humanToThrow ? throwDart : null,
  }
}
