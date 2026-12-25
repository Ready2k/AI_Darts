import { useState } from 'react'
import BroadcastBoard from '../cinematic/BroadcastBoard'
import { toBoardDarts } from '../cinematic/geometry'
import { shortLabel } from '../gameInfo'
import { post } from '../config/api'

// Shown when a visit ended with fewer than three darts seen. The game waits
// until this is answered, so unlike Dialog it cannot be dismissed.
export default function ReviewDialog({ game }) {
  const { review } = game
  const [busy, setBusy] = useState(false)
  const send = async (path, body) => {
    setBusy(true)
    await post(path, body)
    setBusy(false)
  }

  const seen = review.darts || []
  const turn = game.turn || []
  const left = (review.missing || 0) - (turn.length - seen.length)
  const slots = [...turn.map((d) => shortLabel(d.label)), ...Array(Math.max(0, left)).fill('?')]

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="review-title"
      className="fixed inset-0 z-[100] bg-pit/85 grid place-items-center p-4 overflow-auto">
      <div className="w-full max-w-lg rounded-lg bg-panel p-6 flex flex-col gap-4">
        <h2 id="review-title" className="heading">Did we miss a dart?</h2>
        <p className="text-mute">
          We saw {seen.length} dart{seen.length === 1 ? '' : 's'} from {review.player}.
          {left > 0 && ' If another one is in the board, click where it landed.'}
        </p>
        <div className="flex gap-2">
          {slots.map((s, i) => (
            <span key={i} className={`min-w-16 px-3 py-1 rounded-md text-center font-score font-bold text-2xl ${
              s === '?' ? 'border-2 border-dashed border-line text-mute' : 'bg-sisal text-ink'}`}>{s}</span>
          ))}
        </div>
        {left > 0 && (
          <div className="w-full max-w-[320px] mx-auto">
            <BroadcastBoard darts={toBoardDarts(turn)} onPick={(x_mm, y_mm) => !busy && send('/game/review/add', { x_mm, y_mm })} />
          </div>
        )}
        <button type="button" disabled={busy} onClick={() => send('/game/review/confirm')} className="btn-go text-[22px]">
          {left > 0 ? 'No, it bounced out' : 'Carry on'}
        </button>
      </div>
    </div>
  )
}
