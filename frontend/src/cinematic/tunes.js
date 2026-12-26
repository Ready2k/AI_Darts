// Walk-on music, written for this app and made on the spot from a few lines of
// notes: nothing is sampled or copied, so there is no licence to worry about.
// A tune has an `intro` (a loop that waits under the announcer) and a `main`
// (eight bars that start on the player's name). Both loop without a gap.

export const RATE = 32000
const TAU = Math.PI * 2
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  mixo: [0, 2, 4, 5, 7, 9, 10],
}
let seed = 1
const noise = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 1073741823.5 - 1
}

// ── Sound sources: each returns samples ─────────────────────────────────────
const make = (sec, fn) => {
  const n = Math.round(sec * RATE),
    b = new Float32Array(n)
  for (let i = 0; i < n; i++) b[i] = fn(i / RATE, i)
  return b
}
const fadeEnd = (b, sec = 0.01) => {
  const n = Math.min(b.length, Math.round(sec * RATE))
  for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n
  return b
}

// Band-limited saw and pulse, so high notes don't whistle.
const blep = (p, dt) => (p < dt ? ((p /= dt), p + p - p * p - 1) : p > 1 - dt ? ((p = (p - 1) / dt), p * p + p + p + 1) : 0)
function wave(kind, f, sec, { vib = 0, start = 0, glide = 0 } = {}) {
  let p = start
  return make(sec, (t) => {
    const now =
      f * (1 + (vib && t > 0.12 ? vib * Math.sin(TAU * 5.4 * t) : 0)) * (glide ? 2 ** ((-glide * Math.exp(-t * 30)) / 12) : 1)
    const dt = now / RATE
    p += dt
    if (p >= 1) p -= 1
    if (kind === 'saw') return 2 * p - 1 - blep(p, dt)
    const q = (p + 0.5) % 1
    return (p < 0.5 ? 1 : -1) + blep(p, dt) - blep(q, dt)
  })
}
const sum = (...bs) => {
  const out = new Float32Array(Math.max(...bs.map((b) => b.length)))
  for (const b of bs) for (let i = 0; i < b.length; i++) out[i] += b[i]
  return out
}
const shape = (b, fn) => {
  for (let i = 0; i < b.length; i++) b[i] = fn(b[i], i / RATE)
  return b
}
// Low-pass (or band-pass) whose cutoff can move.
function filter(b, cut, q = 0.8, band = false) {
  let lo = 0,
    bp = 0
  for (let i = 0; i < b.length; i++) {
    const f = 2 * Math.sin(Math.PI * Math.min(0.16, (typeof cut === 'function' ? cut(i / RATE) : cut) / RATE))
    for (let k = 0; k < 2; k++) {
      lo += f * bp * 0.5
      const hi = b[i] - lo - bp / q
      bp += f * hi * 0.5
    }
    b[i] = band ? bp : lo
  }
  return b
}
const env = (a, len, r) => (t) => Math.min(1, t / a) * (t > len ? Math.max(0, 1 - (t - len) / r) : 1)

const INST = {
  bass: (f, len) => {
    const e = env(0.005, len, 0.05)
    return shape(
      filter(sum(wave('saw', f, len + 0.05), wave('pulse', f / 2, len + 0.05)), (t) => 180 + 1100 * Math.exp(-t * 9)),
      (x, t) => Math.tanh(x * 0.9) * e(t),
    )
  },
  sub: (f, len) => {
    const e = env(0.01, len, 0.08)
    return make(len + 0.08, (t) => Math.tanh(1.6 * Math.sin(TAU * f * t)) * e(t) * 0.8)
  },
  tuba: (f, len) => {
    const e = env(0.02, len * 0.8, 0.06)
    return shape(filter(wave('saw', f, len + 0.06, { glide: 1 }), 420), (x, t) => x * e(t) * 1.6)
  },
  guitar: (f, len) => {
    // power chord through a hot amp
    const e = env(0.004, len, 0.06)
    const raw = sum(
      wave('saw', f, len + 0.06),
      wave('saw', f * 1.4983, len + 0.06, { start: 0.3 }),
      wave('saw', f * 2.004, len + 0.06, { start: 0.6 }),
      wave('saw', f * 0.997, len + 0.06, { start: 0.8 }),
    )
    return shape(
      filter(
        shape(filter(raw, 2600), (x) => Math.tanh(x * 3.2)),
        3300,
      ),
      (x, t) => x * e(t) * 0.7,
    )
  },
  solo: (f, len) => {
    const e = env(0.008, len, 0.09)
    return shape(
      filter(
        shape(
          sum(
            wave('saw', f, len + 0.09, { vib: 0.008, glide: 1.5 }),
            wave('saw', f * 1.004, len + 0.09, { vib: 0.008, start: 0.4 }),
          ),
          (x) => Math.tanh(x * 1.8),
        ),
        3000,
      ),
      (x, t) => x * e(t) * 0.7,
    )
  },
  synth: (f, len) => {
    const e = env(0.004, len, 0.08)
    return shape(
      filter(
        sum(
          wave('saw', f, len + 0.08),
          wave('saw', f * 1.007, len + 0.08, { start: 0.3 }),
          wave('saw', f * 0.993, len + 0.08, { start: 0.7 }),
        ),
        (t) => 900 + 3800 * Math.exp(-t * 7),
        1.1,
      ),
      (x, t) => x * e(t) * 0.5,
    )
  },
  // Detuned saws a wide fifth apart that fall into the note: the rave sound.
  hoover: (f, len) => {
    const e = env(0.006, len, 0.06)
    return shape(
      filter(
        sum(
          wave('saw', f, len + 0.06, { glide: 5 }),
          wave('saw', f * 1.012, len + 0.06, { glide: 5, start: 0.3 }),
          wave('saw', f * 0.988, len + 0.06, { glide: 5, start: 0.6 }),
          wave('pulse', f / 2, len + 0.06, { glide: 5 }),
          wave('saw', f * 1.4983, len + 0.06, { glide: 5, start: 0.8 }),
        ),
        3400,
      ),
      (x, t) => Math.tanh(x * 0.9) * e(t) * 0.55,
    )
  },
  brass: (f, len) => {
    const e = env(0.035, len, 0.08)
    return shape(
      filter(
        sum(
          wave('saw', f, len + 0.08, { vib: 0.004, glide: 0.7 }),
          wave('saw', f * 1.003, len + 0.08, { start: 0.4 }),
          wave('saw', f * 0.5, len + 0.08, { start: 0.2 }),
        ),
        (t) => 500 + 3000 * Math.min(1, t * 14) * Math.exp(-t * 1.2),
      ),
      (x, t) => x * e(t) * 0.5,
    )
  },
  horn: (f, len) => {
    const e = env(0.09, len, 0.25)
    return shape(
      filter(
        sum(wave('saw', f, len + 0.25, { glide: 2 }), wave('saw', f * 1.4983, len + 0.25, { start: 0.4 })),
        (t) => 250 + 900 * Math.min(1, t * 4),
      ),
      (x, t) => Math.tanh(x * 1.4) * e(t) * 0.9,
    )
  },
  accordion: (f, len) => {
    const e = env(0.025, len, 0.05)
    return shape(
      filter(
        sum(
          wave('pulse', f, len + 0.05),
          wave('pulse', f * 1.008, len + 0.05, { start: 0.2 }),
          wave('saw', f * 2.003, len + 0.05, { start: 0.5 }),
        ),
        2400,
      ),
      (x, t) => x * e(t) * 0.32,
    )
  },
  pad: (f, len) => {
    const e = env(0.35, len, 0.5)
    return shape(
      filter(
        sum(
          wave('saw', f, len + 0.5),
          wave('saw', f * 1.006, len + 0.5, { start: 0.4 }),
          wave('saw', f * 0.994, len + 0.5, { start: 0.7 }),
        ),
        (t) => 500 + 300 * Math.sin(t * 1.3),
      ),
      (x, t) => x * e(t) * 0.45,
    )
  },
  bell: (f, len) =>
    make(
      Math.max(len, 0.9),
      (t) =>
        Math.sin(TAU * f * t + 2.2 * Math.exp(-t * 5) * Math.sin(TAU * f * 3.01 * t)) *
        Math.exp(-t * 4) *
        0.7 *
        Math.min(1, t * 300),
    ),
  // A plucked string: a burst of noise going round a short loop.
  pluck: (f, len) => {
    const size = RATE / f,
      line = Float32Array.from({ length: Math.ceil(size) + 1 }, noise),
      n = line.length
    let w = 0,
      last = 0
    return fadeEnd(
      make(Math.max(len, 0.8), () => {
        const r = (w - size + n * 2) % n,
          i = Math.floor(r),
          y = line[i] + (line[(i + 1) % n] - line[i]) * (r - i)
        last = 0.5 * last + 0.5 * y
        line[w] = last * 0.997
        w = (w + 1) % n
        return y * 0.8
      }),
      0.08,
    )
  },
  whistle: (f, len) => {
    const e = env(0.04, len, 0.1)
    let p = 0
    return make(len + 0.1, (t) => {
      p += (TAU * f * (1 + 0.012 * Math.sin(TAU * 5.6 * t) * Math.min(1, t * 3))) / RATE
      return (Math.sin(p) * 0.6 + noise() * 0.03) * e(t)
    })
  },
  // A crowd singing "oh": buzzes through the two resonances of that vowel.
  choir: (f, len) => {
    const voices = Array.from({ length: 7 }, (_, i) =>
      wave('saw', f * (1 + (i - 3) * 0.006) * (i % 3 === 2 ? 0.5 : 1), len + 0.2, { vib: 0.006 + i * 0.001, start: i / 7 }),
    )
    const raw = sum(...voices),
      e = env(0.09, len, 0.2)
    return shape(
      sum(
        filter(raw.slice(), 460, 3, true),
        shape(filter(raw.slice(), 830, 4, true), (x) => x * 0.6),
      ),
      (x, t) => x * e(t) * 0.35,
    )
  },
}

const DRUM = {
  k: () =>
    make(
      0.32,
      (t) =>
        Math.tanh(2.4 * Math.sin(TAU * (48 * t + 5.2 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 11)) * 0.95 +
        (t < 0.004 ? noise() * 0.3 : 0),
    ),
  g: () =>
    make(
      0.36,
      (t) =>
        Math.tanh(5 * Math.sin(TAU * (46 * t + 6.5 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 8)) * 0.8 +
        (t < 0.004 ? noise() * 0.35 : 0),
    ),
  s: () =>
    shape(
      sum(
        filter(
          make(0.24, (t) => noise() * Math.exp(-t * 17)),
          5200,
        ),
        make(0.24, (t) => Math.sin(TAU * 190 * t) * Math.exp(-t * 24) * 0.7),
      ),
      (x) => Math.tanh(x * 1.7) * 0.75,
    ),
  c: () =>
    shape(
      filter(
        make(0.24, (t) => noise() * (t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) * 20))),
        1500,
        1.4,
        true,
      ),
      (x) => x * 1.5,
    ),
  h: () => {
    let last = 0
    return make(0.06, (t) => {
      const n = noise(),
        y = n - last
      last = n
      return y * Math.exp(-t * 75) * 0.2
    })
  },
  o: () => {
    let last = 0
    return make(0.26, (t) => {
      const n = noise(),
        y = n - last
      last = n
      return y * Math.exp(-t * 14) * 0.18
    })
  },
  t: () =>
    make(
      0.7,
      (t) =>
        Math.tanh(2 * Math.sin(TAU * (62 * t + 2.4 * (1 - Math.exp(-t * 18)))) * Math.exp(-t * 5.5)) * 0.95 +
        (t < 0.01 ? noise() * 0.25 : 0),
    ),
  m: () => make(0.4, (t) => Math.sin(TAU * (105 * t + 1.6 * (1 - Math.exp(-t * 22)))) * Math.exp(-t * 9) * 0.8),
  x: () => {
    let last = 0
    return make(1.7, (t) => {
      const n = noise(),
        y = n - last * 0.7
      last = n
      return y * Math.exp(-t * 2.6) * 0.26
    })
  },
}

// ── The tunes ───────────────────────────────────────────────────────────────
// Bars are split by |. In a bar, a number is a step of the scale (7 is an octave
// up), - holds the note, . is a rest; however many there are fill the bar evenly.
// Chords are scale steps; drums are sixteenths.
const T = {
  pub: {
    name: 'Pub singalong',
    bpm: 126,
    root: 55,
    scale: 'major',
    chords: [0, 0, 3, 0, 4, 4, 0, 0],
    drums: { k: 'x.......x.......', c: '....x.......x...', h: '..x...x...x...x.' },
    parts: [
      ['tuba', -24, 0.75, 'root', '0 . . . -3 . . .'],
      ['accordion', 0, 0.34, 'chord', '. . x . . . x .'],
      [
        'accordion',
        12,
        0.62,
        'lead',
        '4 - 2 4 5 - 4 - | 2 - 0 2 4 - - - | 5 - 3 5 7 - 5 - | 4 - 2 0 2 - - - | 1 - 1 2 3 - 1 - | 4 - 4 5 6 - 4 - | 7 - 6 5 4 - 2 - | 1 - 2 1 0 - - .',
      ],
      [
        'choir',
        0,
        0.55,
        'lead',
        '4 - - - 5 - 4 - | 2 - - - 4 - - - | 5 - - - 7 - 5 - | 4 - - - 2 - - - | 1 - - - 3 - 1 - | 4 - - - 6 - 4 - | 7 - - - 4 - 2 - | 1 - - - 0 - - .',
      ],
    ],
    intro: [
      ['tuba', -24, 0.6, 'root', '0 . . . -3 . . .'],
      ['accordion', 0, 0.26, 'chord', '. . x . . . x .'],
    ],
  },

  rockstar: {
    name: 'Stadium rock',
    bpm: 116,
    root: 52,
    scale: 'minor',
    chords: [0, 0, 5, 6, 0, 0, 3, 6],
    drums: {
      k: 'x.....x.x.x.....',
      s: '....x.......x..x',
      h: 'x.x.x.x.x.x.x.x.',
      x: ['x...............', '', '', '', 'x...............', '', '', ''],
    },
    parts: [
      ['bass', -12, 0.5, 'root', '0 0 0 0 0 0 0 0'],
      ['guitar', 0, 0.42, 'root', '0 - . 0 . 0 0 - | 0 - . 0 . 2 3 2'],
      [
        'solo',
        12,
        0.45,
        'lead',
        '4 - - 3 2 - 0 - | 2 - 3 - 4 - - . | 5 - - 4 3 - 2 - | 3 - 4 - 1 - - . | 7 - - 6 4 - 3 - | 4 - 6 - 7 - - . | 9 - 8 7 5 - 7 - | 6 - 8 - 10 - - .',
      ],
    ],
    intro: [['guitar', 0, 0.26, 'root', '0 . 0 . 0 . 0 .']],
    introDrums: { t: 'x...x...x.x.x...', c: '....x.......x...' },
  },

  techno: {
    name: 'Hard techno',
    bpm: 150,
    root: 53,
    scale: 'minor',
    chords: [0, 0, 0, 0, 5, 5, 6, 6],
    drums: {
      g: 'x...x...x...x...',
      o: '..x...x...x...x.',
      c: ['....x.......x...', '....x.......x...', '....x.......x...', '....x..x....x.xx'],
      h: 'x.xxx.xxx.xxx.xx',
      x: ['x...............', '', '', '', 'x...............', '', '', ''],
    },
    parts: [
      ['bass', -24, 0.45, 'root', '. . 0 0 . . 0 0 . . 0 0 . . 0 0'],
      [
        'hoover',
        0,
        0.62,
        'lead',
        '0 . . 0 . . 3 . . 2 . . 0 . -1 . | 0 . . 0 . . 4 . . 3 . . 2 . 3 . | 0 . . 0 . . 3 . . 2 . . 0 . -1 . | 4 - - 3 - - 2 - - 0 - - -1 - - - | 5 . . 5 . . 7 . . 5 . . 4 . 3 . | 5 . . 5 . . 9 . . 7 . . 5 . 4 . | 6 . . 6 . . 8 . . 6 . . 5 . 4 . | 6 - - 8 - - 10 - - 8 - - 11 - - -',
      ],
      ['synth', 12, 0.3, 'arp', '0 . 1 . 2 . 1 . 0 . 2 . 3 . 2 .'],
    ],
    intro: [
      ['bass', -24, 0.4, 'root', '. . 0 0 . . 0 0 . . 0 0 . . 0 0'],
      ['pad', 0, 0.35, 'chord', 'x - - - - - - -'],
    ],
    introDrums: { h: 'x.xxx.xxx.xxx.xx', k: 'x...x...x...x...' },
  },

  riff: {
    name: 'Garage rock',
    bpm: 144,
    root: 57,
    scale: 'mixo',
    chords: [0, 0, 6, 3, 0, 0, 6, 4],
    drums: {
      k: 'x..x..x.x.x.....',
      s: ['....x.......x...', '....x.......x...', '....x.......x...', '....x..x....xxxx'],
      h: 'x.x.x.x.x.x.x.x.',
      x: ['x...............', '', '', '', 'x...............', '', '', ''],
    },
    parts: [
      ['bass', -24, 0.6, 'root', '0 0 0 0 0 0 4 6'],
      ['guitar', -12, 0.5, 'root', '0 . 0 0 - . 0 . | 0 . 0 0 - . 2 3 | 0 . 0 0 - . 0 . | 0 - 0 - 4 - 2 -'],
      [
        'solo',
        12,
        0.4,
        'lead',
        '. . . . . . . . | . . . . 4 - 6 - | 7 - - 6 4 - 3 - | 4 - - - - - . . | . . 7 7 9 - 7 - | 6 - 7 - 4 - - . | 8 - - 6 8 - 10 - | 11 - 10 - 8 - 6 -',
      ],
    ],
    intro: [['guitar', -12, 0.26, 'root', '0 . . . . . . . | . . . . . . . . | 0 . . . . . . . | . . . . 0 . 0 .']],
    introDrums: { k: 'x...x...x...x...', h: '..x...x...x...x.' },
  },

  cyber: {
    name: 'Neon pulse',
    bpm: 128,
    root: 57,
    scale: 'minor',
    chords: [0, 0, 5, 5, 2, 2, 6, 6],
    drums: {
      k: 'x...x...x...x...',
      c: '....x.......x...',
      o: '..x...x...x...x.',
      x: ['x...............', '', '', '', '', '', '', ''],
    },
    parts: [
      ['bass', -24, 0.6, 'root', '. 0 0 0 . 0 0 0 . 0 0 0 . 0 0 7'],
      ['synth', 0, 0.5, 'chord', 'x - . x - . x - . x - . x - x -'],
      [
        'synth',
        12,
        0.5,
        'lead',
        '7 . 4 . 7 8 . 9 | - . 8 . 7 . 4 . | 5 . 7 . 9 . 8 7 | - . 5 . 4 . 2 . | 4 . 6 . 9 8 . 6 | - . 8 . 9 . 11 . | 10 . 9 . 8 . 6 . | 8 - - . 6 . 8 .',
      ],
    ],
    intro: [
      ['pad', 0, 0.5, 'chord', 'x - - - - - - -'],
      ['bass', -24, 0.4, 'root', '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0'],
    ],
    introDrums: { h: '..x...x...x...x.' },
  },

  ninja: {
    name: 'Shadow step',
    bpm: 96,
    root: 50,
    scale: 'harmonic',
    chords: [0, 0, 3, 0, 5, 5, 4, 4],
    drums: {
      k: 'x.....x....x....',
      s: '........x.......',
      h: 'x.xxx.x.x.xxx.x.',
      m: ['', '............x.x.', '', '............x.xx', '', '............x.x.', '', 'x.x.x.x.x.xxxxxx'],
    },
    parts: [
      ['sub', -12, 0.7, 'root', '0 - - . . 0 . 0'],
      [
        'pluck',
        12,
        0.75,
        'lead',
        '0 . 2 3 4 . 3 2 0 . . . 4 . 5 . | 4 - - . 3 . 2 . 0 - - . . . . . | 3 . 5 6 7 . 6 5 3 . . . 7 . 8 . | 7 - - . 4 . 2 . 0 - - . . . . . | 5 . 7 9 10 . 9 7 5 . . . 9 . 7 . | 5 - - . 7 . 9 . 10 - - . . . . . | 11 . 10 9 8 . 6 . 4 . 6 . 8 . 6 . | 4 - - - 6 - - - 8 - - - 6 - - -',
      ],
      ['pad', 0, 0.35, 'chord', 'x - - - - - - -'],
    ],
    intro: [
      ['pad', -12, 0.55, 'chord', 'x - - - - - - -'],
      [
        'pluck',
        12,
        0.4,
        'lead',
        '0 . . . . . . . 4 . . . . . . . | . . . . 5 . . . . . . . . . . . | 0 . . . . . . . 3 . . . . . . . | . . . . 2 . . . . . . . . . . .',
      ],
    ],
    introDrums: { t: 'x.........x.....' },
  },

  wizard: {
    name: 'Spellbound',
    bpm: 108,
    root: 57,
    scale: 'dorian',
    chords: [0, 3, 0, 3, 2, 6, 4, 4],
    drums: {
      k: 'x.......x.x.....',
      s: '....x.......x...',
      h: 'x.x.x.x.x.x.x.x.',
      x: ['x...............', '', '', '', 'x...............', '', '', ''],
    },
    parts: [
      ['bass', -24, 0.5, 'root', '0 . . 0 . . 0 .'],
      ['pad', 0, 0.45, 'chord', 'x - - - - - - -'],
      ['bell', 24, 0.3, 'arp', '0 1 2 3 2 1 0 1 2 3 2 1 0 1 2 1'],
      [
        'brass',
        12,
        0.5,
        'lead',
        '4 - - - 3 2 0 - | 5 - - - 4 3 - - | 7 - - - 6 5 4 - | 5 - 6 - 7 - - . | 9 - - - 8 7 6 - | 8 - - - 6 - 5 - | 4 - 5 - 6 - 8 - | 8 - - 7 6 - - .',
      ],
    ],
    intro: [
      ['pad', 0, 0.5, 'chord', 'x - - - - - - -'],
      ['bell', 24, 0.3, 'arp', '0 . 1 . 2 . 3 . 2 . 1 . 2 . 3 .'],
    ],
    introDrums: {},
  },

  viking: {
    name: 'War drums',
    bpm: 92,
    root: 50,
    scale: 'minor',
    chords: [0, 0, 6, 0, 0, 0, 5, 6],
    drums: {
      t: 'x..x..x.x..x..x.',
      m: ['', '............xxxx', '', '........x.xxxxxx', '', '............xxxx', '', '........x.xxxxxx'],
      c: '....x.......x...',
    },
    parts: [
      ['horn', -12, 0.5, 'root', '0 - - - - - 0 -'],
      ['sub', -24, 0.6, 'root', '0 - - 0 - - 0 -'],
      [
        'choir',
        0,
        1.1,
        'lead',
        '0 - - 0 2 - 3 - | 4 - - - 3 - 2 - | 1 - - 1 3 - 4 - | 2 - 1 - 0 - - . | 4 - - 4 5 - 4 - | 7 - - - 6 - 4 - | 5 - - 4 3 - 2 - | 1 - 3 - 0 - - .',
      ],
      [
        'brass',
        12,
        0.3,
        'lead',
        '. . . . . . . . | 4 - - - . . . . | . . . . . . . . | 2 - 1 - 0 - - . | 4 - - 4 5 - 4 - | 7 - - - 6 - 4 - | 5 - - 4 3 - 2 - | 1 - 3 - 0 - - .',
      ],
    ],
    intro: [['horn', -12, 0.45, 'root', '0 - - - - - - - | . . . . . . . .']],
    introDrums: { t: 'x.......x.......', m: '............x.x.' },
  },

  cowboy: {
    name: 'High noon',
    bpm: 112,
    root: 52,
    scale: 'minor',
    chords: [0, 0, 6, 6, 5, 5, 4, 0],
    drums: { k: 'x.......x.......', h: 'x.xxx.xxx.xxx.xx', s: '....x..x....x..x' },
    parts: [
      ['pluck', -12, 0.7, 'root', '0 . . . 4 . . .'],
      ['pluck', 0, 0.42, 'chord', '. . x x . . x x'],
      [
        'whistle',
        24,
        0.45,
        'lead',
        '0 - 4 - - - 3 2 | 4 - - - - - . . | 1 - 3 - - - 2 1 | 3 - - - - - . . | 5 - 4 - 2 - 0 - | 2 - 3 - 4 - 5 - | 4 - - - 3 - 1 - | 0 - - - - - . .',
      ],
      [
        'brass',
        12,
        0.24,
        'lead',
        '. . . . . . . . | . . 0 . 2 . 4 . | . . . . . . . . | . . -1 . 1 . 3 . | . . . . . . . . | . . . . . . . . | 4 - - - 3 - 1 - | 0 - - - - - . .',
      ],
    ],
    intro: [
      ['pluck', -12, 0.6, 'root', '0 . . . 4 . . .'],
      ['whistle', 24, 0.3, 'lead', '4 - - - - - . . | . . . . . . . . | 3 - - - - - . . | . . . . . . . .'],
    ],
    introDrums: { h: 'x...x.x.x...x.x.' },
  },

  fanfare: {
    name: 'Royal fanfare',
    bpm: 104,
    root: 58,
    scale: 'major',
    chords: [0, 3, 0, 4, 5, 3, 4, 0],
    drums: {
      s: 'x..xx.x.x.xxxxxx',
      k: 'x.......x.......',
      t: 'x.......x...x...',
      x: ['x...............', '', '', '', 'x...............', '', '', ''],
    },
    parts: [
      ['tuba', -24, 0.7, 'root', '0 - 0 . 4 - 0 .'],
      ['brass', 0, 0.3, 'chord', 'x . x x x - - .'],
      [
        'brass',
        12,
        0.62,
        'lead',
        '0 . 0 0 4 - - . | 5 . 4 3 5 - - . | 4 . 4 5 7 - - . | 8 - 6 - 4 - - . | 9 . 8 7 5 - 7 - | 5 . 4 3 5 - 3 - | 4 - 6 - 8 - 6 - | 7 - - - - - . .',
      ],
      [
        'bell',
        24,
        0.16,
        'lead',
        '0 . . . 4 . . . | 5 . . . 5 . . . | 4 . . . 7 . . . | 8 . . . 4 . . . | 9 . . . 5 . . . | 5 . . . 5 . . . | 4 . . . 8 . . . | 7 . . . . . . .',
      ],
    ],
    intro: [['pad', -12, 0.35, 'chord', 'x - - - - - - -']],
    introDrums: { s: '........x.xxxxxx', t: 'x...............' },
  },
}
export const TUNES = Object.fromEntries(Object.entries(T).map(([id, t]) => [id, { name: t.name, bpm: t.bpm }]))

const SNARE_ROLL = { fanfare: 0.35 } // a parade snare plays under the tune, not over it

function play(id, bars, drums, parts) {
  const t = T[id]
  const beat = 60 / t.bpm,
    bar = beat * 4
  const n = Math.round(bars * bar * RATE)
  const out = [new Float32Array(n), new Float32Array(n)]
  const scale = SCALES[t.scale]
  const note = (step, up) => hz(t.root + up + scale[((step % 7) + 7) % 7] + 12 * Math.floor(step / 7))
  // Whatever rings past the end carries on at the start, so the loop has no seam.
  const add = (at, b, gain, pan = 0) => {
    const from = Math.round(at * RATE),
      l = gain * (1 - Math.max(0, pan)),
      r = gain * (1 + Math.min(0, pan))
    for (let i = 0, k = ((from % n) + n) % n; i < b.length; i++) {
      out[0][k] += b[i] * l
      out[1][k] += b[i] * r
      if (++k === n) k = 0
    }
  }
  for (const [d, pattern] of Object.entries(drums)) {
    const hit = DRUM[d]()
    for (let b = 0; b < bars; b++) {
      const p = Array.isArray(pattern) ? pattern[b % pattern.length] : pattern
      ;[...p].forEach(
        (c, i) =>
          c === 'x' &&
          add(
            (b + i / 16) * bar,
            hit,
            (i % 4 ? 0.7 : 1) * 0.62 * (d === 's' ? (SNARE_ROLL[id] ?? 1) : 1),
            d === 'h' || d === 'o' ? 0.25 : 0,
          ),
      )
    }
  }
  const made = new Map()
  parts.forEach(([inst, up, gain, role, text], which) => {
    const lines = text.split('|').map((x) => x.trim().split(/\s+/))
    const pan = role === 'chord' ? -0.25 : role === 'arp' ? 0.35 : 0
    for (let b = 0; b < bars; b++) {
      const cells = lines[b % lines.length],
        chord = t.chords[b % 8],
        size = bar / cells.length
      cells.forEach((c, i) => {
        if (c === '.' || c === '-') return
        let len = 1
        while (cells[i + len] === '-') len++
        const steps =
          role === 'chord'
            ? [chord, chord + 2, chord + 4]
            : [role === 'lead' ? +c : role === 'arp' ? chord + [0, 2, 4, 7][+c] : (chord > 3 ? chord - 7 : chord) + +c]
        for (const s of steps) {
          const key = `${inst}${up}${s}/${len * size}`
          if (!made.has(key)) made.set(key, INST[inst](note(s, up), len * size * 0.94))
          add(b * bar + i * size + which * 0.0015, made.get(key), gain * 0.5, pan)
        }
      })
    }
  })
  // One level for every tune, with the peaks rounded off.
  let power = 0
  for (let i = 0; i < n; i += 7) power += out[0][i] ** 2
  const g = 0.17 / Math.sqrt(power / (n / 7) + 1e-9)
  for (const ch of out) for (let i = 0; i < n; i++) ch[i] = Math.tanh(ch[i] * g * 1.1) * 0.9
  return { channels: out, seconds: n / RATE }
}

export function renderTune(id) {
  const t = T[id]
  return {
    bpm: t.bpm,
    beat: 60 / t.bpm,
    intro: play(id, 4, t.introDrums ?? { k: 'x.......x.......', h: '..x...x...x...x.' }, t.intro),
    main: play(id, 8, t.drums, t.parts),
  }
}

// The winner's song: the whole hall joins in. Same recipe, more voices.
export const renderSong = () => {
  T.song ??= { bpm: 100, root: 55, scale: 'major', chords: [0, 4, 5, 3, 0, 4, 3, 0] }
  const lead =
    '4 - - 4 2 - 4 - | 6 - 5 4 4 - - . | 7 - - 7 5 - 4 - | 5 - - - 3 - - . | 4 - - 4 7 - 9 - | 8 - 7 6 4 - - . | 5 - 7 - 6 - 5 - | 4 - - 2 0 - - .'
  return {
    bpm: 100,
    beat: 0.6,
    main: play('song', 8, { t: 'x.......x.......', c: '....x.......x...', k: 'x...x...x...x...' }, [
      ['choir', 0, 1.1, 'lead', lead],
      ['choir', 12, 0.55, 'lead', lead],
      ['brass', 0, 0.2, 'chord', 'x - - - x - - -'],
      ['bass', -24, 0.4, 'root', '0 - 0 0 0 - 0 0'],
    ]),
  }
}
