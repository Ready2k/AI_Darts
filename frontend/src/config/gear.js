// Special gear, earned by playing. Any human player on this computer earns it
// for everyone here. Characters that already wear a piece keep it.
import { load, store } from './storage'

const GEAR = [
  { part: 'hat', option: 'crown', name: 'The crown', how: 'Win a cup',
    earned: (game, humans) => humans.includes(game.tournament?.champion) },
  { part: 'print', option: 'flames', name: 'The flames shirt', how: 'Hit a 180',
    earned: (game, humans) => (game.players ?? []).some((p) => humans.includes(p.name) && p.maxima > 0) },
  { part: 'barrel', option: '#d9a93a', name: 'Gold barrels', how: 'Finish on 100 or more',
    earned: (game, humans) => game.last_finish?.checkout >= 100 && humans.includes(game.last_finish.player) },
]

const KEY = 'earnedGear'
const idOf = (gear) => `${gear.part}:${gear.option}`
const earnedIds = () => { const ids = load(KEY, []); return Array.isArray(ids) ? ids : [] }

// For sharing what has been earned between the main screen and phones.
export const sharedGear = earnedIds
export const learnGear = (ids) => {
  const already = earnedIds()
  const fresh = ids.filter((id) => !already.includes(id))
  if (fresh.length) store(KEY, [...already, ...fresh])
}

// Records whatever this game state has just earned. Returns the new pieces.
export function earnGear(game) {
  if (!game) return []
  const everyone = [...(game.players ?? []), ...(game.tournament?.players ?? [])]
  const humans = everyone.filter((p) => !p.is_ai).map((p) => p.name)
  const already = earnedIds()
  const fresh = GEAR.filter((g) => !already.includes(idOf(g)) && g.earned(game, humans))
  if (fresh.length) store(KEY, [...already, ...fresh.map(idOf)])
  return fresh
}

// How to earn an option that is still locked, or null when it can be picked.
export function lockedBy(part, option) {
  const gear = GEAR.find((g) => g.part === part && g.option === option)
  return gear && !earnedIds().includes(idOf(gear)) ? gear.how : null
}
