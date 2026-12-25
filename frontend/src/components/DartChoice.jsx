import { shortLabel } from '../gameInfo'

// Which dart to correct: the last two visits thrown by people, one button a dart.
export default function DartChoice({ visits, players, seq, onChoose, className = '' }) {
  return (
    <div className={`flex flex-wrap gap-x-5 gap-y-2 ${className}`}>
      {visits.map((v) => (
        <div key={v.darts[0].seq} role="group" aria-label={`Darts by ${players[v.player].name}`} className="flex items-center gap-1.5 min-w-0">
          <span className="font-semibold truncate max-w-40 mr-1">{players[v.player].name}</span>
          {v.darts.map((d) => (
            <button key={d.seq} type="button" aria-pressed={d.seq === seq} onClick={() => onChoose(d.seq)}
              className={`min-w-14 min-h-11 px-2 rounded-md border-2 font-score font-bold text-2xl ${
                d.seq === seq ? 'bg-sisal border-sisal text-ink' : 'bg-baize border-line text-sisal hover:border-mute'}`}>
              {shortLabel(d.label)}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
