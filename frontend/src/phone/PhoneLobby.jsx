import Avatar from '../components/Avatar'
import Segmented from '../components/Segmented'
import { GAMES, LENGTHS, SETS } from '../config/games'
import { NEMESIS_NAME } from '../config/avatars'
import { VENUES } from '../config/venues'
import { useAsk } from './useAsk'

const X01 = ['301', '501', '701']

function Chip({ on, avatar, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`min-h-14 min-w-0 flex items-center gap-2.5 rounded-md border px-2 font-semibold text-left ${on ? 'bg-sisal border-sisal text-ink' : 'border-line text-mute'}`}>
      <Avatar id={avatar} className="w-10 h-10" />
      <span className="truncate">{children}</span>
    </button>
  )
}

export default function PhoneLobby({ ask, name, party, avatars, mayStart }) {
  const { busy, error, send } = useAsk(ask)
  const { setup, people } = party
  if (!mayStart) {
    return (
      <div className="m-auto flex flex-col items-center gap-4 text-center">
        <Avatar id={avatars[people[0].name]} className="w-32 h-32" />
        <h1 className="title">{people[0].name} is picking the game</h1>
        <p className="text-mute text-lg">{setup.mode} so far. This changes when it starts.</p>
      </div>
    )
  }

  const change = (patch) => send('setup', patch)
  const toggle = (who) => change({
    players: setup.players.includes(who) ? setup.players.filter((n) => n !== who) : [...setup.players, who],
  })
  const count = setup.players.length + (setup.computer ? 1 : 0)
  const problem = !setup.players.length ? 'Pick who is playing.'
    : count < 2 ? 'Pick someone to play against.'
      : setup.mode === 'Scram' && count !== 2 ? 'Scram needs exactly two players.' : null

  return (
    <div className="flex flex-col gap-5 flex-1">
      <section className="flex flex-col gap-2.5">
        <h1 className="heading">Who’s playing?</h1>
        <div className="grid grid-cols-2 gap-2">
          {people.map((p) => (
            <Chip key={p.name} on={setup.players.includes(p.name)} avatar={avatars[p.name]} onClick={() => toggle(p.name)}>
              {p.name}{p.name === name ? ' (you)' : ''}
            </Chip>
          ))}
          <Chip on={setup.computer} avatar={avatars[NEMESIS_NAME]} onClick={() => change({ computer: !setup.computer })}>Computer</Chip>
        </div>
        {setup.computer && (
          <>
            <Segmented label="Computer’s level" value={setup.level} onChange={(level) => change({ level })}
              options={[['Beginner', 'Beginner'], ['Semi Pro', 'Semi Pro'], ['Pro', 'Pro']]} className="[&>button]:px-2" />
            <p className="text-mute">{NEMESIS_NAME} gets harder the more it wins.</p>
          </>
        )}
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="heading">Pick a game</h2>
        <div className="grid grid-cols-2 gap-2">
          {GAMES.flatMap(([, games]) => games).map(([id, about]) => (
            <button key={id} type="button" onClick={() => change({ mode: id })} aria-pressed={setup.mode === id}
              className={`text-left min-h-[72px] px-3 py-2 rounded-md border ${setup.mode === id ? 'bg-sisal border-sisal text-ink' : 'border-line'}`}>
              <span className="block font-score font-bold text-2xl leading-tight">{id}</span>
              <span className="block text-[15px] leading-tight">{about}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
        {X01.includes(setup.mode) && (
          <>
            <span className="text-mute">Finish on</span>
            <Segmented label="Finish on" value={setup.double_out} onChange={(v) => change({ double_out: v })} options={[[false, 'Any'], [true, 'Double']]} />
          </>
        )}
        <span className="text-mute">{setup.best_of > 1 && setup.sets > 1 ? 'Each set' : 'Match'}</span>
        <Segmented label="Match length" value={setup.best_of} onChange={(v) => change({ best_of: v })} options={LENGTHS} className="[&>button]:px-2" />
        {setup.best_of > 1 && (
          <>
            <span className="text-mute">Sets</span>
            <Segmented label="Sets" value={setup.sets} onChange={(v) => change({ sets: v })} options={SETS} className="[&>button]:px-2" />
          </>
        )}
        <span className="text-mute">Arena</span>
        <select value={setup.venue} aria-label="Arena" onChange={(e) => change({ venue: e.target.value })} className="field w-full">
          {VENUES.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
      </section>

      <div className="sticky -bottom-4 -mx-4 -mb-4 mt-auto px-4 py-3 bg-baize border-t border-line flex flex-col gap-2">
        {(problem || error) && <p role="status" className="font-semibold">{problem || error}</p>}
        <button type="button" className="btn-go w-full" disabled={busy || !!problem} onClick={() => send('start')}>Start {setup.mode}</button>
      </div>
    </div>
  )
}
