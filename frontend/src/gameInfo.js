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
  if (MODE(game) !== 'X01') return game.mode_label || game.mode
  const legs = game.legs_to_win > 1 ? `, first to ${game.legs_to_win} legs` : ''
  const checkIn = { double: 'double in, ', master: 'master in, ' }[game.check_in] ?? ''
  return `${game.start_score}, ${checkIn}${game.double_out ? 'double out' : 'straight out'}${legs}`
}

// Whether this game is a tie in the cup, rather than a friendly played while a
// cup happens to be in progress.
export function isCupTie(game) {
  const names = (game?.players ?? []).map((p) => p.name)
  return names.length === 2 && !!game.tournament?.rounds?.some((round) => round.some((m) =>
    m.a && m.b && names.includes(m.a.name) && names.includes(m.b.name)))
}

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
      return players.filter((p, i) => i !== game.current && !p.state?.out)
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
  }
}

// Modes with a per-number or per-round board as well as the main scores.
export const hasModeBoard = (game) => ['Cricket', 'Baseball', 'Killer', 'Halve It'].includes(game?.mode)

// Who threw the visit that has just ended: the player before this one,
// skipping anyone already knocked out.
export function lastThrower(game) {
  const n = game.players.length
  for (let step = 1; step <= n; step++) {
    const i = (game.current - step + n * 2) % n
    if (!game.players[i].state?.out) return i
  }
  return game.current
}
