// A still dartboard in board millimetres, for stats and practice. BroadcastBoard
// is the one for matches, where darts fly in. `dim` is a dark board to draw a
// heatmap on; `layer` is drawn over the beds and `children` over that, both with
// up as minus y. With `onPick`, a click reports the board position in mm.

import { memo } from 'react'
import { FULL, SEGMENTS, eventToMm } from '../boardMm'

const point = (r, deg) => `${(r * Math.sin((deg * Math.PI) / 180)).toFixed(1)},${(-r * Math.cos((deg * Math.PI) / 180)).toFixed(1)}`
const ring = (inner, outer, i) => `M${point(outer, i * 18 - 9)}A${outer},${outer} 0 0 1 ${point(outer, i * 18 + 9)}L${point(inner, i * 18 + 9)}A${inner},${inner} 0 0 0 ${point(inner, i * 18 - 9)}Z`

const BRIGHT = { back: '#121410', big: ['#1b1a14', '#ead9ae'], small: ['#c4222e', '#17784a'], bull: '#17784a', eye: '#c4222e', text: '#f2e6c6' }
const DIM = { back: '#0a1a13', big: ['#10291f', '#1a3a2e'], small: ['#234838', '#1f4032'], bull: '#1f4032', eye: '#2b5242', text: '#b3c7b9' }

const Beds = memo(function Beds({ dim, numbers }) {
  const c = dim ? DIM : BRIGHT
  return (
    <>
      <circle r={numbers ? 207 : 174} fill={c.back} />
      {SEGMENTS.map((n, i) => (
        <g key={n}>
          <path d={ring(15.9, 99, i) + ring(107, 162, i)} fill={c.big[i % 2]} />
          <path d={ring(99, 107, i) + ring(162, 170, i)} fill={c.small[i % 2]} />
          {numbers && (
            <text x={188 * Math.sin((i * Math.PI) / 10)} y={-188 * Math.cos((i * Math.PI) / 10)} fill={c.text} fontSize="19" fontWeight="700"
              className="font-score" textAnchor="middle" dominantBaseline="central">{n}</text>
          )}
        </g>
      ))}
      <circle r="15.9" fill={c.bull} />
      <circle r="6.35" fill={c.eye} />
    </>
  )
})

const Wires = memo(function Wires() {
  return (
    <g fill="none" stroke="#f2e6c6" strokeOpacity="0.28" strokeWidth="0.8" pointerEvents="none">
      {[6.35, 15.9, 99, 107, 162, 170].map((r) => <circle key={r} r={r} />)}
      {SEGMENTS.map((n, i) => <path key={n} d={`M${point(16, i * 18 + 9)}L${point(170, i * 18 + 9)}`} />)}
    </g>
  )
})

// The outline of a bed, by label ("T20", "D16", "5", "Bull", "DBull").
export function Bed({ label, ...rest }) {
  if (label === 'DBull' || label === 'Bull') return <circle r={label === 'Bull' ? 15.9 : 6.35} {...rest} />
  const i = SEGMENTS.indexOf(Number(label.replace(/\D/g, '')))
  const d = label[0] === 'T' ? ring(99, 107, i) : label[0] === 'D' ? ring(162, 170, i) : ring(15.9, 99, i) + ring(107, 162, i)
  return <path d={d} {...rest} />
}

export function Cross({ x, y, size = 9, colour = '#fff' }) {
  const d = `M${x - size},${-y}h${2 * size}M${x},${-y - size}v${2 * size}`
  return <><path d={d} stroke="#0a1a13" strokeWidth="4" /><path d={d} stroke={colour} strokeWidth="2" /></>
}

export function BoardLabel({ x, y, children, anchor = 'start' }) {
  return (
    <text x={x} y={-y} textAnchor={anchor} fontSize="12" fontWeight="600" fill="#fff" stroke="#0a1a13" strokeWidth="3.5"
      paintOrder="stroke" dominantBaseline="central">{children}</text>
  )
}

export default function PlainBoard({ dim = false, numbers = true, label = 'Dartboard', layer, children, onPick, className = '', ...rest }) {
  const half = numbers ? FULL : 176
  return (
    <svg viewBox={`${-half} ${-half} ${2 * half} ${2 * half}`} role="img" aria-label={label}
      className={`block w-full aspect-square overflow-visible ${onPick ? 'cursor-crosshair' : ''} ${className}`}
      onClick={onPick && ((e) => onPick(eventToMm(e, half)))} {...rest}>
      <Beds dim={dim} numbers={numbers} />
      {layer}
      {dim && <Wires />}
      {children}
    </svg>
  )
}
