import { useEffect, useState } from 'react'
import Avatar from '../components/Avatar'
import DartChoice from '../components/DartChoice'
import Dialog from '../components/Dialog'
import ModeBoard from '../components/ModeBoard'
import { checkoutText, gameTitle, hasModeBoard, lastThrower, panelScore, panelSub, shortLabel } from '../gameInfo'
import DartPicker from './DartPicker'
import Segmented from '../components/Segmented'
import { useAsk } from './useAsk'

// Ready-made messages, by how the last visit went.
const LINES = {
  cheer: {
    poor: ['Shake it off!', 'Next one’s yours', 'Unlucky, keep going', 'You’ve got this', 'Plenty of darts left', 'Head up!'],
    good: ['Great darts!', 'What a visit!', 'Lovely throwing', 'You’re on fire', 'More of that!', 'Class, that'],
    bust: ['So close!', 'Happens to everyone', 'You’ll get it next time', 'Right idea, unlucky', 'Go again!', 'Still in this!'],
    waiting: ['Come on!', 'You’ve got this', 'Take your time', 'Believe!', 'Nice and steady', 'Big one now!'],
  },
  jibe: {
    poor: ['Was that the wall?', 'My nan throws straighter', 'The board is over there', 'Eyes open this time', 'Were you aiming?', 'Try the other hand'],
    good: ['Blind luck, that', 'Do it again, then', 'Who taught you that?', 'Even a stopped clock…', 'Don’t get used to it', 'Show-off'],
    bust: ['Maths is hard, eh?', 'Too many, love', 'Thanks for the breather', 'Need a calculator?', 'Greedy!', 'So generous of you'],
    waiting: ['Any day now', 'Mind the ceiling', 'No pressure', 'Still thinking?', 'We’re getting old here', 'Don’t miss'],
  },
}

const subLine = (game, p) => panelSub(game, p) ?? (p.darts ? `Average ${p.avg.toFixed(1)}` : 'No average yet')

function Legs({ game, player }) {
  return game.legs_to_win > 1 ? <span>{player.legs} of {game.legs_to_win} legs</span> : null
}

function Messages({ ask, party, kind, visit }) {
  const { error, send } = useAsk(ask)
  const [text, setText] = useState('')
  const [tone, setTone] = useState('cheer')
  const [resting, setResting] = useState(false)
  useEffect(() => {
    if (!resting) return undefined
    const timer = setTimeout(() => setResting(false), 3000)
    return () => clearTimeout(timer)
  }, [resting])
  if (party.rules.jibes === 'off') return null

  const say = async (line) => {
    setResting(true)
    if (await send('jibe', { text: line, cheer: tone === 'cheer' })) setText((t) => (t.trim() === line ? '' : t))
  }
  // Three at a time, a different three after each visit.
  const lines = LINES[tone][kind]
  const shown = [0, 1, 2].map((i) => lines[(visit * 3 + i) % lines.length])
  return (
    <section className="flex flex-col gap-2">
      <h2 className="sr-only">Send a message</h2>
      <Segmented label="Kind of message" value={tone} onChange={setTone} options={[['cheer', 'Cheer'], ['jibe', 'Jibe']]} />
      <div className="flex flex-wrap gap-2">
        {shown.map((l) => <button key={l} type="button" className="btn font-medium text-left" disabled={resting} onClick={() => say(l)}>{l}</button>)}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) say(text.trim()) }}>
        <input id="jibe" value={text} onChange={(e) => setText(e.target.value)} maxLength={60} autoComplete="off"
          aria-label={`Write your own ${tone}`} placeholder="Write your own" className="field flex-1" />
        <button className="btn" disabled={resting || !text.trim()}>Send</button>
      </form>
      <p role="status" className="text-mute min-h-6">{error ?? (resting ? 'It’s on the main screen' : '')}</p>
    </section>
  )
}

export default function PhoneMatch({ ask, name, party, game, avatars, mayControl }) {
  const { busy, error, send } = useAsk(ask)
  const [dialog, setDialog] = useState(null)   // 'fix' | 'end' | null
  const { players, current } = game
  const index = players.findIndex((p) => p.name === name)
  const me = players[index]
  const thrower = players[current]
  const others = players.filter((_, i) => i !== index)

  // The darts last thrown, and whose they are.
  const visit = game.display_turn ?? []
  const by = players[game.turn?.length ? current : lastThrower(game)]
  const total = visit.reduce((sum, d) => sum + (d.points || 0), 0)
  const bust = /BUST(?!S)/.test(game.message || '')
  const isX01 = (game.mode ?? 'X01') === 'X01'
  const kind = !visit.length || by.name === name ? 'waiting' : bust ? 'bust' : total >= 60 ? 'good' : 'poor'
  const finish = current === index && checkoutText(game)
  const { review } = game

  // The dart being fixed. It closes the sheet if somebody undoes that dart.
  const visits = game.visits ?? []
  const [seq, setSeq] = useState(null)
  const wrong = visits.flatMap((v) => v.darts).find((d) => d.seq === seq)
  const fix = async (body) => { if (await send('fix', { seq, ...body })) setDialog(null) }

  return (
    <div className="flex flex-col gap-4 flex-1">
      <p className="text-mute font-semibold -mb-2">{gameTitle(game)}</p>
      {me && (
        <section aria-label="Your score" className={`rounded-lg px-5 py-4 ${current === index ? 'bg-sisal text-ink' : 'bg-panel'}`}>
          <h1 className="font-semibold text-lg">{game.paused ? 'Paused' : current === index ? 'Your throw' : `${thrower.name} is throwing`}</h1>
          <p className="font-score font-bold text-[clamp(96px,34vw,150px)] leading-[0.9] tabular-nums">{panelScore(game, me)}</p>
          <p className="flex flex-wrap justify-between gap-x-4"><span>{subLine(game, me)}</span><Legs game={game} player={me} /></p>
          {finish && <p className="font-score font-bold text-2xl mt-1">Finish: {finish}</p>}
        </section>
      )}
      {!me && <h1 className="title">{thrower.name} is throwing</h1>}

      <ul className="flex flex-col gap-2">
        {others.map((p) => (
          <li key={p.name} className={`flex items-center gap-3 rounded-md ${p === thrower ? 'bg-sisal text-ink p-2' : p.state?.out ? 'opacity-45' : ''}`}>
            <Avatar id={avatars[p.name]} className="w-11 h-11" />
            <span className="flex-1 min-w-0">
              <span className="block font-semibold truncate">{p.name}</span>
              <span className={`block text-[15px] leading-tight ${p === thrower ? 'text-dim' : 'text-mute'}`}>{subLine(game, p)} <Legs game={game} player={p} /></span>
            </span>
            <span className="font-score font-bold text-4xl tabular-nums">{panelScore(game, p)}</span>
          </li>
        ))}
      </ul>
      {/* The last column is the score, which is already above. */}
      {hasModeBoard(game) && game.mode !== 'Killer' && (
        <div className={game.mode === 'Halve It' ? '' : '[&_tr>:last-child]:hidden'}><ModeBoard game={game} hot={current} /></div>
      )}

      {visit.length > 0 && (
        <div className="flex items-center gap-3 border-y-2 border-dashed border-line py-2">
          <p className="flex-1">
            {by.name === name ? 'You' : by.name}: <strong className="font-semibold">{visit.map((d) => shortLabel(d.label)).join(', ')}</strong>
            {bust ? ' bust' : isX01 ? ` for ${total}` : ''}
          </p>
          {mayControl && visits.length > 0 && (
            <button type="button" className="btn" onClick={() => { setSeq(visits.at(-1).darts.at(-1).seq); setDialog('fix') }}>Fix a dart</button>
          )}
        </div>
      )}

      <Messages ask={ask} party={party} kind={kind} visit={Math.floor((game.dart_seq ?? 0) / 3)} />
      {mayControl && <button type="button" className="btn bg-transparent mt-auto" onClick={() => setDialog('end')}>End game</button>}

      {dialog === 'fix' && wrong && (
        <Dialog title="Which dart was wrong?" onClose={() => setDialog(null)}>
          <DartChoice visits={visits} players={players} seq={seq} onChoose={setSeq} className="flex-col" />
          <h3 className="font-semibold text-lg -mb-2">{shortLabel(wrong.label)} was really</h3>
          <DartPicker busy={busy} onPick={(dart) => fix({ dart })} />
          <button type="button" className="btn" disabled={busy} onClick={() => fix({ remove: true })}>There was no dart, take it off</button>
          {error && <p role="alert" className="font-semibold">{error}</p>}
        </Dialog>
      )}
      {dialog === 'end' && (
        <Dialog title="End this game?" onClose={() => setDialog(null)}>
          <p className="text-mute">It stops for everyone and no result is saved.</p>
          <button type="button" className="btn-go" disabled={busy} onClick={() => send('end')}>End game</button>
          {error && <p role="alert" className="font-semibold">{error}</p>}
        </Dialog>
      )}
      {review && mayControl && !dialog && (
        <div role="dialog" aria-modal="true" aria-label="Did we miss a dart?" className="fixed inset-0 z-40 bg-panel overflow-auto p-5">
          <div className="max-w-xl mx-auto flex flex-col gap-4">
            <h2 className="title">Did we miss a dart?</h2>
            <p>We saw {review.darts.map(shortLabel).join(' and ')} from {review.player}. If there was another one, pick it.</p>
            <DartPicker busy={busy} onPick={(dart) => send('review', { dart })} />
            <button type="button" className="btn-go" disabled={busy} onClick={() => send('review', { none: true })}>No, it bounced out</button>
            {error && <p role="alert" className="font-semibold">{error}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
