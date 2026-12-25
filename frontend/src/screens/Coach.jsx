import { useState } from 'react'
import Caricature from '../art/Caricature'
import Avatar from '../components/Avatar'
import { Costs, Drills, Progress } from '../components/CoachPlan'
import PlayerPicker from '../components/PlayerPicker'
import { post } from '../config/api'
import { COACH_LOOK, COACH_NAME } from '../config/coach'
import { useFetched } from '../hooks/useFetched'
import { minutesLeft } from '../stats'

function Session({ name, avatarMap, blocked, onStart, onSwitch }) {
  const { data: session, failed } = useFetched(`/coach?name=${encodeURIComponent(name)}`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  if (failed) return <p className="text-xl">{COACH_NAME} needs the server, and it can’t be reached.</p>
  if (!session) return <p className="text-xl text-mute">Looking at {name}’s darts…</p>

  const start = async (step) => {
    setBusy(true)
    const res = await post('/coach/start', { name, step })
    setBusy(false)
    if (res?.ok) onStart()
    else setError(await res?.json().then((d) => d.detail, () => null) ?? 'That didn’t start. Is the server running?')
  }
  return (
    <div className="flex flex-col gap-10">
      <section className="rounded-lg bg-panel grid md:grid-cols-[minmax(0,17.5rem)_minmax(0,1fr)] gap-x-9 items-end px-6 sm:px-9 pt-6 sm:pt-8">
        <Caricature look={COACH_LOOK} pose={session.done ? 'proud' : 'idle'} framing="0 -22 200 222" className="w-full max-h-80 max-md:order-2 max-md:max-h-52" />
        <div className="flex flex-col items-start gap-4 self-center pb-6 sm:pb-8">
          <p className="flex items-center gap-3 font-semibold text-lg">
            <Avatar id={avatarMap[name]} className="w-11 h-11" />{name}
            <button type="button" className="btn" onClick={onSwitch}>Switch player</button>
          </p>
          <p className="heading">{COACH_NAME} says</p>
          <h1 className="title text-balance max-sm:text-[2.125rem]">{session.title}</h1>
          <p className="text-lg max-w-[62ch]">{session.text}</p>
          <button type="button" className="btn-go" disabled={busy || blocked} onClick={() => start()}>
            {session.done ? 'Start another session' : session.begun ? 'Carry on' : 'Start today’s session'}
          </button>
          {(error || blocked) && <p role="status" className="font-semibold">{error ?? 'A match is being played. Finish it or end it first.'}</p>}
        </div>
      </section>
      <section>
        <h2 className="heading">{session.done ? 'How it went' : `Today’s session, about ${minutesLeft(session)} minutes`}</h2>
        <p className="text-mute mt-1 mb-5">{session.measuring ? 'The same for everyone the first time.' : `Built from ${name}’s own darts, so it changes as they do.`}</p>
        <Drills session={session} busy={busy || blocked} onStart={start} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-7" />
      </section>
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <Costs costs={session.costs} />
        <Progress points={session.progress} />
      </div>
    </div>
  )
}

// Pick who is practising, then their session. `blocked`: a match has the board.
export default function Coach({ avatarMap, picked, onPick, blocked, onStart }) {
  if (picked) return <Session key={picked} name={picked} avatarMap={avatarMap} blocked={blocked} onStart={onStart} onSwitch={() => onPick(null)} />
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="title">Who’s practising?</h1>
        <p className="text-lg text-mute mt-2">{COACH_NAME} learns from each player’s own darts, in matches and in practice.</p>
      </div>
      <PlayerPicker large avatarMap={avatarMap} onPick={onPick} />
    </div>
  )
}
