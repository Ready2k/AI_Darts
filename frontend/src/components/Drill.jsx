// What a practice drill shows, on the main screen and on phones. `practice` is
// that part of the game state (see src/practice.py).

import Caricature from '../art/Caricature'
import { COACH_COLOUR, COACH_LOOK, COACH_NAME } from '../config/coach'
import { longLabel } from '../stats'
import PlainBoard, { Bed } from './PlainBoard'

const GOLD = '#ffd34d'

// `darts` are the ones on show: [{ pos: [x, y], picked }].
export function DrillBoard({ practice, darts, onPick, className }) {
  const { target, title } = practice
  return (
    <PlainBoard onPick={onPick && (([x, y]) => onPick(x, y))} className={className}
      label={target ? `${title}. Aim at the ${target.spot ? 'yellow ring' : longLabel(target.label)}` : `${title}, finished`}>
      {target && (target.spot
        ? <circle cx={target.spot[0]} cy={-target.spot[1]} r="9" fill={GOLD} fillOpacity="0.35" stroke={GOLD} strokeWidth="3" />
        : <Bed label={target.label} fill={GOLD} fillOpacity="0.7" stroke={GOLD} strokeWidth="2.5" />)}
      {darts.filter((d) => d.pos).map(({ pos: [x, y], picked }, i) => {
        const k = Math.min(1, 200 / Math.hypot(x, y))     // wide misses sit on the edge
        return <circle key={i} cx={x * k} cy={-y * k} r="6" fill="#fff" stroke={picked ? '#c4222e' : '#0a1a13'} strokeWidth={picked ? 4 : 2} opacity={picked === false ? 0.4 : 1} />
      })}
    </PlainBoard>
  )
}

export function CoachSays({ text, className = '' }) {
  return (
    <div className={`grid grid-cols-[4.75rem_minmax(0,1fr)] sm:grid-cols-[6.5rem_minmax(0,1fr)] gap-3.5 items-center ${className}`}>
      <span className="rounded-full overflow-hidden aspect-square" style={{ background: COACH_COLOUR }}>
        <Caricature look={COACH_LOOK} framing="bust" className="w-full h-full" />
      </span>
      <div className="rounded-lg bg-sisal text-ink px-4 py-3 min-h-20 flex flex-col justify-center">
        <p className="font-semibold leading-tight">{COACH_NAME}</p>
        <p role="status" className="text-lg sm:text-xl font-medium leading-snug">{text}</p>
      </div>
    </div>
  )
}

export function Pips({ pips }) {
  const hit = pips.filter((p) => p === 'hit').length
  return (
    <div role="img" aria-label={`${hit} hit, ${pips.filter(Boolean).length} of ${pips.length} done`} className="flex flex-wrap gap-1.5">
      {pips.map((p, i) => (
        <span key={i} className={`w-[1.125rem] h-[1.125rem] rounded-full border-2 ${p === 'hit' ? 'bg-sisal border-sisal' : p === 'miss' ? 'bg-line border-line' : 'border-line'}`} />
      ))}
    </div>
  )
}

export function DrillFacts({ facts }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6">
      {facts.map(([label, value, note]) => (
        <div key={label}>
          <dt className="text-mute">{label}</dt>
          <dd className="font-score font-bold text-4xl leading-tight">{value}</dd>
          <dd className="text-mute text-[0.9375rem] min-h-6">{note}</dd>
        </div>
      ))}
    </dl>
  )
}
