// A practice session from src/coach.py: what the coach has seen and the drills
// picked. Shown on the Coach screen and on phones.

const result = (drill, r) => {
  if (drill.kind === 'spot') return `${Math.round(r.points)} a visit`
  if (drill.kind === 'round') return `Done in ${r.n} darts`
  return `${r.hit} of ${r.n}`
}

export function Drills({ session, busy, onStart, className = '' }) {
  const next = session.results.indexOf(null)
  return (
    <ol className={className}>
      {session.drills.map((d, i) => {
        const r = session.results[i]
        return (
          <li key={i} className="flex flex-col gap-1.5 border-t-[3px] border-sisal pt-3">
            <h3 className="font-score font-bold text-2xl leading-tight">{d.title}</h3>
            <p className="text-mute flex-1">{d.why}</p>
            {r ? (
              <p className="font-semibold min-h-11 flex items-center">{result(d, r)}{r.beat ? ', better than usual' : ''}</p>
            ) : (
              <p className="flex items-center gap-4 min-h-11">
                <button type="button" className="btn" disabled={busy} onClick={() => onStart(i)}
                  aria-label={`Start ${d.title}`}>{i === next && session.begun ? 'Carry on' : 'Just this one'}</button>
                <span className="text-mute">{d.minutes} min</span>
              </p>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export function Costs({ costs }) {
  if (!costs.length) return null
  return (
    <section>
      <h2 className="heading mb-4">What’s costing you</h2>
      <ul className="flex flex-col gap-3.5">
        {costs.map(([n, text]) => (
          <li key={text} className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-4 items-baseline">
            <span className="font-score font-bold text-[2.375rem] leading-none">{n}</span><span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Average distance from the target, oldest darts on the left.
export function Progress({ points }) {
  if (points.length < 2) return null
  const lo = Math.floor(Math.min(...points) / 5) * 5
  const hi = Math.max(lo + 5, Math.ceil(Math.max(...points) / 5) * 5)
  const at = points.map((v, i) => [(100 * i) / (points.length - 1), (100 * (hi - v)) / (hi - lo)])
  const closer = points[0] - points.at(-1)
  return (
    <section>
      <h2 className="heading">
        {Math.abs(closer) < 2 ? 'Your accuracy is holding steady'
          : closer > 0 ? `You’re ${closer.toFixed(0)} mm closer than when you started` : `You’re ${(-closer).toFixed(0)} mm wider than when you started`}
      </h2>
      <p className="text-mute mt-1 mb-6">Average distance from the target in mm, over time. Lower is better.</p>
      <div className="relative h-40 ml-9 mr-6">
        {[hi, lo].map((v, i) => (
          <div key={v} className="absolute inset-x-0 border-t border-line" style={{ top: `${100 * i}%` }}>
            <span className="absolute -left-9 -top-3 text-sm text-mute tabular-nums">{v}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible" role="img"
          aria-label={`Oldest first: ${points.join(', ')} mm`}>
          <polyline points={at.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--color-sisal)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {at.map(([x, y], i) => (
          <span key={i} className="group absolute w-8 h-8 -ml-4 -mt-4 grid place-items-center" style={{ left: `${x}%`, top: `${y}%` }}>
            <span className="w-2.5 h-2.5 rounded-full bg-sisal" />
            <span className={`absolute bottom-6 text-sm font-semibold whitespace-nowrap bg-baize px-1 rounded ${i === points.length - 1 ? '' : 'opacity-0 group-hover:opacity-100'}`}>{points[i].toFixed(0)} mm</span>
          </span>
        ))}
      </div>
      <p className="flex justify-between text-sm text-mute mt-2 ml-9 mr-6"><span>First darts</span><span>Latest</span></p>
    </section>
  )
}
