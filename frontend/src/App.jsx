import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Settings, LineChart, Target, Camera, Crosshair,
  Play, Square, RefreshCw, Layers, Trophy, Undo2, Plus, X, Check, Bug, Star,
  Maximize2, Minimize2, Menu, ChevronLeft, Power, Swords, AlertTriangle
} from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Cell
} from 'recharts'
import DartBoard from './DartBoard'
import AvatarPicker from './components/AvatarPicker'
import OcheCam from './components/OcheCam'
import Tournament from './components/Tournament'
import Caricature from './art/Caricature'
import { useThrowAnimation } from './hooks/useThrowAnimation'
import { ThrowState } from './config/timing'
import CinematicDemo from './cinematic/CinematicDemo'
import CinematicGame from './cinematic/CinematicGame'
import { unlockAudio, sound, getAvailableVoices, setSelectedVoice, getSelectedVoiceURI, onVoicesReady, KOKORO_VOICES, kokoroStatus, setKokoroProgressCallback } from './cinematic/audio'
import { SCRIPTS } from './cinematic/scripts'
import { getAvatar, NEMESIS_AVATAR_ID, NEMESIS_NAME } from './config/avatars'

const API_URL = 'http://localhost:8000/api'
const WS_URL = 'ws://localhost:8000/ws/game'
const JSON_HEADERS = { 'Content-Type': 'application/json' }

function scoreToWords(n) {
  if (n === 180) return 'One hundred and eighty!'
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
  if (n === 0) return 'zero'
  if (n < 20) return ones[n]
  if (n < 100) { const t = Math.floor(n / 10), o = n % 10; return o ? `${tens[t]}-${ones[o]}` : tens[t] }
  const rem = n - 100
  if (rem === 0) return 'One hundred'
  if (rem < 20) return `One hundred and ${ones[rem]}`
  const t = Math.floor(rem / 10), o = rem % 10
  return `One hundred and ${o ? `${tens[t]}-${ones[o]}` : tens[t]}`
}

function visitTotalToSpeech(total, { bust = false, legWon = false } = {}) {
  if (bust) return '<speak><prosody pitch="-2st" rate="slow">No score!</prosody></speak>'
  const words = scoreToWords(total)
  const cap = words.charAt(0).toUpperCase() + words.slice(1)
  if (legWon) {
    return total === 180
      ? `<speak><prosody rate="slow" pitch="+3st">Game <break time="300ms"/> shot!</prosody> <emphasis level="strong">${cap}!</emphasis></speak>`
      : `<speak><prosody rate="slow" pitch="+3st">Game <break time="300ms"/> shot!</prosody> <prosody pitch="+2st">${cap}!</prosody></speak>`
  }
  if (total === 180) return `<speak><prosody rate="fast" pitch="+3st">One hundred and eighty!</prosody></speak>`
  return `<speak><prosody pitch="+1st">${cap}.</prosody></speak>`
}

// ── Live game state via WebSocket push (auto-reconnecting) ──────────────────
function useGame() {
  const [game, setGame] = useState(null)

  useEffect(() => {
    let stopped = false
    let ws
    let retry

    const connect = () => {
      ws = new WebSocket(WS_URL)
      ws.onmessage = (e) => {
        let data
        try { data = JSON.parse(e.data) } catch { return }
        setGame(data)
      }
      ws.onclose = () => { if (!stopped) retry = setTimeout(connect, 1000) }
      ws.onerror = () => ws.close()
    }
    connect()

    return () => { stopped = true; clearTimeout(retry); if (ws) ws.close() }
  }, [])

  const refresh = useCallback(() => {}, [])
  return [game, refresh]
}

const hasGame = (g) => g && g.running !== false && Array.isArray(g.players)

// ── Confidence badge helpers ────────────────────────────────────────────────
function ConfBadge({ confidence }) {
  if (!confidence || confidence === 'confirmed') return null
  return (
    <span className={`inline-block w-1.5 h-1.5 rounded-full ml-1 -mt-0.5 align-middle ${
      confidence === 'provisional' ? 'bg-amber-400' : 'bg-red-400'
    }`} title={confidence} />
  )
}

// ── Scoreboard ─────────────────────────────────────────────────────────────
function PlayerRow({ p, active, avatar, displayTurn }) {
  const icon = getAvatar(avatar)
  return (
    <div className={`flex items-center justify-between rounded-xl px-5 py-4 border transition-all ${
      active ? 'bg-cyan-500/10 border-cyan-400/50 shadow-[0_0_25px_rgba(0,240,255,0.15)]'
             : 'bg-white/5 border-white/10'}`}>
      <div className="flex items-center gap-3">
        {icon && (
          <div className="w-8 h-8 rounded-full overflow-hidden border border-white/20" style={{ background: icon.bg }}>
            <Caricature variant={icon.variant} framing="bust" className="w-full h-full" />
          </div>
        )}
        {active && !icon && <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />}
        <div>
          <div className={`font-semibold tracking-wide ${active ? 'text-white' : 'text-white/70'}`}>{p.name}</div>
          <div className="text-[11px] text-white/40 uppercase tracking-wider">
            Sets {p.sets} · Legs {p.legs} · {p.avg.toFixed(1)} avg
          </div>
          {active && displayTurn?.length > 0 && (
            <div className="flex gap-1 mt-1.5">
              {[0, 1, 2].map(i => {
                const d = displayTurn[i]
                return (
                  <span key={i} className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                    d ? (d.label === 'Miss' ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                           : 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/25')
                      : 'bg-white/5 border border-dashed border-white/15 text-transparent'
                  }`}>
                    {d ? <>{d.label}<ConfBadge confidence={d.confidence} /></> : '·'}
                  </span>
                )
              })}
            </div>
          )}
        </div>
      </div>
      <div className={`text-4xl font-bold tabular-nums ${active ? 'text-cyan-300' : 'text-white/50'}`}>
        {p.score}
      </div>
    </div>
  )
}

function Scoreboard({ game, avatarMap }) {
  if (!hasGame(game)) {
    return (
      <div className="text-center text-white/40 py-10 text-sm">
        No game yet — start one in <span className="text-cyan-400">Settings</span>.
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {game.over && (
        <div className="flex items-center gap-3 rounded-xl px-5 py-4 bg-emerald-500/15 border border-emerald-400/50">
          <Trophy className="w-6 h-6 text-emerald-300" />
          <span className="text-lg font-semibold text-emerald-200">{game.message}</span>
        </div>
      )}
      {game.players.map((p, i) => (
        <PlayerRow key={i} p={p} active={i === game.current && !game.over}
          avatar={avatarMap[p.name]}
          displayTurn={i === game.current ? (game.display_turn || game.turn) : null} />
      ))}
    </div>
  )
}

// ── Pub chalkboard game menu ────────────────────────────────────────────────
// The game picker is styled as the chalkboard by the door of the pub: sections
// of house classics, crowd pleasers and the deep-cut pub legends, with the
// chosen game ringed in chalk.
const PUB_MENU = [
  { section: 'House Classics', grid: true, items: [
    { id: '301', desc: 'Quick race to zero' },
    { id: '501', desc: 'The championship classic', pick: true },
    { id: '701', desc: 'For the long haul' },
  ]},
  { section: 'Crowd Pleasers', items: [
    { id: 'Cricket', desc: 'Close 20–15 & bull, own the board' },
    { id: 'Killer', desc: 'Take lives — last one standing', tag: '3+ players' },
    { id: 'Shanghai', desc: 'Single, double, treble — instant glory' },
    { id: 'Around the Clock', desc: '1 to 20 then bull, first one home' },
    { id: 'Count Up', desc: 'Pile it high, biggest total takes it' },
  ]},
  { section: 'Pub Legends', items: [
    { id: 'Halve It', desc: 'Miss the target, lose half your score' },
    { id: 'Gotcha', desc: 'Exact score wins — catch ’em, reset ’em' },
    { id: 'Baseball', desc: 'Nine innings of runs, extras on a tie' },
    { id: "Bob's 27", desc: 'The doubles gauntlet — survive or bust' },
    { id: 'Scram', desc: 'One blocks, one scores, then swap', tag: '2 players' },
  ]},
]

const CHALK_CSS = `
.chalkboard { background:
    radial-gradient(130% 110% at 28% -10%, #2b3e33 0%, #1a2921 55%, #121d17 100%);
  border: 8px solid #7a5738; border-radius: 12px;
  box-shadow: inset 0 0 60px rgba(0,0,0,.55), inset 0 0 6px rgba(255,255,255,.06),
    0 12px 30px rgba(0,0,0,.45);
  font-family: 'Chalkboard SE','Comic Sans MS','Segoe Print',cursive; }
.chalk-head { color:#f6f2e4; text-shadow: 0 0 8px rgba(255,255,255,.28); }
.chalk-sub { color: rgba(246,242,228,.45); }
.chalk-section { color:#f3cf6f; border-bottom: 1px dashed rgba(243,207,111,.35); padding-bottom: 3px; }
.chalk-item { color: rgba(240,236,224,.78); border: 2px solid transparent; border-radius: 12px;
  transition: background .15s, color .15s; cursor: pointer; }
.chalk-item:hover { background: rgba(255,255,255,.06); color: #fff; }
.chalk-name { font-weight: 700; }
.chalk-desc { color: rgba(240,236,224,.42); font-style: italic; }
.chalk-item:hover .chalk-desc { color: rgba(240,236,224,.65); }
.chalk-tag { font-size: 9px; letter-spacing: .12em; text-transform: uppercase; color: #9edfc8;
  border: 1px solid rgba(158,223,200,.45); border-radius: 999px; padding: 1px 7px; white-space: nowrap; }
.chalk-star { color: #f3cf6f; }
.chalk-picked, .chalk-picked:hover { color:#fff; background: rgba(255,255,255,.05);
  border-color: rgba(255,255,255,.85);
  border-radius: 14px 18px 12px 16px / 22px 14px 20px 12px;  /* wobbly chalk ring */
  transform: rotate(-.5deg);
  box-shadow: 0 0 16px rgba(255,255,255,.12); }
.chalk-picked .chalk-desc { color: rgba(240,236,224,.7); }
`

// ── Game setup form ─────────────────────────────────────────────────────────
function GameSetup({ onStarted, config }) {
  const [players, setPlayers] = useState([{ name: 'Player 1', avatar: 'pubguy', is_ai: false, ai_level: 'Beginner' }])
  const [gameMode, setGameMode] = useState('501')
  const [startScore, setStartScore] = useState(501)
  const [doubleOut, setDoubleOut] = useState(true)
  const [checkIn, setCheckIn] = useState('straight')  // straight | double | master
  const [rounds, setRounds] = useState(8)
  const [lives, setLives] = useState(3)
  const [killerIn, setKillerIn] = useState('marks')  // marks (Standard) | double (Hard)
  const [gotchaTarget, setGotchaTarget] = useState(301)
  const [legs, setLegs] = useState(3)
  const [debug, setDebug] = useState(false)
  const [busy, setBusy] = useState(false)

  const X01_MODES = ['301', '501', '701']
  const isX01 = X01_MODES.includes(gameMode)
  const usesRounds = gameMode === 'Count Up' || gameMode === 'Shanghai'
  const usesLives = gameMode === 'Killer'
  const needsTwo = gameMode === 'Scram'

  const setPlayerName = (i, v) => setPlayers(players.map((p, j) => (j === i ? { ...p, name: v } : p)))
  // Picking the nemesis persona pins the player as an AI named NEMESIS_NAME so
  // the backend's nemesis ramp + trash-talk recognise it.
  const setPlayerAvatar = (i, v) => setPlayers(players.map((p, j) => (
    j === i
      ? (v === NEMESIS_AVATAR_ID
          ? { ...p, avatar: v, name: NEMESIS_NAME, is_ai: true, ai_level: p.ai_level || 'Semi Pro' }
          : { ...p, avatar: v })
      : p)))
  const setPlayerType = (i, is_ai) => setPlayers(players.map((p, j) => (j === i ? { ...p, is_ai } : p)))
  const setPlayerLevel = (i, ai_level) => setPlayers(players.map((p, j) => (j === i ? { ...p, ai_level } : p)))
  const addPlayer = () => players.length < 6 && setPlayers([...players, { name: `Player ${players.length + 1}`, avatar: 'pubguy', is_ai: false, ai_level: 'Beginner' }])
  const removePlayer = (i) => players.length > 1 && setPlayers(players.filter((_, j) => j !== i))

  const start = async () => {
    unlockAudio()
    setBusy(true)
    try {
      const playerConfigs = players.map(p => ({
        name: p.name,
        is_ai: p.is_ai || false,
        ai_level: p.ai_level || 'Beginner'
      }))
      await fetch(`${API_URL}/game/new`, {
        method: 'POST', headers: JSON_HEADERS,
        body: JSON.stringify({
          players: playerConfigs,
          mode: isX01 ? 'X01' : gameMode,
          start_score: isX01 ? startScore : (gameMode === 'Gotcha' ? gotchaTarget : null),
          check_in: isX01 ? checkIn : 'straight',
          double_in: isX01 && checkIn !== 'straight',
          double_out: doubleOut,
          rounds: usesRounds ? rounds : null,
          lives: usesLives ? lives : null,
          killer_in: usesLives ? killerIn : null,
          legs_to_win: Math.ceil(legs / 2), sets_to_win: 1, debug,
        }),
      })

      const pMap = {}
      players.forEach(p => pMap[p.name] = p.avatar)
      // Anything other than plain 301/501 launches straight into cinematic mode.
      const forceCinematic = !['301', '501'].includes(gameMode)
      onStarted?.(pMap, { forceCinematic })
    } finally { setBusy(false) }
  }

  return (
    <div className="max-w-xl w-full mx-auto space-y-6 p-8">
      <div>
        <style>{CHALK_CSS}</style>
        <label className="text-xs uppercase tracking-widest text-white/40">Game Type</label>
        <div className="chalkboard mt-2 px-5 py-4">
          <div className="text-center mb-3">
            <div className="chalk-head text-lg tracking-[0.25em] uppercase">★ Tonight&rsquo;s Games ★</div>
            <div className="chalk-sub text-[11px]">chalk up · throw well · the board is always right</div>
          </div>
          {PUB_MENU.map((sec) => (
            <div key={sec.section} className="mb-3 last:mb-0">
              <div className="chalk-section text-[11px] uppercase tracking-[0.3em] mb-1.5">{sec.section}</div>
              {sec.grid ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {sec.items.map((item) => (
                    <button key={item.id}
                      onClick={() => { setGameMode(item.id); setStartScore(parseInt(item.id, 10)) }}
                      title={item.desc}
                      className={`chalk-item px-3 py-1.5 text-center ${gameMode === item.id ? 'chalk-picked' : ''}`}>
                      <span className="chalk-name text-base">{item.id}{item.pick && <span className="chalk-star"> ★</span>}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-0.5">
                  {sec.items.map((item) => (
                    <button key={item.id} onClick={() => setGameMode(item.id)}
                      className={`chalk-item w-full px-3 py-1.5 flex items-baseline gap-3 ${gameMode === item.id ? 'chalk-picked' : ''}`}>
                      <span className="chalk-name text-base whitespace-nowrap">{item.id}</span>
                      <span className="chalk-desc text-[11px] flex-1 text-right min-w-0 truncate">{item.desc}</span>
                      {item.tag && <span className="chalk-tag shrink-0">{item.tag}</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        {!['301', '501'].includes(gameMode) && (
          <div className="mt-3 text-xs text-amber-300/80 bg-amber-500/10 p-3 rounded-xl border border-amber-500/20 flex items-center gap-2">
            <Star className="w-3.5 h-3.5 shrink-0" /> {gameMode} launches in Cinematic broadcast mode.
          </div>
        )}
      </div>

      {isX01 && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest text-white/40">Check-In</label>
            <div className="flex gap-2 mt-2">
              {[['straight', 'Straight'], ['double', 'Double'], ['master', 'Master']].map(([v, lbl]) => (
                <button key={v} onClick={() => setCheckIn(v)}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                    checkIn === v ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                  }`}>{lbl}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest text-white/40">Out Rule</label>
            <div className="flex gap-2 mt-2">
              <button onClick={() => setDoubleOut(false)}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                  !doubleOut ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                }`}>Straight</button>
              <button onClick={() => setDoubleOut(true)}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                  doubleOut ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                }`}>Double</button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        {usesRounds && (
          <div>
            <label className="text-xs uppercase tracking-widest text-white/40">Rounds</label>
            <div className="flex gap-2 mt-2">
              {(gameMode === 'Shanghai' ? [7, 10, 20] : [5, 8, 10]).map(r => (
                <button key={r} onClick={() => setRounds(r)}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                    rounds === r ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                  }`}>{r}</button>
              ))}
            </div>
          </div>
        )}
        {usesLives && (
          <div>
            <label className="text-xs uppercase tracking-widest text-white/40">Lives</label>
            <div className="flex gap-2 mt-2">
              {[3, 5, 7].map(l => (
                <button key={l} onClick={() => setLives(l)}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                    lives === l ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                  }`}>{l}</button>
              ))}
            </div>
          </div>
        )}
        {usesLives && (
          <div>
            <label className="text-xs uppercase tracking-widest text-white/40">Arm to Start</label>
            <div className="flex gap-2 mt-2">
              {[['marks', 'Standard'], ['double', 'Hard']].map(([v, lbl]) => (
                <button key={v} onClick={() => setKillerIn(v)}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                    killerIn === v ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                  }`}>{lbl}</button>
              ))}
            </div>
          </div>
        )}
        {usesLives && (
          <div className="col-span-2 text-xs text-white/40 bg-white/5 p-2.5 rounded-xl border border-white/5">
            Each player is auto-assigned a number (20, 19, 18…).
            {killerIn === 'double'
              ? ' Hard: arm by hitting your own DOUBLE.'
              : ' Standard: arm with 3 hits on your number (treble arms at once).'}
            {' '}Then knock out the rest. Best with 3+ players.
          </div>
        )}
        {gameMode === 'Gotcha' && (
          <div>
            <label className="text-xs uppercase tracking-widest text-white/40">Race To</label>
            <div className="flex gap-2 mt-2">
              {[201, 301, 501].map(t => (
                <button key={t} onClick={() => setGotchaTarget(t)}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                    gotchaTarget === t ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                  }`}>{t}</button>
              ))}
            </div>
          </div>
        )}
        {['Halve It', "Bob's 27", 'Baseball'].includes(gameMode) && (
          <div className="col-span-2 text-xs text-white/40 bg-white/5 p-2.5 rounded-xl border border-white/5">
            {gameMode === 'Halve It' && 'Rounds: 20s → 16s → any double → 17s → 18s → any treble → 19s → bull. Blank a round and your score is halved.'}
            {gameMode === "Bob's 27" && 'Start on 27. D1 → D2 → … → D20 → bull. Hits add the double, a blank round subtracts it — below 1 and you\'re out.'}
            {gameMode === 'Baseball' && '9 innings; only the inning\'s number scores (single 1 run, double 2, treble 3). Ties go to extra innings.'}
          </div>
        )}
        <div>
          <label className="text-xs uppercase tracking-widest text-white/40">Best of (Legs)</label>
          <div className="flex gap-2 mt-2">
            {[1, 3, 5].map(l => (
              <button key={l} onClick={() => setLegs(l)}
                className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-all ${
                  legs === l ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
                }`}>{l}</button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <label className="text-xs uppercase tracking-widest text-white/40">Players</label>
        <div className="space-y-4 mt-2">
          {players.map((p, i) => (
            <div key={i} className="flex flex-col gap-2 bg-white/5 p-3 rounded-xl border border-white/5">
              <div className="flex gap-4 items-center">
                <AvatarPicker selectedId={p.avatar} onChange={(id) => setPlayerAvatar(i, id)} />
                <div className="flex-1 flex gap-2">
                  <input value={p.name} onChange={(e) => setPlayerName(i, e.target.value)}
                    className="flex-1 px-4 py-2.5 rounded-lg bg-black/50 border border-white/10 focus:border-cyan-400/50 outline-none text-sm" />
                  {players.length > 1 && (
                    <button onClick={() => removePlayer(i)}
                      className="px-3 rounded-lg bg-white/5 hover:bg-red-500/20 border border-white/10 text-white/50 hover:text-red-300">
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <div className="flex gap-2 justify-end items-center mt-1">
                <span className="text-xs text-white/40 uppercase">Type:</span>
                <select 
                  value={p.is_ai ? 'AI' : 'Human'} 
                  onChange={(e) => setPlayerType(i, e.target.value === 'AI')}
                  className="bg-black/50 border border-white/10 rounded-lg px-2 py-1 text-xs outline-none focus:border-cyan-400/50"
                >
                  <option value="Human">Human</option>
                  <option value="AI">AI Player</option>
                </select>
                {p.is_ai && (
                  <select 
                    value={p.ai_level || 'Beginner'} 
                    onChange={(e) => setPlayerLevel(i, e.target.value)}
                    className="bg-black/50 border border-white/10 rounded-lg px-2 py-1 text-xs outline-none focus:border-cyan-400/50 text-cyan-300"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Semi Pro">Semi Pro</option>
                    <option value="Pro">Pro</option>
                  </select>
                )}
              </div>
            </div>
          ))}
          {players.length < 6 && (
            <button onClick={addPlayer}
              className="flex items-center gap-2 text-sm text-cyan-400/80 hover:text-cyan-300 px-2 py-1">
              <Plus className="w-4 h-4" /> Add player
            </button>
          )}
        </div>
      </div>
      <button onClick={() => setDebug(!debug)}
        className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold border transition-all ${
          debug ? 'bg-amber-500/20 border-amber-400/50 text-amber-300' : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
        }`}>
        <span className="flex flex-col text-left">
          <span>Debug recording</span>
          <span className="text-[11px] font-normal opacity-60">Record video + telemetry of this match to debug_recordings/ for diagnosis</span>
        </span>
        <span className={`shrink-0 w-10 h-6 rounded-full p-0.5 transition-colors ${debug ? 'bg-amber-400/70' : 'bg-white/15'}`}>
          <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${debug ? 'translate-x-4' : ''}`} />
        </span>
      </button>

      {config?.source !== 'autodarts' && config?.cameras_present === false && (
        <div className="text-xs text-amber-300/85 bg-amber-500/10 p-4 rounded-xl border border-amber-500/20 flex flex-col gap-2">
          <div className="flex items-center gap-2 font-semibold text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" /> No cameras detected.
          </div>
          <p className="text-white/60 leading-relaxed">
            You can still start the match and play. The system will run in <strong>Demo Mode</strong> where you can manually enter scores by clicking on the dartboard or using the keyboard.
          </p>
        </div>
      )}

      {needsTwo && players.length !== 2 && (
        <div className="text-xs text-amber-300/85 bg-amber-500/10 p-3 rounded-xl border border-amber-500/20">
          Scram is strictly a 2-player game — {players.length < 2 ? 'add' : 'remove'} a player to start.
        </div>
      )}
      <button onClick={start} disabled={busy || (needsTwo && players.length !== 2)}
        className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500/30 to-fuchsia-500/30 hover:from-cyan-500/40 hover:to-fuchsia-500/40 border border-cyan-400/30 font-semibold tracking-wide disabled:opacity-50">
        <Check className="w-5 h-5" /> Start game
      </button>
    </div>
  )
}

// ── MJPEG stream + input forwarding ────────────────────────────────────────
function StreamViewer({ scriptName }) {
  const [src] = useState(() => `${API_URL}/stream/${scriptName}?t=${Date.now()}`)
  const post = (body) =>
    fetch(`${API_URL}/event/${scriptName}`, {
      method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body),
    }).catch(() => {})

  useEffect(() => {
    const onKey = (e) => post({ type: 'keydown', key: e.key })
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [scriptName])

  const mouse = (e, type) => {
    const img = e.currentTarget.querySelector('img')
    if (!img) return
    const rect = img.getBoundingClientRect()
    const nw = img.naturalWidth || 960
    const nh = img.naturalHeight || 540
    const imgRatio = nw / nh
    const rectRatio = rect.width / rect.height
    let rw = rect.width, rh = rect.height, ox = 0, oy = 0
    if (imgRatio > rectRatio) { rh = rect.width / imgRatio; oy = (rect.height - rh) / 2 }
    else { rw = rect.height * imgRatio; ox = (rect.width - rw) / 2 }
    const x = ((e.clientX - rect.left - ox) / rw) * nw
    const y = ((e.clientY - rect.top - oy) / rh) * nh
    post({ type, x, y })
  }

  return (
    <div
      className="relative w-full h-full flex items-center justify-center bg-black/40 rounded-xl overflow-hidden border border-white/10"
      onPointerDown={(e) => mouse(e, 'mousedown')}
      onPointerMove={(e) => e.buttons > 0 && mouse(e, 'mousemove')}
      onPointerUp={(e) => mouse(e, 'mouseup')}
    >
      <img src={src} className="max-w-full max-h-full object-contain pointer-events-none" alt={`${scriptName} stream`} />
    </div>
  )
}

function GameControls({ onRefresh, onNewGame }) {
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const [exiting, setExiting] = useState(false)
  const [exitRefused, setExitRefused] = useState(false)
  const [showDev, setShowDev] = useState(false)

  const undo = async () => {
    await fetch(`${API_URL}/game/undo`, { method: 'POST' }).catch(() => {})
    onRefresh?.()
  }
  const endGame = async () => {
    await fetch(`${API_URL}/game/end`, { method: 'POST' }).catch(() => {})
    setConfirmEnd(false)
    onRefresh?.()
  }
  const exitApp = async () => {
    setExiting(true)
    // Fire-and-forget: the server exits before it can reply, so the fetch
    // rejecting is the expected "success" path.
    const r = await fetch(`${API_URL}/shutdown`, { method: 'POST' }).catch(() => null)
    // Refused: only the machine running the server may stop it.
    if (r && !r.ok) { setExiting(false); setConfirmExit(false); setExitRefused(true) }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-3">
        <button onClick={undo} className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold transition-colors">
          <Undo2 className="w-4 h-4" /> Undo dart
        </button>
        <button onClick={onNewGame} className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-cyan-200 text-sm font-semibold transition-colors">
          <RefreshCw className="w-4 h-4" /> New game
        </button>
      </div>
      {/* Debug helpers, tucked behind a disclosure so match controls stay clean. */}
      <button onClick={() => setShowDev(!showDev)}
        className="w-full flex items-center justify-between px-2 py-1 text-[11px] uppercase tracking-widest text-white/30 hover:text-white/50 transition-colors">
        <span className="flex items-center gap-1.5"><Bug className="w-3 h-3" /> Developer tools</span>
        <span className={`transition-transform ${showDev ? 'rotate-180' : ''}`}>▾</span>
      </button>
      {showDev && (
        <div className="flex gap-2">
          <button onClick={async () => { await fetch(`${API_URL}/debug/simulate_hit`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ label: "T20" }) }); onRefresh?.(); }}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-400/30 text-fuchsia-200 text-sm font-semibold transition-colors">
            <Target className="w-4 h-4" /> Simulate T20
          </button>
          <button onClick={async () => { await fetch(`${API_URL}/debug/enter_review`, { method: 'POST' }); onRefresh?.(); }}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-sm font-semibold transition-colors"
            title="Force review mode (test missing-dart prompt)">
            <Bug className="w-4 h-4" /> Test review
          </button>
        </div>
      )}

      {!confirmEnd ? (
        <button onClick={() => setConfirmEnd(true)} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-red-500/15 border border-white/10 hover:border-red-400/30 text-white/50 hover:text-red-300 text-sm font-semibold transition-colors">
          <Square className="w-4 h-4" /> End game
        </button>
      ) : (
        <div className="flex gap-2">
          <button onClick={endGame} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-200 text-sm font-semibold transition-colors">
            <Check className="w-4 h-4" /> Confirm end
          </button>
          <button onClick={() => setConfirmEnd(false)} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 text-sm font-semibold transition-colors">
            <X className="w-4 h-4" /> Cancel
          </button>
        </div>
      )}

      {exitRefused && (
        <p className="text-xs text-amber-300/80 text-center">The server can only be stopped from the computer it runs on.</p>
      )}
      {exiting ? (
        <div className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-400/30 text-red-200 text-sm font-semibold">
          <Power className="w-4 h-4" /> Shutting down…
        </div>
      ) : !confirmExit ? (
        <button onClick={() => setConfirmExit(true)} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-red-500/15 border border-white/10 hover:border-red-400/30 text-white/50 hover:text-red-300 text-sm font-semibold transition-colors">
          <Power className="w-4 h-4" /> Exit &amp; stop server
        </button>
      ) : (
        <div className="flex gap-2">
          <button onClick={exitApp} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-200 text-sm font-semibold transition-colors">
            <Power className="w-4 h-4" /> Confirm exit
          </button>
          <button onClick={() => setConfirmExit(false)} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 text-sm font-semibold transition-colors">
            <X className="w-4 h-4" /> Cancel
          </button>
        </div>
      )}
    </div>
  )
}

function DebugSnapshot() {
  const [status, setStatus] = useState(null)
  const snap = async () => {
    setStatus('saving…')
    try {
      const r = await fetch(`${API_URL}/debug/snapshot`, { method: 'POST' })
      const d = await r.json()
      setStatus(`✓ ${d.ts}`)
    } catch { setStatus('failed') }
    setTimeout(() => setStatus(null), 4000)
  }
  return (
    <button onClick={snap} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-amber-500/15 border border-white/10 hover:border-amber-400/30 text-white/40 hover:text-amber-300 text-xs font-semibold transition-colors">
      <Bug className="w-3.5 h-3.5" />
      {status ?? 'Debug snapshot'}
    </button>
  )
}

function Placeholder({ icon: Icon, title, text }) {
  return (
    <div className="text-center space-y-5 opacity-60">
      <Icon className="w-20 h-20 mx-auto text-white/20" strokeWidth={1} />
      <div>
        <h3 className="text-xl font-light tracking-wider mb-2">{title}</h3>
        <p className="text-white/50 max-w-md mx-auto text-sm">{text}</p>
      </div>
    </div>
  )
}

function StreamPanel({ script, label, hint, extraButtons, allowPopout, autoStart = false }) {
  const [on, setOn] = useState(autoStart)
  const [popout, setPopout] = useState(false)
  
  const content = (
    <div className="w-full h-full flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <button onClick={() => setOn(!on)} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${on ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30' : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'}`}>
          {on ? <><Square className="w-3 h-3" /> Stop</> : <><Play className="w-3 h-3" /> Start {label}</>}
        </button>
        {on && extraButtons}
        {allowPopout && on && (
          <button onClick={() => setPopout(true)} className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 text-xs font-bold transition-colors ml-auto">
            <Maximize2 className="w-4 h-4" />
          </button>
        )}
        {!allowPopout && <span className="text-xs text-white/40">{hint}</span>}
      </div>
      <div className="flex-1 min-h-0 relative" onClick={() => { if (allowPopout && on) setPopout(true) }}>
        {on ? (
          <div className={allowPopout ? "w-full h-full cursor-pointer hover:ring-2 hover:ring-cyan-400/50 rounded-xl transition-all" : "w-full h-full"}>
            <StreamViewer scriptName={script} />
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center rounded-xl bg-black/30 border border-white/10 p-4">
            <Placeholder icon={Camera} title={`${label} idle`} text="Press Start to open the camera stream." />
          </div>
        )}
      </div>
    </div>
  )

  if (popout) {
    return (
      <>
        {content}
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4 sm:p-8 backdrop-blur-md"
             onClick={() => setPopout(false)}>
          <div className="w-full max-w-7xl h-full flex flex-col gap-4 relative" onClick={e => e.stopPropagation()}>
             <div className="flex justify-between items-center shrink-0">
                <div className="flex items-center gap-3">
                  <Camera className="w-6 h-6 text-cyan-400" />
                  <h3 className="text-xl tracking-wide font-light uppercase">{label} Stream</h3>
                </div>
                <button onClick={() => setPopout(false)} className="p-3 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors flex items-center gap-2">
                  <Minimize2 className="w-5 h-5" /> <span className="text-sm font-medium pr-1">Close</span>
                </button>
             </div>
             <div className="flex-1 min-h-0 rounded-xl overflow-hidden border border-white/20 bg-black shadow-2xl relative flex items-center justify-center">
                <StreamViewer scriptName={script} />
             </div>
          </div>
        </div>
      </>
    )
  }

  return content
}

function AlignButtons() {
  const send = (type) => fetch(`${API_URL}/event/align`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ type }) }).catch(() => {})
  return (
    <>
      <button onClick={() => send('auto')} className="px-3 py-2 rounded-lg bg-fuchsia-500/15 text-fuchsia-200 text-xs font-bold uppercase tracking-wider hover:bg-fuchsia-500/25">Auto-detect</button>
      <button onClick={() => send('confirm')} className="px-3 py-2 rounded-lg bg-cyan-500/15 text-cyan-200 text-xs font-bold uppercase tracking-wider hover:bg-cyan-500/25">Confirm camera</button>
      <button onClick={() => send('reset')} className="px-3 py-2 rounded-lg bg-white/5 text-white/60 text-xs font-bold uppercase tracking-wider hover:bg-white/10">Reset</button>
      <DebugSnapshot />
    </>
  )
}

function CorrectionBoard({ game, onRefresh, isLarge, boardDarts, ocheCam }) {
  const [armed, setArmed] = useState(false)
  const darts = boardDarts ?? game?.turn ?? []
  if (!hasGame(game)) {
    return (
      <div className={`rounded-xl bg-black/30 border border-white/10 p-4 space-y-3 relative ${isLarge ? 'h-full flex flex-col' : ''}`}>
         {isLarge && ocheCam && (
           <div className="absolute top-4 left-4 z-20">
             {ocheCam}
           </div>
         )}
         <div className="flex items-center justify-end shrink-0 min-h-[32px]">
           {!isLarge && <span className="text-xs uppercase tracking-widest text-white/40 mr-auto">Board</span>}
         </div>
         <div className={isLarge ? 'flex-1 min-h-0 flex items-center justify-center relative' : 'relative'}>
           <DartBoard darts={[]} />
         </div>
      </div>
    )
  }

  const pick = async (x_mm, y_mm) => {
    await fetch(`${API_URL}/game/correct`, {
      method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ x_mm, y_mm }),
    }).catch(() => {})
    setArmed(false)
    onRefresh?.()
  }
  const hasDart = game.turn && game.turn.some((d) => d.pos)

  return (
    <div className={`rounded-xl bg-black/30 border border-white/10 p-4 space-y-3 relative ${isLarge ? 'h-full flex flex-col' : ''}`}>
      {isLarge && ocheCam && (
        <div className="absolute top-4 left-4 z-20">
          {ocheCam}
        </div>
      )}
      <div className="flex items-center justify-end shrink-0 min-h-[32px]">
        {!isLarge && <span className="text-xs uppercase tracking-widest text-white/40 mr-auto">Board</span>}
        <button onClick={() => setArmed(!armed)} disabled={!hasDart}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider border transition-colors relative z-20 ${
            armed ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-white/60 hover:bg-white/10'} disabled:opacity-40`}>
          {armed ? 'Cancel' : 'Correct last dart'}
        </button>
      </div>
      <div className={isLarge ? 'flex-1 min-h-0 flex items-center justify-center relative' : 'relative'}>
        <DartBoard darts={darts} armed={armed} onPick={pick} />
      </div>
    </div>
  )
}

function MatchHistory() {
  const [rows, setRows] = useState([])
  useEffect(() => { fetch(`${API_URL}/history`).then((r) => r.json()).then(setRows).catch(() => setRows([])) }, [])
  if (rows.length === 0) return null
  return (
    <div className="rounded-xl bg-black/30 border border-white/10 p-4">
      <div className="text-xs uppercase tracking-widest text-white/40 mb-3">Recent matches</div>
      <div className="space-y-2">
        {rows.map((m, i) => (
          <div key={i} className="flex items-center justify-between text-sm border-b border-white/5 last:border-0 pb-2 gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <Trophy className="w-4 h-4 text-emerald-300" />
              <span className="font-medium">{m.winner}</span>
              <span className="text-white/40 text-xs">
                {m.mode && m.mode !== 'X01' ? m.mode : `${m.start_score}·${m.double_out ? 'DO' : 'SO'}`}
              </span>
            </div>
            <div className="text-white/50 text-xs truncate">
              {m.players.map((p) => `${p.name} ${p.sets}-${p.legs} (${p.avg})`).join('  ·  ')}
            </div>
            <span className="text-white/30 text-xs shrink-0">{m.ts}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Stats({ game }) {
  const data = hasGame(game) ? game.players.map((p) => ({ name: p.name, avg: Number(p.avg.toFixed(1)) })) : []
  const colors = ['#22d3ee', '#e879f9', '#34d399', '#fbbf24', '#f87171', '#a78bfa']
  return (
    <div className="w-full max-w-3xl mx-auto space-y-6">
      {!hasGame(game) && <Placeholder icon={LineChart} title="No active game" text="Start a game to see live averages." />}
      {hasGame(game) && (<>
      <div className="h-64 rounded-xl bg-black/30 border border-white/10 p-4">
        <div className="text-xs uppercase tracking-widest text-white/40 mb-2">3-dart average</div>
        <ResponsiveContainer width="100%" height="90%">
          <BarChart data={data}>
            <XAxis dataKey="name" tick={{ fill: '#ffffff80', fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: '#ffffff60', fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: '#ffffff10' }} contentStyle={{ background: '#111', border: '1px solid #333', borderRadius: 8 }} />
            <Bar dataKey="avg" radius={[6, 6, 0, 0]}>
              {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="rounded-xl bg-black/30 border border-white/10 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="text-white/40 uppercase tracking-wider text-[11px]">
            <tr className="border-b border-white/10">
              <th className="text-left px-5 py-3">Player</th>
              <th className="text-right px-5 py-3">Remaining</th>
              <th className="text-right px-5 py-3">Darts</th>
              <th className="text-right px-5 py-3">Avg</th>
              <th className="text-right px-5 py-3">Legs</th>
              <th className="text-right px-5 py-3">Sets</th>
            </tr>
          </thead>
          <tbody>
            {game.players.map((p, i) => (
              <tr key={i} className="border-b border-white/5 last:border-0">
                <td className="px-5 py-3 font-medium">{p.name}</td>
                <td className="px-5 py-3 text-right tabular-nums">{p.score}</td>
                <td className="px-5 py-3 text-right tabular-nums text-white/60">{p.darts}</td>
                <td className="px-5 py-3 text-right tabular-nums text-cyan-300">{p.avg.toFixed(1)}</td>
                <td className="px-5 py-3 text-right tabular-nums">{p.legs}</td>
                <td className="px-5 py-3 text-right tabular-nums">{p.sets}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>)}
      <MatchHistory />
    </div>
  )
}

const TABS = [
  { name: 'Dashboard', icon: Layers },
  { name: 'Live Track', icon: Target },
  { name: 'Align', icon: Crosshair },
  { name: 'Cameras', icon: Camera },
  { name: 'Cups', icon: Swords },
  { name: 'Stats', icon: LineChart },
  { name: 'Leaderboard', icon: Trophy },
  { name: 'Settings', icon: Settings },
]

function Leaderboard() {
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`${API_URL}/leaderboard`)
      .then(res => res.json())
      .then(d => {
        setData(d)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {loading ? (
        <div className="text-white/40 text-center py-8 flex justify-center items-center gap-2">
           <div className="w-4 h-4 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" /> Loading...
        </div>
      ) : data.length === 0 ? (
        <Placeholder icon={Trophy} title="No Data" text="Play some games to see the leaderboard." />
      ) : (
        <div className="rounded-xl bg-black/30 border border-white/10 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-white/40 uppercase tracking-wider text-[11px]">
              <tr className="border-b border-white/10 bg-black/40">
                <th className="text-center px-4 py-4 w-16">Rank</th>
                <th className="text-left px-5 py-4">Player</th>
                <th className="text-right px-5 py-4">Played</th>
                <th className="text-right px-5 py-4">Won</th>
                <th className="text-right px-5 py-4">Lost</th>
                <th className="text-right px-5 py-4">Win %</th>
                <th className="text-right px-5 py-4">Avg</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p, i) => (
                <tr key={i} className="border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors">
                  <td className="px-4 py-4 text-center font-bold text-white/50">{p.rank}</td>
                  <td className="px-5 py-4 font-medium text-cyan-300">{p.name}</td>
                  <td className="px-5 py-4 text-right tabular-nums text-white/60">{p.played}</td>
                  <td className="px-5 py-4 text-right tabular-nums text-emerald-400">{p.won}</td>
                  <td className="px-5 py-4 text-right tabular-nums text-red-400/80">{p.lost}</td>
                  <td className="px-5 py-4 text-right tabular-nums">{p.win_rate.toFixed(1)}%</td>
                  <td className="px-5 py-4 text-right tabular-nums font-bold text-fuchsia-300">{p.avg.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ── Missing-dart review modal ───────────────────────────────────────────────
function ReviewModal({ game }) {
  const review = game?.review
  const [busy, setBusy] = useState(false)

  if (!review) return null

  const addDart = async (x_mm, y_mm) => {
    setBusy(true)
    await fetch(`${API_URL}/game/review/add`, {
      method: 'POST', headers: JSON_HEADERS,
      body: JSON.stringify({ x_mm, y_mm }),
    }).catch(() => {})
    setBusy(false)
  }

  const confirm = async () => {
    setBusy(true)
    await fetch(`${API_URL}/game/review/confirm`, { method: 'POST' }).catch(() => {})
    setBusy(false)
  }

  const existing = review.darts || []
  const missing = review.missing || 0
  const added = (game.turn?.length || 0) - existing.length

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#0d0d14] border border-amber-400/40 shadow-2xl shadow-amber-500/10 overflow-hidden">
        {/* Header */}
        <div className="flex items-start gap-4 px-6 pt-6 pb-4 border-b border-white/10">
          <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Target className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white">Missing dart detected</h3>
            <p className="text-sm text-white/50 mt-0.5">
              {review.player}: {existing.length} dart{existing.length !== 1 ? 's' : ''} detected
              ({existing.join(', ')}). {missing - added} still missing.
            </p>
          </div>
        </div>

        {/* Dart chips */}
        <div className="px-6 py-4 flex items-center gap-2 flex-wrap border-b border-white/10">
          <span className="text-xs text-white/40 uppercase tracking-widest mr-1">Turn</span>
          {existing.map((label, i) => (
            <span key={i} className="px-2 py-1 rounded bg-cyan-500/15 border border-cyan-500/30 text-xs font-bold text-cyan-200">
              {label}
            </span>
          ))}
          {Array.from({ length: missing - added }).map((_, i) => (
            <span key={`m${i}`} className="px-2 py-1 rounded border border-dashed border-amber-400/40 text-xs text-amber-400/60">
              ?
            </span>
          ))}
          {Array.from({ length: added }).map((_, i) => (
            <span key={`a${i}`} className="px-2 py-1 rounded bg-amber-500/15 border border-amber-400/40 text-xs font-bold text-amber-200">
              added
            </span>
          ))}
        </div>

        {/* Board click to add */}
        {missing - added > 0 && (
          <div className="px-6 py-4 border-b border-white/10">
            <p className="text-xs text-white/50 mb-3">Click where the dart landed to add it:</p>
            <div className="max-w-[260px] mx-auto">
              <DartBoard darts={game.turn || []} armed onPick={addDart} />
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="px-6 py-4 flex gap-3">
          <button onClick={confirm} disabled={busy}
            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/5 border border-white/15 text-white/70 text-sm font-semibold hover:bg-white/10 disabled:opacity-50 transition-colors">
            <Check className="w-4 h-4" />
            {missing - added > 0 ? 'Dart(s) left the board / bounce-out' : 'Confirm visit'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Detection source config (Settings) ─────────────────────────────────────
// Map the board manager's latest event + clear state to a friendly status chip.
function boardStatus(config) {
  const ev = (config.board_event || '').toLowerCase()
  if (ev.includes('takeout') || ev.includes('take out')) {
    return { label: 'Take out in progress', dot: 'bg-amber-400', cls: 'border-amber-400/30 bg-amber-500/10 text-amber-200', pulse: true }
  }
  if (ev.includes('throw')) {
    return { label: 'Throw detected', dot: 'bg-cyan-400', cls: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200', pulse: true }
  }
  if (ev.includes('reset')) {
    return { label: 'Board reset', dot: 'bg-white/50', cls: 'border-white/15 bg-white/5 text-white/70', pulse: false }
  }
  if (config.awaiting_clear) {
    return { label: 'Waiting for board to clear', dot: 'bg-amber-400', cls: 'border-amber-400/30 bg-amber-500/10 text-amber-200', pulse: true }
  }
  return { label: 'Ready — waiting for throw', dot: 'bg-emerald-400', cls: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200', pulse: false }
}

function useConfig() {
  const [config, setConfig] = useState({
    source: 'autodarts', autodarts_url: 'ws://localhost:3180/api/events',
    autodarts_connected: false, offline: false,
  })

  // The poll doubles as a backend liveness probe: a failed fetch flips
  // `offline` so the sidebar can show "backend offline" instead of going quiet.
  const poll = useCallback(() => {
    fetch(`${API_URL}/config`).then(r => r.json())
      .then(d => setConfig(c => ({ ...c, ...d, offline: false })))
      .catch(() => setConfig(c => ({ ...c, offline: true })))
  }, [])

  useEffect(() => {
    poll()
    // Poll connection + board-manager activity. Fast enough to feel live
    // (throw / take-out states change quickly).
    const t = setInterval(poll, 1500)
    return () => clearInterval(t)
  }, [poll])

  const save = useCallback(async (data) => {
    const r = await fetch(`${API_URL}/config`, {
      method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(data),
    })
    const d = await r.json()
    setConfig(c => ({ ...c, ...d }))
    return d
  }, [])

  return [config, save]
}

function DetectionConfig({ config, onSave }) {
  const [source, setSource] = useState(config.source)
  const [url, setUrl] = useState(config.autodarts_url)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const dirty = source !== config.source || url !== config.autodarts_url

  const save = async () => {
    setBusy(true)
    await onSave({ source, autodarts_url: url })
    setBusy(false)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className="max-w-xl w-full mx-auto px-8 pt-2 pb-6 border-b border-white/10 space-y-4">
      <div>
        <label className="text-xs uppercase tracking-widest text-white/40">Detection Source</label>
        <div className="flex gap-2 mt-2">
          {[
            { id: 'detect', label: 'Our CV (detect.py)', desc: '3-camera background subtraction' },
            { id: 'autodarts', label: 'Autodarts', desc: 'Local board manager at :3180' },
          ].map(opt => (
            <button key={opt.id} onClick={() => setSource(opt.id)}
              title={opt.desc}
              className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-semibold border transition-all text-left ${
                source === opt.id
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.15)]'
                  : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10'
              }`}>
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {source === 'autodarts' && (
        <div>
          <label className="text-xs uppercase tracking-widest text-white/40">Board Manager URL</label>
          <input
            value={url} onChange={e => setUrl(e.target.value)}
            placeholder="ws://localhost:3180/api/events"
            className="mt-2 w-full px-4 py-2.5 rounded-lg bg-black/50 border border-white/10 focus:border-cyan-400/50 outline-none text-sm font-mono"
          />
          <div className="flex items-center gap-2 mt-2">
            <div className={`w-2 h-2 rounded-full ${config.autodarts_connected ? 'bg-emerald-400 animate-pulse' : 'bg-red-400/70'}`} />
            <span className="text-xs text-white/50">
              {config.autodarts_connected ? 'Board manager connected' : 'Board manager not connected'}
            </span>
          </div>
        </div>
      )}

      {dirty && (
        <button onClick={save} disabled={busy}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-sm font-semibold hover:bg-cyan-500/30 disabled:opacity-50 transition-colors">
          {busy ? 'Saving…' : saved ? <><Check className="w-4 h-4" /> Saved</> : <><Check className="w-4 h-4" /> Apply</>}
        </button>
      )}
    </div>
  )
}

// ── Cinematic-mode toggle (used in Settings + Live Track) ────────────────────
function CinematicToggle({ on, onChange, disabled = false }) {
  return (
    <button
      onClick={() => !disabled && onChange(!on)}
      disabled={disabled}
      title={disabled ? 'Start a game to enable cinematic mode' : undefined}
      className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border text-sm font-semibold transition-all ${
        disabled
          ? 'bg-white/5 border-white/10 text-white/30 cursor-not-allowed'
          : on
            ? 'bg-gradient-to-r from-orange-500/25 to-fuchsia-500/25 border-orange-400/40 text-orange-200'
            : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
      }`}>
      <Star className={`w-4 h-4 ${on && !disabled ? 'text-amber-400' : ''}`} />
      Cinematic mode
      <span className={`ml-1 relative w-9 h-5 rounded-full transition-colors ${on && !disabled ? 'bg-orange-400/80' : 'bg-white/15'}`}>
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${on && !disabled ? 'left-4' : 'left-0.5'}`} />
      </span>
    </button>
  )
}

// ── Voice picker (Settings) ──────────────────────────────────────────────────
// Two sections: Kokoro neural voices (recommended) and system WebSpeech voices.
// Kokoro voices are identified by a "kokoro:" prefix on the URI.
function VoicePicker() {
  const [systemVoices, setSystemVoices] = useState([])
  const [selected, setSelected] = useState(() => getSelectedVoiceURI() || '')
  const [testing, setTesting] = useState(false)
  const [systemExpanded, setSystemExpanded] = useState(false)
  const [kokoroPct, setKokoroPct] = useState(0)
  const [kokoroSt, setKokoroSt] = useState(() => kokoroStatus())

  useEffect(() => {
    onVoicesReady(() => {
      setSystemVoices(getAvailableVoices())
      setSelected(getSelectedVoiceURI() || '')
    })
  }, [])

  // Poll Kokoro status while loading
  useEffect(() => {
    const st = kokoroStatus()
    if (!st.loading) return
    const id = setInterval(() => {
      const s = kokoroStatus()
      setKokoroSt({ ...s })
      if (!s.loading) clearInterval(id)
    }, 200)
    setKokoroProgressCallback((pct) => setKokoroPct(pct))
    return () => { clearInterval(id); setKokoroProgressCallback(null) }
  }, [kokoroSt.loading])

  const selectKokoro = (voiceId) => {
    const uri = `kokoro:${voiceId}`
    setSelected(uri)
    setSelectedVoice(uri)
    // Start polling status once init is triggered
    setKokoroSt(kokoroStatus())
    setKokoroProgressCallback((pct) => setKokoroPct(pct))
  }

  const selectSystem = (e) => {
    const uri = e.target.value
    setSelected(uri)
    setSelectedVoice(uri)
  }

  const retryKokoro = () => {
    // Reset error state and re-trigger init via setSelectedVoice
    const uri = selected.startsWith('kokoro:') ? selected : `kokoro:bm_george`
    setSelected(uri)
    setSelectedVoice(uri)
    setKokoroSt(kokoroStatus())
  }

  const testVoice = () => {
    if (testing) return
    setTesting(true)
    sound.say('<speak><prosody rate="fast" pitch="+3st">One hundred and eighty!</prosody></speak>', { priority: true })
    setTimeout(() => setTesting(false), 3500)
  }

  const gbVoices = systemVoices.filter((v) => v.lang === 'en-GB')
  const otherVoices = systemVoices.filter((v) => v.lang !== 'en-GB')
  const kStatus = kokoroSt

  return (
    <div className="max-w-xl w-full mx-auto px-8 pt-5 pb-6 border-b border-white/10 space-y-4">
      <label className="text-xs uppercase tracking-widest text-white/40">MC Voice</label>

      {/* ── Kokoro section ── */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-white/80">Neural voices (Kokoro)</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-semibold uppercase tracking-wide">recommended</span>
        </div>

        {/* Progress bar while downloading */}
        {kStatus.loading && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-white/40">
              <span>Downloading model (~11 MB)…</span>
              <span>{kokoroPct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all"
                style={{ width: `${kokoroPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Error state */}
        {kStatus.error && !kStatus.loading && (
          <div className="flex items-center gap-2 text-[11px] text-red-400">
            <span>Failed to load — using system voice. ({kStatus.error})</span>
            <button
              onClick={retryKokoro}
              className="underline hover:text-red-300 transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {KOKORO_VOICES.map((v) => {
            const uri = `kokoro:${v.id}`
            const isSelected = selected === uri
            return (
              <button
                key={v.id}
                onClick={() => selectKokoro(v.id)}
                className={`flex items-start justify-between px-3 py-2.5 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-white'
                    : 'border-white/10 bg-black/30 text-white/70 hover:bg-white/5 hover:border-white/20'
                }`}
              >
                <span className="text-sm font-medium leading-tight">{v.label}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded ml-2 shrink-0 font-mono ${
                  v.lang === 'en-GB'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-blue-500/20 text-blue-300'
                }`}>
                  {v.lang === 'en-GB' ? 'UK' : 'US'}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* ── System voices section (collapsible) ── */}
      {systemVoices.length > 0 && (
        <div className="space-y-2">
          <button
            onClick={() => setSystemExpanded((x) => !x)}
            className="flex items-center gap-2 text-sm text-white/50 hover:text-white/70 transition-colors"
          >
            <span>System voices</span>
            <span className={`transition-transform ${systemExpanded ? 'rotate-180' : ''}`}>▾</span>
          </button>
          {systemExpanded && (
            <select
              value={selected.startsWith('kokoro:') ? '' : selected}
              onChange={selectSystem}
              className="w-full px-4 py-2.5 rounded-xl bg-black/50 border border-white/10 focus:border-cyan-400/50 outline-none text-sm text-white/90 appearance-none cursor-pointer"
            >
              {(!selected || selected.startsWith('kokoro:')) && <option value="">Auto (recommended)</option>}
              {gbVoices.length > 0 && (
                <optgroup label="English (UK)">
                  {gbVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name}{v.localService ? '' : ' ·'}
                    </option>
                  ))}
                </optgroup>
              )}
              {otherVoices.length > 0 && (
                <optgroup label="English (other)">
                  {otherVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang}){v.localService ? '' : ' ·'}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          )}
        </div>
      )}

      {/* ── Test button ── */}
      <div className="flex items-center gap-3">
        <button
          onClick={testVoice}
          disabled={testing}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-sm font-semibold hover:bg-cyan-500/30 disabled:opacity-50 transition-colors"
        >
          {testing ? 'Speaking…' : 'Test voice'}
        </button>
        <p className="text-[11px] text-white/30">· = cloud voice (requires internet).</p>
      </div>
    </div>
  )
}

// ── App shell ───────────────────────────────────────────────────────────────
function App() {
  const [activeTab, setActiveTab] = useState('Dashboard')
  const [game] = useGame()
  const [config, saveConfig] = useConfig()
  // Player-name → avatar-id map. Persisted so a mid-match reload (or a second
  // device) keeps the caricatures; merged on each new game so past players
  // keep their look.
  const [avatarMap, setAvatarMap] = useState(() => {
    try { return JSON.parse(localStorage.getItem('avatarMap')) || {} } catch { return {} }
  })
  const saveAvatarMap = useCallback((pMap) => {
    setAvatarMap((prev) => {
      const next = { ...prev, ...pMap }
      try { localStorage.setItem('avatarMap', JSON.stringify(next)) } catch { /* storage blocked */ }
      return next
    })
  }, [])
  const [showDemo, setShowDemo] = useState(false)
  const [demoScript, setDemoScript] = useState(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [cinematicMode, setCinematicMode] = useState(
    () => localStorage.getItem('cinematicMode') === '1'
  )
  // Set when a game is started so the Live Track detection stream opens the
  // cameras automatically instead of waiting for a manual "Start detection".
  const [autoStartDetect, setAutoStartDetect] = useState(false)

  // Toggle cinematic mode; enabling it is a user gesture so we can unlock audio
  // and switch the caller voice on for the live broadcast.
  const setCinematic = useCallback((on) => {
    setCinematicMode(on)
    localStorage.setItem('cinematicMode', on ? '1' : '0')
    if (on) { unlockAudio(); sound.setEnabled(true) }
  }, [])

  const { animState, currentDart, triggerThrow, triggerWalkOn } = useThrowAnimation()
  const pendingAnnouncement = useRef(null)

  const launchDemo = useCallback(() => {
    setDemoScript(SCRIPTS[Math.floor(Math.random() * SCRIPTS.length)])
    setShowDemo(true)
  }, [])

  useEffect(() => {
    window.addEventListener('start-demo', launchDemo)
    return () => window.removeEventListener('start-demo', launchDemo)
  }, [launchDemo])

  const leader = hasGame(game) ? [...game.players].sort((a, b) => a.score - b.score)[0] : null

  // animatingTurn holds the full set of darts to show on the board during a
  // throw animation. Cleared in onScored. Needed for the 3rd dart: game.turn
  // resets to [] synchronously in the backend, so we capture display_turn
  // (which includes the just-completed visit via _last_visit_turn) before it
  // disappears from the game state.
  const [animatingTurn, setAnimatingTurn] = useState(null)
  const [displayedGame, setDisplayedGame] = useState(game)
  const uiGame = displayedGame || game
  // Latest mode, read by the animation-driven sound effect without re-subscribing.
  const gameModeRef = useRef(uiGame?.mode)
  useEffect(() => { gameModeRef.current = uiGame?.mode }, [uiGame?.mode])

  // Dart detection via dart_seq (monotonic) rather than turn.length so that
  // the 3rd dart of a visit is detected even after game.turn has reset to [].
  useEffect(() => {
    if (!hasGame(game) || !hasGame(displayedGame)) {
      setTimeout(() => { setAnimatingTurn(null); setDisplayedGame(game) }, 0)
      return
    }

    const prevSeq = displayedGame.dart_seq ?? 0
    const nextSeq = game.dart_seq ?? 0

    if (nextSeq > prevSeq) {
      // New dart — get it from display_turn (handles the 3rd-dart reset case)
      const dispTurn = game.display_turn || game.turn || []
      const newDart = dispTurn[dispTurn.length - 1]
      // Capture game in a const so the closure below always sees this snapshot
      const capturedGame = game

      // Compute visit-total announcement when this dart ends the visit.
      // turn resets to [] in the backend on turn completion, so an empty turn
      // with a non-empty display_turn means the visit just finished.
      const turnOver = (capturedGame.turn?.length ?? 1) === 0
      const isX01 = (capturedGame.mode ?? 'X01') === 'X01'
      if (turnOver && dispTurn.length > 0) {
        const visitTotal = dispTurn.reduce((sum, d) => sum + (d.points || 0), 0)
        const isBust = capturedGame.message?.includes('BUST') ?? false
        const isLegWon = capturedGame.message?.includes('wins') ?? false
        if (isX01) {
          // In X01 the visit total IS the score, so call it out.
          pendingAnnouncement.current = {
            text: visitTotalToSpeech(visitTotal, { bust: isBust, legWon: isLegWon }),
            visitTotal,
            legWon: isLegWon,
          }
        } else if (isLegWon || capturedGame.over) {
          // Other modes: the dart face-values aren't the score, so never read
          // the total out — only celebrate the game shot.
          pendingAnnouncement.current = { text: 'Game shot!', visitTotal: 0, legWon: true }
        } else {
          pendingAnnouncement.current = null
        }
      } else {
        pendingAnnouncement.current = null
      }

      setTimeout(() => {
        if (!newDart) { setDisplayedGame(capturedGame); return }
        setAnimatingTurn(dispTurn)
        triggerThrow({
          dartResult: newDart,
          mode: 'detected',
          onScored: () => {
            setAnimatingTurn(null)
            setDisplayedGame(capturedGame)
          },
        })
      }, 0)
    } else if (nextSeq < prevSeq) {
      // Undo or game reset
      setTimeout(() => { setAnimatingTurn(null); setDisplayedGame(game) }, 0)
    } else if (game !== displayedGame) {
      // Same dart_seq but the game object changed — a non-dart state update such
      // as Killer numbers being assigned in the spin phase, or a config tweak.
      // No animation involved, so just sync it straight through.
      setTimeout(() => setDisplayedGame(game), 0)
    }
    // Player changes are handled automatically via setDisplayedGame(game) in onScored
  }, [game, triggerThrow, displayedGame])

  // Walk-on animation when the active player changes (fires after onScored updates displayedGame)
  const prevPlayerRef = useRef(-1)
  useEffect(() => {
    if (!hasGame(displayedGame) || displayedGame.over) { prevPlayerRef.current = -1; return }
    if (prevPlayerRef.current !== displayedGame.current) {
      prevPlayerRef.current = displayedGame.current
      triggerWalkOn()
    }
  }, [displayedGame, triggerWalkOn])

  // Sound effects tied to the throw animation lifecycle
  useEffect(() => {
    if (animState === ThrowState.THROWING) {
      // Killer darts are "fired" — a gunshot instead of the usual whoosh.
      if (gameModeRef.current === 'Killer') sound.gunshot()
      else sound.whoosh()
    } else if (animState === ThrowState.IMPACT) {
      sound.thud()
    } else if (animState === ThrowState.SCORING && currentDart) {
      const ann = pendingAnnouncement.current
      if (ann) {
        pendingAnnouncement.current = null
        if (ann.legWon) sound.cheer(true)
        else if (ann.visitTotal >= 100) sound.cheer(false)
        sound.say(ann.text, { priority: ann.legWon })
      }
    } else if (animState === ThrowState.CELEBRATING) {
      sound.cheer(true)
    }
  }, [animState, currentDart])

  const refresh = async () => {}

  return (
    <div className="flex h-screen bg-black text-white font-sans overflow-hidden">
      <div className="absolute inset-0 z-0 opacity-40 mix-blend-screen pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-[#FF0055] rounded-full blur-[150px] animate-pulse-slow" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-[#00F0FF] rounded-full blur-[150px] animate-pulse-slow" style={{ animationDelay: '2s' }} />
        <div className="absolute top-[40%] left-[40%] w-[30%] h-[30%] bg-[#7000FF] rounded-full blur-[120px] animate-pulse-slow" style={{ animationDelay: '4s' }} />
      </div>

      {/* Sidebar */}
      <aside className={`flex flex-col z-10 glass-panel border-r border-white/5 m-4 rounded-2xl shadow-2xl transition-all duration-300 ${sidebarCollapsed ? 'w-20 items-center' : 'w-64'}`}>
        <div className={`p-6 pb-2 flex items-center ${sidebarCollapsed ? 'justify-center p-4' : 'justify-between'}`}>
          {!sidebarCollapsed && (
            <div className="overflow-hidden">
              <h1 className="text-2xl font-bold tracking-wider bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-fuchsia-500 mb-1 whitespace-nowrap">
                DARTS.AI
              </h1>
              <p className="text-xs text-white/50 tracking-widest uppercase whitespace-nowrap">Pro Vision System</p>
            </div>
          )}
          <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} className="p-2 -mr-2 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors shrink-0">
            {sidebarCollapsed ? <Menu className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>
        <nav className={`flex-1 py-6 space-y-2 ${sidebarCollapsed ? 'px-2' : 'px-4'}`}>
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.name
            return (
              <button key={tab.name} onClick={() => setActiveTab(tab.name)}
                title={sidebarCollapsed ? tab.name : undefined}
                className={`w-full flex items-center space-x-3 py-3 rounded-xl transition-all group ${
                  sidebarCollapsed ? 'justify-center px-0' : 'px-4'
                } ${
                  isActive ? 'bg-white/10 text-white shadow-[0_0_15px_rgba(255,255,255,0.1)]'
                           : 'text-white/60 hover:bg-white/5 hover:text-white'}`}>
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'scale-110 text-cyan-400' : 'group-hover:text-cyan-400'}`} />
                {!sidebarCollapsed && <span className="font-medium tracking-wide text-sm whitespace-nowrap">{tab.name}</span>}
                {isActive && !sidebarCollapsed && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />}
              </button>
            )
          })}
        </nav>
        {!sidebarCollapsed ? (
          <div className="p-4 m-4 rounded-xl bg-gradient-to-br from-white/5 to-white/0 border border-white/10 overflow-hidden">
            <div className="flex items-center space-x-3 mb-2">
              <div className={`w-2 h-2 rounded-full animate-pulse shrink-0 ${config.offline ? 'bg-red-500' : 'bg-emerald-400'}`} />
              <span className={`text-xs font-semibold uppercase tracking-wider whitespace-nowrap ${config.offline ? 'text-red-300' : 'text-white/80'}`}>
                {config.offline ? 'Backend offline' : hasGame(uiGame) ? (uiGame.over ? 'Game over' : 'Game live') : 'Idle'}
              </span>
            </div>
            <p className="text-[10px] text-white/40 whitespace-nowrap">
              {config.offline ? 'Server unreachable on :8000'
                : hasGame(uiGame) ? (uiGame.mode_label || `${uiGame.start_score} · ${uiGame.double_out ? 'double out' : 'straight out'}`) : 'No game running'}
            </p>
          </div>
        ) : (
          <div className="p-4 mb-4 flex justify-center shrink-0">
             <div className={`w-2 h-2 rounded-full animate-pulse ${config.offline ? 'bg-red-500' : 'bg-emerald-400'}`}
               title={config.offline ? 'Backend offline' : undefined} />
          </div>
        )}
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col z-10 p-4 pl-0">
        <header className="h-16 flex items-center justify-between px-8 glass-panel rounded-2xl shadow-xl mb-4 border border-white/5">
          <h2 className="text-xl font-light tracking-wide">{activeTab}</h2>
          {leader && !uiGame.over && (
            <div className="text-sm text-white/50">
              Leader: <span className="text-cyan-300 font-semibold">{leader.name}</span> · {leader.score}
            </div>
          )}
        </header>

        {config.source !== 'autodarts' && config.cameras_present === false && (
          <div className="mb-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between gap-4 text-sm text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 animate-pulse" />
              <div>
                <span className="font-semibold text-white">No cameras detected.</span> The system will run in{' '}
                <span className="font-semibold text-cyan-300">Demo Mode</span> (manual scoring via the board or keyboard simulation).
              </div>
            </div>
            {activeTab !== 'Settings' && (
              <button onClick={() => setActiveTab('Settings')}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 text-xs font-bold uppercase tracking-wider transition-colors shrink-0">
                Configure
              </button>
            )}
          </div>
        )}

        <div className="flex-1 glass-panel rounded-2xl shadow-2xl border border-white/5 p-8 overflow-auto">
          {activeTab === 'Dashboard' && (
            <div className="h-full flex flex-col items-center justify-center gap-8">
              {hasGame(uiGame) ? (
                <div className="w-full max-w-md rounded-2xl bg-white/5 border border-white/10 p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className={`text-xs uppercase tracking-widest font-semibold ${uiGame.over ? 'text-emerald-300' : 'text-cyan-300'}`}>
                      {uiGame.over ? 'Match finished' : 'Match in progress'}
                    </span>
                    <span className="text-xs text-white/40 truncate">{uiGame.mode_label || uiGame.mode}</span>
                  </div>
                  <div className="space-y-2">
                    {uiGame.players.map((p, i) => {
                      const icon = getAvatar(avatarMap[p.name])
                      const throwing = i === uiGame.current && !uiGame.over
                      return (
                        <div key={i} className={`flex items-center justify-between rounded-xl px-3 py-2 border ${
                          throwing ? 'bg-cyan-500/10 border-cyan-400/30' : 'bg-white/5 border-white/5'}`}>
                          <span className="flex items-center gap-2.5 text-sm font-medium min-w-0">
                            <span className="w-7 h-7 rounded-full overflow-hidden border border-white/20 shrink-0" style={{ background: icon.bg }}>
                              <Caricature variant={icon.variant} framing="bust" className="w-full h-full" />
                            </span>
                            <span className="truncate">{p.name}</span>
                            {uiGame.winner === p.name && <Trophy className="w-4 h-4 text-amber-400 shrink-0" />}
                          </span>
                          <span className={`text-xl font-bold tabular-nums ${throwing ? 'text-cyan-300' : 'text-white/60'}`}>{p.score}</span>
                        </div>
                      )
                    })}
                  </div>
                  <button onClick={() => setActiveTab('Live Track')}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-semibold text-sm transition-colors">
                    <Play className="w-4 h-4" /> {uiGame.over ? 'View result' : 'Return to game'}
                  </button>
                </div>
              ) : (
                <Placeholder icon={Target} title="Welcome to DARTS.AI"
                  text="3-camera computer-vision dart scoring with full X01 game logic, checkout suggestions and live stats." />
              )}
              <div className="flex gap-3 flex-wrap justify-center">
                <button onClick={() => setActiveTab('Settings')}
                  className="px-5 py-3 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-semibold text-sm">New game</button>
                <button onClick={() => setActiveTab('Live Track')}
                  className="px-5 py-3 rounded-xl bg-white/5 border border-white/10 font-semibold text-sm">Live tracking</button>
                <button onClick={() => setActiveTab('Align')}
                  className="px-5 py-3 rounded-xl bg-white/5 border border-white/10 font-semibold text-sm">Align cameras</button>
                <button onClick={() => { unlockAudio(); launchDemo() }}
                  className="flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-orange-500/25 to-fuchsia-500/25 border border-orange-400/40 text-orange-200 font-semibold text-sm">
                  <Star className="w-4 h-4" /> Cinematic demo
                </button>
              </div>
            </div>
          )}

          {activeTab === 'Live Track' && (
            cinematicMode && hasGame(uiGame) && uiGame.players?.length >= 1 ? (
              <div className="h-full">
                <CinematicGame
                  game={uiGame}
                  avatarMap={avatarMap}
                  animState={animState}
                  boardDarts={animatingTurn ?? uiGame?.turn}
                  cameraSrc={config.source === 'autodarts' ? null : `${API_URL}/stream/detect`}
                  onExit={() => setCinematic(false)}
                  onAssignNumbers={(numbers) =>
                    fetch(`${API_URL}/game/killer/numbers`, {
                      method: 'POST', headers: JSON_HEADERS,
                      body: JSON.stringify({ numbers }),
                    }).catch(() => {})
                  }
                  onPause={(paused) =>
                    fetch(`${API_URL}/game/pause`, {
                      method: 'POST', headers: JSON_HEADERS,
                      body: JSON.stringify({ paused }),
                    }).catch(() => {})
                  }
                />
              </div>
            ) : (
              <div className="h-full flex flex-col gap-4">
                <div className="flex items-center justify-end">
                  <CinematicToggle
                    on={cinematicMode}
                    onChange={setCinematic}
                    disabled={!hasGame(uiGame)}
                  />
                </div>
                <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6 min-h-0">
                  <div className="flex flex-col gap-3 min-h-0">
                    <CorrectionBoard
                      game={uiGame}
                      onRefresh={refresh}
                      isLarge
                      boardDarts={animatingTurn ?? uiGame?.turn}
                      ocheCam={<OcheCam avatar={getAvatar(avatarMap[uiGame?.players?.[uiGame?.current]?.name])} animState={animState} />}
                    />
                  </div>
                  <div className="flex flex-col space-y-4 overflow-auto">
                    <Scoreboard game={uiGame} avatarMap={avatarMap} />
                    {hasGame(uiGame) && <GameControls onRefresh={refresh} onNewGame={() => setActiveTab('Settings')} />}
                    <div className={config.source === 'autodarts' ? '' : 'flex-1 min-h-[300px]'}>
                      {config.source === 'autodarts' ? (
                        <div className="w-full rounded-xl bg-black/30 border border-white/10 px-4 py-3 flex flex-col gap-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs uppercase tracking-widest text-white/40">Board Manager</span>
                            <span className="flex items-center gap-1.5">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${config.autodarts_connected ? 'bg-emerald-400 animate-pulse' : 'bg-red-400/70'}`} />
                              <span className={`text-xs font-semibold ${config.autodarts_connected ? 'text-emerald-300' : 'text-red-400/80'}`}>
                                {config.autodarts_connected ? 'Connected' : 'Not connected'}
                              </span>
                            </span>
                          </div>
                          {config.autodarts_connected && (() => {
                            const s = boardStatus(config)
                            return (
                              <div className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 ${s.cls}`}>
                                <span className={`w-2 h-2 rounded-full shrink-0 ${s.dot} ${s.pulse ? 'animate-pulse' : ''}`} />
                                <span className="text-sm font-semibold">{s.label}</span>
                              </div>
                            )
                          })()}
                          <p className="text-[11px] text-white/30 font-mono break-all">{config.autodarts_url}</p>
                        </div>
                      ) : (
                        <StreamPanel script="detect" label="detection"
                          hint="Click to popout"
                          extraButtons={<DebugSnapshot />}
                          allowPopout
                          autoStart={autoStartDetect} />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          )}

          {activeTab === 'Align' && (
            config.source === 'autodarts' ? (
              <div className="flex items-center justify-center h-full">
                <div className="text-center space-y-4 max-w-sm">
                  <Crosshair className="w-16 h-16 mx-auto text-white/15" strokeWidth={1} />
                  <div>
                    <h3 className="text-lg font-light tracking-wider mb-1">Managed by Autodarts</h3>
                    <p className="text-sm text-white/40">
                      Camera alignment is handled by the Autodarts board manager.
                      Use the board manager UI at <span className="font-mono text-white/60">http://localhost:3180</span> to align your cameras.
                    </p>
                  </div>
                  <button onClick={() => setActiveTab('Settings')}
                    className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white/60 hover:bg-white/10">
                    Switch source in Settings
                  </button>
                </div>
              </div>
            ) : (
              <StreamPanel script="align" label="alignment" extraButtons={<AlignButtons />}
                hint="Auto-detect to fit the board, rotate handles so numbers line up, then Confirm each camera." />
            )
          )}

          {activeTab === 'Cameras' && (
            config.source === 'autodarts' ? (
              <div className="flex items-center justify-center h-full">
                <div className="text-center space-y-4 max-w-sm">
                  <Camera className="w-16 h-16 mx-auto text-white/15" strokeWidth={1} />
                  <div>
                    <h3 className="text-lg font-light tracking-wider mb-1">Managed by Autodarts</h3>
                    <p className="text-sm text-white/40">
                      Cameras are owned by the Autodarts board manager.
                      Switch to <span className="text-white/60">Our CV</span> in Settings to use direct camera access.
                    </p>
                  </div>
                  <button onClick={() => setActiveTab('Settings')}
                    className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white/60 hover:bg-white/10">
                    Switch source in Settings
                  </button>
                </div>
              </div>
            ) : (
              <StreamPanel script="check" label="cameras"
                hint="Live feed + FPS for every USB camera." />
            )
          )}

          {activeTab === 'Cups' && (
            <Tournament
              tournament={uiGame?.tournament || null}
              onStart={async (payload) => {
                await fetch(`${API_URL}/tournament/new`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(payload) }).catch(() => {})
                setAutoStartDetect(true); setCinematic(true); refresh(); setActiveTab('Live Track')
              }}
              onNext={async () => {
                await fetch(`${API_URL}/tournament/next`, { method: 'POST', headers: JSON_HEADERS }).catch(() => {})
                setAutoStartDetect(true); setCinematic(true); refresh()
              }}
              onEnd={async () => { await fetch(`${API_URL}/tournament/end`, { method: 'POST', headers: JSON_HEADERS }).catch(() => {}); refresh() }}
              onGoLive={() => setActiveTab('Live Track')}
            />
          )}
          {activeTab === 'Stats' && <Stats game={uiGame} />}
          {activeTab === 'Leaderboard' && <Leaderboard />}

          {activeTab === 'Settings' && (
            <div className="w-full">
              {/* Game setup first — it's the most-used flow (the Dashboard
                  "New game" button lands here); system config lives below. */}
              <div className="border-b border-white/10">
                <GameSetup config={config} onStarted={(pMap, opts) => { saveAvatarMap(pMap); setAutoStartDetect(true); if (opts?.forceCinematic) setCinematic(true); refresh(); setActiveTab('Live Track') }} />
              </div>
              <div className="max-w-xl mx-auto px-8 pt-6 flex items-center justify-between gap-4 pb-6 border-b border-white/10">
                <div>
                  <div className="text-sm font-semibold text-white/80">Cinematic mode</div>
                  <div className="text-xs text-white/40">Broadcast-style live view (2-player games)</div>
                </div>
                <CinematicToggle on={cinematicMode} onChange={setCinematic} />
              </div>
              <VoicePicker />
              <DetectionConfig config={config} onSave={saveConfig} />
            </div>
          )}
        </div>
      </main>

      {showDemo && demoScript && <CinematicDemo script={demoScript} onExit={() => setShowDemo(false)} />}

      {/* Review modal — overlays everything including cinematic */}
      {uiGame?.review && <ReviewModal game={uiGame} />}
    </div>
  )
}

export default App
