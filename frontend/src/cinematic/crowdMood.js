// How the crowd takes a dart: pure, so tests/test_crowd.mjs can run it.
import { lastThrower } from '../gameInfo.js'

const oneDartFinish = (score) => (score <= 40 && score >= 2 && score % 2 === 0) || score === 50

// What changed between two game states, as { mood, hold, fan, sound, level,
// confetti }, or null when nobody looks up from their drink. `mood` is arena.js's,
// `sound` hall.js's, `fan` the player whose supporters are the pleased ones.
export function crowdReaction(prev, game) {
  if (!prev?.players || !game?.players || !((game.dart_seq ?? 0) > (prev.dart_seq ?? 0))) return null
  const visit = game.display_turn ?? [], dart = visit.at(-1)
  if (!dart) return null
  const over = !game.turn?.length || game.over
  const fan = over ? lastThrower(game) : game.current
  const message = game.message || ''
  const cheer = (level, hold, more) => ({ mood: 'cheer', sound: 'cheer', fan, level, hold, ...more })

  if (game.over || (over && /wins the (leg|set)/i.test(message))) return cheer(0.9, 3.2, { sound: 'roar' })
  if (/KNOCKS OUT|GOTCHA!|SHANGHAI/.test(message) && over) return cheer(0.8, 2)
  if (over && /BUST|HALVED/.test(message)) return { mood: 'ooh', sound: 'aww', level: 0.7 }
  if ((game.mode ?? 'X01') !== 'X01') return dart.points > 0 && /^(Triple|Bullseye)/.test(dart.label ?? '') ? cheer(0.25, 0.7) : null

  const total = visit.reduce((sum, d) => sum + (d.points || 0), 0)
  if (over && total === 180) return cheer(1, 3.4, { sound: 'roar', fan: null, confetti: true })
  if (over && total >= 100) return cheer(0.7, 1.8)
  // A dart at a double that didn't go in.
  if (game.double_out && oneDartFinish(prev.players[fan]?.score)) return { mood: 'ooh', sound: 'ooh', level: 0.8 }
  return dart.points >= 50 ? cheer(0.3, 0.7) : null
}

// Whether whoever is throwing can win the whole match with this visit.
export function onMatchDart(game) {
  const p = game?.players?.[game.current]
  return !!game?.checkout && !game.over && !!p
    && (p.legs ?? 0) + 1 >= (game.legs_to_win ?? 1) && (p.sets ?? 0) + 1 >= (game.sets_to_win ?? 1)
}
