import { useEffect, useRef, useState } from 'react'
import Caricature from '../art/Caricature'
import { AVATARS, NEMESIS_NAME, draftOf, getAvatar, withGuests } from '../config/avatars'
import Join from './Join'
import PhoneLobby from './PhoneLobby'
import PhoneIntro from './PhoneIntro'
import PhoneCoach from './PhoneCoach'
import PhonePractice from './PhonePractice'
import PhoneMatch from './PhoneMatch'
import PhoneResult from './PhoneResult'
import PhoneStats from './PhoneStats'
import PhonePlayer from './PhonePlayer'
import { useMoment } from './useMoment'
import { usePhone } from './usePhone'

const TABS = ['Game', 'Coach', 'Stats', 'My player']
const SHOUTS = { 180: ['180!', 'proud'], bust: ['Bust!', 'wince'], leg: ['Game shot!', 'celebrate'], set: ['Game shot, and the set!', 'celebrate'], win: ['Game shot!', 'celebrate'] }

function Shout({ moment, mine, avatars }) {
  const persona = getAvatar(avatars[moment.name])
  const [text, pose] = SHOUTS[moment.kind]
  return (
    <div role="status" className="animate-pop fixed inset-0 z-50 flex flex-col items-center justify-center text-center text-ink p-6" style={{ background: persona.bg }}>
      <Caricature look={persona.look} pose={pose} className="h-[48dvh] max-w-full" />
      <p className="mt-4 rounded-lg bg-sisal px-6 py-3">
        <span className={`block font-score font-bold leading-none ${text.length > 12 ? 'text-5xl' : 'text-7xl'}`}>{text}</span>
        <span className="block font-score font-bold text-2xl mt-1">{mine ? 'That was you' : moment.name}</span>
      </p>
    </div>
  )
}

// Someone new gets a character to be going on with, until they make their own.
const starters = AVATARS.filter((a) => a.name !== NEMESIS_NAME)
const anyCharacter = () => {
  return draftOf(starters[Math.floor(Math.random() * starters.length)])
}

export default function PhoneApp() {
  const { session, setSession, state, online, ask } = usePhone()
  const [tab, setTab] = useState('Game')
  const game = state?.game
  const { moment, winning } = useMoment(game)

  // Start, end and result all happen on the Game tab, so go there for them.
  const stage = !game ? 'lobby' : game.practice ? 'practice' : game.over && !winning ? 'result'
    : state.party.intro ? 'intro' : 'match'
  const [seenStage, setSeenStage] = useState(stage)
  if (stage !== seenStage) { setSeenStage(stage); setTab(seenStage === 'practice' && stage === 'lobby' ? 'Coach' : 'Game') }

  const name = session?.name
  const nameless = !!state && !state.characters[name]
  const dressed = useRef(false)
  useEffect(() => {
    if (!nameless || dressed.current) return
    dressed.current = true
    ask('character', anyCharacter())
  }, [nameless, ask])

  if (!session) return <Join ask={ask} onJoined={setSession} />
  if (!state) {
    return (
      <main className="min-h-dvh grid place-items-center p-6 text-center">
        <div className="flex flex-col gap-4">
          <p className="text-xl">{online ? 'Joining…' : 'Can’t reach the game. Is it still open on the main screen?'}</p>
          {!online && <button type="button" className="btn" onClick={() => setSession(null)}>Join again</button>}
        </div>
      </main>
    )
  }

  const { party } = state
  const me = party.people.find((p) => p.name === name)
  const shared = {
    ask, name, party, game,
    avatars: withGuests({}, state.characters),
    mayStart: party.rules.start === 'anyone' || !!me?.host,
    mayControl: !!me?.host || !!game?.players.some((p) => p.name === name),
  }
  const Stage = { lobby: PhoneLobby, practice: PhonePractice, intro: PhoneIntro, match: PhoneMatch, result: PhoneResult }[stage]

  return (
    <div className="h-dvh flex flex-col max-w-xl mx-auto">
      {!online && <p role="alert" className="bg-treble text-white font-semibold text-center px-4 py-2">Lost the game. Trying again…</p>}
      <main key={tab + stage} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-5 pb-4 flex flex-col">
        {tab === 'Game' && <Stage {...shared} />}
        {tab === 'Coach' && <PhoneCoach {...shared} onGo={() => setTab('Game')} />}
        {tab === 'Stats' && <PhoneStats {...shared} />}
        {tab === 'My player' && <PhonePlayer {...shared} onLeave={() => { ask('leave', {}); setSession(null) }} />}
      </main>
      <nav aria-label="Phone menu" className="grid grid-cols-4 gap-1 bg-pit px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
        {TABS.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} aria-current={t === tab ? 'page' : undefined}
            className={`min-h-12 rounded-md font-semibold ${t === tab ? 'bg-sisal text-ink' : 'text-sisal'}`}>{t}</button>
        ))}
      </nav>
      {moment && <Shout moment={moment} mine={moment.name === name} avatars={shared.avatars} />}
    </div>
  )
}
