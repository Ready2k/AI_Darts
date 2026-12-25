import { lastThrower } from '../gameInfo.js'

// Which kind of encouragement (a commentary.js event) a finished visit earns, or
// null. Bigger scores and near misses at a double have lines of their own.
export function supportFor(prev, game, chance = Math.random) {
  const visit = game.display_turn ?? []
  if (game.over || !visit.length || /wins the (leg|set)/i.test(game.message || '')) return null
  const thrower = game.players[lastThrower(game)]
  if (!thrower || thrower.is_ai) return null
  const total = visit.reduce((sum, d) => sum + (d.points || 0), 0)

  if ((game.mode ?? 'X01') !== 'X01') {
    // The points don't say much here, so go by the darts themselves.
    if (visit.every((d) => !d.points)) return chance() < 0.5 ? 'supportLow' : null
    const good = visit.filter((d) => /^(Triple|Double|Bullseye)/.test(d.label)).length
    return good >= 2 && chance() < 0.6 ? 'supportGood' : null
  }
  if (/BUST/.test(game.message || '')) return chance() < 0.7 ? 'supportBust' : null
  if (total >= 100) return null
  const best = Math.min(...game.players.filter((p) => p !== thrower).map((p) => p.score))
  if (total >= 60 && thrower.score - best >= 120) return chance() < 0.7 ? 'supportChase' : null
  if (total >= 60) return chance() < 0.4 ? 'supportGood' : null
  // Low scores are normal while bringing a finish down.
  if (total <= 30 && thrower.score > 100) return chance() < 0.5 ? 'supportLow' : null
  return null
}
