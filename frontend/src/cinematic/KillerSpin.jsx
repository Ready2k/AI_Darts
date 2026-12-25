// Killer pre-game: everyone draws a number on the wheel. The server picks the
// numbers, asked by the button here or by a player's own phone, and this screen
// turns the wheel to each one. Then someone presses "Start game", here or on a
// phone. With `auto` (phones are in play) it never waits for ever: it spins for
// anyone who doesn't, and starts by itself.
import { useState, useEffect, useEffectEvent } from 'react'
import Wheel from '../components/Wheel'
import { post } from '../config/api'
import { useWheel } from '../hooks/useWheel'
import { sound } from './audio'

const SOON = 900          // ms before the computer, or someone with no phone, spins
const PATIENCE = 20000    // ms someone gets to spin on their phone
const START_AFTER = 8000  // ms

export default function KillerSpin({ game, accent, auto = false, onConfirm }) {
  const { players, party } = game
  const { rot, rolling, roll } = useWheel()
  const [landed, setLanded] = useState([])      // "name:number" the wheel has shown

  const key = (p) => `${p.name}:${p.state.number}`
  const shown = players.map((p) => p.state.spun && landed.includes(key(p)))
  const next = players.findIndex((p, i) => p.state.spun && !shown[i])   // on the wheel now
  const waiting = next === -1 ? players.findIndex((p) => !p.state.spun) : -1
  const allDone = shown.every(Boolean)
  const current = players[next !== -1 ? next : waiting]

  const online = (p) => !!party?.people.some((q) => q.name === p.name && q.online)
  const onPhone = waiting !== -1 && !current.is_ai && online(current)

  const turn = useEffectEvent(() => {
    sound.wheelSpin(3400)
    roll(current.state.number, () => { sound.ding(); setLanded((l) => [...l, key(current)]) })
  })
  useEffect(() => {
    if (next === -1) return undefined
    const t = setTimeout(turn, 0)
    return () => clearTimeout(t)
  }, [next])

  const spin = () => post('/game/killer/spin', { player: current.name })
  const spinForThem = useEffectEvent(spin)
  const byItself = waiting !== -1 && (auto || current.is_ai)
  useEffect(() => {
    if (!byItself) return undefined
    const t = setTimeout(spinForThem, onPhone ? PATIENCE : SOON)
    return () => clearTimeout(t)
  }, [byItself, waiting, onPhone])

  const finish = useEffectEvent(() => onConfirm())
  useEffect(() => {
    if (!auto || !allDone) return undefined
    const t = setTimeout(finish, START_AFTER)
    return () => clearTimeout(t)
  }, [auto, allDone])

  const respin = () => { setLanded([]); post('/game/killer/spin', { again: true }) }

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 gap-5">
      <h2 className="title cin-rise">Spin for your number</h2>
      <Wheel rot={rot} rolling={rolling} accent={accent} className="w-[min(46vh,22.5rem)]"
        taken={players.filter((_, i) => shown[i]).map((p) => p.state.number)} />

      {/* Player chips with their drawn number */}
      <div className="flex items-center justify-center gap-2 flex-wrap max-w-xl">
        {players.map((p, i) => (
          <span key={p.name} className={`px-4 min-h-11 rounded-md font-semibold flex items-center gap-3 ${
            p === current ? 'bg-sisal text-ink' : 'bg-panel'}`}>
            {p.name}
            <span className="font-score font-bold text-2xl tabular-nums">{shown[i] ? p.state.number : '–'}</span>
          </span>
        ))}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
        {allDone ? (
          <>
            <button type="button" onClick={onConfirm} className="btn-go">Start game</button>
            <button type="button" onClick={respin} className="btn-quiet">Spin again</button>
          </>
        ) : next !== -1 || (byItself && !onPhone) ? (
          <p className="min-h-11 text-lg">{current.name} is spinning…</p>
        ) : (
          <>
            {onPhone && <p className="text-lg">{current.name}, spin on your phone</p>}
            <button type="button" onClick={spin} className={onPhone ? 'btn-quiet' : 'btn-go'}>Spin for {current.name}</button>
          </>
        )}
      </div>
    </div>
  )
}
