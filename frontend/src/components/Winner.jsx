import { useState } from 'react'
import { RotateCcw, Undo2 } from 'lucide-react'
import Caricature from '../art/Caricature'
import { getAvatar } from '../config/avatars'
import { wearKit } from '../config/looks'
import { post } from '../config/api'
import { load } from '../config/storage'
import { cupKit, gameTitle, isCupTie, rematchPayload, shortLabel, winStats } from '../gameInfo'

// The end of a match, in both views. `onReplay` (broadcast only) replays the
// winning dart.
export default function Winner({ game, avatarMap, onNavigate, onReplay }) {
  const [state, setState] = useState('idle')   // idle | busy | failed
  const index = game.players.findIndex((p) => p.name === game.winner)
  const player = game.players[index]
  if (!player) return null
  const persona = getAvatar(avatarMap[player.name])
  const lastDart = game.display_turn?.[game.display_turn.length - 1]
  const others = game.players.filter((_, i) => i !== index)

  const cupTie = isCupTie(game)
  // Its result already counts, so there's no rematch and no undoing the last dart.
  const settled = cupTie || !!game.tour

  const rematch = async () => {
    setState('busy')
    const res = await post('/game/new', { ...rematchPayload(game), debug: load('debugRecording', false) })
    setState(res?.ok ? 'idle' : 'failed')
  }

  return (
    <section aria-label="Result"
      className="absolute inset-0 overflow-auto grid lg:grid-cols-[minmax(18.75rem,1fr)_minmax(0,1.5fr)] bg-sisal text-ink">
      <div className="bg-treble flex items-end justify-center overflow-hidden min-h-0 max-lg:h-[32vh]">
        <Caricature look={wearKit(persona.look, cupKit(game, player.name))} pose="celebrate" className="h-full max-h-[86vh] w-auto max-w-full" />
      </div>
      <div className="flex flex-col justify-center gap-6 p-6 sm:p-10 lg:p-14">
        <div>
          <p className="text-lg text-dim font-medium">{gameTitle(game)}</p>
          <h1 className="font-score font-bold text-[clamp(3.5rem,9vw,8rem)] leading-[0.9] break-words">
            {player.name} wins
          </h1>
          {lastDart && <p className="text-xl mt-3">Won it with {shortLabel(lastDart.label)}.</p>}
        </div>

        <dl className="flex flex-wrap gap-x-10 gap-y-4">
          {winStats(game, player).map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-dim font-medium">{label}</dt>
              <dd className="font-score font-bold text-5xl leading-none tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {others.length > 0 && (
          <ul className="flex flex-wrap gap-x-8 gap-y-1 text-lg border-t-2 border-ink/15 pt-4">
            {others.map((p) => (
              <li key={p.name}>
                {p.name}: {winStats(game, p).slice(0, 1).map(([label, value]) => `${label.toLowerCase()} ${value}`)}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-stretch gap-3">
          {cupTie
            ? <button type="button" className="btn-go" onClick={() => onNavigate('cups')}>Back to the cup</button>
            : game.tour ? <button type="button" className="btn-go" onClick={() => onNavigate('tour')}>Back to the tour</button>
            : <button type="button" className="btn-go" disabled={state === 'busy'} onClick={rematch}>Rematch</button>}
          {!settled && (
            <button type="button" className="btn-quiet" onClick={() => onNavigate('play')}>Change game</button>
          )}
          <button type="button" className="btn-quiet" onClick={() => onNavigate('stats')}>See stats</button>
        </div>
        {state === 'failed' && <p role="status" className="font-semibold">The rematch didn’t start. Check the server is running.</p>}
        <div className="flex flex-wrap gap-x-6">
          {onReplay && (
            <button type="button" onClick={onReplay} className="inline-flex items-center gap-2 min-h-11 font-semibold underline underline-offset-4">
              <RotateCcw className="w-4 h-4" /> Replay the last dart
            </button>
          )}
          {!settled && <button type="button" onClick={() => post('/game/undo')} className="inline-flex items-center gap-2 min-h-11 font-semibold underline underline-offset-4">
            <Undo2 className="w-4 h-4" /> Wrong dart? Undo it
          </button>}
        </div>
      </div>
    </section>
  )
}
