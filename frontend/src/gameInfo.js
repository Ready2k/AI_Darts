// What each game mode puts on a scoreboard. Shared by the scoreboard view, the
// broadcast view and the winner screen so they never disagree.

const MODE = (game) => game?.mode ?? 'X01'

// "Triple 20" → "T20". Backend labels: "Triple 20", "Double 16", "5",
// "Bullseye" (inner), "Bull" (outer), "Miss".
export function shortLabel(label) {
  if (!label) return ''
  if (label === 'Bullseye') return 'Bull'
  if (label === 'Bull') return '25'
  return label.replace(/^Triple /, 'T').replace(/^Double /, 'D')
}

export function checkoutText(game) {
  if (!game?.checkout) return null
  const path = Array.isArray(game.checkout) ? game.checkout : [game.checkout]
  return path.map((d) => (d === 'DBull' ? 'Bull' : d)).join('  ')
}

export function gameTitle(game) {
  const legs = game.sets_to_win > 1 ? `, first to ${game.sets_to_win} sets`
    : game.legs_to_win > 1 ? `, first to ${game.legs_to_win} legs` : ''
  if (game.tour) return game.tour.title + legs
  if (MODE(game) !== 'X01') return (game.mode_label || game.mode) + legs
  const checkIn = { double: 'double in, ', master: 'master in, ' }[game.check_in] ?? ''
  return `${game.start_score}, ${checkIn}${game.double_out ? 'double out' : 'straight out'}${legs}`
}

// Whether this game is a tie in the cup, rather than a friendly played while a
// cup happens to be in progress.
export function isCupTie(game) {
  const names = (game?.players ?? []).map((p) => p.name)
  return names.length === 2 && !game.tour && !!game.tournament?.rounds?.some((round) => round.some((m) =>
    m.a && m.b && names.includes(m.a.name) && names.includes(m.b.name)))
}

// The screen a match belongs to: where leaving it goes.
export const homeScreen = (game) => (game.tour ? 'tour' : 'play')

// The big number on a player's panel.
export function panelScore(game, p) {
  if (MODE(game) === 'Around the Clock') return p.state?.target ?? p.score
  if (MODE(game) === 'Killer') return p.state?.lives ?? p.score
  return p.score
}

// The one fact that matters besides the score, or undefined for X01.
export function panelSub(game, p) {
  const s = p.state ?? {}
  switch (MODE(game)) {
    case 'Cricket': return 'Points'
    case 'Around the Clock': return `${s.idx ?? 0} of 21 hit`
    case 'Killer':
      if (s.out) return 'Out'
      return `Lives left. Number ${s.number}, ${s.killer ? 'killer'
        : game.arm_mode === 'marks' ? `armed ${s.arm ?? 0} of 3` : 'not armed'}`
    case 'Gotcha': {
      const need = (game.target_score ?? 0) - (p.score ?? 0)
      return need > 0 ? `${need} to go` : undefined
    }
    case "Bob's 27": return s.out ? 'Bust out' : `Needs ${game.target}`
    case 'Scram': return s.role === 'blocker' ? 'Blocker: kill the board' : 'Scorer: points on open numbers'
    case 'Shanghai':
    case 'Halve It': return `Needs ${game.target}`
    case 'Baseball': return `Inning ${game.target ?? game.round}`
    case 'Count Up': return game.rounds ? `Round ${Math.min(game.round ?? 1, game.rounds)} of ${game.rounds}` : undefined
    default: return undefined
  }
}

// Killer: whether everyone has drawn a number on the wheel.
export const allSpun = (game) => game.players.every((p) => p.state?.spun)

// Board segments the active player should aim for (25 = bull).
export function boardTargets(game) {
  const players = game?.players ?? []
  const ap = players[game?.current ?? 0]
  if (!ap || game.over) return []
  switch (MODE(game)) {
    case 'Cricket':
      return Object.entries(ap.state?.marks ?? {}).filter(([, m]) => m < 3).map(([k]) => Number(k))
    case 'Around the Clock': {
      const t = ap.state?.target
      return [t === 'Bull' ? 25 : Number(t)].filter((n) => !Number.isNaN(n))
    }
    case 'Shanghai':
    case 'Baseball':
      return game.target ? [game.target] : []
    case 'Killer':
      if (!ap.state) return []
      if (!ap.state.killer) return [ap.state.number]   // arm on your own number
      // Rivals' numbers, and your own when it would heal you.
      return players.filter((p, i) => !p.state?.out && (i !== game.current || p.state?.lives < game.lives))
        .map((p) => p.state?.number).filter(Boolean)
    case 'Halve It':
    case "Bob's 27":
      return game.target_seg ? [game.target_seg] : []
    case 'Scram':
      return Array.isArray(game.killed)
        ? [20, 19, 18, 17, 16, 15, 25].filter((t) => !game.killed.includes(t)) : []
    default: return []
  }
}

// [label, value] pairs for the winner screen, only from fields the backend sends.
export function winStats(game, p) {
  if (!p) return []
  const dash = (v) => (v == null || v === '' ? '–' : v)
  const darts = ['Darts', dash(p.darts)]
  switch (MODE(game)) {
    case 'Cricket': return [['Points', dash(p.score)], darts]
    case 'Killer': return [['Lives left', dash(p.state?.lives)], ['Number', dash(p.state?.number)], darts]
    case 'Around the Clock': return [darts]
    case 'Baseball': return [['Runs', dash(p.score)], darts]
    case 'X01': return [
      ['Average', dash(p.avg)],
      ['180s', dash(p.maxima)],
      ['Checkouts', p.checkout_pct != null ? `${Math.round(p.checkout_pct)}%` : '–'],
      darts,
    ]
    default: return [['Score', dash(p.score)], darts]
  }
}

// The /api/game/new body that plays this exact game again.
export function rematchPayload(game) {
  const x01 = MODE(game) === 'X01'
  return {
    players: game.players.map((p) => ({
      name: p.name, is_ai: !!p.is_ai, ai_level: p.ai_level || 'Beginner',
    })),
    mode: MODE(game),
    start_score: x01 ? game.start_score : (game.target_score ?? null),
    check_in: x01 ? game.check_in : 'straight',
    double_in: x01 ? !!game.double_in : false,
    double_out: x01 ? !!game.double_out : true,
    // Extra innings raise a tied Baseball game's rounds, so don't copy those.
    rounds: game.mode === 'Baseball' ? 9 : ['Count Up', 'Shanghai'].includes(game.mode) ? game.rounds : null,
    lives: game.lives ?? null,
    killer_in: game.arm_mode ?? null,
    legs_to_win: game.legs_to_win,
    sets_to_win: game.sets_to_win,
    venue: game.venue,
  }
}

// Modes with a per-number or per-round board as well as the main scores.
export const hasModeBoard = (game) => ['Cricket', 'Baseball', 'Killer', 'Halve It'].includes(game?.mode)

// Who threw the visit that has just ended.
export const lastThrower = (game) => game.last_thrower ?? game.current

// True once Autodarts says the last visit's darts are out of the board. A
// computer player's darts were never in it, so they stay on show.
export function dartsPulled(game) {
  const ad = game.autodarts
  if (!ad?.connected || ad.awaiting_takeout || game.over || game.turn?.length) return false
  return /finished|reset/i.test(ad.event || '') && !game.players[lastThrower(game)]?.is_ai
}

const DARTBOARD_ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]

function getAdjacentNumbers(num) {
  if (num === 25) return []
  const idx = DARTBOARD_ORDER.indexOf(num)
  if (idx === -1) return []
  const prev = DARTBOARD_ORDER[(idx - 1 + 20) % 20]
  const next = DARTBOARD_ORDER[(idx + 1) % 20]
  return [prev, next]
}

// Backend hit labels are human strings: "Triple 20", "Double 16", "5",
// "Bullseye" (D-bull), "Bull" (outer), "Miss".
function parseHitLabel(label) {
  if (!label) return null
  if (label === 'Bullseye') return { mult: 2, num: 25 }
  if (label === 'Bull') return { mult: 1, num: 25 }
  if (label === 'Miss') return { mult: 0, num: 0 }
  const m = label.match(/^(Double|Triple)?\s*(\d+)$/)
  if (!m) return null
  return { mult: m[1] === 'Double' ? 2 : m[1] === 'Triple' ? 3 : 1, num: parseInt(m[2], 10) }
}

// Whether an X01 visit that began on `startScore` had a dart at a double, and
// whether one came close.
export function analyzeCheckoutAttempt(disp, startScore) {
  let score = startScore
  let doubleShots = 0
  let closeDoubleShots = 0

  for (const d of disp) {
    const isDoubleScore = (score >= 2 && score <= 40 && score % 2 === 0) || score === 50
    if (isDoubleScore) {
      doubleShots++
      const targetNum = score === 50 ? 25 : score / 2
      const hit = parseHitLabel(d.label)
      if (hit) {
        // Close = the target's own bed (single/treble of the same number, or
        // the outer bull under D-bull), or wired into an adjacent double.
        if (hit.num === targetNum) {
          closeDoubleShots++
        } else if (hit.mult === 2 && getAdjacentNumbers(targetNum).includes(hit.num)) {
          closeDoubleShots++
        }
      }
    }
    const points = d.points || 0
    if (score - points >= 2 || score - points === 0) {
      score -= points
    }
  }

  return { attempted: doubleShots > 0, close: closeDoubleShots > 0 }
}

// How a player takes the visit that has just ended: { index, pose } or null.
// `prev` is the game state before it. Poses are drawn by art/Caricature.jsx.
export function reactionTo(prev, game) {
  if (!prev?.players || !game?.players || game.over || !((game.dart_seq ?? 0) > (prev.dart_seq ?? 0))) return null
  const visit = game.display_turn ?? []
  if (game.turn?.length || !visit.length) return null
  const index = lastThrower(game)
  if (/wins the (leg|set)/.test(game.message || '')) return { index, pose: 'celebrate' }
  const player = game.players[index]
  if (/BUST(?!S)/.test(game.message || '')) return { index, pose: 'wince' }
  if (MODE(game) !== 'X01') return null
  if (player.maxima > (prev.players[index]?.maxima ?? 0)) return { index, pose: 'proud' }
  const startScore = player.score + visit.reduce((sum, d) => sum + (d.points || 0), 0)
  return game.double_out && analyzeCheckoutAttempt(visit, startScore).attempted ? { index, pose: 'sulk' } : null
}

// A player's kit in the cup being played, or undefined outside a cup tie.
export const cupKit = (game, name) =>
  (isCupTie(game) ? game.tournament.players?.find((p) => p.name === name)?.kit : undefined)
