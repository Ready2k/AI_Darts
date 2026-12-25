import { useState } from 'react'
import DartChoice from '../components/DartChoice'
import Dialog from '../components/Dialog'
import { shortLabel } from '../gameInfo'
import DartPicker from './DartPicker'
import { useAsk } from './useAsk'

// "Fix a dart": which one was misread, and what it really was. The button hides
// when there is nothing to fix.
export default function FixDart({ ask, game }) {
  const { busy, error, send } = useAsk(ask)
  const [seq, setSeq] = useState(null)
  const visits = game.visits ?? []
  // Undefined closes the sheet, also when somebody undoes that dart.
  const wrong = visits.flatMap((v) => v.darts).find((d) => d.seq === seq)
  const fix = async (body) => { if (await send('fix', { seq, ...body })) setSeq(null) }
  if (!visits.length) return null
  return (
    <>
      <button type="button" className="btn" onClick={() => setSeq(visits.at(-1).darts.at(-1).seq)}>Fix a dart</button>
      {wrong && (
        <Dialog title="Which dart was wrong?" onClose={() => setSeq(null)}>
          <DartChoice visits={visits} players={game.players} seq={seq} onChoose={setSeq} className="flex-col" />
          <h3 className="font-semibold text-lg -mb-2">{shortLabel(wrong.label)} was really</h3>
          <DartPicker busy={busy} onPick={(dart) => fix({ dart })} />
          <button type="button" className="btn" disabled={busy} onClick={() => fix({ remove: true })}>There was no dart, take it off</button>
          {error && <p role="alert" className="font-semibold">{error}</p>}
        </Dialog>
      )}
    </>
  )
}
