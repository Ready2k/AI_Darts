import { useState } from 'react'
import { Plus, Trophy, X } from 'lucide-react'
import Avatar from '../components/Avatar'
import AvatarPicker from '../components/AvatarPicker'
import Caricature from '../art/Caricature'
import Dialog from '../components/Dialog'
import Segmented from '../components/Segmented'
import { AVATARS, NEMESIS_AVATAR_ID, NEMESIS_NAME, getAvatar } from '../config/avatars'
import { KITS, wearKit } from '../config/looks'
import { post } from '../config/api'
import { load, store } from '../config/storage'
import { isCupTie } from '../gameInfo'

const MODES = ['501', '301', '701', 'Cricket', 'Around the Clock', 'Shanghai', 'Count Up']

const DEFAULTS = {
  mode: '501',
  teams: 0,             // 0 = everyone in their own clothes
  kits: [0, 1, 2, 3],   // each team's kit, as an index into KITS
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

const TEAM_NAMES = ['Team 1', 'Team 2', 'Team 3', 'Team 4']
// Players who haven't been moved take turns: 1, 2, 1, 2…
const teamOf = (setup, i) => (setup.players[i].team ?? i) % setup.teams
const kitOf = (setup, i) => (setup.teams ? KITS[setup.kits[teamOf(setup, i)]] : undefined)

function payload(setup) {
  const { players, mode } = setup
  const isX01 = ['501', '301', '701'].includes(mode)
  return {
    // The kit travels with the player, so the bracket and the matches know it.
    players: players.map((p, i) => ({ name: p.name.trim(), is_ai: p.is_ai, ai_level: p.ai_level, kit: kitOf(setup, i) })),
    mode: isX01 ? 'X01' : mode,
    start_score: isX01 ? parseInt(mode, 10) : undefined,
    // Said outright: the server otherwise reuses the last game's rules.
    check_in: 'straight', double_in: false, double_out: isX01,
    rounds: { 'Count Up': 8, Shanghai: 7 }[mode],
    legs_to_win: 1, sets_to_win: 1,
  }
}

function Tie({ tie, isNext, avatarMap, kitFor }) {
  return (
    <ul className={`rounded-lg border-2 overflow-hidden ${isNext ? 'border-sisal' : 'border-line'}`}>
      {[tie.a, tie.b].map((pl, k) => {
        const won = tie.winner && pl && tie.winner === pl.name
        const lost = tie.winner && pl && !won
        return (
          <li key={k} className={`flex items-center gap-3 px-3 min-h-14 ${k ? 'border-t border-line' : ''} ${
            won ? 'bg-sisal text-ink' : 'bg-panel'} ${lost ? 'text-mute' : ''}`}>
            {pl && <Avatar id={avatarMap[pl.name]} kit={kitFor(pl.name)} className="w-9 h-9" />}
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
  const kitFor = (player) => cup.players.find((p) => p.name === player)?.kit
  const name = cup.mode === 'X01' ? cup.config?.start_score ?? 501 : cup.mode

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="title">{name} cup, {cup.players.length} players</h1>
        <button type="button" className="btn" onClick={() => setEnding(true)}>{cup.champion ? 'New cup' : 'End cup'}</button>
      </div>

      {cup.champion && (
        <div className="rounded-lg bg-sisal text-ink p-6 flex items-center gap-5">
          <Avatar id={avatarMap[cup.champion]} kit={kitFor(cup.champion)} pose="celebrate" className="w-24 h-24" />
          <div>
            <p className="text-lg text-dim font-medium flex items-center gap-2"><Trophy className="w-5 h-5" /> Cup winner</p>
            <p className="font-score font-bold text-6xl leading-none">{cup.champion}</p>
          </div>
        </div>
      )}

      {next && (
        <div className="rounded-lg bg-sisal text-ink p-5 sm:p-6 flex flex-wrap items-center gap-x-6 gap-y-4">
          <div className="flex items-center gap-3">
            <Avatar id={avatarMap[next.a.name]} kit={kitFor(next.a.name)} className="w-16 h-16" />
            <Avatar id={avatarMap[next.b.name]} kit={kitFor(next.b.name)} className="w-16 h-16 -ml-6 ring-4 ring-sisal" />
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
              {round.map((tie, i) => <Tie key={i} tie={tie} isNext={tie === next} avatarMap={avatarMap} kitFor={kitFor} />)}
            </div>
          </section>
        ))}
      </div>

      {ending && (
        <Dialog title={cup.champion ? 'Start a new cup?' : 'End this cup?'} onClose={() => setEnding(false)}>
          <p className="text-mute">The bracket is cleared. Matches already finished stay in your stats.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-go text-[1.375rem]" onClick={() => { post('/tournament/end'); setEnding(false) }}>Clear the bracket</button>
            <button type="button" className="btn" onClick={() => setEnding(false)}>Keep it</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

// One team: its players in the chosen kit, and every kit to pick from.
function TeamKit({ team, setup, avatarFor, onPick }) {
  const name = setup.teams > 1 ? TEAM_NAMES[team] : 'Everyone'
  const members = setup.players.flatMap((p, i) => (teamOf(setup, i) === team ? [{ ...p, avatar: avatarFor(p, i) }] : []))
  const chosen = setup.kits[team]
  const model = getAvatar(members[0]?.avatar)
  return (
    <fieldset className="rounded-md bg-panel lg:bg-baize p-3 min-w-0">
      <legend className="sr-only">{name} kit</legend>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2" aria-hidden="true">
        <span className="heading">{name}</span>
        <span className="text-mute">{members.map((p) => p.name).join(', ') || 'Nobody yet'}</span>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
        {KITS.map((kit, k) => (
          <button key={kit.name} type="button" onClick={() => onPick(k)} aria-pressed={k === chosen}
            className={`flex flex-col rounded-md border-2 overflow-hidden text-sm leading-tight ${
              k === chosen ? 'bg-sisal border-sisal text-ink font-semibold' : 'bg-baize border-transparent hover:border-mute'}`}>
            <span className="block h-20" style={{ background: model.bg }}>
              <Caricature look={wearKit({ ...model.look, held: 'none', extra: 'none' }, kit)} framing="20 118 160 130" className="w-full h-full" />
            </span>
            <span className="block w-full px-0.5 py-1.5">{kit.name}</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Setup({ avatarMap, onStart }) {
  const [setup, setSetup] = useState(() => ({ ...DEFAULTS, ...load('lastCup', {}) }))
  const { players, mode } = setup
  const set = (patch) => setSetup((s) => ({ ...s, ...patch }))
  const setPlayer = (i, patch) => set({ players: players.map((p, j) => (j === i ? { ...p, ...patch } : p)) })
  // A name that has played before brings its character along.
  const avatarFor = (p, i) => p.avatar ?? avatarMap[p.name.trim()] ?? AVATARS[i].id
  // The nemesis has a fixed name, which is how the server recognises it.
  const pickAvatar = (i, id) => setPlayer(i, id === NEMESIS_AVATAR_ID
    ? { avatar: id, name: NEMESIS_NAME, is_ai: true, ai_level: players[i].ai_level ?? 'Semi Pro' } : { avatar: id })
  const start = () => {
    store('lastCup', setup)
    onStart(payload(setup), Object.fromEntries(players.map((p, i) => [p.name.trim(), avatarFor(p, i)])))
  }
  const addPlayer = () => {
    let n = players.length + 1
    while (players.some((p) => p.name === `Player ${n}`)) n++
    set({ players: [...players, { name: `Player ${n}`, is_ai: true, ai_level: 'Semi Pro' }] })
  }
  const names = players.map((p) => p.name.trim().toLowerCase())
  const problem = names.some((n) => !n) ? 'Give every player a name.'
    : new Set(names).size < names.length ? 'Two players share a name.' : null

  return (
    <div className="flex flex-col gap-6 max-lg:max-w-2xl">
      <div>
        <h1 className="title">Start a cup</h1>
        <p className="text-mute text-lg">Two to eight players, knockout, one leg a match.</p>
      </div>
      <div className="grid lg:grid-cols-2 gap-6 lg:gap-8 items-start">
        <section className="flex flex-col gap-2">
          <h2 className="heading">Players</h2>
          {players.map((p, i) => (
            <div key={i} className="flex items-center gap-2 rounded-md bg-panel p-2">
              <AvatarPicker selectedId={avatarFor(p, i)} kit={kitOf(setup, i)} playerName={p.name} onChange={(id) => pickAvatar(i, id)} />
              <div className="flex-1 min-w-0 flex flex-wrap gap-2">
                <input value={p.name} onChange={(e) => setPlayer(i, { name: e.target.value })}
                  aria-label={`Name of player ${i + 1}`} className="field flex-[1_1_8.75rem] font-semibold" />
                <select value={p.is_ai ? p.ai_level : 'Human'} aria-label={`Who plays as ${p.name}`}
                  onChange={(e) => setPlayer(i, e.target.value === 'Human' ? { is_ai: false } : { is_ai: true, ai_level: e.target.value })}
                  className="field flex-[1_1_8.75rem]">
                  <option value="Human">Human</option>
                  <option value="Beginner">AI, Beginner</option>
                  <option value="Semi Pro">AI, Semi Pro</option>
                  <option value="Pro">AI, Pro</option>
                </select>
                {setup.teams > 1 && (
                  <select value={teamOf(setup, i)} aria-label={`Team for ${p.name}`}
                    onChange={(e) => setPlayer(i, { team: Number(e.target.value) })} className="field flex-[1_1_6.25rem]">
                    {TEAM_NAMES.slice(0, setup.teams).map((name, t) => <option key={name} value={t}>{name}</option>)}
                  </select>
                )}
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
        <div className="flex flex-col gap-6 lg:rounded-lg lg:bg-panel lg:p-6 max-lg:contents">
          <section className="flex flex-col gap-2">
            <h2 className="heading">Game</h2>
            <Segmented label="Game" value={mode} onChange={(v) => set({ mode: v })} options={MODES.map((m) => [m, m])} className="lg:[&>button]:basis-[22%]" />
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="heading">Team kits</h2>
            <Segmented label="Team kits" value={setup.teams} onChange={(teams) => set({ teams })}
              options={[[0, 'Own clothes'], [1, 'One kit'], [2, '2 teams'], [3, '3 teams'], [4, '4 teams']]} />
            {setup.teams > 0 && <p className="text-mute">Everyone keeps their own head, hat and darts.</p>}
            {Array.from({ length: setup.teams }, (_, t) => (
              <TeamKit key={t} team={t} setup={setup} avatarFor={avatarFor}
                onPick={(k) => set({ kits: setup.kits.map((old, i) => (i === t ? k : old)) })} />
            ))}
          </section>
          <button type="button" className="btn-go" disabled={!!problem} onClick={start}>Start the cup</button>
          {problem && <p role="status" className="font-semibold">{problem}</p>}
        </div>
      </div>
    </div>
  )
}

export default function Cups({ cup, game, avatarMap, onStart, onPlay, onNavigate }) {
  if (!cup?.status) return <Setup avatarMap={avatarMap} onStart={onStart} />
  return (
    <Bracket cup={cup} tieLive={isCupTie(game) && !game.over} avatarMap={avatarMap}
      onPlay={onPlay} onNavigate={onNavigate} />
  )
}
