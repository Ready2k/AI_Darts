import { useEffect, useImperativeHandle, useMemo, useReducer, useRef, useState } from 'react'
import Caricature from '../art/Caricature'
import { Arena } from './arena'
import * as hall from './hall'
import { aisleHalf } from './rooms'
import './show.css'

const W = 1600, H = 900   // the arena's own measure, whatever the window's
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const PLAIN = { pose: 'idle', walking: false, hop: false, dark: false, dim: false, trophy: false, flip: false, guitar: false, kneel: false }

// The far end of the aisle to the oche, and how big somebody looks there.
const onAisle = (along) => [452 + 408 * along, 0.36 + 1.1 * along]
const WEAVE = { classic: [3, 165], party: [6, 120], local: [2, 95] }   // how often, how wide

// Moves one figure about. It changes the element itself: React only decides
// what the figure looks like, which `dress` passes on.
function makeActor(el, dress, getArena) {
  let at = [800, 860, 1], spot = [0, 0], alive = 0, tilt = 0, leaning = 0
  const put = (x, y, s, turn = 0) => {
    at = [x, y, s]
    el.style.transform = `translate(${x}px, ${y}px) scale(${s}) rotate(${turn}deg)`
    el.style.visibility = 'visible'
  }
  const light = () => ({ x: at[0], y: at[1] - 170 * at[2], r: 90 + 215 * at[2] })
  const glide = (ms, step) => {
    const me = ++alive, from = performance.now()
    const tick = (t) => {
      if (me !== alive) return
      const p = Math.min(1, Math.max(0, (t - from) / ms))
      step(p)
      if (p < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  return {
    dress,
    at: () => ({ x: at[0], y: at[1], s: at[2] }),
    place(x, y, s) { alive++; put(x, y, s) },
    hide() { alive++; spot = [0, 0]; leaning = 0; el.style.visibility = 'hidden'; dress(PLAIN) },
    // From here to a spot in the aisle. `rate` is steps a beat; `slide` is on the knees.
    go(along, side, ms, { bob = 9, sway = 3.5, rate = 1, slide = false } = {}) {
      const [q0, d0] = spot
      getArena().follow = light
      glide(ms, (p) => {
        const e = slide ? 1 - (1 - p) ** 2 : p
        const q = q0 + (along - q0) * e, d = d0 + (side - d0) * (0.5 - Math.cos(e * Math.PI) / 2)
        const [y, s] = onAisle(q), step = hall.beat() * Math.PI * rate, end = p === 1
        spot = [q, d]
        tilt = slide ? -13 * (1 - p * 0.7) : end ? 0 : Math.sin(step) * sway
        put(800 + d * aisleHalf(y), y + (slide ? 34 * s : end ? 0 : -Math.abs(Math.sin(step)) * bob * s), s, tilt + leaning)
      })
    },
    lean(deg, ms) { const from = leaning; glide(ms, (p) => { leaning = from + (deg - from) * p; put(...at, leaning) }) },
    bang(n, ms) { glide(n * ms, (p) => put(...at, Math.sin(p * n * Math.PI * 2) * 8)) },
    slide(from, to) { const [, y, s] = at; glide(900, (p) => put(from + (to - from) * (1 - (1 - p) ** 3), y, s)) },
    // From the door to the front in one go, each entrance in its own way.
    walk(style, secs) {
      const [often, wide] = WEAVE[style] ?? [0, 0]
      if (style !== 'local') getArena().follow = light
      glide(secs * 1000, (p) => {
        const pace = style === 'local' ? p + Math.sin(p * Math.PI * 4) * 0.02 : p
        const [y, s] = onAisle(Math.max(0, pace) ** 1.25)
        const settle = Math.sin(Math.min(1, p * 1.02) * Math.PI), step = hall.beat() * Math.PI
        const sway = { party: 9, royal: 2, local: 5 }[style] ?? 3.5
        put(800 + Math.sin(p * Math.PI * often) * wide * s * settle,
          p === 1 ? y : y - Math.abs(Math.sin(step)) * (style === 'party' ? 24 : 9) * s, s, p === 1 ? 0 : Math.sin(step) * sway)
      })
    },
  }
}

function Actor({ pl, getArena, ref }) {
  const el = useRef(null)
  const [now, dress] = useReducer((s, patch) => ({ ...s, ...patch }), PLAIN)
  useImperativeHandle(ref, () => makeActor(el.current, dress, getArena), [getArena])
  const holding = now.trophy ? 'trophy' : now.guitar ? 'guitar' : null
  const look = useMemo(() => (holding && pl ? { ...pl.look, held: holding } : pl?.look), [pl, holding])
  const classes = ['walking', 'hop', 'kneel', 'dark', 'dim'].filter((c) => now[c]).join(' ')
  return (
    <div ref={el} className={`show-actor ${classes}`} style={{ visibility: 'hidden' }}>
      {pl && <div className="show-body"><Caricature look={look} pose={now.pose} flip={now.flip} className="block w-full h-full overflow-visible" /></div>}
    </div>
  )
}

const Versus = ({ players: [a, b], h2h }) => (
  <div className="show-versus">
    <div><b>{a.name}</b><strong>{h2h.a_wins ?? 0}</strong></div>
    <em>{h2h.never_met ? 'first meeting' : 'v'}</em>
    <div><strong>{h2h.b_wins ?? 0}</strong><b>{b.name}</b></div>
  </div>
)

const Slate = ({ players, slate }) => (
  <div className="show-slate">
    {players.map((p, i) => <div key={p.name} className={slate.won === i ? 'won' : ''}><b>{p.name}</b><strong key={slate.sets[i]}>{slate.sets[i]}</strong></div>)}
    <span>Sets</span>
  </div>
)

// Where the show happens: the arena on two canvases, one behind the figures and
// one in front, with the captions on top. It fills the window. `scene` is what
// show.js asked for; `playing` is false during a match, when the arena is only
// the background. `ref` gives the show its { arena, actors }.
export default function ShowStage({ players, scene, playing, ref }) {
  const box = useRef(null), back = useRef(null), front = useRef(null), arena = useRef(null)
  const one = useRef(null), two = useRef(null)
  const [size, setSize] = useState([1280, 720])
  const [getArena] = useState(() => () => arena.current)

  useImperativeHandle(ref, () => ({ arena: getArena, actors: () => [one.current, two.current] }), [getArena])

  useEffect(() => {
    const made = arena.current = new Arena(back.current, front.current, { beat: hall.beat, still: reducedMotion() })
    const fit = new ResizeObserver(([{ contentRect: r }]) => setSize([r.width, r.height]))
    fit.observe(box.current)
    // The fans' signs are drawn once, so draw them again when the font is there.
    document.fonts.load('700 40px "Barlow Condensed"').finally(() => { const { colours, names } = made; made.dressed = null; if (names.length) made.dress(colours, names) })
    return () => { made.stop(); fit.disconnect(); arena.current = null }
  }, [])
  const kit = players.map((p) => p.cardBg).join(), names = players.map((p) => p.name).join('\n')
  useEffect(() => { arena.current.dress(kit.split(','), names.split('\n')) }, [kit, names])

  const [w, h] = size
  const fill = Math.max(w / W, h / H), fit = Math.min(w / W, h / H)
  // The room covers the window. What doesn't fit is cut off, more at the top.
  const world = { transform: `translate(${(w - W * fill) / 2}px, ${(h - H * fill) * 0.62}px) scale(${fill})` }
  const captions = { transform: `translate(${(w - W * fit) / 2}px, ${h - H * fit}px) scale(${fit})` }
  const canvas = { width: W * fill, height: H * fill, left: (w - W * fill) / 2, top: (h - H * fill) * 0.62 }
  const { cast, giant, strap, bubble, versus, slate, stats, black, flash, podium } = scene
  const who = strap && players[strap.who]
  return (
    <div ref={box} className="absolute inset-0 overflow-hidden" aria-hidden={!playing}>
      <canvas ref={back} className="absolute max-w-none" style={canvas} />
      <div className="show-world" style={world}>
        {giant && <div className="show-giant" style={{ color: giant.colour, fontSize: Math.min(540, 2500 / giant.text.length) }}>{giant.text}</div>}
        {podium && <div className="show-podium">Winner</div>}
        <Actor pl={players[cast[0]]} getArena={getArena} ref={one} />
        <Actor pl={players[cast[1]]} getArena={getArena} ref={two} />
      </div>
      <canvas ref={front} className="absolute max-w-none pointer-events-none z-20" style={canvas} />
      {playing && (
        <div className="show-world z-20" style={captions}>
          {who && <div className="show-strap" key={strap.line}><i style={{ background: who.cardBg }} /><b>{who.name}</b><span>{strap.line}</span></div>}
          {bubble && <div className="show-bubble">{bubble}</div>}
          {versus && <Versus players={players} h2h={versus} />}
          {slate && <Slate players={players} slate={slate} />}
          {stats && <dl className="show-stats">{stats.map(([label, value], i) => <div key={label} style={{ animationDelay: `${i * 0.35}s` }}><dd>{value}</dd><dt>{label}</dt></div>)}</dl>}
        </div>
      )}
      {black && <div className="absolute inset-0 z-20 bg-black" />}
      {flash > 0 && <div key={flash} className="show-bloom" />}
    </div>
  )
}
