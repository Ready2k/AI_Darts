import { useState } from 'react'
import Segmented from '../components/Segmented'

// Say which dart it was without a board to tap: "T20", "25", "Bull" or "Miss".
export default function DartPicker({ onPick, busy }) {
  const [ring, setRing] = useState('S')
  const key = 'btn bg-baize px-0 min-h-12 font-score font-bold text-xl'
  return (
    <div className="flex flex-col gap-2.5">
      <Segmented label="Ring" value={ring} onChange={setRing} options={[['S', 'Single'], ['D', 'Double'], ['T', 'Treble']]} className="[&>button]:px-2" />
      <div className="grid grid-cols-5 gap-1.5">
        {Array.from({ length: 20 }, (_, i) => (
          <button key={i} type="button" disabled={busy} className={key} onClick={() => onPick(`${ring}${i + 1}`)}>{i + 1}</button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {['25', 'Bull', 'Miss'].map((d) => <button key={d} type="button" disabled={busy} className={key} onClick={() => onPick(d)}>{d}</button>)}
      </div>
    </div>
  )
}
