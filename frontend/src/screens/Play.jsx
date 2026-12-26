import { useState } from 'react'
import { Plus, Smartphone, X } from 'lucide-react'
import AvatarPicker from '../components/AvatarPicker'
import Segmented from '../components/Segmented'
import { post } from '../config/api'
import { load, store } from '../config/storage'
import { GAMES, LENGTHS, SETS } from '../config/games'
import { DEFAULT_VENUE, VENUES } from '../config/venues'
import { NEMESIS_AVATAR_ID, NEMESIS_NAME } from '../config/avatars'
import { unlockAudio } from '../cinematic/audio'

const NOTES = {
  Killer: 'Everyone gets a number. Arm yourself, then knock out the rest.',
  'Halve It': '20s, 16s, any double, 17s, 18s, any treble, 19s, then bull. Blank a round and your score is halved.',
  Baseball: 'Only the inning’s number scores: single 1 run, double 2, treble 3. Ties go to extra innings.',
  "Bob's 27": 'Start on 27, then D1 to D20 and bull. Hits add the double, a blank round takes it away. Below 1 and you’re out.',
}

const ROUNDS = { 'Count Up': [5, 8, 10], Shanghai: [7, 10, 20] }

const DEFAULTS = {
  game: '501',
  players: [{ name: 'Player 1', avatar: 'pubguy', is_ai: false, ai_level: 'Beginner' }],
  checkIn: 'straight', doubleOut: true, legs: 3, sets: 1, venue: DEFAULT_VENUE,
  rounds: 8, lives: 3, killerIn: 'marks', gotchaTarget: 301,
}

function problemWith({ game, players }) {
  const names = players.map((p) => p.name.trim().toLowerCase())
  if (names.some((n) => !n)) return 'Give every player a name.'
  if (new Set(names).size < names.length) return 'Two players share a name.'
  if (game === 'Scram' && players.length !== 2) return 'Scram needs exactly two players.'
  if (game === 'Killer' && players.length < 2) return 'Killer needs at least two players.'
  return null
}

function Rule({ label, children }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="w-24 text-mute">{label}</span>
      <div className="flex-1 basis-56">{children}</div>
    </div>
  )
}

export default function Play({ config, onStarted, onPhones }) {
  // Starts from the last game set up on this device.
  const [setup, setSetup] = useState(() => ({ ...DEFAULTS, ...load('lastSetup', {}) }))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [noPhones, setNoPhones] = useState(false)
  const { game, players } = setup

  const set = (patch) => setSetup((s) => ({ ...s, ...patch }))
  const setPlayer = (i, patch) =>
    set({ players: players.map((p, j) => (j === i ? { ...p, ...patch } : p)) })

  const pickGame = (id) => set({
    game: id,
    rounds: ROUNDS[id] && !ROUNDS[id].includes(setup.rounds) ? ROUNDS[id][id === 'Count Up' ? 1 : 0] : setup.rounds,
  })
  // The nemesis persona pins the player as an AI with a fixed name, so the
  // backend's nemesis ramp and trash-talk recognise it.
  const pickAvatar = (i, id) => setPlayer(i, id === NEMESIS_AVATAR_ID
    ? { avatar: id, name: NEMESIS_NAME, is_ai: true, ai_level: players[i].is_ai ? players[i].ai_level : 'Semi Pro' }
    : { avatar: id })
  const addPlayer = () => {
    let n = players.length + 1
    while (players.some((p) => p.name === `Player ${n}`)) n++
    set({ players: [...players, { name: `Player ${n}`, avatar: 'pubguy', is_ai: false, ai_level: 'Beginner' }] })
  }

  const isX01 = ['301', '501', '701'].includes(game)
  const problem = problemWith(setup)

  const start = async () => {
    unlockAudio()
    setBusy(true)
    setFailed(false)
    const res = await post('/game/new', {
      players: players.map((p) => ({ name: p.name.trim(), is_ai: p.is_ai, ai_level: p.ai_level })),
      mode: isX01 ? 'X01' : game,
      start_score: isX01 ? Number(game) : (game === 'Gotcha' ? setup.gotchaTarget : null),
      check_in: isX01 ? setup.checkIn : 'straight',
      double_in: isX01 && setup.checkIn !== 'straight',
      double_out: setup.doubleOut,
      // Nine innings said outright: the server reuses the last game's rounds.
      rounds: game === 'Baseball' ? 9 : ROUNDS[game] ? setup.rounds : null,
      lives: game === 'Killer' ? setup.lives : null,
      killer_in: game === 'Killer' ? setup.killerIn : null,
      legs_to_win: Math.ceil(setup.legs / 2), sets_to_win: setup.legs > 1 ? Math.ceil(setup.sets / 2) : 1,
      venue: setup.venue,
      debug: load('debugRecording', false),
    })
    setBusy(false)
    if (!res?.ok) { setFailed(true); return }
    store('lastSetup', setup)
    onStarted(Object.fromEntries(players.map((p) => [p.name.trim(), p.avatar])))
  }

  const numbers = (list) => list.map((n) => [n, String(n)])

  return (
    // wrap-reverse: on a narrow screen the setup (and Start) comes first.
    <div className="flex-1 flex flex-wrap-reverse lg:flex-nowrap gap-8">
      <section className="flex-[999_1_35rem] min-w-0 flex flex-col gap-4 short:gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="title">Tonight’s games</h1>
          <button type="button" className="btn" onClick={async () => setNoPhones(!await onPhones())}><Smartphone className="w-4 h-4" /> Play with phones</button>
        </div>
        {noPhones && <p role="alert" className="font-semibold">Phones can’t connect right now. Restart the server, then try again.</p>}
        {GAMES.map(([section, items]) => (
          <div key={section} className="flex flex-col gap-2.5 short:gap-1.5"
            style={{ flexGrow: Math.ceil(items.length / 3), maxHeight: `${4 + 9 * Math.ceil(items.length / 3)}rem` }}>
            <h2 className="text-lg font-semibold text-mute border-b-2 border-dashed border-line pb-1.5">{section}</h2>
            <div className="flex-1 grid auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(13.125rem,100%),1fr))] lg:grid-cols-3 gap-2 short:gap-1.5">
              {items.map(([id, desc]) => (
                <button key={id} type="button" onClick={() => pickGame(id)} aria-pressed={game === id}
                  className={`text-left min-h-[4.75rem] short:min-h-0 px-3.5 py-2.5 short:py-1 rounded-md border transition-colors ${
                    game === id ? 'bg-sisal border-sisal text-ink' : 'border-line hover:border-mute'}`}>
                  <span className="block heading">{id}</span>
                  <span className="block text-[0.9375rem] leading-tight short:text-sm short:leading-tight">{desc}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section aria-label="Players and rules"
        className="flex-[1_1_25rem] lg:flex-[0_0_32rem] min-w-0 self-end lg:self-start rounded-lg bg-panel p-5 sm:p-6 short:p-4 flex flex-col gap-5 short:gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="font-score font-bold text-[2.125rem] leading-none">{game}</h2>
          <label className="flex items-center gap-2 text-mute">
            Arena
            <select value={setup.venue} onChange={(e) => set({ venue: e.target.value })} className="field text-sisal">
              {VENUES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-2">
          {players.map((p, i) => (
            <div key={i} className="flex items-center gap-3 rounded-md bg-baize p-2">
              <AvatarPicker selectedId={p.avatar} playerName={p.name} onChange={(id) => pickAvatar(i, id)} />
              <div className="flex-1 min-w-0 flex flex-wrap gap-2">
                <input value={p.name} onChange={(e) => setPlayer(i, { name: e.target.value })}
                  aria-label={`Name of player ${i + 1}`} className="field flex-[1_1_7.5rem] font-semibold" />
                <select value={p.is_ai ? p.ai_level : 'Human'} aria-label={`Who plays as ${p.name}`}
                  onChange={(e) => setPlayer(i, e.target.value === 'Human'
                    ? { is_ai: false } : { is_ai: true, ai_level: e.target.value })}
                  className="field flex-[1_1_7.5rem]">
                  <option value="Human">Human</option>
                  <option value="Beginner">AI, Beginner</option>
                  <option value="Semi Pro">AI, Semi Pro</option>
                  <option value="Pro">AI, Pro</option>
                </select>
              </div>
              {players.length > 1 && (
                <button type="button" onClick={() => set({ players: players.filter((_, j) => j !== i) })}
                  aria-label={`Remove ${p.name}`} className="w-11 h-11 shrink-0 flex items-center justify-center text-mute hover:text-sisal">
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          ))}
          {players.length < 6 && (
            <button type="button" onClick={addPlayer} className="btn border-2 border-dashed bg-transparent">
              <Plus className="w-4 h-4" /> Add player
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2.5">
          {isX01 && (
            <>
              <Rule label="Start on">
                <Segmented label="Start on" value={setup.checkIn} onChange={(v) => set({ checkIn: v })}
                  options={[['straight', 'Any'], ['double', 'Double'], ['master', 'Master']]} />
              </Rule>
              <Rule label="Finish on">
                <Segmented label="Finish on" value={setup.doubleOut} onChange={(v) => set({ doubleOut: v })}
                  options={[[false, 'Any'], [true, 'Double']]} />
              </Rule>
            </>
          )}
          {ROUNDS[game] && (
            <Rule label="Rounds">
              <Segmented label="Rounds" value={setup.rounds} onChange={(v) => set({ rounds: v })} options={numbers(ROUNDS[game])} />
            </Rule>
          )}
          {game === 'Killer' && (
            <>
              <Rule label="Lives">
                <Segmented label="Lives" value={setup.lives} onChange={(v) => set({ lives: v })} options={numbers([3, 5, 7])} />
              </Rule>
              <Rule label="Arm with">
                <Segmented label="Arm with" value={setup.killerIn} onChange={(v) => set({ killerIn: v })}
                  options={[['marks', '3 hits'], ['double', 'Your double']]} />
              </Rule>
            </>
          )}
          {game === 'Gotcha' && (
            <Rule label="Race to">
              <Segmented label="Race to" value={setup.gotchaTarget} onChange={(v) => set({ gotchaTarget: v })} options={numbers([201, 301, 501])} />
            </Rule>
          )}
          <Rule label={setup.legs > 1 && setup.sets > 1 ? 'Each set' : 'Match'}>
            <Segmented label="Match length" value={setup.legs} onChange={(v) => set({ legs: v })} options={LENGTHS} className="[&>button]:px-1" />
          </Rule>
          {setup.legs > 1 && (
            <Rule label="Sets">
              <Segmented label="Sets" value={setup.sets} onChange={(v) => set({ sets: v })} options={SETS} className="[&>button]:px-1" />
            </Rule>
          )}
        </div>

        {NOTES[game] && <p className="text-mute">{NOTES[game]}</p>}
        {config.source !== 'autodarts' && config.cameras_present === false && (
          <p className="text-mute">No cameras found. You can still play: click the board to score each dart.</p>
        )}

        <button type="button" onClick={start} disabled={busy || !!problem} className="btn-go">Start {game}</button>
        {(problem || failed) && (
          <p role="status" className="font-semibold">
            {problem || 'The game didn’t start. Check the server is running, then try again.'}
          </p>
        )}
      </section>
    </div>
  )
}
