import { useEffect, useState } from 'react'
import Figures from './Figures'

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length

function headline(averages) {
  if (averages.length === 0) return 'Play 301, 501 or 701 to get an average'
  if (averages.length < 4) return `You average ${mean(averages).toFixed(1)}`
  const half = Math.floor(averages.length / 2)
  const change = mean(averages.slice(-half)) - mean(averages.slice(0, -half))
  if (Math.abs(change) < 1) return 'Your average is holding steady'
  return `Your average is ${change > 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)}`
}

const day = (ts) => {
  const d = new Date((ts || '').replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

const outcome = (m) => {
  if (!m.others.length) return 'On your own'
  if (m.won) return `Beat ${m.others.join(', ')}`
  return m.winner ? `Lost to ${m.winner}` : `Played ${m.others.join(', ')}`
}

export default function PhoneStats({ ask, game }) {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState(null)
  const over = !!game?.over   // a match that has just finished counts too
  useEffect(() => {
    let live = true
    ask('stats').then(({ data, error: problem }) => { if (live) { setStats(data ?? null); setError(problem ?? null) } })
    return () => { live = false }
  }, [ask, over])

  if (error) return <p role="alert">{error}</p>
  if (!stats) return <p className="text-mute">Loading your stats…</p>
  if (!stats.played) {
    return <div className="m-auto text-center flex flex-col gap-2"><h1 className="title">No matches yet</h1><p className="text-mute text-lg">Finish one and it shows up here.</p></div>
  }
  const { averages } = stats
  const top = Math.max(...averages, 1)
  return (
    <div className="flex flex-col gap-5">
      <h1 className="title">{headline(averages)}</h1>
      {averages.length > 1 && (
        <figure>
          <div className="flex items-end gap-1.5 h-36" role="img" aria-label={`Averages, oldest first: ${averages.map((a) => a.toFixed(1)).join(', ')}`}>
            {averages.map((a, i) => (
              <span key={i} className="flex-1 flex flex-col items-center gap-1">
                <span className="font-semibold text-[15px] tabular-nums">{Math.round(a)}</span>
                <span className={`w-full rounded-t ${i === averages.length - 1 ? 'bg-sisal' : 'bg-line'}`} style={{ height: `${Math.max(2, (a / top) * 112)}px` }} />
              </span>
            ))}
          </div>
          <figcaption className="text-mute mt-2">Your last {averages.length} matches of 301, 501 or 701</figcaption>
        </figure>
      )}
      <Figures items={[['Won', `${stats.won} of ${stats.played}`], ['Best average', stats.best == null ? '–' : stats.best.toFixed(1)], ['180s', stats.maxima]]} />
      <section>
        <h2 className="heading mb-1">Recent matches</h2>
        <ul className="divide-y divide-line">
          {stats.recent.map((m, i) => (
            <li key={i} className="flex items-baseline gap-3 py-2.5">
              <span className="font-semibold">{m.game}</span><span className="flex-1 min-w-0">{outcome(m)}</span><span className="text-mute text-[15px]">{day(m.ts)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
