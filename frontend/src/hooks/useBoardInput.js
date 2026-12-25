import { useState } from 'react'
import { post } from '../config/api'

// Undo, "correct last dart" and manual scoring, shared by the scoreboard and
// broadcast views. `onPick` is null when a click on the board means nothing.
export function useBoardInput(game, config) {
  const [armed, setArmed] = useState(false)
  // Nothing is watching the board, so clicks on it are the only way to score.
  const manual = config.source === 'autodarts' ? !config.autodarts_connected : config.cameras_present === false
  const canCorrect = (game?.display_turn?.length ?? 0) > 0 && !game.over
  const correcting = armed && canCorrect
  const humanToThrow = !!game && !game.over && !game.paused && !game.review && !game.players?.[game.current]?.is_ai

  const correct = (x_mm, y_mm) => {
    setArmed(false)
    post('/game/correct', { x_mm, y_mm })
  }
  const throwDart = (x_mm, y_mm) => post('/debug/simulate_hit', { x_mm, y_mm })

  return {
    manual,
    canCorrect,
    correcting,
    toggleCorrect: () => setArmed(!correcting),
    undo: () => { setArmed(false); post('/game/undo') },
    onPick: correcting ? correct : manual && humanToThrow ? throwDart : null,
  }
}
