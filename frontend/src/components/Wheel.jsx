import { SEG, SPIN_MS, WHEEL } from '../hooks/useWheel'

const COLORS = ['#c4222e', '#1b1a14', '#17784a', '#1b1a14']
const C = 110
const R = 100
const rad = (d) => (d * Math.PI) / 180
const pt = (r, deg) => [C + r * Math.sin(rad(deg)), C - r * Math.cos(rad(deg))]

function sector(ro, t0, t1) {
  const [x0, y0] = pt(ro, t0)
  const [x1, y1] = pt(ro, t1)
  return `M${C},${C} L${x0},${y0} A${ro},${ro} 0 0 1 ${x1},${y1} Z`
}

// Killer's wheel of numbers, turned by useWheel(). `taken` numbers are dimmed.
export default function Wheel({ rot, rolling, taken = [], accent = '#e2c044', className = '' }) {
  return (
    <div aria-hidden="true" className={`relative aspect-square ${className}`}>
      {/* Needle: left, pointing right into the wheel */}
      <svg viewBox="0 0 30 220" className="absolute -left-5 top-0 h-full z-10" style={{ width: 34, overflow: 'visible' }}>
        <path d="M2,98 L26,110 L2,122 Z" fill={accent} stroke="#0a1a13" strokeWidth="2"
          style={{ filter: `drop-shadow(0 2px 6px ${accent}88)` }} />
      </svg>

      <svg viewBox="0 0 220 220" className="w-full h-full"
        style={{ filter: 'drop-shadow(0 20px 50px rgba(0,0,0,0.6))' }}>
        <circle cx={C} cy={C} r={R + 6} fill="#0a1a13" stroke="#33312a" strokeWidth="3" />
        <g style={{
          transform: `rotate(${rot}deg)`, transformOrigin: '110px 110px',
          transition: rolling ? `transform ${SPIN_MS}ms cubic-bezier(0.18,0.66,0.16,1)` : 'none',
        }}>
          {WHEEL.map((num, i) => {
            const [tx, ty] = pt(R * 0.72, i * SEG)
            const dim = taken.includes(num)
            return (
              <g key={num}>
                <path d={sector(R, i * SEG - SEG / 2, i * SEG + SEG / 2)} fill={COLORS[i % COLORS.length]}
                  opacity={dim ? 0.25 : 1} stroke="#0a1a13" strokeWidth="0.8" />
                <text x={tx} y={ty} fontSize="15" fontWeight="800" fill="#fff"
                  textAnchor="middle" dominantBaseline="central" opacity={dim ? 0.4 : 1}
                  transform={`rotate(${i * SEG} ${tx} ${ty})`}>{num}</text>
              </g>
            )
          })}
        </g>
        {/* hub */}
        <circle cx={C} cy={C} r={20} fill="#f2e6c6" stroke="#0a1a13" strokeWidth="3" />
        <circle cx={C} cy={C} r={6} fill={accent} />
      </svg>
    </div>
  )
}
