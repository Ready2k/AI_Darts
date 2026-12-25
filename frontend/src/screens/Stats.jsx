import { useState } from 'react'
import { useFetched } from '../hooks/useFetched'
import Segmented from '../components/Segmented'
import NerdStats from './NerdStats'

const isX01 = (m) => (m.mode ?? 'X01') === 'X01'
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length
const fmtDate = (ts) => {
  const d = new Date((ts || '').replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? ts : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

// Averages are only comparable in X01, so the trend and chart use those alone.
function trend(name, averages) {
  if (averages.length === 0) return `${name} has no 301, 501 or 701 matches yet`
  if (averages.length < 6) return `${name} averages ${mean(averages).toFixed(1)}`
  const recent = averages.slice(-5)
  const before = averages.slice(-10, -5)
  const change = mean(recent) - mean(before)
  if (Math.abs(change) < 1) return `${name}’s average is holding steady`
  return `${name}’s average is ${change > 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}`
}

function AverageChart({ points }) {
  const W = 640, H = 220, L = 36, R = 24, T = 26, B = 30
  const values = points.map((p) => p.avg)
  const lo = Math.max(0, Math.floor((Math.min(...values) - 5) / 10) * 10)
  const hi = Math.max(lo + 10, Math.ceil((Math.max(...values) + 5) / 10) * 10)
  const x = (i) => (points.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (points.length - 1))
  const y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img"
      aria-label={`Average per match, oldest first: ${values.map((v) => v.toFixed(1)).join(', ')}`}>
      {[lo, (lo + hi) / 2, hi].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
          <text x={L - 8} y={y(v) + 5} textAnchor="end" className="text-[26px] sm:text-[14px]" fill="var(--color-mute)">{v}</text>
        </g>
      ))}
      <polyline fill="none" stroke="var(--color-sisal)" strokeWidth="3" strokeLinejoin="round"
        points={points.map((p, i) => `${x(i)},${y(p.avg)}`).join(' ')} />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.avg)} r={i === points.length - 1 ? 7 : 5} fill="var(--color-sisal)">
            <title>{`${fmtDate(p.ts)}: ${p.avg.toFixed(1)}`}</title>
          </circle>
          {(i === 0 || i === points.length - 1) && (
            <text x={x(i)} y={H - 8} textAnchor="middle" className="text-[26px] sm:text-[14px]" fill="var(--color-mute)">{fmtDate(p.ts)}</text>
          )}
          {i === points.length - 1 && (
            <text x={x(i)} y={y(p.avg) - 13} textAnchor="middle" className="text-[30px] sm:text-[18px] font-semibold" fill="var(--color-sisal)">{p.avg.toFixed(1)}</text>
          )}
        </g>
      ))}
    </svg>
  )
}

const cell = 'px-3 py-2.5'

function Results({ picked, onPick, onNavigate }) {
  const history = useFetched('/history?limit=500')
  const board = useFetched('/leaderboard')

  if (history.failed || board.failed) return <p className="text-xl">Stats need the server, and it can’t be reached.</p>
  if (!history.data || !board.data) return <p className="text-xl text-mute">Loading stats…</p>
  if (!board.data.length) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="title">No matches yet</h1>
        <p className="text-lg text-mute">Finish a match and it shows up here.</p>
        <button type="button" className="btn-go" onClick={() => onNavigate('play')}>Play a game</button>
      </div>
    )
  }

  const row = board.data.find((r) => r.name === picked)
    ?? [...board.data].sort((a, b) => b.played - a.played)[0]
  const mine = history.data
    .map((m) => ({ match: m, me: m.players.find((p) => p.name === row.name) }))
    .filter((m) => m.me)
  const averages = mine.filter((m) => isX01(m.match) && m.me.darts > 0)
    .map((m) => ({ ts: m.match.ts, avg: m.me.avg })).reverse()
  const tiles = [
    ['Matches played', row.played],
    ['Won', `${row.won} (${Math.round(row.win_rate)}%)`],
    ['Best average', averages.length ? Math.max(...averages.map((a) => a.avg)).toFixed(1) : '–'],
    ['180s', mine.reduce((n, m) => n + (m.me.maxima || 0), 0)],
    ['Darts thrown', mine.reduce((n, m) => n + (m.me.darts || 0), 0).toLocaleString()],
  ]

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="title">{trend(row.name, averages.map((a) => a.avg))}</h1>
        <label className="flex items-center gap-3 text-mute">Player
          <select value={row.name} onChange={(e) => onPick(e.target.value)} className="field font-semibold">
            {board.data.map((r) => <option key={r.name}>{r.name}</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-8">
        <section className="flex-[2_1_28.75rem] min-w-0 rounded-lg bg-panel p-5">
          <h2 className="heading mb-3">Average in recent X01 matches</h2>
          {averages.length ? <AverageChart points={averages.slice(-10)} />
            : <p className="text-mute">Play 301, 501 or 701 to start the chart.</p>}
        </section>
        <dl className="flex-[1_1_16.25rem] rounded-lg bg-panel p-5 flex flex-col justify-between gap-2">
          {tiles.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4">
              <dt className="text-mute">{label}</dt>
              <dd className="font-score font-bold text-3xl tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-wrap gap-8">
        <section className="flex-[1_1_26.25rem] min-w-0">
          <h2 className="heading mb-3">Leaderboard</h2>
          <div className="overflow-x-auto rounded-lg bg-panel">
            <table className="w-full text-left tabular-nums">
              <thead className="text-mute"><tr>
                {['', 'Player', 'Won', 'Lost', 'Win rate', 'X01 average'].map((h, i) => (
                  <th key={i} scope="col" className={`${cell} font-medium ${i > 1 ? 'text-right' : ''} ${h === 'Lost' ? 'max-sm:hidden' : ''}`}>{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {board.data.map((r) => (
                  <tr key={r.name} className={r.name === row.name ? 'bg-sisal text-ink' : 'border-t border-line'}>
                    <td className={`${cell} font-score font-bold text-xl`}>{r.rank}</td>
                    <th scope="row" className={`${cell} font-semibold`}>{r.name}</th>
                    <td className={`${cell} text-right`}>{r.won}</td>
                    <td className={`${cell} text-right max-sm:hidden`}>{r.lost}</td>
                    <td className={`${cell} text-right`}>{Math.round(r.win_rate)}%</td>
                    <td className={`${cell} text-right`}>{r.avg == null ? '–' : r.avg.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section className="flex-[1_1_26.25rem] min-w-0">
          <h2 className="heading mb-3">Recent matches</h2>
          <ul className="rounded-lg bg-panel divide-y divide-line">
            {history.data.slice(0, 12).map((m, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3 px-4 py-2.5">
                <span className="font-semibold">{isX01(m) ? m.start_score : m.mode}</span>
                <span className="flex-1">
                  {m.players.length > 1
                    ? `${m.winner} beat ${m.players.filter((p) => p.name !== m.winner).map((p) => p.name).join(', ')}`
                    : `${m.winner} solo${isX01(m) ? `, average ${m.players[0].avg.toFixed(1)}` : ''}`}
                </span>
                <span className="text-mute">{fmtDate(m.ts)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

const VIEWS = [['results', 'Results'], ['nerds', 'Stats for nerds']]

export default function Stats({ onNavigate }) {
  const [view, setView] = useState('results')
  const [picked, setPicked] = useState(null)   // the player, kept when the view changes
  const View = view === 'nerds' ? NerdStats : Results
  return (
    <div className="flex flex-col gap-6">
      <Segmented label="Kind of stats" options={VIEWS} value={view} onChange={setView} className="self-start" />
      <View picked={picked} onPick={setPicked} onNavigate={onNavigate} />
    </div>
  )
}
