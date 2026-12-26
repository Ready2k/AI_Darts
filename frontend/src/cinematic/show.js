// The big moments of broadcast view: walk-ons, the face-off, winning a set and
// winning the match. Each is a short script. Every step waits for the voice
// before it, so nothing talks over anything else and no card leaves while its
// line is still being read. ShowStage.jsx draws what this asks for.
import { sound } from './audio'
import * as hall from './hall'
import { ROOMS } from './rooms'
import {
  ENTRANCE_REMARKS, FINAL_WON, MATCH_WON, SET_REMARK, faceOffLine, nameLine, nextLine, nickLine, openLine, welcomeLine, wonLine,
} from './showSpeech'
import { commentaryOn } from './commentary'

const CREAM = '#f2e6c6', RED = '#c4222e', INK = '#1b1a14'
export const GOLD = ['#e2b53c', '#f6dd8a', CREAM, '#b98a1f']
const PARTY = ['#d8568c', '#1fa3a0', '#efc040', '#6d3fb0']
const RAVE = ['#ff7a1a', '#35e0d0', '#ff3d8b']
const inkOn = (hex) => {
  const n = parseInt(hex.slice(1, 7), 16)
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 135 ? INK : CREAM
}

// How the hall waits for each entrance, and what it turns into on the player's
// name. `me` in a list of colours is the player's own. `secs` is the walk of the
// simpler ones; the others are in MOVES.
const look = (dark, mood, a, colours, speed) => ({ dark, mood, beams: { a, colours, speed } })
const ENTRANCES = {
  classic: { secs: 13, before: look(0.6, 'clap', 0.1, [CREAM], 0.5), after: look(0.12, 'beat', 0.2, [CREAM, 'me'], 1.1) },
  lights: { secs: 13, before: look(0.94, 'torch', 0), after: look(0.34, 'beat', 0.24, ['me'], 0.8) },
  pyro: { secs: 12, before: look(0.78, 'clap', 0.12, ['#e8602c'], 0.4), after: look(0.3, 'bounce', 0.16, ['#ff9a4a', RED], 1.4) },
  party: { secs: 13, before: look(0.4, 'beat', 0.16, PARTY, 0.9), after: look(0.08, 'bounce', 0.26, PARTY, 2) },
  royal: { secs: 15, before: look(0.55, 'hush', 0.1, ['#f6dd8a'], 0.25), after: look(0.1, 'clap', 0.2, ['#f6dd8a'], 0.4) },
  local: { secs: 12, before: look(0.16, 'chat', 0), after: look(0, 'pints', 0) },
  auto: { before: look(0.5, 'clap', 0.1, [CREAM], 0.4), after: look(0.12, 'clap', 0.13, [CREAM, 'me'], 0.5) },
  rookie: { before: look(0.5, 'chat', 0.06, [CREAM], 0.4), after: look(0.4, 'clap', 0) },
  legend: { before: look(0.72, 'torch', 0.08, ['#f6dd8a'], 0.2), after: look(0.2, 'clap', 0.2, ['#f6dd8a', CREAM], 0.35) },
  techno: { before: look(0.82, 'beat', 0.14, RAVE.slice(0, 2), 1.4), after: look(0.42, 'bounce', 0.2, RAVE, 3.6) },
  rock: { before: look(0.76, 'clap', 0.14, [RED], 0.4), after: look(0.28, 'bounce', 0.22, [RED, '#fff1c9'], 1.7) },
}
const SHORT_SECS = 6

export const BLANK = { cast: [null, null], giant: null, strap: null, bubble: null, versus: null, slate: null, stats: null, black: false, flash: 0, podium: false }
const STOP = Symbol('stopped')

// `ui(patch)` changes what React draws, `getArena()` is the canvas (arena.js) and
// `getActors()` the two figures on the floor.
export function makeShow({ ui, getArena, getActors }) {
  let run = 0

  // Belongs to one scene: once another starts, or the show stops, it ends itself.
  function context(venue) {
    const id = ++run
    const on = () => id === run
    const wait = (ms) => new Promise((res, rej) => setTimeout(() => (on() ? res() : rej(STOP)), ms))
    return {
      on, wait, venue, arena: getArena(), actors: getActors(),
      show: (patch) => { if (on()) ui(patch) },
      later: (ms, fn) => { setTimeout(() => on() && fn(), ms) },
      // Says a line and waits for it, then `after` ms more. Skipped if it can't be
      // said, so there is always a beat.
      say: async (line, after = 0) => { await Promise.all([sound.speak(line.text, { priority: true, ...line }), wait(450)]); await wait(after) },
      // Said alongside whatever else happens; the show doesn't wait.
      aside: (line) => { if (on() && commentaryOn()) sound.say(line.text, { ttl: 2500, ...line }) },
      shout: (name, level) => hall.shout(name, level, on),
      drop: (tune, atOnce) => hall.drop(tune, on, atOnce),
      // As long as it takes, but never longer than `ms`.
      upTo: async (ms, promise) => { await Promise.race([promise, wait(ms)]); if (!on()) throw STOP },
    }
  }

  function clear({ arena, actors, venue }) {
    hall.hush()
    hall.setRoom(ROOMS[venue].sound)
    arena.venue(venue)
    Object.assign(arena, {
      live: false, follow: null, lag: 30, lasers: false, fog: false, stacks: false, trail: null, sweat: null, reach: null, dart: null, snaps: 0,
      screen: { text: ROOMS[venue].title, colour: RED, ink: CREAM }, spot: null, bits: [], balls: false, raining: null, sparking: false,
      jetAt: -9, view: 'hall', style: 'plain', tint: CREAM,
    })
    actors.forEach((a) => a.hide())
    ui(BLANK)
  }
  const lights = (x, l, mine, snap) =>
    x.arena.set({ dark: l.dark, snap, beams: { ...l.beams, colours: l.beams.colours?.map((c) => (c === 'me' ? mine : c)) } })

  // Moving about: along the aisle (0 is the door, 1 the oche) and across it (-1 to 1).
  const steps = (x, actor) => ({
    to: async (along, side, ms, gait) => {
      actor.dress({ walking: true, pose: gait?.pose ?? 'idle', flip: false })
      actor.go(along, side, ms, gait)
      await x.wait(ms)
      actor.dress({ walking: false })
    },
    hold: async (pose, ms, more = {}) => { actor.dress({ pose, flip: false, ...more }); await x.wait(ms) },
  })

  // ── The entrances that are more than a walk ───────────────────────────────
  const MOVES = {
    async auto({ x, a, actor, brief, to, hold, remark }) {
      const slow = { bob: 6, sway: 3 }
      const sign = async (side) => {
        const at = actor.at()
        actor.dress({ pose: 'sign', flip: side < 0 })
        a.reach = { ...at, side, at: a.t, colour: a.colours[side < 0 ? 0 : a.colours.length - 1] }
        a.snaps = 5
        await x.wait(2500)
        a.reach = null
        a.feel('cheer', { side: side < 0 ? 0 : 1, hold: 0.9 })
        x.shout('cheer', 0.55)
      }
      a.snaps = 2
      if (brief) { await to(0.55, 0.62, 2200, slow); await sign(1); await to(1, 0, 1700, slow); return }
      x.later(1700, () => a.feel('clap'))
      await to(0.3, -0.62, 3400, slow); await sign(-1); await hold('wave', 700)
      await to(0.58, 0.62, 3400, slow); await sign(1); remark()
      // One for the cameras.
      await to(0.76, 0, 2000, slow)
      a.snaps = 26
      await hold('proud', 1700); await hold('open', 1300)
      a.snaps = 2
      await to(1, 0, 2300, slow)
    },

    async rookie({ x, a, actor, brief, to, hold, remark }) {
      const scurry = { bob: 7, sway: 6, rate: 5.5, pose: 'nervous' }
      a.lag = 1.3   // the spotlight can't keep up
      a.sweat = () => actor.at()
      await to(0.1, 0, 500, scurry)
      if (!brief) { await hold('nervous', 550, { flip: true }); await hold('nervous', 550); await hold('nervous', 350, { flip: true }) }
      await to(0.52, 0.15, 1300, scurry)
      const at = actor.at()
      a.dart = [at.x - 135 * at.s, at.y - 6, at.s]
      hall.tink()
      a.feel('ooh')
      x.shout(brief ? 'ooh' : 'aww', 0.9)
      await to(0.74, 0.2, 650, scurry); await hold('wince', 800); a.feel('hush')
      await to(0.53, 0.05, 700, scurry)
      actor.lean(-26, 260); await x.wait(420); a.dart = null; actor.lean(0, 220); await x.wait(300)
      a.feel('clap')
      x.shout('applause', 0.7)
      remark()
      await to(1, 0, 1500, scurry)
      if (!brief) await hold('nervous', 700, { flip: true })
    },

    async legend({ x, a, actor, brief, to, hold, remark }) {
      const stroll = { bob: 4, sway: 2.4 }
      const milk = async (side) => {
        actor.dress({ pose: 'listen', flip: side === 0 })
        hall.murmur(0.3)
        await x.wait(750)
        a.feel('cheer', { side, hold: 1.7 })
        x.shout('roar', 0.8)
        await x.wait(1900)
      }
      if (brief) { await to(0.6, 0, 2600, stroll); await milk(1); await to(1, 0, 1700, stroll); return }
      x.later(1900, () => a.feel('clap'))
      await to(0.28, 0, 3600, stroll)
      a.feel('cheer', { hold: 1.2 })
      x.shout('cheer', 0.7)
      await hold('open', 1900)
      a.feel('clap')
      await to(0.56, 0, 3300, stroll); await milk(0); await milk(1)
      // One finger, and thousands of people stop talking.
      actor.dress({ pose: 'shh', flip: false })
      hall.dip(0.06); hall.murmur(0)
      a.feel('hush')
      a.set({ dark: 0.62, beams: { a: 0 } })
      await x.wait(2300)
      hall.dip(1, 0.05)
      a.set({ dark: 0.14, beams: { a: 0.26, colours: ['#f6dd8a', CREAM], speed: 0.8 } })
      actor.dress({ pose: 'open' })
      a.feel('cheer', { hold: 2.6 })
      x.shout('roar', 1)
      hall.boom(0.7)
      a.cannon(GOLD, 150)
      hall.murmur(0.5)
      await x.wait(2200)
      a.feel('beat')
      remark()
      await to(1, 0, 4300, stroll)
    },

    async techno({ x, a, brief, to, hold, remark }) {
      const bounce = { bob: 26, sway: 8, rate: 1 }, beat = 400
      a.lasers = true
      a.jets()
      const hey = (n) => { if (n && x.on() && a.lasers) { x.shout('hey', 0.55); x.later(beat * 4, () => hey(n - 1)) } }
      x.later(1700, () => { a.feel('bounce'); hey(brief ? 2 : 7) })
      if (brief) { await to(0.6, 0, 2400, bounce); await hold('wave', beat * 3, { hop: true }); await to(1, 0, 1900, bounce); return }
      await to(0.36, -0.35, 3600, bounce)
      for (let n = 0; n < 4; n++) await hold(n % 2 ? 'wave' : 'open', beat * 2, { hop: true, flip: n > 1 })
      a.jets()
      hall.boom(0.6)
      remark()
      await to(0.72, 0.35, 3000, bounce)
      for (let n = 0; n < 4; n++) await hold('celebrate', beat, { hop: true })
      a.jets()
      await to(1, 0, 2000, bounce)
    },

    async rock({ x, a, actor, brief, to, hold, remark }) {
      const strut = { bob: 10, sway: 5, pose: 'rockout' }
      actor.dress({ guitar: true })
      a.jets()
      if (!brief) { actor.go(0.04, 0, 200); await hold('rockout', 1500); x.later(600, () => a.feel('bounce')) }
      await to(0.36, -0.3, brief ? 1700 : 3200, strut)
      if (!brief) { actor.bang(5, 415); await hold('rockout', 2200); remark(); a.jets(); hall.boom(0.5) }
      await to(0.52, 0, brief ? 700 : 1400, strut)
      // Down on the knees for the last few metres.
      actor.dress({ pose: 'rockout', kneel: true })
      a.trail = () => actor.at()
      actor.go(1, 0, 1150, { slide: true })
      x.shout('roar', 0.8)
      a.feel('cheer', { hold: 1.6 })
      await x.wait(1150)
      a.trail = null
      a.jets()
      hall.boom(0.8)
      await x.wait(brief ? 500 : 1300)
      actor.dress({ kneel: false })
      await x.wait(250)
    },
  }

  // ── A walk-on ─────────────────────────────────────────────────────────────
  // `i` is who, `first` whether the evening starts with them, `fact` the line
  // shown under their name while they wait behind the door.
  async function walk(x, { players, i, first, brief, fact }) {
    const me = players[i], style = ENTRANCES[me.walkOn], move = MOVES[me.walkOn], hot = me.cardBg
    const { arena: a, actors: [actor], venue } = x
    const calm = me.walkOn === 'local', shy = me.walkOn === 'rookie'
    clear(x)
    x.show({ cast: [i, null] })
    a.style = me.walkOn
    a.tint = hot
    lights(x, style.before, hot, true)
    a.feel(style.before.mood)
    hall.murmur(me.walkOn === 'lights' ? 0.35 : 0.8)
    hall.ready('roar', 'cheer', 'applause', 'ooh', 'aww', 'hey')
    // Their names take the voice a while to make, so start on them now.
    const name = nameLine(me.name), nick = nickLine(me.nick), quote = me.catchphrase && { text: me.catchphrase, who: 'mate', delivery: 'excited' }
    const named = Promise.all([name, nick].map((l) => sound.ready(l.text, l)))
    if (quote) sound.ready(quote.text, quote)
    await x.upTo(4000, hall.loadTune(me.theme))
    if (me.walkOn === 'techno' || me.walkOn === 'rock') a.fog = true
    if (me.walkOn === 'rock') a.stacks = true
    if (me.walkOn === 'lights') { actor.place(800, 452, 0.36); actor.dress({ dark: true, pose: 'idle' }) }
    hall.waitFor(me.theme, x.on)
    if (me.walkOn === 'lights') {
      const thump = (n) => { if (!a.live && n) { hall.heart(); x.later(1050, () => thump(n - 1)) } }
      x.later(0, () => thump(30))
    }
    if (brief) await x.wait(700)
    else {
      await x.wait(1400)
      await x.say(first ? openLine(venue) : nextLine(venue, players.length), 500)
      if (first || players.length === 2) await x.say(welcomeLine(venue), 500)
      if (fact) { x.show({ strap: { who: i, line: fact } }); await x.wait(2600) }
    }
    await x.upTo(brief ? 5000 : 9000, named)
    a.screen = { text: me.nick, colour: hot, ink: inkOn(hot) }
    a.feel(style.before.mood === 'torch' ? 'torch' : 'clap')
    await x.say(nick, 200)

    // The name, and the tune lands as it ends.
    x.show({ strap: null })
    await x.say(name)
    await x.wait(await x.drop(me.theme))
    a.go()
    lights(x, style.after, hot, !calm)
    a.feel(calm ? 'pints' : 'cheer', { hold: 1.8 })
    x.shout(calm || shy ? 'cheer' : 'roar', 0.85)
    hall.murmur(0.5)
    if (!calm && !shy) hall.boom(me.walkOn === 'pyro' ? 1 : 0.5)
    x.show({ giant: { text: me.name, colour: hot }, flash: me.walkOn === 'lights' ? Date.now() : 0 })
    if (me.walkOn === 'pyro') {
      a.jets()
      a.sparks(true)
      const fire = (n) => x.later(2070, () => { if (a.live) { a.jets(); hall.boom(0.6) } if (n) fire(n - 1) })
      fire(5)
    }
    if (me.walkOn === 'party') { a.balls = true; a.cannon([hot, CREAM, '#efc040', '#d8568c'], 170); a.rain([hot, CREAM, '#efc040', '#1fa3a0'], 26) }
    if (me.walkOn === 'royal') x.later(1500, () => a.rain([RED, '#d9646c', CREAM], 22, true))
    const secs = brief ? SHORT_SECS : style.secs
    actor.dress({ dark: false, pose: 'idle', walking: !move })
    x.later(2700, () => x.show({ giant: null, strap: { who: i, line: me.nick } }))
    if (move) await move({ x, a, actor, brief, remark: () => !brief && x.aside(ENTRANCE_REMARKS[me.walkOn]), ...steps(x, actor) })
    else {
      actor.walk(me.walkOn, secs)
      x.later(1900, () => a.feel(style.after.mood))
      if (me.walkOn === 'classic' && !brief) for (const at of [0.34, 0.6]) x.later(secs * 1000 * at, () => x.shout('cheer', 0.5))
      await x.wait(secs * 1000)
    }
    Object.assign(a, { trail: null, reach: null, snaps: 0 })

    if (shy) {   // no arms in the air: a small wave, and relief
      actor.dress({ walking: false, pose: 'nervous', flip: false })
      await x.wait(700)
      actor.dress({ pose: 'wave' })
      a.sweat = null
      a.feel('cheer', { hold: 2 })
      x.shout('cheer', 0.9)
      await x.wait(brief ? 1200 : 2600)
    } else {   // at the oche: stand tall, then arms up to the hall
      actor.dress({ walking: false, pose: 'proud', flip: false })
      await x.wait(brief ? 500 : 1000)
      actor.dress({ pose: me.walkOn === 'rock' ? 'rockout' : 'celebrate', hop: true, kneel: false })
      if (me.walkOn === 'techno') { a.jets(); a.cannon([...RAVE, CREAM], 150) }
      if (me.walkOn === 'pyro' || me.walkOn === 'rock') { a.jets(); hall.boom(0.8) }
      a.feel('cheer', { hold: 2 })
      x.shout('cheer', 0.8)
      if (quote) x.show({ bubble: quote.text })
      await Promise.all([x.wait(brief ? 1500 : 3000), quote && x.wait(500).then(() => x.say(quote))])
    }
    a.sparks(false)
    a.rain(null, 0)
    hall.fade(1.8)
    a.feel('clap')
    if (!brief) x.shout('applause', 0.8)
    await x.wait(1500)
  }

  // ── Two players, eye to eye. `h2h` is their record, from /api/h2h ─────────
  async function face(x, { players, h2h }) {
    clear(x)
    const { arena: a, actors } = x, [one, two] = players.map((p) => p.cardBg)
    x.show({ cast: [0, 1], versus: h2h })
    a.set({ dark: 0.6, snap: true, beams: { a: 0.22, colours: [one, one, one, one, two, two, two, two], speed: 0.3 } })
    a.screen = null
    a.spot = { x: 800, y: 640, r: 520 }
    a.feel('chat')
    hall.murmur(0.7)
    actors[0].place(430, 850, 1.2)
    actors[1].place(1170, 850, 1.2)
    actors.forEach((v) => v.dress({ pose: 'idle' }))
    actors[0].slide(-240, 480)
    actors[1].slide(1840, 1120)
    await x.wait(900)
    await x.say(faceOffLine(h2h), 300)
    actors.forEach((v) => v.dress({ pose: 'proud' }))
    a.feel('cheer', { hold: 1.6 })
    x.shout('applause', 0.7)
    await x.wait(2000)
  }

  // ── A set ─────────────────────────────────────────────────────────────────
  // `sets` is the score now. `chant` is the winner's name in a few voices, as a
  // promise. The caller is still on "Game shot!" when this starts (App.jsx).
  async function set(x, { players, winner, sets, chant }) {
    const me = players[winner], hot = me.cardBg, { arena: a, actors } = x
    const other = players.length === 2 ? 1 - winner : null
    clear(x)
    x.show({ cast: other == null ? [winner, null] : [winner, other] })
    a.style = 'set'
    a.tint = hot
    a.set({ dark: 0.45, snap: true, beams: { a: 0.3, colours: [hot], speed: 0.7 } })
    a.spot = { x: 800, y: 660, r: 330 }
    a.screen = { text: 'GAME SHOT', colour: hot, ink: inkOn(hot) }
    actors[0].place(800, 868, 1.45)
    actors[0].dress({ pose: 'proud' })
    if (other != null) { actors[1].place(winner ? 330 : 1270, 850, 0.95); actors[1].dress({ pose: 'sulk', dim: true }) }
    a.feel('cheer', { fan: winner, hold: 3.2 })
    x.shout('roar', 0.9)
    hall.boom(0.7)
    hall.murmur(0.5)
    a.cannon([hot, CREAM], 120)
    await x.wait(1700)
    actors[0].dress({ pose: 'celebrate', hop: true })
    const before = sets.map((n, i) => (i === winner ? n - 1 : n))
    x.show({ slate: { sets: before, won: null } })
    x.drop(me.theme, true)
    await x.say(wonLine('set', sets.reduce((sum, n) => sum + n, 0)))
    await x.say(nameLine(me.name), 100)
    x.show({ slate: { sets, won: winner } })
    hall.thud()
    a.cannon([hot, CREAM], 110)
    await x.wait(2200)
    x.aside(SET_REMARK)
    await x.wait(2600)
    hall.fade(1.2)
    const clips = chant ? await Promise.race([chant, x.wait(400).then(() => [])]) : []
    if (clips.length) {
      a.feel('beat')
      a.screen = { text: `${me.name}!`, colour: hot, ink: inkOn(hot) }
      hall.chant(clips)
      await x.wait(hall.CHANT_SECS * 1000 - 1200)
    } else await x.wait(800)
    a.feel('clap')
    x.shout('applause', 0.7)
    await x.wait(1500)
    hall.fade(0.5)
  }

  // ── The match ─────────────────────────────────────────────────────────────
  // `stats` is up to four [label, value] pairs; `brief` leaves out the song.
  async function final(x, { players, winner, stats, title, final: isFinal, brief }) {
    const me = players[winner], hot = me.cardBg, { arena: a, actors } = x
    const other = players.length === 2 ? 1 - winner : null
    const name = nameLine(me.name)
    sound.ready(name.text, name)
    if (!brief) hall.loadTune('song')
    hall.murmur(0.05)
    x.show({ black: true })
    await x.wait(700)
    // Out of the dark: gold, fire, the trophy.
    clear(x)
    a.style = 'final'
    a.tint = '#e2b53c'
    a.go()
    a.set({ dark: 0.25, snap: true, beams: { a: 0.3, colours: ['#f6dd8a', hot], speed: 1.2 } })
    a.spot = { x: 800, y: 600, r: 380 }
    a.screen = { text: title, colour: '#e2b53c', ink: INK }
    actors[0].place(800, 800, 1.42)
    actors[0].dress({ pose: 'celebrate', hop: true, trophy: true })
    if (other != null) { actors[1].place(winner ? 300 : 1300, 850, 0.95); actors[1].dress({ pose: 'idle', dim: true }) }
    x.show({ cast: [winner, other], podium: true, flash: Date.now() })
    a.jets()
    a.sparks(true)
    hall.boom(1)
    a.cannon([...GOLD, hot], 200)
    a.rain([...GOLD, hot, CREAM], 46)
    a.feel('cheer', { hold: 4 })
    x.shout('roar', 1)
    hall.murmur(0.6)
    await x.wait(700)
    await x.say(isFinal ? FINAL_WON : MATCH_WON)
    x.show({ giant: { text: me.name, colour: '#e2b53c' } })
    await x.say(name, 100)
    await x.drop(me.theme, true)
    a.jets()
    hall.boom(0.8)
    a.cannon([...GOLD, hot], 170)
    a.feel('bounce')
    x.shout('cheer', 0.8)
    await x.wait(2500)
    x.show({ giant: null, stats })
    await x.wait(brief ? 3500 : 5200)
    if (!brief) {   // the whole hall sings the winner home
      a.jets()
      hall.boom(0.6)
      await x.drop('song')
      a.feel('sing')
      a.sparks(false)
      a.set({ dark: 0.5, beams: { a: 0.22, colours: ['#f6dd8a'], speed: 0.4 } })
      await x.wait(9600)
      a.cannon([...GOLD, hot], 170)
      x.shout('cheer', 0.7)
      await x.wait(2000)
    }
    hall.fade(3)
  }

  const scenes = { walk, face, set, final }
  return {
    // Plays a scene to its end. True if it got there, false if something else
    // took its place.
    async play(id, options) {
      const x = context(options.venue)
      try { await scenes[id](x, options); return x.on() } catch (e) { if (e !== STOP) throw e; return false }
    },
    // The room with nobody on the floor, behind the rules, the wheel and the match.
    rest(view, venue) {
      run++
      const x = { arena: getArena(), actors: getActors(), venue }
      if (!x.arena) return
      clear(x)
      hall.fade(0.8)
      x.arena.view = view
      x.arena.set({ dark: view === 'match' ? 0.5 : 0.55, snap: true, beams: { a: 0.07, colours: [CREAM], speed: 0.4 } })
      x.arena.feel('chat')
      hall.murmur(view === 'match' ? 0.55 : 0.5)
    },
    stop() { run++; hall.stop() },
  }
}
