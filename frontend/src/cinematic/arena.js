// The hall: floor, doorway, lights, effects and every single person in the crowd.
// It draws on two canvases, one behind the players and one in front, and works in
// a 1600 by 900 space whatever the real size.
import { ROOMS, aisleHalf, strip as floorStrip } from './rooms'

const W = 1600,
  H = 900,
  TAU = Math.PI * 2
const INK = '#17130e'
const rand = (i, salt) => {
  const x = Math.sin(i * 91.3 + salt * 47.7) * 9173.13
  return x - Math.floor(x)
}
const pick = (list, r) => list[Math.floor(r * list.length)]
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const mix = (a, b, t) => a + (b - a) * t

// ── The people ──────────────────────────────────────────────────────────────
const SKIN = ['#f8dcc4', '#f0c8a0', '#e0a878', '#c98a5c', '#a56a42', '#7d4c2e']
const HAIR = ['#1d1a1a', '#4a2f1f', '#8a5a33', '#c98f3c', '#ecd08a', '#b5452a', '#b9bcc2']
const CLOTH = ['#e8772e', '#2f8f5b', '#1f7f8c', '#2f5fb3', '#6d3fb0', '#d8568c', '#f2e6c6', '#8d97a3', '#3a4452']
const WEAR = [
  'none',
  'none',
  'none',
  'none',
  'cap',
  'beanie',
  'party',
  'banana',
  'cone',
  'wig',
  'chef',
  'horns',
  'paper',
  'none',
  'none',
  'cap',
]
const POSES = ['sit', 'up', 'head', 'clap', 'pint']
const SW = 120,
  SH = 190 // a sprite's box; feet are out of sight, shoulders at the bottom

function person(c, f, pose, back) {
  c.lineJoin = c.lineCap = 'round'
  c.strokeStyle = INK
  const blob = (path, fill) => {
    c.beginPath()
    path()
    c.fillStyle = fill
    c.lineWidth = 4
    c.fill()
    c.stroke()
  }
  const arm = (pts) => {
    const line = (w, s) => {
      c.beginPath()
      c.moveTo(...pts[0])
      c.quadraticCurveTo(...pts[1], ...pts[2])
      c.lineWidth = w
      c.strokeStyle = s
      c.stroke()
    }
    line(19, INK)
    line(12, f.shirt)
    c.strokeStyle = INK
    blob(() => c.arc(...pts[2], 9, 0, TAU), f.skin)
  }
  const up = pose === 'up'
  if (up) {
    arm([
      [32, 160],
      [8, 130],
      [16, 72],
    ])
    arm([
      [88, 160],
      [112, 130],
      [104, 72],
    ])
  }
  if (pose === 'pint')
    arm([
      [88, 160],
      [114, 132],
      [104, 78],
    ])
  blob(() => {
    c.moveTo(14, 196)
    c.quadraticCurveTo(14, 142, 60, 140)
    c.quadraticCurveTo(106, 142, 106, 196)
  }, f.shirt)
  if (f.scarf && !back) {
    c.beginPath()
    c.moveTo(36, 147)
    c.quadraticCurveTo(60, 164, 84, 147)
    c.lineWidth = 15
    c.stroke()
    c.lineWidth = 9
    c.strokeStyle = f.scarf
    c.stroke()
    c.strokeStyle = INK
  }
  if (f.wear === 'banana')
    blob(() => {
      c.moveTo(66, 26)
      c.quadraticCurveTo(20, 60, 24, 116)
      c.quadraticCurveTo(30, 156, 60, 156)
      c.quadraticCurveTo(92, 156, 96, 112)
      c.quadraticCurveTo(98, 70, 74, 24)
    }, '#efc040')
  if (f.wear === 'wig')
    blob(() => {
      for (let a = 0; a < 9; a++) {
        const t = Math.PI * (0.9 + a * 0.15)
        c.moveTo(60 + 34 * Math.cos(t) + 17, 98 + 34 * Math.sin(t))
        c.arc(60 + 34 * Math.cos(t), 98 + 34 * Math.sin(t), 17, 0, TAU)
      }
    }, f.hat)
  // Head
  blob(
    () => c.ellipse(60, 108, f.wear === 'banana' ? 26 : 31, f.wear === 'banana' ? 27 : 33, 0, 0, TAU),
    back && f.wear !== 'banana' ? f.hair : back ? '#efc040' : f.skin,
  )
  if (!back) {
    if (!['banana', 'wig'].includes(f.wear) && f.bald < 0.86) {
      c.save()
      c.beginPath()
      c.ellipse(60, 108, 32, 34, 0, 0, TAU)
      c.clip()
      c.fillStyle = f.hair
      c.beginPath()
      c.rect(20, 66, 80, f.long ? 24 : 20)
      c.fill()
      if (f.long) {
        c.fillRect(24, 80, 10, 60)
        c.fillRect(86, 80, 10, 60)
      }
      c.restore()
    }
    c.fillStyle = INK
    const wow = pose === 'head'
    for (const x of [49, 71]) {
      c.beginPath()
      c.ellipse(x, 106, 3.4, wow ? 5.5 : 4.2, 0, 0, TAU)
      c.fill()
    }
    if (f.specs) {
      c.lineWidth = 3
      for (const x of [49, 71]) {
        c.beginPath()
        c.arc(x, 106, 9, 0, TAU)
        c.stroke()
      }
    }
    c.lineWidth = 3.5
    c.beginPath()
    if (wow) {
      c.ellipse(60, 125, 5.5, 7.5, 0, 0, TAU)
      c.fillStyle = '#6d1a1f'
      c.fill()
      c.stroke()
    } else if (up || pose === 'pint') {
      c.arc(60, 117, 12, 0.05, Math.PI - 0.05)
      c.closePath()
      c.fillStyle = '#6d1a1f'
      c.fill()
      c.stroke()
    } else {
      c.arc(60, 113, 9, 0.35, Math.PI - 0.35)
      c.stroke()
    }
    if (f.beard) {
      c.fillStyle = f.hair
      c.beginPath()
      c.ellipse(60, 117.5, 11, 3.6, 0, 0, TAU)
      c.fill()
    }
  }
  // Hats
  const h = f.hat
  if (f.wear === 'cap') {
    blob(() => {
      c.arc(60, 98, 32, Math.PI, 0)
      c.closePath()
    }, h)
    if (!back) blob(() => c.ellipse(60, 98, 27, 6, 0, 0, TAU), h)
  }
  if (f.wear === 'beanie') {
    blob(() => {
      c.arc(60, 97, 33, Math.PI, 0)
      c.closePath()
    }, h)
    blob(() => c.rect(27, 89, 66, 12), '#f2e6c6')
    blob(() => c.arc(60, 61, 8, 0, TAU), '#f2e6c6')
  }
  if (f.wear === 'party') {
    blob(() => {
      c.moveTo(38, 82)
      c.lineTo(60, 26)
      c.lineTo(82, 82)
      c.quadraticCurveTo(60, 90, 38, 82)
    }, h)
    blob(() => c.arc(60, 26, 7, 0, TAU), '#f2e6c6')
  }
  if (f.wear === 'cone') {
    blob(() => {
      c.moveTo(36, 82)
      c.lineTo(54, 20)
      c.lineTo(66, 20)
      c.lineTo(84, 82)
      c.closePath()
    }, '#e8772e')
    blob(() => {
      c.moveTo(44, 60)
      c.lineTo(49, 42)
      c.lineTo(71, 42)
      c.lineTo(76, 60)
      c.closePath()
    }, '#f2e6c6')
    blob(() => c.rect(24, 80, 72, 9), '#e8772e')
  }
  if (f.wear === 'chef') {
    blob(() => {
      c.moveTo(38, 86)
      c.lineTo(36, 62)
      c.arc(40, 50, 14, 2.2, 5)
      c.arc(60, 42, 16, 3.6, 5.8)
      c.arc(80, 50, 14, 4.6, 7.2)
      c.lineTo(82, 86)
      c.closePath()
    }, '#f8f4e8')
  }
  if (f.wear === 'horns') {
    blob(() => {
      c.moveTo(34, 80)
      c.quadraticCurveTo(10, 72, 14, 44)
      c.quadraticCurveTo(26, 62, 42, 68)
    }, '#f2e6c6')
    blob(() => {
      c.moveTo(86, 80)
      c.quadraticCurveTo(110, 72, 106, 44)
      c.quadraticCurveTo(94, 62, 78, 68)
    }, '#f2e6c6')
    blob(() => {
      c.arc(60, 94, 32, Math.PI, 0)
      c.closePath()
    }, '#8d97a3')
  }
  if (f.wear === 'paper')
    blob(() => {
      c.moveTo(32, 88)
      c.lineTo(28, 58)
      c.lineTo(43, 70)
      c.lineTo(52, 54)
      c.lineTo(60, 70)
      c.lineTo(68, 54)
      c.lineTo(77, 70)
      c.lineTo(92, 58)
      c.lineTo(88, 88)
      c.closePath()
    }, h)
  // Hands in front of the head
  if (pose === 'head') {
    arm([
      [26, 168],
      [0, 130],
      [32, 92],
    ])
    arm([
      [94, 168],
      [120, 130],
      [88, 92],
    ])
  }
  if (pose === 'clap') {
    arm([
      [24, 172],
      [18, 172],
      [52, 158],
    ])
    arm([
      [96, 172],
      [102, 172],
      [68, 158],
    ])
  }
  if (pose === 'pint') {
    blob(() => {
      c.moveTo(94, 38)
      c.lineTo(120, 38)
      c.lineTo(117, 78)
      c.lineTo(97, 78)
      c.closePath()
    }, '#d9942b')
    blob(() => c.ellipse(107, 38, 14, 7, 0, 0, TAU), '#f8f1de')
  }
}

const SIGNS = ['180!', 'HI MUM', 'BULL OR BUST', 'ONE MORE LEG', 'MY ROUND?', 'TREBLE TOPS']
function sign(text, colour) {
  const c = canvas(230, 120),
    g = c.getContext('2d')
  g.fillStyle = '#f2e6c6'
  g.strokeStyle = INK
  g.lineWidth = 5
  g.fillRect(4, 4, 222, 112)
  g.strokeRect(4, 4, 222, 112)
  g.fillStyle = colour
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const words = text.length > 9 ? text.split(' ') : [text]
  const lines = words.length > 2 ? [words.slice(0, -1).join(' '), words.at(-1)] : words
  const size = lines.length > 1 ? 50 : Math.min(84, 480 / text.length + 18)
  g.font = `700 ${size}px "Barlow Condensed"`
  lines.forEach((l, i) => g.fillText(l, 115, 63 + (i - (lines.length - 1) / 2) * 50, 206))
  return c
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const glow = (colour) => {
  const c = canvas(64, 64),
    g = c.getContext('2d'),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, colour)
  r.addColorStop(1, 'transparent')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return c
}

// A sign has room for a short name, so a long one loses its surname.
const first = (name) => (name.length > 12 ? name.split(' ')[0] : name)

export class Arena {
  constructor(back, front, { beat, still }) {
    Object.assign(this, {
      back,
      front,
      beat,
      still,
      view: 'hall',
      style: 'classic',
      live: false,
      liveAt: 0,
      dark: 0.35,
      darkTo: 0.35,
      spot: null,
      colours: ['#c4222e', '#365a78'],
      names: [],
      screen: null,
      flashes: [],
      bits: [],
      mood: { name: 'chat', at: -9 },
      was: { name: 'chat', at: -99 },
      tint: '#f2e6c6',
    })
    this.glows = {
      warm: glow('rgba(255,170,60,.9)'),
      hot: glow('rgba(255,240,190,1)'),
      red: glow('rgba(230,60,20,.8)'),
      cool: glow('rgba(225,238,255,1)'),
      fog: glow('rgba(196,214,206,.5)'),
    }
    this.night = canvas(400, 225)
    this.venue('large')
    this.fit = this.fit.bind(this)
    this.frame = this.frame.bind(this)
    this.watch = new ResizeObserver(this.fit)
    this.watch.observe(back)
    this.fit()
    this.raf = requestAnimationFrame(this.frame)
  }
  stop() {
    cancelAnimationFrame(this.raf)
    this.watch.disconnect()
  }
  fit() {
    const r = this.back.getBoundingClientRect(),
      s = Math.min(2, devicePixelRatio || 1)
    const w = Math.min(1920, Math.round(r.width * s)) || 800
    for (const c of [this.back, this.front]) {
      c.width = w
      c.height = Math.round((w * H) / W)
    }
    this.k = w / W
  }

  venue(id) {
    if (id === this.venueId) return
    this.venueId = id
    this.at = ROOMS[id]
    this.dressed = null
    this.tier = null
    this.seat()
    if (this.names.length) this.dress(this.colours, this.names)
  }
  seat() {
    const { seats, rail, signs } = this.at
    this.fans = seats().map((f, i) => {
      const n = i + 1
      return {
        n,
        row: f.row,
        side: f.side < 0 ? 0 : 1,
        x: 800 + f.side * (f.x + (rand(n, 1) - 0.5) * f.step * 0.25),
        y: f.y + rand(n, 2) * 10 * f.s,
        s: f.s * (0.93 + rand(n, 3) * 0.16),
        kind: Math.floor(rand(n, 4) * 13),
      }
    })
    const places = Array.isArray(rail) ? rail : Array.from({ length: rail }, (_, i) => 804 + (i - (rail - 1) / 2) * 134)
    this.rail = places.map((x, i) => ({
      n: 500 + i,
      side: x < 800 ? 0 : 1,
      x: x + (rand(i, 8) - 0.5) * 30,
      y: 962 + rand(i, 9) * 22,
      s: 1.42 + rand(i, 7) * 0.2,
      kind: i % 13,
      rail: true,
    }))
    this.signs = {}
    const front = this.fans.filter((f) => f.s > 0.55 && f.s < (signs < 5 ? 1.1 : 0.9))
    ;(signs < 5 ? ['A', 'B', ...SIGNS] : ['A', 'B', 'A', 'B', ...SIGNS]).slice(0, signs).forEach((text, i) => {
      this.signs[front[Math.floor(((i + 0.5) * front.length) / signs)].n] = text
    })
  }
  // The upper tiers: far too many people to draw one by one, so two strips of
  // tiny heads that bob past each other.
  tierRow(g, t, k, y) {
    const wild = ['cheer', 'bounce', 'beat', 'sing'].includes(this.mood.name) ? 5 : 1.4
    this.tier.forEach((c, i) =>
      g.drawImage(c, 0, y - 4 + i * 5 - Math.abs(Math.sin(t * (wild > 2 ? 5 : 1.2) + i * 1.6 + k)) * wild, W, 130),
    )
  }
  makeTier(colours) {
    this.tier = [0, 1].map((layer) => {
      const c = canvas(1600, 130),
        g = c.getContext('2d')
      for (let r = 0; r < 6; r++)
        for (let x = (r % 2) * 9 + layer * 5; x < 1600; x += 19) {
          const n = x + r * 1700 + layer * 7
          if (rand(n, 40) < 0.46) continue
          g.fillStyle = rand(n, 41) < 0.5 ? colours[colours.length === 2 ? +(x >= 800) : Math.abs(n) % colours.length] : pick(CLOTH, rand(n, 42))
          g.beginPath()
          g.ellipse(x, r * 20 + 27, 9, 10, 0, 0, TAU)
          g.fill()
          g.fillStyle = pick(SKIN, rand(n, 43))
          g.beginPath()
          g.arc(x, r * 20 + 14, 5.6, 0, TAU)
          g.fill()
          g.fillStyle = pick(HAIR, rand(n, 44))
          g.beginPath()
          g.arc(x, r * 20 + 12.5, 5.6, Math.PI, 0)
          g.fill()
        }
      return c
    })
  }
  // Whose supporter somebody is. Two players get half the hall each; more than
  // that and their fans are mixed.
  fanOf(f) {
    return this.colours.length === 2 ? f.side : f.n % this.colours.length
  }
  // Supporters wear their player's colour, so they can be told apart.
  dress(colours, names) {
    const key = colours.join() + names.join()
    if (key === this.dressed) return
    this.dressed = key
    this.colours = colours
    this.names = names
    this.sprites = colours.map((colour, side) =>
      Array.from({ length: 13 }, (_, k) => {
        const i = k + side * 40
        const fan = rand(i, 11) < 0.55
        const f = {
          skin: pick(SKIN, rand(i, 12)),
          hair: pick(HAIR, rand(i, 13)),
          shirt: fan ? colour : pick(CLOTH, rand(i, 14)),
          scarf: !fan && rand(i, 15) < 0.6 ? colour : null,
          hat: rand(i, 16) < 0.6 ? colour : pick(CLOTH, rand(i, 17)),
          wear: WEAR[(k + side * 5) % WEAR.length],
          bald: rand(i, 18),
          long: rand(i, 19) < 0.4,
          specs: rand(i, 20) < 0.25,
          beard: rand(i, 21) < 0.25,
        }
        const draw = (pose, back) => {
          const c = canvas(SW * 1.6, SH * 1.6),
            g = c.getContext('2d')
          g.scale(1.6, 1.6)
          person(g, f, pose, back)
          return c
        }
        return { ...Object.fromEntries(POSES.map((p) => [p, draw(p, false)])), back: draw('sit', true), backUp: draw('up', true) }
      }),
    )
    if (this.at.tiers) this.makeTier(colours)
    this.cards = Object.fromEntries(
      Object.entries(this.signs).map(([n, t]) => [
        n,
        sign(
          t === 'A' ? `GO ${first(names[0])}`.toUpperCase() : t === 'B' ? `${first(names.at(-1))}’S ARMY`.toUpperCase() : t,
          rand(+n, 3) < 0.5 ? '#c4222e' : '#17784a',
        ),
      ]),
    )
  }

  // ── What the show asks for ────────────────────────────────────────────────
  set(o) {
    Object.assign(this, o)
    if (o.dark != null && o.snap) this.dark = this.darkTo = o.dark
    else if (o.dark != null) {
      this.darkTo = o.dark
      this.dark = this.darkNow ?? o.dark
    }
  }
  // The mood of the hall. `side` is the left (0) or right (1) half, `fan` one
  // player's supporters; the others won't be as pleased.
  feel(name, { side = null, fan = null, hold = 3 } = {}) {
    this.was = this.mood
    this.mood = { name, side, fan, hold, at: this.t ?? 0 }
  }
  go() {
    this.live = true
    this.liveAt = this.t ?? 0
  }
  cannon(colours, n = 150) {
    for (let i = 0; i < n; i++) {
      const left = i % 2,
        a = -Math.PI / 2 + (left ? 1 : -1) * (0.15 + Math.random() * 0.55),
        v = 900 + Math.random() * 900
      this.bits.push({
        x: left ? 60 : 1540,
        y: 900,
        vx: Math.cos(a) * v * 0.9,
        vy: Math.sin(a) * v,
        c: pick(colours, Math.random()),
        w: 9 + Math.random() * 11,
        r: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 12,
        life: 6,
        drag: 1.5,
      })
    }
  }
  rain(colours, rate, petal = false) {
    this.raining = rate ? { colours, rate, petal } : null
  }
  sparks(on) {
    this.sparking = on
  }
  jets() {
    if (this.at.fire) this.jetAt = this.t
    else this.poppers()
  }
  // No flames indoors: party poppers from the crowd instead.
  poppers() {
    for (const x of [330, 1270])
      for (let i = 0; i < 34; i++) {
        const a = -Math.PI / 2 + (x < 800 ? 1 : -1) * (0.2 + Math.random() * 0.6),
          v = 500 + Math.random() * 500
        this.bits.push({
          x,
          y: 640,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          c: pick(['#c4222e', '#efc040', '#1fa3a0', '#d8568c', '#f2e6c6'], Math.random()),
          w: 7 + Math.random() * 8,
          r: Math.random() * TAU,
          vr: (Math.random() - 0.5) * 12,
          life: 5,
          drag: 1.7,
        })
      }
  }
  camera(x, y, r = 70) {
    this.flashes.push({ x, y, r, at: this.t })
  } // somebody's camera

  frame(ms) {
    this.raf = requestAnimationFrame(this.frame)
    // During play the board is the thing to watch, so a calm crowd takes half the work.
    const calm = this.view === 'match' && !this.bits.length && ['chat', 'hush'].includes(this.mood.name)
    if (calm && (this.skipped = !this.skipped)) return
    const t = ms / 1000,
      dt = Math.min(0.05, t - (this.t ?? t))
    this.t = t
    this.darkNow = this.dark = this.dark + (this.darkTo - this.dark) * Math.min(1, dt * 5)
    if (this.follow) {
      const to = this.follow(),
        k = Math.min(1, dt * (this.lag ?? 30))
      this.spot = this.spot ? { x: mix(this.spot.x, to.x, k), y: mix(this.spot.y, to.y, k), r: mix(this.spot.r, to.r, k) } : to
    }
    const b = this.back.getContext('2d'),
      f = this.front.getContext('2d')
    for (const g of [b, f]) {
      g.setTransform(this.k, 0, 0, this.k, 0, 0)
    }
    f.clearRect(0, 0, W, H)
    this.hall(b, t)
    this.crowd(b, t)
    this.lights(b, t)
    this.dropped(b)
    if (this.view === 'hall') this.sign(b, t)
    this.effects(f, t, dt)
    // In the match view the nearest row sits behind the scores.
    this.foreground(this.view === 'match' ? b : f, t)
    this.confetti(f, dt)
  }

  // A dart lying on the floor.
  dropped(g) {
    if (this.dart) {
      const [x, y, s] = this.dart
      g.save()
      g.translate(x, y)
      g.scale(s, s)
      g.rotate(0.12)
      g.strokeStyle = INK
      g.lineCap = 'round'
      g.lineWidth = 9
      g.beginPath()
      g.moveTo(-34, 0)
      g.lineTo(26, 0)
      g.stroke()
      g.strokeStyle = '#d5dbe0'
      g.lineWidth = 4
      g.stroke()
      g.fillStyle = '#c4222e'
      g.strokeStyle = INK
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(24, 0)
      g.lineTo(42, -14)
      g.lineTo(52, -12)
      g.lineTo(46, 0)
      g.lineTo(52, 12)
      g.lineTo(42, 14)
      g.closePath()
      g.fill()
      g.stroke()
      g.restore()
    }
  }

  hall(g, t) {
    g.globalAlpha = 1
    g.setLineDash([])
    this.at.wall(g, t, this)
    if (this.view !== 'hall') {
      this.at.floor(g, t)
      g.fillStyle = 'rgba(7,19,14,.55)'
      g.fillRect(0, 440, W, 460)
      return
    }
    const bar = this.style === 'local'
    // door
    const open = this.live ? 1 : this.style === 'lights' ? 1 : 0.35
    g.fillStyle = '#07130e'
    g.fillRect(716, 296, 168, 150)
    const d = g.createLinearGradient(0, 300, 0, 446),
      col = bar
        ? ['#ffd98a', '#e8a13c']
        : this.style === 'pyro'
          ? ['#ff9a4a', '#7a1a10']
          : this.style === 'royal'
            ? ['#ffe9ae', '#c48a22']
            : ['#ffffff', '#9fc4b2']
    d.addColorStop(0, col[0])
    d.addColorStop(1, col[1])
    g.globalAlpha = 0.25 + open * 0.75
    g.fillStyle = d
    g.fillRect(728, 306, 144, 140)
    g.globalAlpha = 1
    if (bar) {
      g.fillStyle = '#c4222e'
      g.strokeStyle = INK
      g.lineWidth = 4
      g.fillRect(756, 288, 88, 34)
      g.strokeRect(756, 288, 88, 34)
      g.fillStyle = '#f2e6c6'
      g.font = '700 28px "Barlow Condensed"'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('BAR', 800, 307)
    }
    this.at.floor(g, t)
    if (this.fog || this.stacks) this.backline(g, t)
    const strip = (from, to, half, fill) => floorStrip(g, from, to, half, fill)
    if (this.style === 'royal') {
      const p = this.live ? clamp((t - this.liveAt) / 1.6) : 0
      const end = mix(440, 900, p * p)
      strip(440, end, (y) => aisleHalf(y) * 0.62, '#e2b53c')
      strip(440, end, (y) => aisleHalf(y) * 0.55, '#b01c28')
    } else if (!bar && this.at.fire) {
      g.globalAlpha = 0.9
      for (let i = 0; i < 9; i++) {
        const y = 446 + 450 * (i / 9) ** 1.7,
          h = 4 + i * 1.7,
          lit = this.live && Math.floor(this.beat() * 2) % 9 === i
        g.fillStyle = lit ? '#f2e6c6' : this.tint
        for (const s of [-1, 1]) {
          g.beginPath()
          g.ellipse(800 + s * aisleHalf(y) * 0.93, y, h, h * 0.55, 0, 0, TAU)
          g.fill()
        }
      }
      g.globalAlpha = 1
    }
    if (this.style === 'royal') {
      // banners drop from the rig
      const p = this.live ? clamp((t - this.liveAt) / 0.9) : 0,
        len = 330 * (1 - (1 - p) ** 3)
      if (len > 4)
        for (const x of [300, 420, 1180, 1300]) {
          const w = 84,
            sway = Math.sin(t * 1.4 + x) * 4
          g.fillStyle = x % 200 ? '#b01c28' : '#17784a'
          g.strokeStyle = '#e2b53c'
          g.lineWidth = 6
          g.beginPath()
          g.moveTo(x - w / 2, 62)
          g.lineTo(x + w / 2, 62)
          g.lineTo(x + w / 2 + sway, 62 + len)
          g.lineTo(x + sway, 62 + len * 0.88)
          g.lineTo(x - w / 2 + sway, 62 + len)
          g.closePath()
          g.fill()
          g.stroke()
          if (p > 0.6) {
            g.fillStyle = '#e2b53c'
            for (const [r, c] of [
              [26, '#e2b53c'],
              [18, '#f2e6c6'],
              [9, '#b01c28'],
            ]) {
              g.fillStyle = c
              g.beginPath()
              g.arc(x + sway * 0.4, 62 + len * 0.42, r, 0, TAU)
              g.fill()
            }
          }
        }
    }
  }

  // Amplifiers either side of the door, and smoke rolling out of it.
  backline(g, t) {
    if (this.stacks)
      for (const side of [-1, 1])
        for (let i = 0; i < (this.at.fire ? 2 : 1); i++) {
          const s = this.at.fire ? 1 : 0.6,
            x = 800 + side * (118 + i * 84) - 38 * s,
            y = 446 - 128 * s,
            kick = 1 + 0.08 * Math.max(0, 1 - (this.beat() % 1) * 4)
          g.fillStyle = '#17130e'
          g.fillRect(x, y, 76 * s, 128 * s)
          g.strokeStyle = '#8d97a3'
          g.lineWidth = 3
          g.strokeRect(x, y, 76 * s, 128 * s)
          for (const dy of [38, 94]) {
            g.fillStyle = '#3a4452'
            g.beginPath()
            g.arc(x + 38 * s, y + dy * s, 25 * s * kick, 0, TAU)
            g.fill()
            g.fillStyle = '#17130e'
            g.beginPath()
            g.arc(x + 38 * s, y + dy * s, 9 * s, 0, TAU)
            g.fill()
          }
        }
    if (this.fog)
      for (let i = 0; i < 16; i++) {
        const u = (i / 16 + t * 0.09) % 1,
          r = 60 + u * 190
        g.globalAlpha = Math.sin(u * Math.PI) * 0.5
        g.drawImage(this.glows.fog, 800 + Math.sin(i * 2.4) * (40 + u * 420) - r, 440 + u * 300 - r * 0.45, r * 2, r * 0.9)
      }
    g.globalAlpha = 1
  }

  // Drawn after the lights, so a beam never washes the words out.
  sign(g, t) {
    if (this.screen && this.at.wings) this.at.wings(g, this)
    if (this.screen && this.at.sheet) {
      this.at.sheet(g, this.screen)
      return
    }
    // big screen
    if (this.screen) {
      g.fillStyle = '#07130e'
      g.fillRect(470, 84, 660, 196)
    }
    if (this.screen) {
      g.save()
      g.beginPath()
      g.rect(480, 94, 640, 176)
      g.clip()
      g.fillStyle = this.screen.colour
      g.fillRect(480, 94, 640, 176)
      g.globalAlpha = 0.16
      g.fillStyle = '#000'
      const off = (t * 60) % 80
      for (let x = 380; x < 1200; x += 80) {
        g.beginPath()
        g.moveTo(x + off, 270)
        g.lineTo(x + off + 40, 270)
        g.lineTo(x + off + 130, 94)
        g.lineTo(x + off + 90, 94)
        g.fill()
      }
      g.globalAlpha = 1
      g.fillStyle = this.screen.ink
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '700 104px "Barlow Condensed"'
      g.fillText(this.screen.text, 800, 188, 600)
      g.restore()
    }
  }

  // How one person moves right now, from the mood of the hall.
  act(f, t) {
    const wave = (Math.abs(f.x - 800) / 1600) * 0.45 + rand(f.n, 22) * 0.28
    let m = this.mood
    if (t - m.at < wave) m = this.was
    const lt = t - m.at - wave,
      r = rand(f.n, 23),
      beat = this.beat(),
      calm = this.still ? 0.25 : 1
    const mine = (m.side == null || m.side === f.side) && (m.fan == null || m.fan === this.fanOf(f))
    let pose = 'sit',
      y = Math.sin(t * (1 + r) + r * 20) * 1.6,
      lean = Math.sin(t * 0.7 + r * 30) * 0.03,
      torch = 0
    let name = m.name
    if ((name === 'cheer' && lt > m.hold * (0.55 + r * 0.6)) || (name === 'ooh' && lt > 1.5 + r * 0.8))
      name = m.name === 'cheer' && lt < m.hold + 2.5 ? 'clap' : 'chat'
    if (name === 'cheer' && !mine) name = r < 0.45 ? 'head' : 'clap'
    if (name === 'chat' && Math.sin(t * 0.5 + r * 60) > 0.93) pose = 'pint'
    if (name === 'cheer') {
      pose = r > 0.85 ? 'pint' : 'up'
      y = -Math.abs(Math.sin(lt * (6 + r * 2.5) + r * 6)) * 34 * calm * clamp(1.25 - lt / (m.hold + 1))
    }
    if (name === 'ooh' || name === 'head') {
      pose = 'head'
      y = 5
      lean = Math.sin(t * 2 + r * 9) * 0.05
    }
    if (name === 'clap') {
      pose = Math.sin(t * (13 + r * 5)) > 0 ? 'clap' : 'sit'
      y = -Math.abs(Math.sin(t * 6 + r * 9)) * 3
    }
    if (name === 'beat') {
      pose = (beat + r * 0.12) % 1 < 0.45 ? 'clap' : 'sit'
      y = -Math.abs(Math.sin(beat * Math.PI)) * 7 * calm
    }
    if (name === 'bounce') {
      pose = r < 0.75 ? 'up' : 'pint'
      y = -Math.abs(Math.sin((beat + r * 0.1) * Math.PI)) * 26 * calm
      lean = Math.sin((beat * Math.PI) / 2) * 0.08
    }
    if (name === 'sing') {
      pose = r < 0.6 ? 'up' : r < 0.8 ? 'pint' : 'sit'
      lean = Math.sin((beat * Math.PI) / 2) * 0.17
      y = -Math.abs(Math.sin((beat * Math.PI) / 2)) * 5
    }
    if (name === 'pints') {
      pose = r < 0.7 ? 'pint' : 'clap'
      y = -Math.abs(Math.sin((beat + r * 0.2) * Math.PI)) * 8
    }
    if (name === 'hush') {
      y = 3
      lean = ((800 - f.x) / 800) * 0.05
      if (r > 0.93) pose = 'head'
    }
    if (name === 'torch') {
      torch = r < 0.55 ? 1 : 0
      pose = torch ? 'up' : 'sit'
      lean = Math.sin(t * 1.1 + f.x / 300) * 0.12
      y = 0
    }
    return { pose, y, lean, torch }
  }

  crowd(g, t) {
    if (!this.sprites) return
    this.torches = []
    let row = 0,
      last = 0
    for (const f of this.fans) {
      if (this.view === 'match' && f.s > 0.9) continue
      if (f.row !== last) {
        this.at.cover?.(g, last)
        last = f.row
      }
      if (!this.at.cover && !this.at.front && f.s > row + 0.1) {
        // a thin veil between rows gives depth
        if (row) {
          g.fillStyle = 'rgba(10,26,19,.13)'
          g.fillRect(0, 380, 800 - aisleHalf(f.y), 520)
          g.fillRect(800 + aisleHalf(f.y), 380, 800, 520)
        }
        row = f.s
      }
      const a = this.act(f, t),
        s = f.s,
        card = this.cards[f.n]
      const up = card && a.pose !== 'head'
      g.save()
      g.translate(f.x, f.y + 62 * s + a.y * s)
      g.rotate(a.lean)
      g.scale(s, s)
      g.drawImage(this.sprites[this.fanOf(f)][f.kind][up ? 'up' : a.pose], -SW / 2, -SH, SW, SH)
      if (up) g.drawImage(card, -72, -SH - 14, 144, 75)
      g.restore()
      if (a.torch) this.torches.push([f.x + 44 * s, f.y - 62 * s, s])
    }
    this.at.cover?.(g, last)
    if (this.view === 'hall') this.at.front?.(g)
  }

  lights(g, t) {
    // Night falls over everything except where a light points.
    const n = this.night.getContext('2d'),
      q = 400 / W
    n.globalCompositeOperation = 'source-over'
    n.clearRect(0, 0, 400, 225)
    n.fillStyle = `rgba(4,12,9,${this.dark})`
    n.fillRect(0, 0, 400, 225)
    if (this.view === 'hall') {
      n.globalCompositeOperation = 'destination-out'
      const hole = (x, y, r, a) => {
        const h = n.createRadialGradient(x * q, y * q, 0, x * q, y * q, r * q)
        h.addColorStop(0, `rgba(0,0,0,${a})`)
        h.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`)
        h.addColorStop(1, 'transparent')
        n.fillStyle = h
        n.fillRect(0, 0, 400, 225)
      }
      if (this.screen) {
        n.fillStyle = 'rgba(0,0,0,.92)'
        n.fillRect(470 * q, 84 * q, 660 * q, 196 * q)
      }
      if (this.at.cover && this.dark > 0.3) {
        hole(214, 230, 260, 0.35)
        hole(1386, 230, 260, 0.35)
      }
      if (this.live || this.style === 'lights') hole(800, 380, 130, 0.9)
      if (this.spot) hole(this.spot.x, this.spot.y, this.spot.r, 1)
    } else {
      n.globalCompositeOperation = 'destination-out'
      const h = n.createRadialGradient(200, 95, 30, 200, 95, 150)
      h.addColorStop(0, 'rgba(0,0,0,.6)')
      h.addColorStop(1, 'transparent')
      n.fillStyle = h
      n.fillRect(0, 0, 400, 225)
    }
    g.drawImage(this.night, 0, 0, W, H)

    g.globalCompositeOperation = 'lighter'
    for (const [x, y, s] of this.torches) {
      const r = 34 * s * (0.9 + 0.2 * Math.sin(t * 5 + x))
      g.drawImage(this.glows.cool, x - r, y - r, r * 2, r * 2)
    }
    const beam = (x, angle, width, colour, a) => {
      const len = 1000,
        dx = Math.sin(angle),
        dy = Math.cos(angle)
      const l = g.createLinearGradient(x, 50, x + dx * len * 0.85, 50 + dy * len * 0.85)
      l.addColorStop(0, colour)
      l.addColorStop(1, 'transparent')
      g.globalAlpha = a
      g.fillStyle = l
      g.beginPath()
      g.moveTo(x - 7, 48)
      g.lineTo(x + 7, 48)
      g.lineTo(x + dx * len + dy * width, 48 + dy * len - dx * width)
      g.lineTo(x + dx * len - dy * width, 48 + dy * len + dx * width)
      g.fill()
    }
    const set = this.beams ?? { a: 0.12, colours: ['#f2e6c6'], speed: 0.5 }
    const slow = this.still ? 0.2 : 1
    const xs = this.at.beams
    if (set.a)
      xs.forEach((x, i) =>
        beam(
          x,
          Math.sin(t * set.speed * slow + i * 0.9) * 0.55 + (((xs.length - 1) / 2 - i) * 0.5) / xs.length,
          xs.length > 8 ? 58 : 70,
          set.colours[i % set.colours.length],
          set.a,
        ),
      )
    if (this.lasers) this.laser(g, t, slow)
    else if (set.a > 0.21 && !xs.length) this.mirrorBall(g, t, set.colours, slow)
    if (this.spot && this.view === 'hall') {
      const dx = this.spot.x - 800,
        dy = this.spot.y + this.spot.r * 0.6
      beam(800, Math.atan2(dx, dy), this.spot.r * 0.62, '#fff6da', 0.3)
    }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
  }

  // Thin beams that sweep and change colour with the beat. They move fast, but the
  // room as a whole never flashes: nobody needs warning before watching this.
  laser(g, t, slow) {
    const beat = this.beat(),
      hit = beat * slow,
      colours = ['#ff7a1a', '#35e0d0', '#ff3d8b', '#b6ff3d']
    if (!this.at.beams.length) {
      this.mirrorBall(g, t, colours, slow * 2.2)
      return
    }
    g.lineCap = 'round'
    const from = this.at.fire
        ? [
            [20, 70],
            [1580, 70],
            [560, 70],
            [1040, 70],
          ]
        : [
            [430, 60],
            [1170, 60],
          ],
      n = this.at.tiers ? 9 : 6
    from.forEach(([x, y], k) => {
      const colour = colours[(Math.floor(beat / 2) + k) % 4]
      for (let i = 0; i < n; i++) {
        const swing = Math.sin((hit * Math.PI) / 2 + k * 1.3) * 0.5,
          a = (i - (n - 1) / 2) * (0.1 + 0.07 * Math.sin((hit * Math.PI) / 4 + k)) + swing + (800 - x) / 1500
        g.strokeStyle = colour
        for (const [w, o] of [
          [11, 0.1],
          [3, 0.6],
        ]) {
          g.globalAlpha = o
          g.lineWidth = w
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + Math.sin(a) * 1300, y + Math.cos(a) * 1300)
          g.stroke()
        }
      }
    })
    g.globalAlpha = 1
  }
  mirrorBall(g, t, colours, slow) {
    for (let i = 0; i < 46; i++) {
      const x = ((rand(i, 60) * W + t * 90 * slow * (i % 2 ? 1 : 0.7)) % (W + 80)) - 40,
        y = 60 + rand(i, 61) * 760,
        r = 20 + rand(i, 62) * 20
      g.globalAlpha = 0.34
      g.fillStyle = colours[i % colours.length]
      g.beginPath()
      g.ellipse(x, y, r, r * 0.7, 0.4, 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
  }

  effects(g, t, dt) {
    g.globalCompositeOperation = 'lighter'
    // Flames: a second of fire from each pot, on the bar.
    const age = t - (this.jetAt ?? -9)
    if (age < 1.1) {
      const power = Math.min(1, age * 7) * clamp((1.1 - age) * 3)
      for (const [x, y, s] of [
        [150, 890, 1.25],
        [395, 700, 0.8],
        [1205, 700, 0.8],
        [1450, 890, 1.25],
        ...(this.at.tiers
          ? [
              [575, 470, 0.45],
              [1025, 470, 0.45],
            ]
          : []),
      ].map(([a, b, c]) => [a, b, c * this.at.fire]))
        for (let i = 0; i < 22; i++) {
          const u = (i / 22 + t * 1.9) % 1,
            r = (62 - u * 34) * s * power,
            px = x + Math.sin(u * 7 + i * 2 + t * 9) * 26 * u * s,
            py = y - u * 430 * s * power
          g.globalAlpha = (1 - u) * 0.8
          g.drawImage(u < 0.3 ? this.glows.hot : u < 0.65 ? this.glows.warm : this.glows.red, px - r, py - r, r * 2, r * 2)
        }
    }
    if (this.sparking)
      for (const [x, y, s] of [
        [560, 640, 0.7],
        [1040, 640, 0.7],
        [452, 800, 1],
        [1148, 800, 1],
      ].map(([a, b, c]) => [a, b, c * this.at.sparks]))
        for (let i = 0; i < 26; i++) {
          const seed = i * 7 + x,
            u = (rand(seed, 1) + t * (0.9 + rand(seed, 2) * 0.5)) % 1,
            vx = (rand(seed, 3) - 0.5) * 210 * s,
            px = x + vx * u,
            py = y - (560 * u - 470 * u * u) * s * (0.7 + rand(seed, 4) * 0.5)
          g.globalAlpha = 1 - u
          const r = 8 * s
          g.drawImage(this.glows.hot, px - r, py - r, r * 2, r * 2)
        }
    if (this.snaps && Math.random() < dt * this.snaps) {
      const f = pick(this.fans, Math.random())
      this.camera(f.x, f.y - 40 * f.s, 46 * f.s + 14)
    }
    this.flashes = this.flashes.filter((f) => t - f.at < 0.28)
    for (const f of this.flashes) {
      const r = f.r * (0.7 + (t - f.at) * 2)
      g.globalAlpha = 1 - (t - f.at) / 0.28
      g.drawImage(this.glows.cool, f.x - r, f.y - r, r * 2, r * 2)
    }
    if (this.trail)
      for (let i = 0; i < 30; i++) {
        const u = (rand(i, 70) + t * 2.4) % 1,
          p = this.trail(),
          r = 7
        g.globalAlpha = 1 - u
        g.drawImage(
          this.glows.hot,
          p.x + (rand(i, 71) - 0.5) * 260 * u - r + (i % 2 ? 60 : -60),
          p.y - u * 70 * rand(i, 72) - r,
          r * 2,
          r * 2,
        )
      }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    if (this.reach) this.autograph(g, t)
    if (this.sweat) {
      const p = this.sweat()
      g.fillStyle = '#bfe3f2'
      g.strokeStyle = INK
      for (let i = 0; i < 4; i++) {
        const u = (t * 1.5 + i / 4) % 1,
          d = i % 2 ? 1 : -1,
          s = p.s
        g.globalAlpha = 1 - u
        g.save()
        g.translate(p.x + d * (72 + u * 62) * s, p.y - (300 + Math.sin(u * 2.4) * 44 - i * 9) * s)
        g.rotate(d * 0.9)
        g.scale(s, s)
        g.lineWidth = 3
        g.beginPath()
        g.moveTo(0, -15)
        g.quadraticCurveTo(11, 4, 0, 9)
        g.quadraticCurveTo(-11, 4, 0, -15)
        g.fill()
        g.stroke()
        g.restore()
      }
      g.globalAlpha = 1
    }
    if (this.balls)
      for (let i = 0; i < 3; i++) {
        // beach balls over the crowd
        const u = t * (0.28 + i * 0.05) + i * 0.37,
          hop = (u * 2) % 1,
          x = 800 + Math.sin(u * 1.7 + i * 2) * 640,
          y = 560 - Math.sin(hop * Math.PI) * 210 + i * 30,
          r = 34 + i * 6
        g.save()
        g.translate(x, y)
        g.rotate(t * 1.5 + i)
        for (let k = 0; k < 6; k++) {
          g.beginPath()
          g.moveTo(0, 0)
          g.arc(0, 0, r, (k * TAU) / 6, ((k + 1) * TAU) / 6)
          g.fillStyle = ['#c4222e', '#f2e6c6', '#2f5fb3', '#f2e6c6', '#efc040', '#f2e6c6'][k]
          g.fill()
        }
        g.beginPath()
        g.arc(0, 0, r, 0, TAU)
        g.lineWidth = 4
        g.strokeStyle = INK
        g.stroke()
        g.restore()
      }
    if (this.raining) {
      const n = this.raining.rate * dt
      for (let i = 0; i < n || Math.random() < n - i; i++) {
        this.bits.push({
          x: Math.random() * W,
          y: -20,
          vx: (Math.random() - 0.5) * 60,
          vy: 130,
          c: pick(this.raining.colours, Math.random()),
          w: 8 + Math.random() * 9,
          r: Math.random() * TAU,
          vr: (Math.random() - 0.5) * 7,
          life: 8,
          drag: 0.4,
          petal: this.raining.petal,
        })
        if (i > 12) break
      }
    }
  }

  // A fan leans out over the rail with a programme, and it gets signed.
  autograph(g, t) {
    const { x, y, s, side, at, colour } = this.reach,
      u = clamp((t - at) * 3),
      out = clamp((t - at - 0.6) / 1.5),
      d = side
    g.save()
    g.translate(x, y)
    g.scale(d * s, s)
    g.lineCap = g.lineJoin = 'round'
    const far = 230 - 50 * u
    for (const [w, c] of [
      [34, INK],
      [24, colour],
    ]) {
      g.strokeStyle = c
      g.lineWidth = w
      g.beginPath()
      g.moveTo(330, -40)
      g.quadraticCurveTo(290, -96, far + 34, -140)
      g.stroke()
    }
    g.beginPath()
    g.arc(far + 26, -146, 17, 0, TAU)
    g.fillStyle = '#e0a878'
    g.fill()
    g.strokeStyle = INK
    g.lineWidth = 5
    g.stroke()
    g.translate(far - 18, -166)
    g.rotate(-0.16)
    g.fillStyle = '#fbf7ea'
    g.fillRect(-48, -36, 96, 72)
    g.strokeRect(-48, -36, 96, 72)
    g.fillStyle = '#c4222e'
    g.fillRect(-48, -36, 96, 15)
    g.beginPath()
    g.lineWidth = 5
    g.strokeStyle = '#2f5fb3'
    for (let i = 0; i <= 26 * out; i++) {
      const px = -34 + i * 2.7,
        py = 10 + Math.sin(i * 1.15) * 11 * (1 - i / 40)
      if (i) g.lineTo(px, py)
      else g.moveTo(px, py)
    }
    g.stroke()
    g.restore()
  }

  // The row nearest the camera, seen from behind.
  foreground(g, t) {
    if (!this.sprites || this.noRail) return
    const low = this.view === 'match' ? (this.railY ?? -100) : 0
    for (const f of this.rail) {
      if (Math.abs(f.x - 800) < (this.view === 'match' ? 330 : 270)) continue
      const a = this.act(f, t)
      g.save()
      g.translate(f.x, f.y + low + 40 + a.y * 0.8)
      g.rotate(a.lean)
      g.scale(f.s, f.s)
      g.drawImage(this.sprites[this.fanOf(f)][f.kind][['up', 'pint', 'head'].includes(a.pose) ? 'backUp' : 'back'], -SW / 2, -SH, SW, SH)
      g.restore()
    }
    const v = g.createLinearGradient(0, 700 + low, 0, 900 + low)
    v.addColorStop(0, 'rgba(6,16,11,0)')
    v.addColorStop(1, 'rgba(6,16,11,.82)')
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = v
    g.fillRect(0, 640 + low, W, 260 - low)
    g.globalCompositeOperation = 'source-over'
  }

  confetti(g, dt) {
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0 && b.y < 940).slice(-420)
    for (const b of this.bits) {
      b.vx -= b.vx * b.drag * dt
      b.vy += (420 - b.vy * (b.vy > 0 ? 2.4 : 0.35)) * dt
      b.x += (b.vx + Math.sin(b.r) * 40) * dt
      b.y += b.vy * dt
      b.r += b.vr * dt
      g.save()
      g.translate(b.x, b.y)
      g.rotate(b.r)
      g.scale(1, Math.abs(Math.cos(b.r * 1.7)) * 0.85 + 0.15)
      g.fillStyle = b.c
      if (b.petal) {
        g.beginPath()
        g.ellipse(0, 0, b.w * 0.75, b.w * 0.45, 0, 0, TAU)
        g.fill()
      } else g.fillRect(-b.w / 2, -b.w / 3, b.w, b.w * 0.66)
      g.restore()
    }
  }
}
