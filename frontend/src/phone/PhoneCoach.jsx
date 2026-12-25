import { useEffect, useState } from 'react'
import { Costs, Drills, Progress } from '../components/CoachPlan'
import { CoachSays } from '../components/Drill'
import { useAsk } from './useAsk'
import { minutesLeft } from '../stats'

// Your own practice session. Starting a drill puts it on the board and moves
// this phone to it.
export default function PhoneCoach({ ask, name, party, game, mayStart, onGo }) {
  const { busy, error, send } = useAsk(ask)
  const [session, setSession] = useState(null)
  const [problem, setProblem] = useState(null)
  // Look again whenever a drill or match starts or ends.
  const board = !game ? 'free' : `${game.mode}${game.practice?.step}${game.over}`
  useEffect(() => {
    let live = true
    ask('practice').then(({ data, error: failed }) => { if (live) { setSession(data ?? null); setProblem(failed ?? null) } })
    return () => { live = false }
  }, [ask, board])

  if (problem) return <p role="alert">{problem}</p>
  if (!session) return <p className="text-mute">Looking at your darts…</p>
  const practising = game?.practice && game.players[0].name
  const why = game && !game.over && !practising ? 'A match is being played. Practise when it’s done.'
    : practising && practising !== name ? `${practising} is practising. Take over when they’re done.`
      : !mayStart ? `Only the host can start one. That’s ${party.people[0].name}.` : null
  const start = async (step) => { if (await send('practice/start', step === undefined ? {} : { step })) onGo() }
  return (
    <div className="flex flex-col gap-6 flex-1">
      <h1 className="title text-[34px] text-balance">{session.title}</h1>
      <CoachSays text={session.text} />
      <section>
        <h2 className="heading mb-4">{session.done ? 'How it went' : `Today’s session, about ${minutesLeft(session)} minutes`}</h2>
        <Drills session={session} busy={busy || !!why} onStart={start} className="flex flex-col gap-5" />
      </section>
      <Costs costs={session.costs} />
      <Progress points={session.progress} />
      <div className="sticky -bottom-4 -mx-4 -mb-4 mt-auto px-4 py-3 bg-baize border-t border-line flex flex-col gap-2">
        {(error || why) && <p role="status" className="font-semibold">{error || why}</p>}
        <button type="button" className="btn-go w-full" disabled={busy || !!why} onClick={() => start()}>
          {session.done ? 'Start another session' : session.begun ? 'Carry on' : 'Start session'}
        </button>
      </div>
    </div>
  )
}
