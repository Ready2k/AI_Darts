import { useEffect, useState } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import Caricature from '../art/Caricature'
import Dialog from '../components/Dialog'
import QrCode from '../components/QrCode'
import Segmented from '../components/Segmented'
import { sound } from '../cinematic/audio'
import { nameLine, nickLine } from '../cinematic/showSpeech'
import { post } from '../config/api'
import { getAvatar, NEMESIS_NAME } from '../config/avatars'

function Person({ name, note, avatar, playing, onRemove }) {
  const persona = getAvatar(avatar)
  // A name takes the caller a while to get ready, so start while people wait.
  useEffect(() => {
    for (const line of [nickLine(persona.name), nameLine(name)]) sound.prepare(line.text, line)
    sound.prepare(`${name}.`, { delivery: 'tense' })
  }, [name, persona.name])
  return (
    <li className={`relative min-w-0 min-h-0 rounded-lg overflow-hidden flex flex-col ${playing ? '' : 'opacity-60'}`} style={{ background: persona.bg }}>
      <Caricature look={persona.look} pose="idle" className="flex-1 min-h-0 w-full pt-3 max-lg:h-52 max-lg:flex-none" />
      <div className="bg-panel px-4 py-2.5">
        <p className="font-score font-bold text-3xl leading-tight truncate">{name}</p>
        <p className="text-mute">{note}</p>
      </div>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove ${name}`}
          className="absolute top-1 right-1 w-11 h-11 grid place-items-center rounded-full text-ink hover:bg-black/10">
          <X className="w-5 h-5" />
        </button>
      )}
    </li>
  )
}

// The main screen while people join on their phones. The game itself is picked
// on a phone; App switches to the match when one starts.
export default function Lobby({ party, avatars, live, onNavigate }) {
  const [closing, setClosing] = useState(false)
  const { people, setup, rules, urls, code } = party
  const setRule = (rule) => (value) => post('/party/rules', { [rule]: value })
  const showComputer = setup.computer && people.length > 0

  return (
    <div className="min-h-dvh lg:h-dvh flex flex-col gap-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => onNavigate('play')} className="btn px-3" aria-label="Back to the menu; phones stay connected">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="heading mr-auto">Play with phones</h1>
        {live && <button type="button" className="btn" onClick={() => onNavigate('match')}>Back to match</button>}
        <button type="button" className="btn" onClick={() => setClosing(true)}>Close to phones</button>
      </header>

      <main className="flex-1 min-h-0 grid lg:grid-cols-[minmax(18.75rem,30%)_minmax(0,1fr)] gap-4">
        <section className="rounded-lg bg-sisal text-ink p-5 sm:p-6 flex flex-col gap-4 min-h-0 overflow-auto">
          <h2 className="title">Scan to play</h2>
          {urls.length ? (
            <>
              <QrCode text={`${urls[0]}/#${code}`} label="Code to join the game" className="w-full max-w-[min(100%,46vh)] rounded-md" />
              <p className="text-lg text-dim">Join the home Wi-Fi first, then point your phone’s camera here.</p>
              <div className="text-lg">
                <p>Or type <strong className="font-semibold break-all">{urls[0].replace('http://', '')}</strong> into its browser. The code is</p>
                <p className="font-score font-bold text-5xl tracking-[0.12em] mt-1">{code}</p>
              </div>
              {urls.length > 1 && <p className="text-dim">If that doesn’t open, try {urls.slice(1).map((u) => u.replace('http://', '')).join(' or ')}.</p>}
            </>
          ) : <p className="text-lg">This computer isn’t on a network. Connect it to the home Wi-Fi, then close this lobby and open it again.</p>}
        </section>

        <div className="flex flex-col gap-4 min-h-0">
          {people.length === 0 ? (
            <div className="flex-1 grid place-items-center text-center rounded-lg border-2 border-dashed border-line p-8">
              <p className="font-score font-bold text-4xl leading-tight">Nobody here yet.<br />The first phone to join is the host.</p>
            </div>
          ) : (
            <ul className={`flex-1 min-h-0 grid gap-3 auto-rows-fr grid-cols-2 ${people.length + showComputer > 2 ? 'md:grid-cols-3' : ''} ${people.length + showComputer > 6 ? 'xl:grid-cols-4' : ''}`}>
              {people.map((p) => (
                <Person key={p.name} name={p.name} avatar={avatars[p.name]} playing={setup.players.includes(p.name)}
                  note={[p.host && 'Host', !setup.players.includes(p.name) ? 'Watching' : p.online ? 'Ready' : 'Phone asleep'].filter(Boolean).join(', ')}
                  onRemove={() => post('/party/remove', { name: p.name })} />
              ))}
              {showComputer && <Person name={NEMESIS_NAME} avatar={avatars[NEMESIS_NAME]} note={`Computer, ${setup.level}`} playing />}
            </ul>
          )}
          <p role="status" className="flex flex-wrap items-baseline gap-x-4">
            <strong className="font-score font-bold text-5xl leading-none">{setup.mode}</strong>
            <span className="text-xl">
              {rules.start === 'host' && people.length ? `${people[0].name} picks the game` : people.length > 1 ? 'Pick a game on any phone' : 'Waiting for a friend, or play the computer'}
            </span>
          </p>
          <div className="flex flex-wrap gap-x-8 gap-y-3 rounded-lg bg-panel p-4">
            <div className="flex-[1_1_16.25rem]">
              <p className="text-mute mb-1.5">Who can start a game?</p>
              <Segmented label="Who can start a game?" value={rules.start} onChange={setRule('start')} options={[['anyone', 'Anyone'], ['host', 'Only the host']]} />
            </div>
            <div className="flex-[1.4_1_20rem]">
              <p className="text-mute mb-1.5">Cheers and jibes from phones</p>
              <Segmented label="Cheers and jibes from phones" value={rules.jibes} onChange={setRule('jibes')} options={[['spoken', 'Read aloud'], ['shown', 'Shown'], ['off', 'Off']]} />
            </div>
          </div>
        </div>
      </main>

      {closing && (
        <Dialog title="Close to phones?" onClose={() => setClosing(false)}>
          <p className="text-mute">Everyone’s phone is disconnected.{live ? ' The match carries on here.' : ''} Characters and results are kept.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-go text-[1.375rem]" onClick={() => { post('/party/close'); onNavigate(live ? 'match' : 'play') }}>Close to phones</button>
            <button type="button" className="btn" onClick={() => setClosing(false)}>Keep it open</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
