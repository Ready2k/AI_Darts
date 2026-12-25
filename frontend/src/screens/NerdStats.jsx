// "Stats for nerds": where this player's darts land, where they should aim, their
// finishes and doubles, and their best and worst moments.

import { useMemo, useState } from 'react'
import { useFetched } from '../hooks/useFetched'
import Segmented from '../components/Segmented'
import PlainBoard, { BoardLabel, Cross } from '../components/PlainBoard'
import { FULL, bedAt, eventToMm, spotOf } from '../boardMm'
import { HEAT_CSS, aimPicture, capital, direction, heatPicture, longLabel, percent } from '../stats'

const RANGES = [[20, 'Last 20 matches'], [50, 'Last 50'], [0, 'All']]
const TARGETS = [['T20', 'Treble 20'], ['T19', 'Treble 19'], ['D', 'Doubles'], ['all', 'Every dart']]
const VIEWS = [['heat', 'Heatmap'], ['dots', 'Each dart'], ['aim', 'Where to aim']]
const ENOUGH = 10      // darts at a target before drawing conclusions from them

const day = (when) => {
  const d = new Date((when || '').replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? when : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

function Facts({ facts }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
      {facts.map(([label, value, note]) => (
        <div key={label}>
          <dt className="text-mute">{label}</dt>
          <dd className="font-score font-bold text-4xl leading-tight">{value}</dd>
          <dd className="text-mute text-[0.9375rem]">{note}</dd>
        </div>
      ))}
    </dl>
  )
}

const Legend = ({ from, to }) => (
  <p className="flex items-center gap-2.5 text-mute text-sm">
    {from}<span className="flex-1 max-w-56 h-2.5 rounded-full" style={{ background: HEAT_CSS }} />{to}
  </p>
)

// The heading and figures beside the board, for darts at one target or all of them.
function describe(stats, target) {
  if (target === 'all') {
    const { n, trebles, average, first_nine: firstNine, legs_won: won } = stats.all
    const top = stats.darts.filter((d) => /^[TD]?(20|5|1)$/.test(d[3])).length
    return {
      title: `${percent(top, stats.darts.length)}% of your darts land in the 20, the 5 or the 1`,
      facts: [['Average', average ?? '–', 'points a visit in X01'], ['First nine', firstNine ?? '–', 'points a visit'],
        ['Trebles', `${percent(trebles, n)}%`, `${trebles} of ${n} darts`], ['Legs won', won, 'of X01']],
    }
  }
  const g = stats.groups[target]
  if (g.n < ENOUGH || g.dx === undefined) return null
  const off = Math.hypot(g.dx, g.dy)
  const way = direction(g.dx, g.dy)
  const drift = `${off.toFixed(0)} mm`
  if (target === 'D') {
    return {
      title: g.hit ? `You hit one double in every ${Math.round(g.n / g.hit)} darts` : 'No doubles hit yet',
      facts: [['Hit', `${percent(g.hit, g.n)}%`, `${g.hit} of ${g.n} darts`], ['Drift', drift, way || 'nothing to speak of'],
        ['Off the board', `${percent(g.outside, g.n)}%`, 'scored nothing'],
        ['On the board', `${percent(g.n - g.hit - g.outside, g.n)}%`, 'but not in the double']],
    }
  }
  const number = target.slice(1)
  return {
    title: off >= 4 && way ? `Your treble ${number}s land ${drift} ${way}` : `Your treble ${number}s are centred. Now make them tighter`,
    facts: [['Hit', `${percent(g.hit, g.n)}%`, `${g.hit} of ${g.n} darts`], [`In the ${number}`, `${percent(g.near, g.n)}%`, 'any part of it'],
      ['Usual miss', `${g.far.toFixed(0)} mm`, 'from the target'], ['Worth', g.points.toFixed(0), 'points a visit']],
  }
}

function Group({ target, group, labels }) {
  if (target[0] !== 'T' || group.n < ENOUGH || group.dx === undefined) return null
  const [tx, ty] = spotOf(target)
  const x = tx + group.dx, y = ty + group.dy
  return (
    <g pointerEvents="none">
      {/* 1.177 standard deviations: half of all darts */}
      <ellipse cx={x} cy={-y} rx={1.177 * group.sx} ry={1.177 * group.sy} fill="none" stroke="#fff" strokeWidth="1.6" />
      <Cross x={tx} y={ty} />
      {labels && <BoardLabel x={tx + 14} y={ty + Math.sign(ty) * 14}>Target</BoardLabel>}
      <circle cx={x} cy={-y} r="4.5" fill="#fff" stroke="#0a1a13" strokeWidth="1.5" />
      {labels && <BoardLabel x={x - 1.177 * group.sx - 6} y={y} anchor="end">Your middle</BoardLabel>}
    </g>
  )
}

function Hero({ stats }) {
  const [target, setTarget] = useState('T20')
  const [view, setView] = useState('heat')
  const [tip, setTip] = useState(null)
  const aiming = view === 'aim'
  const darts = useMemo(() => (target === 'all' ? stats.darts : stats.darts.filter((d) => d[2] === target)), [stats, target])
  const picture = useMemo(() => (
    aiming ? stats.aim && aimPicture(stats.aim) : view === 'heat' && darts.length ? heatPicture(darts, FULL) : null
  ), [aiming, view, stats, darts])
  const half = aiming ? 170 + (stats.aim?.step ?? 0) / 2 : FULL

  let title, facts = [], note
  if (aiming) {
    const { aim } = stats
    if (aim) {
      title = `Your best aim is ${/^\d/.test(aim.label) ? 'in the ' : ''}${longLabel(aim.label)}`
      facts = aim.targets.slice(0, 4).map(([label, points]) => [capital(longLabel(label)), points.toFixed(1), 'points a visit'])
      note = 'Every spot on the board, scored with the way you really miss. The cross already allows for your darts drifting.'
    } else {
      title = 'Not enough darts to say yet'
      note = `Throw ${stats.aim_needs} more at trebles and doubles, and this map shows where aiming scores you the most.`
    }
  } else {
    const found = describe(stats, target)
    title = found?.title ?? 'Not enough darts at this target yet'
    facts = found?.facts ?? []
    note = `${target[0] === 'T' && found ? 'Half your darts land inside the white ring. ' : ''}The app works out what you aimed at from what you had left and where the dart went.`
  }

  const onMove = (e) => {
    const [x, y] = eventToMm(e)
    if (Math.hypot(x, y) > 170 || (aiming ? !stats.aim : !darts.length)) return setTip(null)
    if (!aiming) {
      const bed = bedAt(x, y)
      const n = darts.filter((d) => d[3] === bed).length
      return setTip({ x, y, text: `${capital(longLabel(bed))}: ${n} (${((100 * n) / darts.length).toFixed(1)}%)` })
    }
    const { step, grid } = stats.aim
    const worth = grid[Math.round((170 - y) / step)]?.[Math.round((x + 170) / step)]
    return setTip(worth >= 0 ? { x, y, text: `${worth.toFixed(0)} a visit` } : null)
  }

  return (
    <section className="grid gap-8 lg:gap-10 items-center lg:grid-cols-[1.15fr_1fr]">
      <div className="w-full max-w-[37.5rem] lg:max-w-[max(28rem,min(46rem,100dvh-15rem))] mx-auto">
        <PlainBoard dim label={title} onPointerMove={onMove} onPointerLeave={() => setTip(null)}
          layer={picture && <image href={picture} x={-half} y={-half} width={2 * half} height={2 * half} />}>
          {view === 'dots' && darts.map((d, i) => <circle key={i} cx={d[0]} cy={-d[1]} r="2.6" fill={d[4] ? '#f2e6c6' : '#e4606a'} stroke="#0a1a13" strokeWidth="0.6" />)}
          {!aiming && <Group target={target} group={stats.groups[target] ?? {}} labels={!tip} />}
          {aiming && stats.aim && (
            <>
              <Cross x={stats.aim.best[0]} y={stats.aim.best[1]} />
              <BoardLabel x={stats.aim.best[0] + 14} y={stats.aim.best[1]}>Aim here</BoardLabel>
            </>
          )}
          {tip && <BoardLabel x={tip.x} y={tip.y + 16} anchor="middle">{tip.text}</BoardLabel>}
        </PlainBoard>
      </div>
      <div className="flex flex-col gap-5">
        <h1 className="title text-balance max-sm:text-[2.125rem]">{title}</h1>
        <Segmented label="What the board shows" options={VIEWS} value={view} onChange={setView} className="self-start" />
        {!aiming && <Segmented label="Which darts" options={TARGETS} value={target} onChange={setTarget} className="self-start" />}
        <Facts facts={facts} />
        {view === 'heat' && picture && <Legend from="Few darts" to="Many" />}
        {aiming && picture && <Legend from={stats.aim.low.toFixed(0)} to={`${stats.aim.high.toFixed(0)} points a visit`} />}
        {view === 'dots' && target !== 'all' && (
          <p className="flex gap-5 text-sm"><span className="text-sisal">● On target</span><span className="text-[#ec7f87]">● Missed</span></p>
        )}
        <p className="text-mute">{note}</p>
      </div>
    </section>
  )
}

const cell = 'py-2.5 pr-3'

function Finishes({ rows }) {
  const better = rows.filter((r) => r.better).length
  const known = rows.some((r) => r.chance !== null)
  return (
    <section>
      <h2 className="heading">
        {!known ? 'Your finishes' : better === 0 ? 'Your finishing routes suit you'
          : better === 1 ? 'One of your finishes has a better route' : `${better} of your finishes have a better route`}
      </h2>
      <p className="text-mute mt-1 mb-3">The ones you’ve faced most{known && ', and your chance of taking them out in one visit with your own accuracy'}.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left tabular-nums">
          <thead className="text-mute"><tr>
            {['Left', 'Your route', 'Taken', ...(known ? ['Chance', 'Better route'] : [])].map((h) => (
              <th key={h} scope="col" className={`${cell} font-medium ${h === 'Taken' || h === 'Chance' ? 'text-right' : ''}`}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.score} className="border-t border-line">
                <th scope="row" className={`${cell} font-score font-bold text-2xl`}>{r.score}</th>
                <td className={cell}>{r.route.join(' ')}</td>
                <td className={`${cell} text-right whitespace-nowrap`}>{r.taken} of {r.faced}</td>
                {known && <td className={`${cell} text-right`}>{r.chance.toFixed(0)}%</td>}
                {known && (
                  <td className={cell}>
                    {r.better ? <><span className="rounded bg-sisal text-ink font-semibold px-1.5 whitespace-nowrap">{r.better.route.join(' ')}</span> {r.better.chance.toFixed(0)}%</>
                      : <span className="text-mute">Keep yours</span>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// One bar a row: [name, share of the widest, what it says, stands out].
function Bars({ rows }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map(([name, share, text, low]) => (
        <li key={name} className="grid grid-cols-[2.875rem_1fr_8.25rem] gap-2.5 items-center">
          <span className="font-score font-bold text-xl leading-none">{name}</span>
          <span className="h-3.5 bg-panel rounded-r"><span className="block h-full rounded-r min-w-0.5" style={{ width: `${100 * share}%`, background: low ? '#e4606a' : 'var(--color-sisal)' }} /></span>
          <span className="text-mute text-[0.9375rem] tabular-nums">{text}</span>
        </li>
      ))}
    </ul>
  )
}

function Doubles({ list }) {
  const rate = (d) => d.hit / d.n
  const sorted = [...list].sort((a, b) => rate(b) - rate(a) || b.n - a.n)
  const top = Math.max(...sorted.map(rate), 0.01)
  const sure = sorted.filter((d) => d.n >= ENOUGH)
  const [good, bad] = [sure[0], sure.at(-1)]
  const clear = sure.length > 1 && rate(good) > 1.5 * rate(bad)
  return (
    <section>
      <h2 className="heading">{clear ? `Leave ${longLabel(good.label)}, not ${longLabel(bad.label)}` : 'Your doubles'}</h2>
      <p className="text-mute mt-1 mb-4">Darts hit out of darts thrown at each double.</p>
      <Bars rows={sorted.map((d) => [d.label === 'DBull' ? 'Bull' : d.label, rate(d) / top, `${percent(d.hit, d.n)}% (${d.hit} of ${d.n})`, clear && d === bad])} />
    </section>
  )
}

const hits = (card) => card.darts.map((d) => d.label).join(', ')
const CARDS = {
  best: {
    visit: (c) => [c.value, `Highest visit: ${hits(c)}`],
    finish: (c) => [c.value, `Best finish: ${hits(c)}`],
    leg: (c) => [`${c.value} darts`, 'Quickest leg of 501, and how it ended'],
    group: (c) => [`${c.value.toFixed(0)} mm`, `Tightest three darts: ${hits(c)}`],
  },
  worst: {
    wild: (c) => [`${c.value.toFixed(1)} cm`, `Wildest dart: aimed at ${longLabel(c.aim)}, ${c.darts[0].label === 'Miss' ? 'landed' : 'hit'} ${longLabel(c.darts[0].label)}`],
    visit: (c) => [c.value, `Lowest scoring visit: ${hits(c)}`],
    bust: (c) => [`Bust ${c.value}`, `Biggest finish thrown away: ${hits(c)}`],
    doubles: (c) => [`${c.value} darts`, 'Most darts at doubles to win one leg'],
  },
}

function Moments({ title, note, kinds, cards }) {
  if (!cards.length) return null
  return (
    <section>
      <h2 className="heading">{title}</h2>
      {note && <p className="text-mute mt-1">{note}</p>}
      <ul className="mt-4 grid gap-x-6 gap-y-7 grid-cols-2 md:grid-cols-4">
        {cards.map((c) => {
          const [big, text] = kinds[c.kind](c)
          return (
            <li key={c.kind} className="flex flex-col gap-1">
              <PlainBoard numbers={false} label={text} className="max-w-60">
                {c.aim && <Cross x={spotOf(c.aim)[0]} y={spotOf(c.aim)[1]} />}
                {c.darts.filter((d) => d.x !== null).map((d) => {
                  const k = Math.min(1, 172 / Math.hypot(d.x, d.y))     // wide misses sit on the rim
                  return [d.x * k, d.y * k]
                }).map(([x, y], i) => <circle key={i} cx={x} cy={-y} r="7" fill="#ffd34d" stroke="#0a1a13" strokeWidth="1.5" />)}
              </PlainBoard>
              <span className="font-score font-bold text-[2.125rem] leading-tight mt-1">{big}</span>
              <span>{text}</span>
              <span className="text-mute">{day(c.when)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Scoring({ scoring }) {
  const { buckets, by_dart: byDart, visits } = scoring
  const top = Math.max(...buckets.map((b) => b[2]), 1)
  const tons = buckets.filter((b) => b[0] >= 100).reduce((n, b) => n + b[2], 0)
  const best = Math.max(...byDart, 0.1)
  const worst = byDart.indexOf(Math.min(...byDart))
  const lets = visits >= 20 && best - byDart[worst] >= 2
  return (
    <div className="grid gap-10 lg:grid-cols-[1.25fr_1fr]">
      <section>
        <h2 className="heading">{tons ? `One visit in ${Math.round(visits / tons)} is a hundred or more` : 'No hundreds yet'}</h2>
        <p className="text-mute mt-1 mb-4">How many visits scored each amount, before a finish was on.</p>
        <ul className="flex items-end gap-0.5 h-48 text-center text-sm text-mute tabular-nums">
          {buckets.map(([a, b, n]) => (
            <li key={a} className="flex-1 min-w-0 h-full flex flex-col justify-end gap-1">
              <span>{n}</span>
              <span className="bg-sisal rounded-t min-h-px" style={{ height: `${(70 * n) / top}%` }} />
              <span>{a}–{b}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="heading">{lets ? `Your ${['first', 'second', 'third'][worst]} dart lets you down` : 'All three darts score about the same'}</h2>
        <p className="text-mute mt-1 mb-4">Average points from each dart of those visits.</p>
        <Bars rows={byDart.map((v, i) => [['1st', '2nd', '3rd'][i], v / best, `${v.toFixed(1)} points`, lets && i === worst])} />
      </section>
    </div>
  )
}

export default function NerdStats({ picked, onPick, onNavigate }) {
  const [range, setRange] = useState(50)
  const people = useFetched('/stats/players')
  const name = people.data?.find((p) => p.name === picked)?.name ?? people.data?.[0]?.name
  const stats = useFetched(name ? `/stats/player?name=${encodeURIComponent(name)}&matches=${range}` : null)

  if (people.failed || stats.failed) return <p className="text-xl">Stats need the server, and it can’t be reached.</p>
  if (people.data && !name) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="title">No darts saved yet</h1>
        <p className="text-lg text-mute max-w-[60ch]">Every dart is kept from now on. Play a game and your heatmap starts here. Matches from before only have their totals, under Results.</p>
        <button type="button" className="btn-go" onClick={() => onNavigate('play')}>Play a game</button>
      </div>
    )
  }
  if (!stats.data) return <p className="text-xl text-mute">Loading stats…</p>

  const s = stats.data
  return (
    <div className={`flex flex-col gap-11 transition-opacity ${stats.loading ? 'opacity-60' : ''}`}>
      <div className="flex flex-col gap-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Segmented label="Which matches" options={RANGES} value={range} onChange={setRange} />
          <label className="flex items-center gap-3 text-mute">Player
            <select value={name} onChange={(e) => onPick(e.target.value)} className="field font-semibold">
              {people.data.map((p) => <option key={p.name}>{p.name}</option>)}
            </select>
          </label>
        </div>
        <Hero key={name} stats={s} />
      </div>
      {(s.finishes.length > 0 || s.doubles.length > 0) && (
        <div className="grid gap-10 lg:grid-cols-[1.25fr_1fr]">
          {s.finishes.length > 0 && <Finishes rows={s.finishes} />}
          {s.doubles.length > 0 && <Doubles list={s.doubles} />}
        </div>
      )}
      <Moments title="Best visits" kinds={CARDS.best} cards={s.best} />
      <Moments title="Hall of shame" note="Your worst throws. Somebody has to remember them." kinds={CARDS.worst} cards={s.worst} />
      {s.scoring && <Scoring scoring={s.scoring} />}
    </div>
  )
}
