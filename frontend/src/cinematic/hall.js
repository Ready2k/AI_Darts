// Everything the arena makes a noise with: the crowd, the walk-on music and the
// effects. All of it is ours: the music is made from notes (tunes.js), the crowd
// was layered from the free Kokoro voices (scripts/make_crowd.py). The voices of
// the caller and the commentator are in audio.js, which ducks this under them.
//
// Nothing here waits for a sound to end: the show is timed by the clock, so it
// runs the same with the sound off.
import { audioContext } from './context'
import { RATE } from './tunes'

const LEVEL = 0.75
let c = null
let bus = null
let on = true
let playing = null   // { src, gain, start, beat }: the music
let bed = null       // { gain, src }: the crowd's murmur
let bedLevel = 0
const shots = new Set()   // crowd sounds playing now
const files = new Map()
const tunes = new Map()

// How long the room rings, how good its speakers are, whose voices are in it
// (`clips`). In the front room the music comes out of a phone. See rooms.js.
let room = { room: 1.9, wet: 0.5, boom: 1, low: 18000, high: 20, clips: '', murmur: 1 }

function start() {
  c = audioContext()
  if (!c || bus) return !!c
  const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g }
  const safe = c.createDynamicsCompressor()
  safe.threshold.value = -8; safe.ratio.value = 8; safe.attack.value = 0.003
  safe.connect(c.destination)
  const master = gain(on ? LEVEL : 0, safe)
  const duck = gain(1, master)
  const music = gain(0.62, duck)
  const tune = gain(1)
  const low = c.createBiquadFilter(), high = c.createBiquadFilter()
  low.type = 'lowpass'; high.type = 'highpass'
  tune.connect(high).connect(low).connect(music)
  // Music comes out of the hall's speakers: a short, soft echo off the walls.
  const echo = c.createConvolver(), wet = gain(0.35, duck)
  music.connect(echo).connect(wet)
  bus = { master, duck, tune, crowd: gain(1, master), echo, wet, low, high }
  furnish()
  return true
}

function furnish() {
  const n = Math.max(200, Math.round(c.sampleRate * room.room)), ir = c.createBuffer(2, n, c.sampleRate)
  for (const ch of [0, 1]) {
    const d = ir.getChannelData(ch)
    let soft = 0
    for (let i = 0; i < n; i++) { soft += ((Math.random() * 2 - 1) - soft) * 0.35; d[i] = soft * Math.exp((-i / n) * 6) }
  }
  bus.echo.buffer = ir
  bus.wet.gain.value = room.wet * 0.75
  bus.low.frequency.value = Math.min(room.low, c.sampleRate / 2.1)
  bus.high.frequency.value = room.high
}

export function setRoom(next) {
  if (next === room) return
  room = next
  if (bus) furnish()
  if (bed) { const level = bedLevel; stopBed(); murmur(level) }
}

export function setOn(v) {
  on = v
  bus?.master.gain.setTargetAtTime(v ? LEVEL : 0, c.currentTime, 0.05)
}

const quiet = () => !start()
const stopNode = (src, at) => { try { src?.stop(at) } catch { /* already over */ } }

// ── The crowd ───────────────────────────────────────────────────────────────
function load(name) {
  const key = name + room.clips
  if (!files.has(key)) files.set(key, fetch(`/hall/${key}.mp3`)
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer() })
    .then((bytes) => c.decodeAudioData(bytes))
    .catch(() => { files.delete(key); return null }))
  return files.get(key)
}
export const ready = (...names) => (quiet() ? Promise.resolve() : Promise.all(names.map(load)))

function shoot(buffer, level) {
  const src = c.createBufferSource(), g = c.createGain()
  src.buffer = buffer
  g.gain.value = level * (room.hall ?? 1)
  src.connect(g).connect(bus.crowd)
  src.start()
  shots.add(src)
  src.onended = () => shots.delete(src)
}

// roar | cheer | applause | ooh | aww | hey. `still()` says whether it is still
// wanted once it has loaded.
export async function shout(name, level = 1, still = () => true) {
  if (quiet()) return
  const buffer = await load(name)
  if (buffer && on && still()) shoot(buffer, level)
}

function stopBed() {
  if (!bed) return
  stopNode(bed.src)
  bed.gain.disconnect()
  bed = null
}

// The talk in the room, from 0 to 1.
export async function murmur(level) {
  bedLevel = level
  if (quiet()) return
  if (!bed) {
    const mine = bed = { gain: c.createGain(), src: null }
    mine.gain.gain.value = 0
    mine.gain.connect(bus.crowd)
    const buffer = await load('murmur')
    if (bed !== mine) return
    if (buffer) {
      const src = c.createBufferSource()
      src.buffer = buffer
      src.loop = true
      src.loopStart = 0.06   // mp3 adds a breath of silence at each end
      src.loopEnd = buffer.duration - 0.06
      src.connect(mine.gain)
      src.start()
      mine.src = src
    }
  }
  bed.gain.gain.setTargetAtTime(bedLevel * room.murmur, c.currentTime, 0.35)
}

// Whether there is a crowd in the hall.
export const isOpen = () => !!bed

// "Sam!" clap clap, four times over: the crowd shouting a name. `clips` is the
// name in a few voices, from sound.voices(). Lasts CHANT_SECS.
const CHANT_BEAT = 60 / 104
export const CHANT_SECS = CHANT_BEAT * 16
export function chant(clips) {
  if (quiet() || !on || !clips.length) return
  const people = { _home: 8, _club: 20 }[room.clips] ?? 34
  const rate = clips[0].rate, n = Math.round(rate * (CHANT_SECS + 0.6))
  const buffer = c.createBuffer(2, n, rate), out = [buffer.getChannelData(0), buffer.getChannelData(1)]
  const add = (samples, at, level, pan) => {
    const from = Math.max(0, Math.round(at * rate))
    for (let i = 0; i < samples.length && from + i < n; i++) {
      out[0][from + i] += samples[i] * level * (1 - pan) / 2
      out[1][from + i] += samples[i] * level * (1 + pan) / 2
    }
  }
  const loud = (pcm) => { let sum = 0; for (const x of pcm) sum += x * x; return 0.1 / (Math.sqrt(sum / pcm.length) + 1e-6) }
  // Each person is one of the voices, a little higher or lower.
  const crowd = Array.from({ length: people }, (_, i) => {
    const { pcm } = clips[i % clips.length], step = 0.9 + Math.random() * 0.28
    const mine = new Float32Array(Math.floor((pcm.length - 1) / step)), level = loud(pcm)
    for (let k = 0; k < mine.length; k++) { const x = k * step, j = Math.floor(x); mine[k] = (pcm[j] + (pcm[j + 1] - pcm[j]) * (x - j)) * level }
    return { mine, pan: Math.random() * 1.6 - 0.8, level: 0.3 + Math.random() * 0.4 }
  })
  const clap = Float32Array.from({ length: Math.round(rate * 0.05) }, (_, i) => (Math.random() * 2 - 1) * Math.exp((-i / rate) * 95))
  for (let rep = 0; rep < 4; rep++) {
    const at = rep * 4 * CHANT_BEAT
    for (const p of crowd) add(p.mine, at + 0.02 + Math.random() * 0.07, p.level * (0.75 + rep * 0.12), p.pan)
    for (const hit of [2, 3]) for (const p of crowd) add(clap, at + hit * CHANT_BEAT + Math.random() * 0.05, 0.05, p.pan)
  }
  const scale = 0.55 / Math.sqrt(people / 8)
  for (const ch of out) for (let i = 0; i < n; i++) ch[i] = Math.tanh(ch[i] * scale)
  shoot(buffer, 1)
}

// ── The music ───────────────────────────────────────────────────────────────
let worker = null
function makeTune(id) {
  worker ??= new Worker(new URL('./tunes.worker.js', import.meta.url), { type: 'module' })
  return new Promise((resolve) => {
    const hear = ({ data }) => { if (data.id === id) { worker.removeEventListener('message', hear); resolve(data) } }
    worker.addEventListener('message', hear)
    worker.postMessage({ id })
  })
}
// A walk-on tune, or 'song', the crowd's own for the winner.
export function loadTune(id) {
  if (quiet()) return Promise.resolve(null)
  if (!tunes.has(id)) tunes.set(id, makeTune(id).then(({ beat, intro, main }) => {
    const buffer = (channels) => {
      const b = c.createBuffer(2, channels[0].length, RATE)
      channels.forEach((ch, i) => b.copyToChannel(ch, i))
      return b
    }
    return { beat, intro: intro && buffer(intro), main: buffer(main) }
  }))
  return tunes.get(id)
}

function put(buffer, beat, at, level) {
  const src = c.createBufferSource(), gain = c.createGain()
  src.buffer = buffer
  src.loop = true
  gain.gain.value = level
  src.connect(gain).connect(bus.tune)
  src.start(at)
  if (playing) { playing.gain.gain.setTargetAtTime(0, at, 0.03); stopNode(playing.src, at + 0.3) }
  playing = { src, gain, start: at, beat }
}
// The bars that wait under the announcer.
export async function waitFor(id, still = () => true) {
  const tune = await loadTune(id)
  if (tune?.intro && still()) put(tune.intro, tune.beat, c.currentTime + 0.05, 0.5)
}
// The tune proper, on the next beat, or at once. Gives how long until it lands, in ms.
export async function drop(id, still = () => true, atOnce = false) {
  const tune = await loadTune(id)
  if (!tune || !still()) return 0
  const now = c.currentTime + 0.05
  const at = playing && !atOnce ? playing.start + Math.ceil((now - playing.start) / playing.beat) * playing.beat : now
  put(tune.main, tune.beat, at, 1)
  return (at - c.currentTime) * 1000
}
export function fade(sec = 1.5) {
  if (!playing) return
  const { src, gain } = playing
  gain.gain.setTargetAtTime(0, c.currentTime, sec / 3)
  stopNode(src, c.currentTime + sec * 1.6)
  playing = null
}
// Beats since the music began, for everything that moves in time with it.
export const beat = () => (playing && c.state === 'running'
  ? Math.max(0, (c.currentTime - playing.start) / playing.beat) : performance.now() / 560)

// Room for a voice that lasts `sec`.
export function duck(sec) {
  if (!bus) return
  const g = bus.duck.gain, t = c.currentTime
  g.cancelScheduledValues(t)
  g.setTargetAtTime(0.42, t, 0.08)
  g.setTargetAtTime(1, t + sec - 0.05, 0.18)
}
export function dip(level, sec = 0.3) {
  if (!bus) return
  bus.duck.gain.cancelScheduledValues(c.currentTime)
  bus.duck.gain.setTargetAtTime(level, c.currentTime, sec)
}

// Cut the crowd's shouts off; the murmur and the music have their own controls.
export function hush() {
  for (const src of shots) stopNode(src)
  shots.clear()
  if (bus) dip(1, 0.1)
}
export function stop() {
  hush()
  fade(0.3)
  bedLevel = 0
  stopBed()
}

// ── Effects ─────────────────────────────────────────────────────────────────
function tone(type, from, to, at, len, level) {
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(from, at)
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + len * 0.7)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(level, at + 0.012)
  g.gain.exponentialRampToValueAtTime(0.001, at + len)
  o.connect(g).connect(bus.crowd)
  o.start(at)
  o.stop(at + len + 0.05)
}
// A dart landing on a hard floor.
export function tink() {
  if (quiet()) return
  for (const [d, f] of [[0, 2900], [0.09, 3300], [0.16, 2700]]) tone('triangle', f, f, c.currentTime + d, 0.12, 0.28 / (1 + d * 12))
}
export function heart() {
  if (quiet()) return
  tone('sine', 68, 38, c.currentTime, 0.22, 0.8)
  tone('sine', 68, 38, c.currentTime + 0.24, 0.22, 0.5)
}
export function thud() { if (!quiet()) tone('sine', 170, 48, c.currentTime, 0.16, 0.8) }
export function boom(level = 1) {
  if (quiet()) return
  const t = c.currentTime, loud = level * room.boom
  tone('sine', 95, 28, t, 1, 0.9 * loud)
  const src = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / d.length) * 7)
  const f = c.createBiquadFilter(), g = c.createGain()
  f.type = 'lowpass'; f.frequency.value = 900
  g.gain.value = 0.5 * loud
  src.buffer = b
  src.connect(f).connect(g).connect(bus.crowd)
  src.start(t)
}

// ── The demo's simpler crowd ────────────────────────────────────────────────
export const crowd = {
  start() { murmur(0.6) },
  stop,
  setIntensity(v) { murmur(v) },
  hush() { murmur(0.1) },
  roar(type = 'normal') { shout(type === 'normal' ? 'cheer' : 'roar', 0.9) },
  async sing() { await drop('song', () => true, true); setTimeout(() => fade(3), 9000) },
}
