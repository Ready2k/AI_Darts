// Live broadcast view of a real match, in any mode.
// Unlike CinematicDemo (a canned scripted final), this is driven entirely by
// the live game state pushed over the WebSocket plus the shared throw-animation
// state from App. It reuses the broadcast presentational parts (walk-on cards,
// flanking caricatures, lower-third score panels) and the cin-* stylesheet.
import { useState, useEffect, useEffectEvent, useRef, useCallback } from 'react'
import { Volume2, VolumeX, Move, Pause, Play, Maximize2, Minimize2, Undo2 } from 'lucide-react'
import BroadcastBoard from './BroadcastBoard'
import { CSS, WalkOnCard, RulesCard, H2HCard, SideChar, Panel, Confetti, WinReplay } from './broadcastParts'
import { themeFor } from './modeThemes'
import { dartTilt, toBoardDarts } from './geometry'
import CrowdRow from '../art/CrowdRow'
import KillerSpin from './KillerSpin'
import { sound, crowd } from './audio'
import { commentaryOn, commentatorLines, pickLine } from './commentary'
import { GAME_ON, walkOnCall } from './scoreSpeech'
import { callsFinish, useFinishCall } from '../hooks/useFinishCall'
import { useIntroStage } from '../hooks/useIntroStage'
import { useSupport } from '../hooks/useSupport'
import { getAvatar, NEMESIS_NAME } from '../config/avatars'
import { wearKit } from '../config/looks'
import { ThrowState } from '../config/timing'
import { API_URL } from '../config/api'
import { load, store } from '../config/storage'
import AutodartsStatus from '../components/AutodartsStatus'
import JibeSwitch from '../components/JibeSwitch'
import ModeBoard from '../components/ModeBoard'
import Winner from '../components/Winner'
import CorrectBar from '../components/CorrectBar'
import { useBoardInput } from '../hooks/useBoardInput'
import { useReaction } from '../hooks/useReaction'
import { analyzeCheckoutAttempt, boardTargets, checkoutText, cupKit, dartsPulled, gameTitle, hasModeBoard, lastThrower, panelScore, panelSub } from '../gameInfo'

const RULES_DWELL = 9000   // ms the rules stay up when nobody is there to press the button

// One colour per player, muted enough to sit on the green stage.
const COLORS = ['#4fb3bf', '#e08a3c', '#a58bd6', '#7fb86b', '#e2c044', '#d9646c']

// Per-mode rules shown on the intro card (and announced by the caller). `text`
// uses the live game dict so round counts / start scores are accurate.
function rulesFor(game) {
  const mode = game?.mode ?? 'X01'
  const rounds = game?.rounds
  switch (mode) {
    case 'Cricket':
      return {
        title: 'Cricket',
        tagline: 'Close it out',
        lines: [
          'Targets are 20, 19, 18, 17, 16, 15 and the bull.',
          'Three marks closes a number for YOU (single = 1, double = 2, treble = 3) — it stays open for everyone else.',
          'Once you have closed a number, more hits score its value as points — but only while an opponent still has it open.',
          'A number is dead (no points) once everyone has closed it.',
          'Win by closing all your numbers with the points lead (or level).',
        ],
        say: '<speak>Cricket. <break time="200ms"/> Close <prosody rate="fast">twenty down to fifteen</prosody> and the bull. Closing is per player. Score points on your closed numbers while an opponent is still open, <prosody rate="slow">then finish with the lead to win.</prosody></speak>',
      }
    case 'Around the Clock':
      return {
        title: 'Around the Clock',
        tagline: '1 → 20 → Bull',
        lines: [
          'Hit every number in order: 1 through 20, then the bull.',
          'Any single, double or treble of your target counts.',
          'First player to clear the bull wins.',
        ],
        say: '<speak>Around the Clock. <break time="200ms"/> Hit <prosody rate="fast">one through twenty</prosody> in order, then the bull. <prosody rate="slow">First to finish wins.</prosody></speak>',
      }
    case 'Shanghai':
      return {
        title: 'Shanghai',
        tagline: `Target 1 → ${rounds ?? 7}`,
        lines: [
          'Each round targets one number, climbing from 1.',
          'Single, double and treble of that number score.',
          `Highest total after ${rounds ?? 7} rounds wins…`,
          'Hit the single, double AND treble in one visit for an instant Shanghai!',
        ],
        say: '<speak>Shanghai. <break time="200ms"/> Hit the round number for points. <prosody rate="slow">Land a single, double and treble in one visit</prosody> to <emphasis level="strong">win outright.</emphasis></speak>',
      }
    case 'Killer': {
      const hard = game?.arm_mode === 'double'
      const armLine = hard
        ? 'Arm yourself: hit the DOUBLE of YOUR own number to become a killer.'
        : 'Arm yourself: land 3 hits on YOUR own number to become a killer (a treble arms you at once).'
      return {
        title: 'Killer',
        tagline: hard ? 'Last one standing · Hard' : 'Last one standing',
        lines: [
          'Everyone is given a number and a set of lives.',
          armLine,
          'Then hit an opponent\'s number to take lives — single 1, double 2, treble 3.',
          `Hurt? Once armed, hitting your OWN number heals you, up to ${game?.lives ?? 3} lives.`,
          'Lose all your lives and you\'re out. Last player alive wins.',
        ],
        say: hard
          ? '<speak>Killer. <break time="200ms"/> Arm on <prosody pitch="+1st">your own double</prosody>, then knock the lives off everyone else. <prosody rate="slow">Last one standing wins.</prosody> Hurt? Hit your own number to heal.</speak>'
          : '<speak>Killer. <break time="200ms"/> Hit your own number <prosody rate="fast">three times to arm</prosody>, then knock the lives off everyone else. <prosody rate="slow">Last one standing wins.</prosody> Hurt? Hit your own number to heal.</speak>',
      }
    }
    case 'Count Up':
      return {
        title: 'Count Up',
        tagline: `${rounds ?? 8} rounds`,
        lines: [
          'Every dart scores its face value.',
          'Pile on as many points as you can.',
          `Highest total after ${rounds ?? 8} rounds takes it.`,
        ],
        say: `<speak>Count Up. <break time="200ms"/> Score as many points as you can over <prosody rate="fast">${rounds ?? 8} rounds.</prosody> <prosody rate="slow">Highest total wins.</prosody></speak>`,
      }
    case 'Halve It':
      return {
        title: 'Halve It',
        tagline: 'Hit it or lose half',
        lines: [
          'Each round has a target: 20s, 16s, any double, 17s, 18s, any treble, 19s, then the bull.',
          'Darts that hit the target score their face value.',
          'Miss the target with ALL THREE darts and your score is HALVED.',
          'Highest total after the bull round wins.',
        ],
        say: '<speak>Halve It. <break time="200ms"/> Every round has a target. Hit it and score. <break time="250ms"/> Miss with all three darts, and <emphasis level="strong">half your score is gone.</emphasis> <prosody rate="slow">Highest total at the end wins.</prosody></speak>',
      }
    case 'Gotcha':
      return {
        title: 'Gotcha',
        tagline: `Race to exactly ${game?.target_score ?? 301}`,
        lines: [
          `Score UP from zero — first to EXACTLY ${game?.target_score ?? 301} wins.`,
          'Go past it and the visit is a bust — all three darts wiped.',
          "Land exactly on an opponent's score and they're knocked back to ZERO. Gotcha!",
        ],
        say: `<speak>Gotcha. <break time="200ms"/> Race to exactly <prosody pitch="+1st">${game?.target_score ?? 301}.</prosody> Overshoot and you bust. <break time="250ms"/> And if you land on an opponent's score — <emphasis level="strong">they go back to zero!</emphasis></speak>`,
      }
    case 'Baseball':
      return {
        title: 'Baseball',
        tagline: `${rounds ?? 9} innings`,
        lines: [
          `${rounds ?? 9} innings — in inning N, only the number N scores.`,
          'A single is 1 run, a double 2, a treble 3.',
          'Most runs after the final inning wins.',
          'Tied? Extra innings until someone cracks.',
        ],
        say: `<speak>Baseball. <break time="200ms"/> Nine innings. In each inning, only that number scores — <prosody rate="fast">single one run, double two, treble three.</prosody> <prosody rate="slow">Most runs wins the ball game.</prosody></speak>`,
      }
    case "Bob's 27":
      return {
        title: "Bob's 27",
        tagline: 'The doubles gauntlet',
        lines: [
          'Everyone starts on 27 points.',
          'Round 1 is double 1, round 2 double 2 … all the way to the double bull.',
          "Every hit ADDS the double's value. Miss with all three darts and it's SUBTRACTED.",
          "Drop below 1 and you're bust out. Highest survivor wins.",
        ],
        say: '<speak>Bob\'s twenty seven. <break time="200ms"/> Start on 27. Double one, then double two, all the way round to the bull. <break time="250ms"/> Hit the double and it\'s added. Miss it, and it\'s <emphasis level="strong">taken away.</emphasis> <prosody rate="slow">Drop below one, and you\'re out.</prosody></speak>',
      }
    case 'Scram':
      return {
        title: 'Scram',
        tagline: 'Block, score, swap',
        lines: [
          'Two halves, two jobs. The BLOCKER kills numbers — one hit each on 20 to 15 and the bull.',
          'The SCORER piles up points on anything still alive (doubles and trebles count).',
          'When the whole board is dead, the half ends and the roles SWAP.',
          'Biggest scoring half wins.',
        ],
        say: '<speak>Scram. <break time="200ms"/> One of you blocks — killing numbers one hit at a time. The other <prosody rate="fast">scores on everything still open.</prosody> <break time="250ms"/> Board dead? <emphasis level="strong">Swap jobs.</emphasis> <prosody rate="slow">Biggest half wins.</prosody></speak>',
      }
    default: {
      const ci = game?.check_in === 'master' ? 'Master in'
        : game?.check_in === 'double' ? 'Double in' : 'Straight in'
      return {
        title: `${game?.start_score ?? 501}`,
        tagline: `${ci} · ${game?.double_out ? 'Double out' : 'Straight out'}`,
        lines: [
          `First player to reach exactly zero from ${game?.start_score ?? 501}.`,
          `${ci}${game?.double_out ? ', and you must finish on a double.' : '.'}`,
          'Three darts a visit — go bust and the visit is wiped.',
        ],
        say: `<speak><prosody pitch="+1st">${game?.start_score ?? 501}.</prosody> <break time="200ms"/> ${ci.toLowerCase()}${game?.double_out ? ', double out' : ''}. <prosody rate="slow">First to zero wins.</prosody></speak>`,
      }
    }
  }
}

// Map a live game player + chosen avatar into the broadcast `pl` shape.
function toCinPlayer(p, idx, avatarMap, kit) {
  const av = getAvatar(avatarMap[p.name])
  return {
    name: p.name,
    nick: av.name,
    look: wearKit(av.look, kit),
    color: COLORS[idx] || COLORS[0],
    cardBg: av.bg,
    theme: av.theme,
    catchphrase: av.catchphrase || null,
    bio: p.darts > 0 ? `Average ${p.avg}` : 'Stepping up to the oche',
  }
}

// Throw-animation phase → caricature pose for the player currently throwing.
function poseForState(animState) {
  switch (animState) {
    case ThrowState.AIMING: return 'aim'
    case ThrowState.THROWING:
    case ThrowState.DART_FLIGHT:
    case ThrowState.IMPACT: return 'throw'
    case ThrowState.CELEBRATING: return 'celebrate'
    default: return 'idle'
  }
}

// Per-turn spoken intro: what the active player needs this visit. Mode-aware so
// every game gets a quick "{player} needs …" call when their turn comes around.
function turnIntro(game, i) {
  const p = game?.players?.[i]
  if (!p) return null
  const name = p.name || 'Player'
  const st = p.state || {}
  switch (game.mode ?? 'X01') {
    case 'Around the Clock': {
      const t = st.target
      return t ? `${name} needs ${t === 'Bull' ? 'bull' : t}` : `${name} to throw`
    }
    case 'Shanghai':
      return `${name} needs ${st.target ?? game.round}`
    case 'Killer':
      if (st.out) return null
      return st.killer ? `${name}, you're a killer` : `${name}, arm on ${st.number ?? 'your number'}`
    case 'Cricket':
    case 'Count Up':
      return `${name} to throw`
    case 'Halve It':
      return `${name} — ${game.target ?? 'the target'}, or lose half`
    case 'Gotcha': {
      const need = (game.target_score ?? 0) - (p.score ?? 0)
      return need > 0 ? `${name} needs ${need}` : `${name} to throw`
    }
    case 'Baseball':
      return `${name}, inning ${game.target ?? game.round}`
    case "Bob's 27":
      return st.out ? null : `${name} needs ${game.target ?? 'the double'}`
    case 'Scram':
      return st.role === 'blocker'
        ? `${name}, kill the board`
        : `${name}, fill your boots`
    default: // X01
      return `${name} needs ${p.score}`
  }
}

// A monotonic "progress" metric for the active player, used to fire a success
// sound the moment they hit what they needed. Only target-based modes qualify;
// modes where every dart scores (X01 / Count Up) return null (no discrete hit).
function activeProgress(game, i) {
  const p = game?.players?.[i]
  if (!p) return null
  const mode = game.mode ?? 'X01'
  if (mode === 'Around the Clock') return p.state?.idx ?? 0
  if (mode === 'Shanghai') return p.score ?? 0
  // Target games where a score rise means "you hit what you needed".
  if (mode === 'Halve It' || mode === 'Baseball' || mode === "Bob's 27") return p.score ?? 0
  // Scram blocker: progress = numbers killed (game-level).
  if (mode === 'Scram' && p.state?.role === 'blocker') return game.killed?.length ?? 0
  return null
}

export default function CinematicGame({ game, avatarMap = {}, animState, throwing, config, cameraSrc, handsFree = false, onExit, onNavigate, onPause }) {
  const input = useBoardInput(game, config)
  const reaction = useReaction(game)
  const [muted, setMuted] = useState(!sound.enabled)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [phase, setPhase] = useState('match') // 'walkon' | 'match'
  useFinishCall(game, phase === 'match')
  const [walkonIdx, setWalkonIdx] = useState(0)
  const [bigCall, setBigCall] = useState(null)
  const [crowdReact, setCrowdReact] = useState(false)  // visual crowd roar bounce
  const [winScene, setWinScene] = useState(null)       // { winnerIdx, pos, replaying } once per game-over
  const [h2h, setH2h] = useState(null)                 // head-to-head record (2-player only)
  const h2hRef = useRef(null)                          // mirror for use inside timers

  const winFiredRef = useRef(null)   // game-over signature already shown (once-only guard)

  const seenSigRef = useRef(null)
  const crowdReactTimer = useRef(null)
  const walkTimers = useRef([])
  const prevSeqRef = useRef(game?.dart_seq ?? 0)
  const bigCallTimer = useRef(null)
  const prevKillerRef = useRef(null)
  const prevCricketRef = useRef(null)
  const prevGotchaRef = useRef(null)
  const prevTurnRef = useRef(null)
  const turnIntroTimer = useRef(null)   // defers the next-player call so the visit total speaks first
  const prevProgressRef = useRef(null)
  const prevCheckoutRef = useRef(false)
  const wasOnCheckoutRef = useRef(false)   // owned by the big-call effect (miss detection)
  const prevLeaderRef = useRef(null)

  // ── Draggable camera inset ────────────────────────────────────────────────
  // Position is the inset's top-left within the board stage, in px. null = the
  // default bottom-right corner. Persisted so it sticks across sessions.
  const stageRef = useRef(null)
  const camRef = useRef(null)
  const dragRef = useRef(null)
  const [camPos, setCamPos] = useState(() => load('cinematicCamPos', null))
  const camPosRef = useRef(camPos)
  const [dragging, setDragging] = useState(false)

  const onCamPointerDown = useCallback((e) => {
    const stage = stageRef.current
    const cam = camRef.current
    if (!stage || !cam) return
    const stageRect = stage.getBoundingClientRect()
    const camRect = cam.getBoundingClientRect()
    dragRef.current = {
      offX: e.clientX - camRect.left,
      offY: e.clientY - camRect.top,
      stageRect,
      camW: camRect.width,
      camH: camRect.height,
    }
    cam.setPointerCapture?.(e.pointerId)
    setDragging(true)
    e.preventDefault()
  }, [])

  const onCamPointerMove = useCallback((e) => {
    const d = dragRef.current
    if (!d) return
    const x = Math.max(0, Math.min(e.clientX - d.stageRect.left - d.offX, d.stageRect.width - d.camW))
    const y = Math.max(0, Math.min(e.clientY - d.stageRect.top - d.offY, d.stageRect.height - d.camH))
    const pos = { x, y }
    camPosRef.current = pos
    setCamPos(pos)
  }, [])

  const onCamPointerUp = useCallback((e) => {
    if (!dragRef.current) return
    dragRef.current = null
    setDragging(false)
    camRef.current?.releasePointerCapture?.(e.pointerId)
    if (camPosRef.current) {
      store('cinematicCamPos', camPosRef.current)
    }
  }, [])

  const players = game?.players ?? []
  const cinPlayers = players.map((p, i) => toCinPlayer(p, i, avatarMap, cupKit(game, p.name)))
  const activeIdx = game?.over ? -1 : (game?.current ?? 0)
  const winnerIdx = game?.over && game?.winner != null
    ? players.findIndex((p) => p.name === game.winner)
    : null

  // ── Walk-on intro: only for a freshly-started game ────────────────────────
  // Freshness = a new game with no darts thrown yet. (Don't tie this to score
  // matching start_score — modes like Killer start each player above 0, so that
  // check wrongly suppressed the intro.)
  const sig = players.map((p) => p.name).join('|') + '@' +
    (game?.mode ?? '') + ':' + (game?.start_score ?? '') + ':' + (game?.lives ?? game?.rounds ?? '')
  const isFresh = !!game && !game.over && (game.dart_seq ?? 0) === 0

  useEffect(() => {
    if (!game) return
    // A rematch has the same signature, so forget it once a match is over.
    if (game.over) { seenSigRef.current = null; return }
    if (sig === seenSigRef.current) return
    seenSigRef.current = sig

    walkTimers.current.forEach(clearTimeout)
    walkTimers.current = []

    // Walk-on: every player gets a 3s blister-pack card, then a rules card
    // explaining the mode, then play. The camera feed is mounted throughout
    // (see render) so it warms up during the intro. Deferred (setTimeout 0) to
    // avoid synchronous setState.
    if (isFresh && players.length >= 1) {
      const intro = cinPlayers
      const rules = rulesFor(game)
      const announce = (pl) => {
        sound.cheer(false)
        sound.walkOnTheme(pl.theme)   // persona entrance sting
        const call = walkOnCall(pl.name, pl.nick)
        sound.say(call.text, { ...call, priority: true })
        if (pl.catchphrase) sound.say(pl.catchphrase, { who: 'mate', delivery: 'excited', priority: true })
      }
      sound.stop()
      // Lines with these names in them take a while to make, so start now.
      for (const pl of intro) {
        const call = walkOnCall(pl.name, pl.nick)
        sound.prepare(call.text, call)
        if (pl.catchphrase) sound.prepare(pl.catchphrase, { who: 'mate', delivery: 'excited' })
      }
      sound.prepare(rules.say, { rate: 0.96 })
      for (const p of players) {
        if (!p.is_ai) sound.prepare(`${p.name}.`, { delivery: 'tense' })
        if (commentaryOn()) for (const l of commentatorLines(p.name, p.is_ai)) sound.prepare(l.text, l)
      }
      // Card dwell tracks the announcement length: a player with a catchphrase
      // gets a longer beat, so the spoken intros don't drift behind the cards
      // across a 3-6 player field.
      let walkAt = 0
      intro.forEach((pl, i) => {
        walkTimers.current.push(setTimeout(() => {
          setPhase('walkon'); setWalkonIdx(i); announce(pl)
        }, walkAt))
        walkAt += pl.catchphrase ? 4400 : 3200
      })
      const afterWalkons = walkAt
      const showRules = () => {
        setPhase('rules')
        sound.cheer(false)
        sound.say(rules.say, { rate: 0.96, priority: true })
      }
      // For 2-player games, slot a brief "tale of the tape" H2H card between the
      // walk-ons and the rules. Fetch is fire-and-forget; if it fails or there's
      // no data the card simply renders nothing and we fall straight to rules —
      // the match is never blocked.
      const twoUp = players.length === 2
      if (twoUp) {
        const [pa, pb] = players
        h2hRef.current = null
        // Deferred (microtask) so we don't setState synchronously in the effect.
        Promise.resolve().then(() => setH2h(null))
        fetch(`${API_URL}/h2h?a=${encodeURIComponent(pa.name)}&b=${encodeURIComponent(pb.name)}`)
          .then((r) => r.ok ? r.json() : null)
          .then((d) => { if (d) setH2h(d) })
          .catch(() => {})
        const H2H_DWELL = 4500
        walkTimers.current.push(setTimeout(() => {
          // If the fetch failed entirely, skip the card and go straight to rules
          // so we never show a blank screen.
          const data = h2hRef.current
          if (!data) { showRules(); return }
          setPhase('h2h')
          // A short needle line — revenge match vs first meeting.
          if (!data.never_met) {
            sound.say(`<speak>A rivalry <prosody pitch="+1st">renewed.</prosody> <break time="300ms"/> ${pa.name} versus ${pb.name}.</speak>`, { who: 'mate', delivery: 'tense' })
          } else {
            sound.say(`<speak>First meeting — <break time="200ms"/> <prosody pitch="+1st">${pa.name}</prosody> against <prosody pitch="+1st">${pb.name}.</prosody></speak>`, { who: 'mate', delivery: 'tense' })
          }
          walkTimers.current.push(setTimeout(showRules, H2H_DWELL))
        }, afterWalkons))
      } else {
        // Rules card stays up until the user clicks "Let's play" — no auto-close.
        walkTimers.current.push(setTimeout(showRules, afterWalkons))
      }
    } else {
      walkTimers.current.push(setTimeout(() => setPhase('match'), 0))
    }
  }, [sig, isFresh, game, players.length, cinPlayers])

  useEffect(() => { h2hRef.current = h2h }, [h2h])

  useEffect(() => () => walkTimers.current.forEach(clearTimeout), [])

  // ── Crowd ambience bed ────────────────────────────────────────────────────
  // Start the looping crowd murmur once the match is live; tear it down when we
  // leave 'match' (rules/spin/walk-on) and on unmount. roar()/hush() are fired
  // from the big-call and checkout effects below.
  useEffect(() => {
    if (phase === 'match') {
      crowd.start()
      crowd.setIntensity(0.45)
    } else {
      crowd.stop()
    }
    return () => crowd.stop()
  }, [phase])

  // ── Checkout hush ─────────────────────────────────────────────────────────
  // When a player is on a finish (game.checkout present), drop the crowd to a
  // tense near-silence; restore the resting intensity once the checkout clears.
  useEffect(() => {
    if (phase !== 'match') { prevCheckoutRef.current = false; return }
    const onCheckout = !!game?.checkout && !game?.over
    if (onCheckout && !prevCheckoutRef.current) {
      crowd.hush()
    } else if (!onCheckout && prevCheckoutRef.current) {
      crowd.setIntensity(0.45)   // restore murmur after the attempt
    }
    prevCheckoutRef.current = onCheckout
  }, [game, phase])

  const skipIntro = () => {
    walkTimers.current.forEach(clearTimeout)
    walkTimers.current = []
    sound.stop()
    sound.say(rulesFor(game).say, { rate: 0.96, priority: true })
    setPhase('rules')
  }

  const beginPlay = () => {
    sound.cheer(false)
    sound.say(GAME_ON.text, { ...GAME_ON, priority: true })
    setPhase('match')
  }

  // User confirms the rules card → Killer goes to the spin-the-wheel number
  // pick first; every other mode starts play immediately.
  const startMatch = () => {
    walkTimers.current.forEach(clearTimeout)
    walkTimers.current = []
    if ((game?.mode) === 'Killer') {
      sound.say('<speak><prosody rate="fast" pitch="+2st">Spin for your numbers!</prosody></speak>', { delivery: 'lift', priority: true })
      setPhase('spin')
      return
    }
    beginPlay()
  }

  // With phones in hand nobody is at this screen to press "Let's play", so the
  // rules card moves on by itself, and at once if a dart is already in. A dart
  // also ends Killer's wheel, because numbers can't change after it.
  const advance = () => (phase === 'spin' ? beginPlay() : startMatch())
  const moveOn = useEffectEvent(advance)
  const dartIn = (game?.dart_seq ?? 0) > 0
  useEffect(() => {
    if (phase === 'match' || (phase === 'spin' ? !dartIn : !handsFree || (!dartIn && phase !== 'rules'))) return undefined
    const t = setTimeout(moveOn, dartIn ? 0 : RULES_DWELL)
    return () => clearTimeout(t)
  }, [handsFree, phase, dartIn])

  // Phones can press "Let's play" and "Start game" too.
  useIntroStage(phase === 'match' ? null : phase === 'spin' ? 'spin' : 'cards', game?.party?.go, advance, sig)

  // ── Big-call overlay on visit completion (180 / game shot) ────────────────
  useEffect(() => {
    if (!game) return
    // Snapshot whether a checkout was on the board *before* this update, then
    // record the current state for next time. Done before the early returns so
    // it's tracked on every game change (independent of the hush effect's ref).
    const wasOnCheckout = wasOnCheckoutRef.current
    wasOnCheckoutRef.current = !!game.checkout && !game.over

    const seq = game.dart_seq ?? 0
    const prev = prevSeqRef.current
    prevSeqRef.current = seq
    if (seq <= prev) return // undo / reset / no change

    const disp = game.display_turn || []
    const visitOver = (game.turn?.length ?? 0) === 0 && disp.length > 0
    // On a match win the backend doesn't reset turn (no _start_new_leg call),
    // so turn is still populated with the winning darts → visitOver is false.
    // Always proceed when game.over so the game-shot call & roar fire.
    if (!visitOver && !game.over) return

    const total = disp.reduce((s, d) => s + (d.points || 0), 0)
    const thrower = players[lastThrower(game)]?.name
    const msg = game.message || ''

    // Checkout miss: the player was on a finish before this visit completed but
    // the visit ended without winning (a leg/set win is a made checkout, not a
    // miss). The turn has already advanced, so the thrower is one seat back; on
    // a bust their score was reverted, otherwise add the visit back on.
    // X01 only — Gotcha also exposes a checkout, but its finishes are straight
    // out so the double-bed analysis below doesn't apply.
    if ((game.mode ?? 'X01') === 'X01' &&
        wasOnCheckout && !game.over && !/wins the (leg|set)/i.test(msg)) {
      const n = players.length
      const thrower = n ? players[(((game.current ?? 0) - 1) % n + n) % n] : null
      const isBust = msg.includes('BUST')
      const startScore = (thrower?.score ?? 0) + (isBust ? 0 : total)
      const { attempted, close } = analyzeCheckoutAttempt(disp, startScore)
      if (attempted && !thrower?.is_ai) {
        sound.remark(pickLine(close ? 'checkoutMissClose' : 'checkoutMiss', { name: thrower?.name }), { delivery: 'warm' })
      }
    }

    const mode = game.mode ?? 'X01'
    const x01 = mode === 'X01'
    const th = themeFor(mode)
    let call = null
    let line = null   // optional spoken commentary for this big moment
    let priorityLine = false  // must-play (feats) bypass the droppable commentary queue

    // ── X01 FEAT stingers — fire on a leg-winning visit (last_finish), taking
    // precedence over the plain GAME SHOT call so they never double up. A
    // nine-dart finish (leg won in exactly 9 darts) or a high checkout (finish
    // ≥ 100) each get a distinct themed overlay + roar + priority spoken call.
    const lf = game.last_finish
    const legWon = /wins the (leg|set)/i.test(msg) || game.over
    let feat = null
    if (x01 && lf && legWon && (lf.seq ?? -1) === seq) {
      if (lf.leg_darts === 9) {
        feat = { text: 'NINE DARTER', sub: 'PERFECT LEG', feat: true }
        priorityLine = true; line = `<speak><prosody rate="slow" pitch="+3st">Nine darter!</prosody> <break time="300ms"/> <emphasis level="strong">${lf.player}</emphasis> — <prosody pitch="+2st">a perfect leg!</prosody></speak>`
      } else if (lf.checkout >= 100) {
        feat = { text: String(lf.checkout), sub: 'HIGH CHECKOUT', feat: true }
        priorityLine = true; line = `<speak>What a <prosody pitch="+2st">finish!</prosody> <break time="200ms"/> <emphasis level="strong">${lf.checkout} checkout!</emphasis></speak>`
      }
    }

    if (feat) {
      call = feat
    }
    else if (game.over) {
      call = { ...th.win }
      line = pickLine('win', { name: game.winner || 'The winner' })
    }
    else if (/wins the set/i.test(msg)) call = { text: 'GAME SHOT', sub: 'AND THE SET' }
    else if (/wins the leg/i.test(msg)) call = { text: 'GAME SHOT', sub: 'THE LEG' }
    else if (/SHANGHAI/i.test(msg)) call = { text: 'SHANGHAI', sub: 'INSTANT WIN' }
    // Halve It: the chop landed — big red call with the surviving total.
    else if (mode === 'Halve It' && /HALVED to (\d+)/.test(msg)) {
      const m = msg.match(/^(.+?) misses .* — HALVED to (\d+)/)
      call = { text: 'HALVED!', sub: m ? `${m[1]} · DOWN TO ${m[2]}` : 'DOWN THE DRAIN', elim: true }
      line = m
        ? pickLine('halved', { name: m[1], score: m[2] })
        : '<speak><prosody pitch="-2st" rate="slow">Halved!</prosody></speak>'
    }
    // Gotcha: a player got caught and reset to zero.
    else if (mode === 'Gotcha' && /GOTCHA! .* catches/.test(msg)) {
      const m = msg.match(/catches (.+?) —/)
      call = { text: 'GOTCHA!', sub: m ? `${m[1].toUpperCase()} BACK TO ZERO` : 'BACK TO ZERO', elim: true }
      line = m
        ? pickLine('gotchaCatch', { victim: m[1] })
        : '<speak><prosody pitch="+2st">Gotcha!</prosody></speak>'
    }
    // Gotcha: an overshoot wiped the visit.
    else if (mode === 'Gotcha' && /BUST!/.test(msg)) {
      call = { text: 'BUST', sub: 'VISIT WIPED' }
      line = '<speak><prosody pitch="-2st" rate="slow">Too many!</prosody></speak>'
    }
    // Bob's 27: a player's gauntlet ends.
    else if (mode === "Bob's 27" && /BUSTS OUT/.test(msg)) {
      const m = msg.match(/^(.+?) BUSTS OUT/)
      call = { text: 'BUST OUT', sub: m ? m[1].toUpperCase() : 'GONE', elim: true }
      line = m
        ? `<speak><prosody pitch="-2st" rate="slow">And that's the end of the road</prosody> for ${m[1]}.</speak>`
        : null
    }
    // Scram: the board is dead and the roles flip.
    else if (mode === 'Scram' && /ROLES SWAP/.test(msg)) {
      call = { text: 'HALF TIME', sub: 'ROLES SWAP' }
      line = '<speak><prosody pitch="+1st">Board\'s dead!</prosody> <break time="250ms"/> <prosody rate="slow">Swap ends — blocker becomes scorer.</prosody></speak>'
    }
    // Baseball: tied after the last scheduled inning.
    else if (mode === 'Baseball' && /EXTRA INNINGS/.test(msg)) {
      call = { text: 'EXTRA INNINGS', sub: 'ALL TIED UP' }
      line = '<speak><prosody pitch="+1st">All square!</prosody> <prosody rate="slow">We\'re going to extra innings.</prosody></speak>'
    }
    // Killer: announce an elimination (not a win) with the knocked-out player.
    else if (mode === 'Killer' && /KNOCKS OUT/.test(msg)) {
      const victim = (msg.match(/KNOCKS OUT (.+?) \(/) || [])[1]
      const v = victim ? victim.trim() : 'ONE DOWN'
      call = { text: 'ELIMINATED', sub: v, elim: true }
      line = pickLine('eliminated', { victim: victim ? victim.trim() : 'A player' })
    }
    // The 180 / big-score calls only make sense in X01, where the visit total
    // is the score. In Cricket/ATC the dart face value isn't the score, so a
    // "60 BIG SCORE" on three closing trebles would be nonsense.
    else if (x01 && total === 180) { call = { text: '180', sub: 'MAXIMUM' }; line = pickLine('visitTotal', { name: thrower }) }
    else if (x01 && total >= 100) { call = { text: String(total), sub: 'BIG SCORE' }; line = pickLine('visitTotal', { name: thrower }) }

    if (call) {
      let roarType = 'normal'
      if (feat && feat.text === 'NINE DARTER') {
        roarType = 'nine-darter'
      } else if (game.over) {
        roarType = 'win'
      } else if (x01 && total === 180) {
        roarType = '180'
      }
      crowd.roar(roarType)   // crowd swells on every big moment (audio)
      
      if (roarType === '180') {
        setTimeout(() => crowd.singChant('stand-up'), 1500)
      } else if (roarType === 'win' || roarType === 'nine-darter') {
        setTimeout(() => crowd.singChant('chase-the-sun'), 1500)
      }
      // Visual partner: bounce the crowd silhouettes. Re-arm so back-to-back
      // big calls each retrigger the bounce. Deferred (setTimeout 0) to avoid a
      // synchronous setState inside the effect body.
      clearTimeout(crowdReactTimer.current)
      setTimeout(() => {
        setCrowdReact(false)
        requestAnimationFrame(() => setCrowdReact(true))
      }, 0)
      crowdReactTimer.current = setTimeout(() => setCrowdReact(false), 1200)
      if (line) sound.remark(line, { delivery: call.elim ? 'warm' : 'excited', priority: priorityLine || !!game.over })
      clearTimeout(bigCallTimer.current)
      // Deferred to avoid synchronous setState inside the effect body.
      setTimeout(() => setBigCall(call), 0)
      // Feats linger a touch longer than the standard 2.2s big call.
      bigCallTimer.current = setTimeout(() => setBigCall(null), call.feat ? 3000 : 2200)
    }
  }, [game])

  useSupport(game, phase === 'match')

  useEffect(() => () => { clearTimeout(bigCallTimer.current); clearTimeout(crowdReactTimer.current); clearTimeout(turnIntroTimer.current) }, [])

  // ── Win-moment finale (visual only) ───────────────────────────────────────
  // On game-over, after the themed big-call has had its moment, raise the shared
  // win scene: a slow-mo replay of the winning dart (board position from
  // game.last_dart_pos, falling back to the last display_turn dart with a pos),
  // then the winner card with real stats. Guarded so it fires exactly once per
  // game-over — keyed on the winner name so a fresh game (winner cleared) re-arms
  // it. The commentary's `win` line owns the audio.
  const winTimerRef = useRef(null)
  useEffect(() => {
    if (!game || !game.over || game.winner == null) {
      // New / ongoing game → clear the guard and any lingering or pending scene.
      clearTimeout(winTimerRef.current)
      if (winFiredRef.current && (!game?.over || game?.winner == null)) {
        winFiredRef.current = null
        setWinScene(null)
      }
      return
    }
    const sigOver = `${game.winner}#${game.dart_seq ?? 0}`
    if (winFiredRef.current === sigOver) return
    winFiredRef.current = sigOver

    const wIdx = players.findIndex((p) => p.name === game.winner)
    if (wIdx < 0) return
    // Winning-dart board position: prefer the explicit last_dart_pos; else the
    // last dart in the just-finished visit that carries a board coord.
    let pos = game.last_dart_pos || null
    if (!pos) {
      const disp = game.display_turn || []
      for (let i = disp.length - 1; i >= 0; i--) {
        if (disp[i]?.pos) { pos = disp[i].pos; break }
      }
    }
    // Defer until the big-call/confetti beat has played (it lives ~2.2s).
    clearTimeout(winTimerRef.current)
    winTimerRef.current = setTimeout(() => {
      setWinScene({ winnerIdx: wIdx, pos, replaying: !!pos })
    }, 2400)
  }, [game, players])

  useEffect(() => () => clearTimeout(winTimerRef.current), [])

  // ── Killer sound design: kerching (arming hit), lock-and-load (armed), and
  // ouch (a life knocked off). Diff the per-player Killer state each update. ──
  useEffect(() => {
    if (!game || game.mode !== 'Killer') { prevKillerRef.current = null; return }
    const cur = (game.players || []).map((p) => ({
      arm: p.state?.arm ?? 0,
      killer: !!p.state?.killer,
      lives: p.state?.lives ?? 0,
    }))
    const prev = prevKillerRef.current
    if (prev && prev.length === cur.length) {
      cur.forEach((c, i) => {
        const pr = prev[i]
        if (!pr.killer && c.killer) {
          sound.lockLoad()        // rack SFX
          const name = game.players?.[i]?.name || 'Player'
          sound.say(pickLine('killerArm', { name }), { who: 'mate', delivery: 'excited' })
        }
        else if (!c.killer && c.arm > pr.arm) sound.kerching() // arming hit
        if (c.lives < pr.lives) sound.ouch()                // life taken
        else if (c.lives > pr.lives && / heals /.test(game.message)) sound.kerching()
      })
    }
    prevKillerRef.current = cur
  }, [game])

  // ── Cricket call-outs: announce when a number is closed, and whether it can
  // now be scored against (an opponent still has it open) or is dead. Diff each
  // player's marks; a target crossing 3 marks is a close. ──────────────────────
  useEffect(() => {
    if (!game || game.mode !== 'Cricket') { prevCricketRef.current = null; return }
    const players = game.players || []
    const cur = players.map((p) => ({ ...(p.state?.marks || {}) }))
    const prev = prevCricketRef.current
    if (prev && prev.length === cur.length) {
      cur.forEach((marks, i) => {
        const pr = prev[i] || {}
        Object.keys(marks).forEach((k) => {
          const wasClosed = (pr[k] ?? 0) >= 3
          const nowClosed = (marks[k] ?? 0) >= 3
          if (!wasClosed && nowClosed) {
            const label = k === '25' ? 'Bull' : k
            // Scoreable while any OTHER player still has this number open (<3).
            const scoreable = cur.some((m, j) => j !== i && (m[k] ?? 0) < 3)
            const name = players[i]?.name || 'Player'
            sound.kerching()   // success cue: a number just closed
            const head = pickLine('cricketClose', { name, label })
            const tail = scoreable
              ? '<prosody rate="fast" pitch="+1st">Open for points!</prosody>'
              : '<prosody pitch="-1st">Dead number.</prosody>'
            // head may itself be SSML — splice the tail inside the </speak> if so,
            // otherwise wrap both in a single speak block.
            if (!head) return   // commentary is switched off
            const merged = head.startsWith('<speak>')
              ? head.replace('</speak>', ` <break time="150ms"/> ${tail}</speak>`)
              : `<speak>${head} <break time="150ms"/> ${tail}</speak>`
            sound.say(merged, { who: 'mate', delivery: 'excited' })
          }
        })
      })
    }
    prevCricketRef.current = cur
  }, [game])

  // ── Gotcha catch sound: a score zeroed mid-visit. The big-call chain only
  // fires on visit end, so catches on a 1st/2nd dart get their sting here. ──
  useEffect(() => {
    if (!game || game.mode !== 'Gotcha') { prevGotchaRef.current = null; return }
    const cur = (game.players || []).map((p) => p.score ?? 0)
    const prev = prevGotchaRef.current
    if (prev && prev.length === cur.length && !/wins the (leg|set)/.test(game.message || '')
      && cur.some((s, i) => s === 0 && prev[i] > 0)) {
      sound.ouch()
    }
    prevGotchaRef.current = cur
  }, [game])

  // ── Per-turn intro + target-hit success. On turn handover, announce what the
  // active player needs ("{player} needs 1"); within a turn, play a success cue
  // the instant their progress advances (e.g. ATC idx ↑, Shanghai score ↑). ───
  useEffect(() => {
    if (phase !== 'match' || !game || game.over) {
      prevTurnRef.current = null
      prevProgressRef.current = null
      clearTimeout(turnIntroTimer.current)
      return
    }
    const cur = game.current
    if (prevTurnRef.current !== cur) {
      // New visit → announce the intro and reset the success baseline.
      prevTurnRef.current = cur
      prevProgressRef.current = activeProgress(game, cur)
      // Nemesis trash-talk: when The Machine steps up, occasionally have the MC
      // voice a needle line. Droppable (not priority) so it never blocks play.
      const np = game.players?.[cur]
      if (np && (np.name || '').toLowerCase() === NEMESIS_NAME.toLowerCase() && Math.random() < 0.4) {
        const foe = (game.players || []).find((q) => q && q.name !== np.name)
        sound.remark(pickLine('nemesis', { name: np.name, foe: foe?.name || 'human' }), { delivery: 'low' })
      }
      // X01: vary the intro via the commentary bank (one variant is still the
      // classic "{name} needs N"). Other modes keep their mode-specific phrase.
      const mode = game.mode ?? 'X01'
      // A finish is read out instead of an introduction (useFinishCall).
      const introLine = callsFinish(game) ? null : mode === 'X01'
        ? (np ? pickLine('turnIntro', { name: np.name || 'Player', need: np.score }) : null)
        : turnIntro(game, cur)
      // Defer the next-player call: the just-completed visit's total ("62") is
      // enqueued by App's throw-animation effect, which runs *after* this child
      // effect in the same commit — speaking immediately would put "Here comes
      // James" ahead of the score. The delay lets the total land first and adds a
      // deliberate beat between the two.
      clearTimeout(turnIntroTimer.current)
      if (introLine) {
        sound.prepare(introLine, { soon: true })
        turnIntroTimer.current = setTimeout(() => sound.say(introLine), 1100)
      }
      return
    }
    const prog = activeProgress(game, cur)
    if (prevProgressRef.current != null && prog != null && prog > prevProgressRef.current) {
      sound.kerching()   // they hit what they needed
    }
    prevProgressRef.current = prog
  }, [game, phase])

  // ── Lead-change call (X01) ────────────────────────────────────────────────
  // Track who's nearest a finish (lowest score). When the leader changes mid-
  // match, the co-commentator (lower pitch) calls it. Only fires once a few
  // darts are in so the start-of-leg tie doesn't trigger it.
  useEffect(() => {
    if (phase !== 'match' || !game || game.over || (game.mode ?? 'X01') !== 'X01') {
      prevLeaderRef.current = null
      return
    }
    const ps = game.players || []
    if (ps.length < 2 || (game.dart_seq ?? 0) < 3) return
    let leader = null, best = Infinity
    ps.forEach((p) => { if (p.score < best) { best = p.score; leader = p.name } })
    const prev = prevLeaderRef.current
    if (prev != null && leader != null && leader !== prev) {
      sound.remark(pickLine('leadChange', { leader }), { delivery: 'excited' })
    }
    prevLeaderRef.current = leader
  }, [game, phase])

  // ── Full-screen focus mode ────────────────────────────────────────────────
  // Puts the cinematic stage itself into browser fullscreen (Fullscreen API,
  // with the webkit-prefixed fallback for Safari) so the dashboard chrome and
  // browser UI disappear and the match has the whole display. Esc exits
  // natively; the fullscreenchange listener keeps the toggle icon honest.
  useEffect(() => {
    const onFsChange = () =>
      setIsFullscreen(!!(document.fullscreenElement || document.webkitFullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    document.addEventListener('webkitfullscreenchange', onFsChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange)
      document.removeEventListener('webkitfullscreenchange', onFsChange)
    }
  }, [])

  const toggleFullscreen = () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen
      exit?.call(document)
    } else {
      const el = stageRef.current
      if (!el) return
      const request = el.requestFullscreen || el.webkitRequestFullscreen
      request?.call(el)
    }
  }

  const paused = !!game?.paused
  const togglePause = () => onPause?.(!paused)

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    sound.setEnabled(!next)
  }

  if (!game || players.length < 1) return null
  const theme = themeFor(game.mode ?? 'X01')

  const activeColor = COLORS[Math.max(0, activeIdx)] || COLORS[0]
  // Between visits, keep the finished visit on the board until its darts are
  // pulled. While a dart is being corrected, show the visit it was in.
  const visit = throwing ?? game.turn ?? []
  const onBoard = input.visit ?? (visit.length ? { player: game.current, darts: visit }
    : { player: lastThrower(game), darts: dartsPulled(game) ? [] : game.display_turn })
  const darts = toBoardDarts(onBoard.darts, activeColor, cinPlayers[onBoard.player]?.look)

  const poses = cinPlayers.map((_, i) => {
    if (winnerIdx != null) return i === winnerIdx ? 'celebrate' : 'defeated'
    if (reaction?.index === i) return reaction.pose
    return i === activeIdx ? poseForState(animState) : 'idle'
  })

  const stat = (p) => ({ darts: p.darts, pts: (p.avg * p.darts) / 3 })

  // Which players get a flanking caricature. 1-2 players → fixed P1/P2; 3+ →
  // the active thrower on the left (everyone is listed in the panels below),
  // once the previous one has finished reacting.
  const sideChars = players.length <= 2
    ? { left: 0, right: players.length > 1 ? 1 : null }
    : { left: reaction?.index ?? Math.max(0, activeIdx), right: null }

  return (
    <div ref={stageRef}
      className={`relative w-full h-dvh overflow-hidden bg-pit text-sisal ${crowdReact ? 'cin-crowd-react' : ''}`}>
      <style>{CSS}</style>
      <div className="cin-bg" />
      <div className="cin-spot cin-spot-a" />
      <div className="cin-spot cin-spot-b" />
      {/* Crowd silhouettes: a darkened band low on the stage, behind the board
          and the SideChar panels (z below them). Idle sway always; bounces when
          the root carries .cin-crowd-react on a big moment. */}
      <div className="cin-crowd">
        <div className="cin-crowd-sway w-full h-full">
          <CrowdRow accent={theme.accent} />
        </div>
      </div>

      {/* Top bar */}
      <div className="absolute top-0 inset-x-0 flex flex-wrap items-center gap-2 px-4 py-3 z-50">
        <h1 className="heading mr-auto">{gameTitle(game)}</h1>
        <AutodartsStatus status={game.autodarts} />
        {(phase === 'walkon' || phase === 'h2h') && (
          <button type="button" onClick={skipIntro} className="btn">Skip to rules</button>
        )}
        {phase === 'match' && !game.over && (
          <>
            <button type="button" className="btn" onClick={input.undo}><Undo2 className="w-4 h-4" /> Undo dart</button>
            <button type="button" className={`btn ${input.correcting ? 'bg-sisal border-sisal text-ink' : ''}`}
              disabled={!input.canCorrect} onClick={input.toggleCorrect} aria-pressed={input.correcting}>
              {input.correcting ? 'Cancel correction' : 'Correct a dart'}
            </button>
            <button type="button" onClick={togglePause} className="btn px-3" aria-label={paused ? 'Resume' : 'Pause'}>
              {paused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
            </button>
          </>
        )}
        <JibeSwitch party={game.party} />
        <button type="button" onClick={toggleFullscreen} className="btn px-3" aria-label={isFullscreen ? 'Leave full screen' : 'Full screen'}>
          {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
        </button>
        <button type="button" onClick={toggleMute} className="btn px-3" aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
        <button type="button" onClick={onExit} className="btn">Scoreboard view</button>
      </div>

      {/* Paused overlay */}
      {phase === 'match' && paused && !game.over && (
        <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center gap-6 bg-pit/85">
          <p className="font-score font-bold text-8xl leading-none">Paused</p>
          <button type="button" onClick={togglePause} className="btn-go"><Play className="w-5 h-5" /> Resume</button>
        </div>
      )}

      {/* Walk-on intro */}
      {phase === 'walkon' && <WalkOnCard key={walkonIdx} pl={cinPlayers[walkonIdx]} />}

      {/* Head-to-head "tale of the tape" (2-player games, between walk-ons and
          rules). Renders only with both players; H2HCard no-ops without data. */}
      {phase === 'h2h' && cinPlayers.length === 2 && (
        <H2HCard a={cinPlayers[0]} b={cinPlayers[1]} h2h={h2h} theme={theme} onContinue={skipIntro} />
      )}

      {/* Rules / how-to-play card */}
      {phase === 'rules' && <RulesCard rules={rulesFor(game)} players={cinPlayers} onStart={startMatch} theme={theme} />}

      {/* Killer spin-the-wheel number pick */}
      {phase === 'spin' && (
        <KillerSpin
          game={game}
          accent={theme.accent}
          auto={handsFree}
          onConfirm={beginPlay}
        />
      )}

      {/* Match stage */}
      {phase === 'match' && (
        <div className="absolute inset-0 z-10 flex flex-col pt-16 max-sm:pt-32">
          <div className="cin-stage flex-1 relative flex items-center justify-center min-h-0">
            <div className="cin-board-glow" />
            <div className="cin-zoom cin-board">
              <BroadcastBoard darts={darts} targets={boardTargets(game)} targetColor={activeColor} onPick={input.onPick} />
            </div>
            {/* Flanking caricatures. For 1-2 players, left=P1 / right=P2. For 3+
                players the side art follows the active thrower (left) so the
                person at the oche is always on screen; everyone shows below. */}
            {sideChars.left != null && cinPlayers[sideChars.left] && (
              <SideChar pl={cinPlayers[sideChars.left]} pose={poses[sideChars.left]} side="left"
                active={activeIdx === sideChars.left || reaction?.index === sideChars.left}
                defeated={winnerIdx != null && winnerIdx !== sideChars.left} />
            )}
            {sideChars.right != null && cinPlayers[sideChars.right] && (
              <SideChar pl={cinPlayers[sideChars.right]} pose={poses[sideChars.right]} side="right"
                active={activeIdx === sideChars.right || reaction?.index === sideChars.right}
                defeated={winnerIdx != null && winnerIdx !== sideChars.right} />
            )}
          </div>

          {input.correcting ? (
            <CorrectBar input={input} players={players} className="z-30 self-center justify-center mx-4 mb-1.5 px-4 py-2 rounded-lg bg-panel" />
          ) : game.checkout && activeIdx >= 0 && (
            <p role="status" className="cin-hint self-center">{`Finish  ${checkoutText(game)}`}</p>
          )}

          <div className="flex max-sm:flex-wrap gap-3 items-stretch px-4 pb-4 pt-2 z-30">
            {hasModeBoard(game) && game.mode !== 'Halve It' ? (
              <div className="mx-auto w-full max-w-4xl"><ModeBoard game={game} hot={winnerIdx ?? activeIdx} showLegs /></div>
            ) : cinPlayers.map((cp, i) => (
              <Panel key={i} pl={cp} score={panelScore(game, players[i])} sub={panelSub(game, players[i])}
                legs={players[i].legs} legsToWin={game.legs_to_win}
                sets={players[i].sets} setsToWin={game.sets_to_win} stat={stat(players[i])}
                mirror={players.length === 2 && i === 1} active={activeIdx === i} won={winnerIdx === i}
                visitDarts={activeIdx === i ? visit : []} />
            ))}
          </div>
          {game.mode === 'Halve It' && <div className="px-4 pb-4 z-30"><ModeBoard game={game} /></div>}
        </div>
      )}

      {/* Win confetti — themed to the mode's palette */}
      {phase === 'match' && game.over && <Confetti colors={theme.confetti} />}

      {/* Big calls (themed win / elimination / big score) */}
      {bigCall && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center pointer-events-none px-4">
          <div className="cin-flash" />
          {bigCall.elim ? (
            <>
              <div className="cin-elim">{bigCall.text}</div>
              <div className="cin-elim-sub">{bigCall.sub}</div>
            </>
          ) : bigCall.feat ? (
            <div className="cin-feat" style={{ '--feat-accent': theme.accent }}>
              <div className="cin-feat-text">{bigCall.text}</div>
              <div className="cin-feat-sub">{bigCall.sub}</div>
            </div>
          ) : (
            <>
              <div className="cin-bigcall">{bigCall.text}</div>
              <div className="cin-bigcall-sub">{bigCall.sub}</div>
            </>
          )}
        </div>
      )}

      {/* Win-moment finale: slow-mo winning-dart replay, then the result. */}
      {winScene?.replaying && cinPlayers[winScene.winnerIdx] && (
        <WinReplay
          winner={cinPlayers[winScene.winnerIdx]}
          pos={winScene.pos}
          rot={dartTilt((game.display_turn?.length ?? 1) - 1)}
          mode={game.mode ?? 'X01'}
          onDone={() => setWinScene((w) => w && { ...w, replaying: false })}
        />
      )}
      {winScene && !winScene.replaying && (
        <div className="absolute inset-0 z-[55]">
          <Winner game={game} avatarMap={avatarMap} onNavigate={onNavigate}
            onReplay={winScene.pos ? () => setWinScene({ ...winScene, replaying: true }) : undefined} />
        </div>
      )}

      {/* Live camera feed — mounted in both phases so it begins warming up
          during the walk-on; in match it becomes a draggable inset. Rendered in
          a single, stable spot so the MJPEG connection never remounts. */}
      {cameraSrc && (
        <div
          ref={camRef}
          onPointerDown={phase === 'match' ? onCamPointerDown : undefined}
          onPointerMove={phase === 'match' ? onCamPointerMove : undefined}
          onPointerUp={phase === 'match' ? onCamPointerUp : undefined}
          onPointerCancel={phase === 'match' ? onCamPointerUp : undefined}
          style={phase === 'match'
            ? (camPos ? { left: camPos.x, top: camPos.y } : { right: 8, bottom: 8 })
            : { left: 16, bottom: 16 }}
          className={`group absolute aspect-video rounded-lg overflow-hidden border bg-pit select-none transition-[width,opacity] duration-500 ${
            phase === 'match'
              ? `z-30 w-36 sm:w-44 touch-none ${dragging ? 'cursor-grabbing border-sisal ring-2 ring-sisal' : 'cursor-grab border-line'}`
              : 'z-10 w-28 opacity-70 border-line pointer-events-none'
          }`}>
          <img src={cameraSrc} alt="camera" draggable={false}
            className="w-full h-full object-cover pointer-events-none" />
          {phase !== 'match' && (
            <span className="absolute inset-x-0 bottom-0 text-xs text-center bg-pit/80 pointer-events-none">Warming up</span>
          )}
          {phase === 'match' && (
            <span className="absolute top-1 right-1 p-0.5 rounded bg-pit/70 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
              <Move className="w-3 h-3" />
            </span>
          )}
        </div>
      )}
    </div>
  )
}
