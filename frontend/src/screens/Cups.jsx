import { useState } from 'react'
import { Plus, Trophy, X } from 'lucide-react'
import Avatar from '../components/Avatar'
import Dialog from '../components/Dialog'
import Segmented from '../components/Segmented'
import { post } from '../config/api'
import { load, store } from '../config/storage'
import { isCupTie } from '../gameInfo'

const MODES = ['501', '301', '701', 'Cricket', 'Around the Clock', 'Shanghai', 'Count Up']

const DEFAULTS = {
  mode: '501',
  players: [
    { name: 'Player 1', is_ai: false, ai_level: 'Pro' },
    { name: 'Player 2', is_ai: true, ai_level: 'Semi Pro' },
    { name: 'Player 3', is_ai: true, ai_level: 'Beginner' },
    { name: 'Player 4', is_ai: true, ai_level: 'Semi Pro' },
  ],
}

function roundLabel(matchCount, idx) {
  if (matchCount === 1) return 'Final'
  if (matchCount === 2) return 'Semi-finals'
  if (matchCount === 4) return 'Quarter-finals'
  return `Round ${idx + 1}`
}

function payload({ players, mode }) {
  const isX01 = ['501', '301', '701'].includes(mode)
  return {
    players: players.map((p) => ({ ...p, name: p.name.trim() })),
    mode: isX01 ? 'X01' : mode,
    start_score: isX01 ? parseInt(mode, 10) : undefined,
    // Said outright: the server otherwise reuses the last game's rules.
    check_in: 'straight', double_in: false, double_out: isX01,
    rounds: { 'Count Up': 8, Shanghai: 7 }[mode],
    legs_to_win: 1, sets_to_win: 1,
  }
}

function Tie({ tie, isNext, avatarMap }) {
  return (
    <ul className={`rounded-lg border-2 overflow-hidden ${isNext ? 'border-sisal' : 'border-line'}`}>
      {[tie.a, tie.b].map((pl, k) => {
        const won = tie.winner && pl && tie.winner === pl.name
        const lost = tie.winner && pl && !won
        return (
          <li key={k} className={`flex items-center gap-3 px-3 min-h-14 ${k ? 'border-t border-line' : ''} ${
            won ? 'bg-sisal text-ink' : 'bg-panel'} ${lost ? 'text-mute' : ''}`}>
            {pl && <Avatar id={avatarMap[pl.name]} className="w-9 h-9" />}
            <span className="font-semibold text-lg truncate">{pl?.name ?? (tie.winner ? 'Bye' : 'To be decided')}</span>
            {won && <span className="ml-auto text-sm font-semibold">Through</span>}
          </li>
        )
      })}
    </ul>
  )
}

function Bracket({ cup, tieLive, avatarMap, onPlay, onNavigate }) {
  const [ending, setEnding] = useState(false)
  const next = cup.champion ? null : (cup.rounds[cup.cur_round] || []).find((m) => m.winner == null && m.a && m.b)
  const name = cup.mode === 'X01' ? cup.config?.start_score ?? 501 : cup.mode

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="title">{name} cup, {cup.players.length} players</h1>
        <button type="button" className="btn" onClick={() => setEnding(true)}>{cup.champion ? 'New cup' : 'End cup'}</button>
      </div>

      {cup.champion && (
        <div className="rounded-lg bg-sisal text-ink p-6 flex items-center gap-5">
          <Avatar id={avatarMap[cup.champion]} className="w-24 h-24" />
          <div>
            <p className="text-lg text-dim font-medium flex items-center gap-2"><Trophy className="w-5 h-5" /> Cup winner</p>
            <p className="font-score font-bold text-6xl leading-none">{cup.champion}</p>
          </div>
        </div>
      )}

      {next && (
        <div className="rounded-lg bg-sisal text-ink p-5 sm:p-6 flex flex-wrap items-center gap-x-6 gap-y-4">
          <div className="flex items-center gap-3">
            <Avatar id={avatarMap[next.a.name]} className="w-16 h-16" />
            <Avatar id={avatarMap[next.b.name]} className="w-16 h-16 -ml-6 ring-4 ring-sisal" />
          </div>
          <div className="mr-auto">
            <p className="text-dim font-medium">{tieLive ? 'On now' : 'Next up'}</p>
            <p className="font-score font-bold text-4xl leading-none">{next.a.name} v {next.b.name}</p>
          </div>
          <button type="button" className="btn-go" onClick={tieLive ? () => onNavigate('match') : onPlay}>
            {tieLive ? 'Back to match' : 'Play this match'}
          </button>
        </div>
      )}

      <div className="flex gap-6 overflow-x-auto pb-2">
        {cup.rounds.map((round, ri) => (
          <section key={ri} className="flex-1 min-w-60 flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-mute">{roundLabel(round.length, ri)}</h2>
            <div className="flex-1 flex flex-col justify-around gap-4">
              {round.map((tie, i) => <Tie key={i} tie={tie} isNext={tie === next} avatarMap={avatarMap} />)}
            </div>
          </section>
        ))}
      </div>

      {ending && (
        <Dialog title={cup.champion ? 'Start a new cup?' : 'End this cup?'} onClose={() => setEnding(false)}>
          <p className="text-mute">The bracket is cleared. Matches already finished stay in your stats.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-go text-[22px]" onClick={() => { post('/tournament/end'); setEnding(false) }}>Clear the bracket</button>
            <button type="button" className="btn" onClick={() => setEnding(false)}>Keep it</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

function Setup({ onStart }) {
  const [setup, setSetup] = useState(() => ({ ...DEFAULTS, ...load('lastCup', {}) }))
  const { players, mode } = setup
  const set = (patch) => setSetup((s) => ({ ...s, ...patch }))
  const setPlayer = (i, patch) => set({ players: players.map((p, j) => (j === i ? { ...p, ...patch } : p)) })
  const addPlayer = () => {
    let n = players.length + 1
    while (players.some((p) => p.name === `Player ${n}`)) n++
    set({ players: [...players, { name: `Player ${n}`, is_ai: true, ai_level: 'Semi Pro' }] })
  }
  const names = players.map((p) => p.name.trim().toLowerCase())
  const problem = names.some((n) => !n) ? 'Give every player a name.'
    : new Set(names).size < names.length ? 'Two players share a name.' : null

  return (
    <div className="max-w-2xl flex flex-col gap-6">
      <div>
        <h1 className="title">Start a cup</h1>
        <p className="text-mute text-lg">Two to eight players, knockout, one leg a match.</p>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="heading">Game</h2>
        <Segmented label="Game" value={mode} onChange={(v) => set({ mode: v })} options={MODES.map((m) => [m, m])} />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="heading">Players</h2>
        {players.map((p, i) => (
          <div key={i} className="flex items-center gap-2 rounded-md bg-panel p-2">
            <div className="flex-1 min-w-0 flex flex-wrap gap-2">
              <input value={p.name} onChange={(e) => setPlayer(i, { name: e.target.value })}
                aria-label={`Name of player ${i + 1}`} className="field flex-[1_1_140px] font-semibold" />
              <select value={p.is_ai ? p.ai_level : 'Human'} aria-label={`Who plays as ${p.name}`}
                onChange={(e) => setPlayer(i, e.target.value === 'Human' ? { is_ai: false } : { is_ai: true, ai_level: e.target.value })}
                className="field flex-[1_1_140px]">
                <option value="Human">Human</option>
                <option value="Beginner">AI, Beginner</option>
                <option value="Semi Pro">AI, Semi Pro</option>
                <option value="Pro">AI, Pro</option>
              </select>
            </div>
            {players.length > 2 && (
              <button type="button" onClick={() => set({ players: players.filter((_, j) => j !== i) })}
                aria-label={`Remove ${p.name}`} className="w-11 h-11 shrink-0 grid place-items-center text-mute hover:text-sisal">
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        ))}
        {players.length < 8 && (
          <button type="button" onClick={addPlayer} className="btn border-2 border-dashed bg-transparent"><Plus className="w-4 h-4" /> Add player</button>
        )}
      </section>
      <button type="button" className="btn-go" disabled={!!problem} onClick={() => { store('lastCup', setup); onStart(payload(setup)) }}>Start the cup</button>
      {problem && <p role="status" className="font-semibold">{problem}</p>}
    </div>
  )
}

export default function Cups({ cup, game, avatarMap, onStart, onPlay, onNavigate }) {
  if (!cup?.status) return <Setup onStart={onStart} />
  return (
    <Bracket cup={cup} tieLive={isCupTie(game) && !game.over} avatarMap={avatarMap}
      onPlay={onPlay} onNavigate={onNavigate} />
  )
}
