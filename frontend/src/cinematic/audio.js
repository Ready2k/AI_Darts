// Dart sounds and everything spoken. The crowd and the walk-on music are in hall.js.
// Kokoro in-browser neural TTS is the primary speech backend unless one of this
// computer's own voices is selected; speechSynthesis is the fallback.

import { audioContext as ac } from './context'
import * as hall from './hall'
import { shapeVoice } from './shapeVoice'
import { DELIVERY, KOKORO_VOICES, voiceFor } from './voices'

let noiseBuf = null
let enabled = true

function noise(c) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  src.buffer = noiseBuf
  return src
}

const plainText = (text) => text.replace(/<[^>]*>/g, '')

// Must be called from a user-gesture call stack (the demo button click).
export function unlockAudio() {
  const c = ac()
  if (c) {
    const b = c.createBuffer(1, 1, c.sampleRate)
    const s = c.createBufferSource()
    s.buffer = b
    s.connect(c.destination)
    s.start(0)
  }
  if (_isKokoroVoiceSelected() && !_kokoroError) _initKokoro()
  if (window.speechSynthesis) {
    selectBestVoice()
    // voices load async in Chrome — pick again once the list is ready
    if (!cachedVoice) {
      window.speechSynthesis.addEventListener('voiceschanged', selectBestVoice, { once: true })
    }
  }
}

let cachedVoice = null

// ── Voice picker helpers ─────────────────────────────────────────────────────
const VOICE_STORAGE_KEY = 'darts_voice_uri'
export const DEFAULT_VOICE = 'kokoro:bm_george'

/** Returns all English voices, en-GB first then other en-* */
export function getAvailableVoices() {
  const all = window.speechSynthesis?.getVoices() || []
  const enGB = all.filter((v) => v.lang === 'en-GB')
  const enOther = all.filter((v) => v.lang?.startsWith('en') && v.lang !== 'en-GB')
  return [...enGB, ...enOther]
}

/** Persist a voice choice and immediately apply it */
export function setSelectedVoice(voiceURI) {
  try { localStorage.setItem(VOICE_STORAGE_KEY, voiceURI) } catch { /* storage blocked */ }
  if (voiceURI?.startsWith('kokoro:')) {
    // Start downloading the model in the background if not already loaded
    _initKokoro()
    return
  }
  cachedVoice = null
  const voices = window.speechSynthesis?.getVoices() || []
  cachedVoice = voices.find((v) => v.voiceURI === voiceURI) ?? null
}

/** The voice picked in Settings; null if none ever was, '' for this computer's best */
export function getSelectedVoiceURI() {
  try { return localStorage.getItem(VOICE_STORAGE_KEY) } catch { return null }
}

// ── Kokoro neural TTS backend ────────────────────────────────────────────────
// The model runs in a worker (kokoro.worker.js) and hands back plain samples;
// shapeVoice() turns those into a performance.
const KOKORO_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX'
let _worker = null
let _kokoroReady = false
let _kokoroError = null
let _kokoroProgressCb = null
let _askId = 0
const _asks = new Map()   // id → { resolve, reject }

export function kokoroStatus() {
  return { ready: _kokoroReady, loading: !!_worker && !_kokoroReady, error: _kokoroError }
}

export function setKokoroProgressCallback(cb) { _kokoroProgressCb = cb }

/**
 * If a Kokoro voice is selected, triggers init (if not already started) and
 * returns a Promise that resolves once the model is ready or has failed.
 */
export async function waitForKokoro() {
  if (_isKokoroVoiceSelected()) await _initKokoro()
}

function _askWorker(message) {
  return new Promise((resolve, reject) => {
    const id = ++_askId
    _asks.set(id, { resolve, reject })
    _worker.postMessage({ ...message, id })
  })
}

let _initPromise = null
function _initKokoro() {
  if (_initPromise) return _initPromise
  _kokoroError = null
  _initPromise = (async () => {
    try {
      _worker = new Worker(new URL('./kokoro.worker.js', import.meta.url), { type: 'module' })
      _worker.onmessage = ({ data }) => {
        if (data.progress != null) { _kokoroProgressCb?.(Math.round(data.progress)); return }
        const ask = _asks.get(data.id)
        _asks.delete(data.id)
        if (data.error) ask?.reject(new Error(data.error))
        else ask?.resolve(data)
      }
      _worker.onerror = (e) => _kokoroFailed(e.message || 'the voice stopped working')
      await _askWorker({ load: KOKORO_MODEL })
      _kokoroReady = true
      _prepareAhead()
    } catch (e) {
      _kokoroFailed(e.message)
    }
  })()
  return _initPromise
}

// From here on the computer's own voice is used, until the person tries again.
function _kokoroFailed(message) {
  console.error('Kokoro failed:', message)
  _kokoroError = message
  _kokoroReady = false
  _worker?.terminate()
  _worker = null
  _initPromise = null
  for (const { reject } of _asks.values()) reject(new Error(message))
  _asks.clear()
}

// ── Kokoro audio cache (memory + IndexedDB) ──────────────────────────────────
// Kokoro output is a pure function of voice + speed + text (pitch unused, volume
// applied at playback), so identical lines need synthesising only once. Cache
// the raw PCM; rebuild a fresh AudioBuffer per playback (buffers are one-shot).
const _CACHE_MAX = 300
const _ttsMem = new Map()   // key → { pcm: Float32Array, rate: <sampling_rate> }

function _cacheKey(voiceId, speed, text) { return `${voiceId}|${speed}|${text}` }

function _cacheGet(key) { return _ttsMem.get(key) || null }

function _cachePut(key, pcm, sampling_rate) {
  if (_ttsMem.has(key)) return
  if (_ttsMem.size >= _CACHE_MAX) {
    const oldest = _ttsMem.keys().next().value   // Map keeps insertion order
    if (oldest !== undefined) _ttsMem.delete(oldest)
  }
  _ttsMem.set(key, { pcm, rate: sampling_rate })
}

// IndexedDB persistence — survives reloads. Every call is try/caught and
// degrades silently (private mode / blocked storage) so it never throws into
// the speech path.
const _IDB_NAME = 'darts_tts'
const _IDB_STORE = 'clips'
let _idbPromise = null

function _idbOpen() {
  if (_idbPromise) return _idbPromise
  _idbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return }
      const req = indexedDB.open(_IDB_NAME, 1)
      req.onupgradeneeded = () => {
        try { req.result.createObjectStore(_IDB_STORE, { keyPath: 'key' }) } catch { /* no-op */ }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch { resolve(null) }
  })
  return _idbPromise
}

async function _idbGet(key) {
  try {
    const db = await _idbOpen(); if (!db) return null
    return await new Promise((resolve) => {
      const tx = db.transaction(_IDB_STORE, 'readonly')
      const req = tx.objectStore(_IDB_STORE).get(key)
      req.onsuccess = () => resolve(req.result || null)
      req.onerror = () => resolve(null)
    })
  } catch { return null }
}

async function _idbPut(key, pcm, sampling_rate) {
  try {
    const db = await _idbOpen(); if (!db) return
    await new Promise((resolve) => {
      const tx = db.transaction(_IDB_STORE, 'readwrite')
      tx.oncomplete = resolve
      tx.onerror = resolve
      tx.onabort = resolve
      tx.objectStore(_IDB_STORE).put({ key, pcm, rate: sampling_rate })
    })
  } catch { /* no-op */ }
}

// Memory first, then IDB; on an IDB hit, hydrate memory so the next lookup is sync.
async function _cacheLookup(key) {
  const mem = _cacheGet(key)
  if (mem) return mem
  const row = await _idbGet(key)
  if (row?.pcm) { _cachePut(key, row.pcm, row.rate); return { pcm: row.pcm, rate: row.rate } }
  return null
}

// ── Playing a line ───────────────────────────────────────────────────────────
// Kept clean on purpose. An echo and a distorting loudness push were tried here
// and made the voice sound cheap, so this only evens out loud and quiet.
let _voiceOut = null

function _voiceChain(c) {
  if (_voiceOut) return _voiceOut
  const rumble = c.createBiquadFilter()
  rumble.type = 'highpass'; rumble.frequency.value = 70
  const even = c.createDynamicsCompressor()
  even.threshold.value = -18; even.ratio.value = 2.5; even.attack.value = 0.01; even.release.value = 0.2
  const out = c.createGain()
  out.gain.value = 0.8   // the loudest voice on a 180 stays under full scale
  rumble.connect(even).connect(out).connect(c.destination)
  _voiceOut = rumble
  return _voiceOut
}

let _current = null   // the voice playing now, so it can be cut off

function _playVoice(clip, item) {
  const c = ac()
  if (!c) return Promise.resolve()
  const how = DELIVERY[item.delivery] ?? DELIVERY.plain
  const bend = Math.min(1.25, Math.max(0.85, item.bend))
  const pcm = shapeVoice(clip.pcm, clip.rate, { ...how, pitch: how.pitch.map((p) => p * bend) })
  const buf = c.createBuffer(1, pcm.length, clip.rate)
  buf.copyToChannel(pcm, 0)
  const src = c.createBufferSource()
  src.buffer = buf

  const level = c.createGain()
  level.gain.value = Math.min(1, Math.max(0, item.volume ?? 1)) * how.loud
  src.connect(level).connect(_voiceChain(c))
  hall.duck(buf.duration)   // the music makes room
  return new Promise((resolve) => {
    _current = src
    const over = () => { clearTimeout(late); if (_current === src) _current = null; resolve() }
    // Until somebody clicks, a browser holds the sound back and it never ends.
    const late = setTimeout(over, buf.duration * 1000 + 1500)
    src.onended = over
    src.start()
  })
}

// What is picked in Settings: 'kokoro:<id>', one of this computer's voices, or
// '' for whichever of this computer's voices sounds best.
const _voiceURI = () => getSelectedVoiceURI() ?? DEFAULT_VOICE
const _callerId = () => _voiceURI().slice(7)
const _isKokoroVoiceSelected = () => _voiceURI().startsWith('kokoro:')

// Scores and finishes are recorded in advance (scripts/make_caller_pack.py):
// making one here takes seconds. A pack is mp3 clips end to end, decoded singly.
const _packs = new Map()   // voice → promise of { index, bytes }, or null if it has none
function _pack(voice) {
  if (!KOKORO_VOICES.find((v) => v.id === voice)?.pack) return Promise.resolve(null)
  if (!_packs.has(voice)) {
    const get = (type) => fetch(`/voices/${voice}.${type}`).then((r) => { if (!r.ok) throw new Error(r.status); return r })
    _packs.set(voice, Promise.all([get('json').then((r) => r.json()), get('bin').then((r) => r.arrayBuffer())])
      .then(([index, bytes]) => ({ index, bytes }))
      .catch((e) => { console.warn(`No recordings for ${voice}:`, e); return null }))
  }
  return _packs.get(voice)
}

async function _fromPack(voice, line) {
  const pack = await _pack(voice)
  const [at, length] = pack?.index[line] ?? []
  if (!length) return null
  try {
    const buf = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(pack.bytes.slice(at, at + length))
    return { pcm: buf.getChannelData(0), rate: buf.sampleRate }
  } catch { return null }
}

// Same line, same voice, same speed: prepared once, then kept.
const _rendering = new Map()
function _render(item) {
  const voice = voiceFor(item.who, _callerId())
  const speed = Math.round(Math.min(1.3, Math.max(0.7, item.speed)) * 100) / 100
  const key = _cacheKey(voice, speed, item.text)
  if (!_rendering.has(key)) {
    _rendering.set(key, (async () => {
      const hit = _cacheGet(key) ?? await _fromPack(voice, `${speed}|${item.text}`) ?? await _cacheLookup(key)
      if (hit) { _cachePut(key, hit.pcm, hit.rate); return hit }
      await _initKokoro()
      if (!_kokoroReady) throw new Error('no voice for this line')
      const { pcm, rate } = await _askWorker({ text: item.text, voice, speed })
      _cachePut(key, pcm, rate)
      _idbPut(key, pcm, rate)   // fire-and-forget write-through
      return { pcm, rate }
    })().finally(() => _rendering.delete(key)))
  }
  return _rendering.get(key)
}

// ── Preparing lines ahead ────────────────────────────────────────────────────
// Only between lines, so a call is never kept waiting by one nobody needs yet.
let _ahead = []
let _preparing = false

async function _prepareAhead() {
  if (_preparing) return
  _preparing = true
  while (_ahead.length && _isKokoroVoiceSelected() && !_kokoroError) {
    if (_speaking) { await new Promise((r) => setTimeout(r, 400)); continue }
    const item = _ahead.shift()
    try { await _render(item) } catch { /* it will be tried again when it is needed */ }
  }
  _preparing = false
}

/**
 * Fire cb once voices are available (handles Chrome's async voiceschanged).
 * If voices are already loaded the callback fires synchronously.
 */
export function onVoicesReady(cb) {
  if (!window.speechSynthesis) return
  const voices = window.speechSynthesis.getVoices()
  if (voices.length) { cb(voices); return }
  window.speechSynthesis.addEventListener('voiceschanged', () => cb(window.speechSynthesis.getVoices()), { once: true })
}

function selectBestVoice() {
  const voices = window.speechSynthesis?.getVoices() || []
  if (!voices.length) return

  // 1. Honour the user's explicit choice stored in localStorage.
  const storedURI = getSelectedVoiceURI()
  if (storedURI) {
    const stored = voices.find((v) => v.voiceURI === storedURI)
    if (stored) { cachedVoice = stored; return }
  }

  cachedVoice =
    // Chrome: online neural UK voices (best quality, authentic accent)
    voices.find((v) => v.name === 'Google UK English Male') ||
    // macOS: Apple Neural Engine — Daniel Enhanced/Premium
    voices.find((v) => v.name.includes('Daniel') && (v.name.includes('Enhanced') || v.name.includes('Premium'))) ||
    // macOS: any en-GB Enhanced/Premium neural voice
    voices.find((v) => v.lang === 'en-GB' && (v.name.includes('Enhanced') || v.name.includes('Premium'))) ||
    // Chrome: female UK neural fallback
    voices.find((v) => v.name === 'Google UK English Female') ||
    // Basic Daniel (macOS/Safari)
    voices.find((v) => v.name === 'Daniel') ||
    // Any en-GB voice
    voices.find((v) => v.lang === 'en-GB') ||
    // Any Enhanced/Premium English voice
    voices.find((v) => v.lang?.startsWith('en') && (v.name.includes('Enhanced') || v.name.includes('Premium'))) ||
    // Chrome US neural
    voices.find((v) => v.name === 'Google US English') ||
    // Any English voice as final fallback
    voices.find((v) => v.lang?.startsWith('en')) ||
    null
}

function pickVoice() {
  if (!cachedVoice) selectBestVoice()
  return cachedVoice
}

// ── Lightweight SSML parser ──────────────────────────────────────────────────
// SpeechSynthesisUtterance doesn't parse SSML natively in browsers, so we do a
// minimal parse: split on <break> tags into separate chained utterances, map
// <prosody> / <emphasis> attributes onto rate/pitch adjustments, and strip all
// remaining tags before passing plain text to the utterance.
//
// Returns Array<{text, rate, pitch, volume, delayBefore}>.
// Each element becomes one queued utterance; delayBefore adds a silent gap.

function parseSSML(raw) {
  if (!raw || !raw.trim().startsWith('<speak>')) {
    // Plain text — return a single segment with no adjustments.
    return [{ text: raw || '', rate: 1, pitch: 1, volume: 1, delayBefore: 0 }]
  }

  // Strip outer <speak>…</speak>
  let src = raw.replace(/^\s*<speak>\s*/i, '').replace(/\s*<\/speak>\s*$/i, '')

  // Split on <break … /> into segments; each segment gets its own utterance
  // with a preceding delay equal to the break time.
  const breakRe = /<break(?:\s+time="(\d+(?:\.\d+)?)(ms|s)")?[^>]*\/>/gi
  const rawSegments = []
  let last = 0
  let m
  breakRe.lastIndex = 0
  while ((m = breakRe.exec(src)) !== null) {
    rawSegments.push({ markup: src.slice(last, m.index), delayBefore: 0 })
    const val = m[1] ? parseFloat(m[1]) : 200
    const unit = m[2] || 'ms'
    const ms = unit === 's' ? val * 1000 : val
    last = m.index + m[0].length
    rawSegments.push({ markup: '', delayBefore: ms })   // silent gap segment
  }
  rawSegments.push({ markup: src.slice(last), delayBefore: 0 })

  // Merge the zero-text gap delay into the next real segment so we don't enqueue
  // empty utterances — just carry the delay forward.
  const merged = []
  let pendingDelay = 0
  for (const seg of rawSegments) {
    if (seg.markup.trim() === '') {
      pendingDelay += seg.delayBefore
    } else {
      merged.push({ markup: seg.markup, delayBefore: pendingDelay + seg.delayBefore })
      pendingDelay = 0
    }
  }
  if (!merged.length) return [{ text: '', rate: 1, pitch: 1, volume: 1, delayBefore: 0 }]

  // For each segment, parse prosody/emphasis and strip tags.
  return merged.map(({ markup, delayBefore }) => {
    let rate = 1, pitch = 1, volume = 1

    // <prosody rate="fast|slow|0.9|…"> → rate multiplier
    const prosodyRateMatch = markup.match(/rate="([^"]+)"/i)
    if (prosodyRateMatch) {
      const rv = prosodyRateMatch[1]
      if (rv === 'fast' || rv === 'x-fast') rate *= 1.25
      else if (rv === 'slow' || rv === 'x-slow') rate *= 0.75
      else if (rv === 'medium') rate *= 1.0
      else { const n = parseFloat(rv); if (!isNaN(n)) rate *= n }
    }

    // <prosody pitch="+2st"|"-1st"|"high"|"low"> → pitch adjust
    const prosodyPitchMatch = markup.match(/pitch="([^"]+)"/i)
    if (prosodyPitchMatch) {
      const pv = prosodyPitchMatch[1]
      if (pv === 'high' || pv === 'x-high') pitch += 0.15
      else if (pv === 'low' || pv === 'x-low') pitch -= 0.15
      else {
        // "+2st" / "-1st" semitone notation → approx 6% per semitone
        const stMatch = pv.match(/^([+-]?\d+(?:\.\d+)?)st$/)
        if (stMatch) pitch += parseFloat(stMatch[1]) * 0.06
        else { const n = parseFloat(pv); if (!isNaN(n)) pitch += n }
      }
    }

    // <prosody volume="loud|soft|…"> → volume
    const prosodyVolMatch = markup.match(/volume="([^"]+)"/i)
    if (prosodyVolMatch) {
      const vv = prosodyVolMatch[1]
      if (vv === 'loud' || vv === 'x-loud') volume = 1.0
      else if (vv === 'soft' || vv === 'x-soft') volume = 0.6
      else { const n = parseFloat(vv); if (!isNaN(n)) volume = Math.min(1, Math.max(0, n)) }
    }

    // <emphasis level="strong|moderate|reduced"> → rate/pitch nudge
    const emphMatch = markup.match(/emphasis[^>]+level="([^"]+)"/i)
    if (emphMatch) {
      const lv = emphMatch[1]
      if (lv === 'strong') { rate *= 0.88; pitch += 0.08 }
      else if (lv === 'moderate') { rate *= 0.94; pitch += 0.04 }
      else if (lv === 'reduced') { rate *= 1.05; pitch -= 0.04 }
    }

    // Strip all remaining XML tags and decode common entities
    const text = markup
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim()

    // Clamp to sensible utterance ranges
    return { text, rate: Math.max(0.5, Math.min(2, rate)), pitch: Math.max(0.5, Math.min(2, pitch)), volume, delayBefore }
  }).filter((s) => s.text.length > 0)
}

// ── Managed speech queue ─────────────────────────────────────────────────────
// One line at a time, chained on its end. *Droppable* commentary that has waited
// too long is skipped, so what's spoken stays in step with what's on screen.
// `priority` lines (walk-on intros, rules, game-shot) always play through.
let _speechQ = []
let _speaking = false
let _saying = null   // the item being spoken
let _turn = 0   // goes up when speech is cut off, so an old line can't move the queue on

function _clearSpeech() {
  const cut = [..._speechQ, _saying]
  _speechQ = []
  _saying = null
  _speaking = false
  _turn++
  try { _current?.stop() } catch { /* already over */ }
  _current = null
  try { window.speechSynthesis?.cancel() } catch { /* no-op */ }
  for (const item of cut) item?.done?.()
}

// A line as queue items, one for each part between <break>s.
function _items(text, { rate = 1, ttl = 3000, priority = false, who = 'caller', delivery = 'plain', tag } = {}) {
  const how = DELIVERY[delivery] ?? DELIVERY.plain
  const now = Date.now()
  return parseSSML(text).map((seg) => ({
    text: seg.text, who, delivery, tag, ttl, t: now, drop: !priority,
    speed: rate * how.speed * seg.rate,
    bend: seg.pitch,
    volume: seg.volume,
    delayBefore: seg.delayBefore,
  }))
}

// A line with a name in it that isn't ready soon is left to this computer's own
// voice, or a droppable one skipped, rather than holding up the calls behind it.
const PATIENCE = 2500, MUST_PLAY_PATIENCE = 6000   // ms
async function _speakNeural(item, turn) {
  const late = new Promise((r) => setTimeout(r, item.delayBefore + (item.drop ? PATIENCE : MUST_PLAY_PATIENCE), null))
  const pause = new Promise((r) => setTimeout(r, item.delayBefore))
  const clip = await Promise.race([Promise.all([_render(item), pause]).then(([c]) => c, () => null), late])
  if (turn !== _turn) return
  if (clip) await _playVoice(clip, item)
  else if (!item.drop) await _speakSystem({ ...item, delayBefore: 0 }, turn)
}

function _speakSystem(item, turn) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) { resolve(); return }
    setTimeout(() => {
      if (turn !== _turn) { resolve(); return }
      const how = DELIVERY[item.delivery] ?? DELIVERY.plain
      const lift = how.pitch.reduce((a, b) => a + b, 0) / how.pitch.length
      const u = new SpeechSynthesisUtterance(item.text)
      const v = pickVoice()
      if (v) u.voice = v
      u.rate = Math.min(2, Math.max(0.5, item.speed))
      // The commentator and the phones are told apart by pitch here.
      const own = item.who === 'caller' ? 0.95 : item.who === 'mate' ? 0.8 : 1.1
      u.pitch = Math.min(2, Math.max(0.5, own * lift * item.bend))
      u.volume = item.volume ?? 1
      // Watchdog: some browsers drop `onend`, which would wedge the queue forever.
      const wd = setTimeout(resolve, Math.min(12000, 700 + item.text.length * 75) + 1500)
      u.onend = u.onerror = () => { clearTimeout(wd); resolve() }
      window.speechSynthesis.speak(u)
    }, item.delayBefore)
  })
}

function _drainSpeech() {
  if (_speaking) return
  const now = Date.now()
  // Skip droppable lines that have aged out — speaking them now would lag play.
  while (_speechQ.length && _speechQ[0].drop && now - _speechQ[0].t > _speechQ[0].ttl) {
    _speechQ.shift().done?.()
  }
  const item = _speechQ.shift()
  if (!item) return
  const turn = _turn
  _speaking = true
  _saying = item
  const neural = _isKokoroVoiceSelected() && !_kokoroError
  // While this one is heard, get the next one ready.
  if (neural && _speechQ[0]) _render(item).then(() => _speechQ[0] && _render(_speechQ[0])).catch(() => {})
  const spoken = neural ? _speakNeural(item, turn) : _speakSystem(item, turn)
  spoken.then(() => {
    if (turn !== _turn) return
    _speaking = false
    _saying = null
    item.done?.()
    _drainSpeech()
  })
}

export const sound = {
  get enabled() { return enabled },
  setEnabled(v) {
    enabled = v
    hall.setOn(v)
    if (!v) _clearSpeech()
  },

  // Dart leaving the hand.
  whoosh() {
    if (!enabled) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    const src = noise(c)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.2
    bp.frequency.setValueAtTime(400, t)
    bp.frequency.exponentialRampToValueAtTime(2400, t + 0.16)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.05)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
    src.connect(bp).connect(g).connect(c.destination)
    src.start(t); src.stop(t + 0.25)
  },

  // Dart hitting sisal.
  thud() {
    if (!enabled) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    const osc = c.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(170, t)
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.1)
    const og = c.createGain()
    og.gain.setValueAtTime(0.55, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.14)
    osc.connect(og).connect(c.destination)
    osc.start(t); osc.stop(t + 0.16)

    const click = noise(c)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 2500
    const cg = c.createGain()
    cg.gain.setValueAtTime(0.18, t)
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.04)
    click.connect(hp).connect(cg).connect(c.destination)
    click.start(t); click.stop(t + 0.05)
  },

  // Crowd swell — bigger=true for 180s and the game shot. In broadcast view the
  // crowd in the hall sees to it.
  cheer(big = false) {
    if (!enabled || hall.isOpen()) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    const dur = big ? 2.6 : 1.4
    const src = noise(c)
    src.loop = true
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(900, t)
    lp.frequency.linearRampToValueAtTime(big ? 2200 : 1400, t + 0.4)
    lp.frequency.linearRampToValueAtTime(700, t + dur)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(big ? 0.4 : 0.18, t + 0.35)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(lp).connect(g).connect(c.destination)
    src.start(t); src.stop(t + dur + 0.1)
  },

  // ── Killer mode SFX ──────────────────────────────────────────────────────

  // Gunshot — a dart being "fired" in Killer.
  gunshot() {
    if (!enabled) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    // crack
    const src = noise(c)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'; hp.frequency.value = 1100
    const g = c.createGain()
    g.gain.setValueAtTime(0.6, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    src.connect(hp).connect(g).connect(c.destination)
    src.start(t); src.stop(t + 0.13)
    // body thump
    const osc = c.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(130, t)
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12)
    const og = c.createGain()
    og.gain.setValueAtTime(0.5, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
    osc.connect(og).connect(c.destination)
    osc.start(t); osc.stop(t + 0.16)
  },

  // Cash register "ka-ching" — a hit that counts toward arming.
  kerching() {
    if (!enabled) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    const ding = (at, f) => {
      const o = c.createOscillator()
      o.type = 'triangle'; o.frequency.value = f
      const g = c.createGain()
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(0.32, at + 0.008)
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.3)
      o.connect(g).connect(c.destination)
      o.start(at); o.stop(at + 0.32)
    }
    ding(t, 1318); ding(t + 0.09, 1760)   // rising two-note ka-ching
  },

  // Slide-rack "chk-chk" + spoken cue when a player becomes armed.
  lockLoad() {
    if (!enabled) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    const click = (at) => {
      const src = noise(c)
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.value = 2700
      const g = c.createGain()
      g.gain.setValueAtTime(0.55, at)
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.05)
      src.connect(bp).connect(g).connect(c.destination)
      src.start(at); src.stop(at + 0.06)
    }
    click(t); click(t + 0.14)
    // The spoken "armed" call is now varied by the commentary bank at the call
    // site (CinematicGame Killer effect); lockLoad() is just the rack SFX.
  },

  // Comedic descending "ouch" — a life knocked off a player.
  ouch() {
    if (!enabled) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(540, t)
    o.frequency.exponentialRampToValueAtTime(170, t + 0.2)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.28, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24)
    o.connect(g).connect(c.destination)
    o.start(t); o.stop(t + 0.26)
  },

  // Decelerating ratchet ticks for the spin-the-wheel number picker.
  _tick(c, at) {
    const src = noise(c)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'; bp.Q.value = 7; bp.frequency.value = 1900
    const g = c.createGain()
    g.gain.setValueAtTime(0.13, at)
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.02)
    src.connect(bp).connect(g).connect(c.destination)
    src.start(at); src.stop(at + 0.025)
  },
  wheelSpin(durationMs = 3400) {
    if (!enabled) return
    const c = ac(); if (!c) return
    const t0 = c.currentTime
    const dur = durationMs / 1000
    let t = 0, gap = 0.028
    while (t < dur) {
      this._tick(c, t0 + t)
      t += gap
      gap *= 1.062            // slow down toward the end
    }
  },
  // Bright bell when the wheel lands.
  ding() {
    if (!enabled) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(880, t)
    o.frequency.exponentialRampToValueAtTime(1320, t + 0.02)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5)
    o.connect(g).connect(c.destination)
    o.start(t); o.stop(t + 0.52)
  },

  // Everything spoken goes through here, one line at a time. `priority: true`
  // marks a must-play line (walk-on intro, rules, game-shot) that is never
  // dropped; `ttl` is how long a droppable line may wait before it's skipped.
  // `who` and `delivery` are explained in voices.js. A new line with a `tag`
  // takes the place of one with the same tag that is still waiting.
  //
  // `text` may be a plain string OR an SSML string wrapped in <speak>…</speak>.
  // SSML <break> tags split the line into several queue items.
  say(text, opts = {}) {
    if (!enabled || !text) return
    if (opts.tag) this.unsay(opts.tag)
    _speechQ.push(..._items(text, opts))
    _drainSpeech()
  },

  // Take back lines that haven't been spoken yet.
  unsay(tag) {
    const gone = _speechQ.filter((i) => i.tag === tag)
    _speechQ = _speechQ.filter((i) => i.tag !== tag)
    for (const item of gone) item.done?.()
  },

  // Say a line and wait until it is over, or was skipped or cut off. With the
  // sound off it takes about as long as saying it would, so a show keeps its pace.
  speak(text, opts = {}) {
    if (!text) return Promise.resolve()
    if (!enabled) return new Promise((r) => setTimeout(r, 350 + plainText(text).length * 60))
    const items = _items(text, opts)
    if (!items.length) return Promise.resolve()
    return new Promise((done) => {
      items.at(-1).done = done
      _speechQ.push(...items)
      _drainSpeech()
    })
  },

  // Settles once a line is ready to be spoken at once, or can't be made at all.
  // The browser's first ever line can take a long time, so never wait for this alone.
  ready(text, opts = {}) {
    if (!enabled || !_isKokoroVoiceSelected() || _kokoroError) return Promise.resolve()
    return Promise.allSettled(_items(text, opts).map(_render))
  },

  // One line in several voices, for a crowd to shout: [{ pcm, rate }], or none
  // if they can't be made.
  async voices(text, whos, opts = {}) {
    if (!enabled || !_isKokoroVoiceSelected() || _kokoroError) return []
    const made = []
    for (const who of whos) try { made.push(await _render(_items(text, { ...opts, who })[0])) } catch { /* fewer voices, then */ }
    return made
  },

  // The commentator's remark about a visit. Held back a moment so the score is
  // called first, and only one a visit: the first asked for wins.
  remark(text, opts = {}) {
    if (!text) return
    const turn = _turn
    setTimeout(() => {
      if (turn !== _turn || _speechQ.some((i) => i.tag === 'remark')) return
      this.say(text, { who: 'mate', ttl: 4500, ...opts, tag: 'remark' })
    }, 150)
  },

  // Get a line ready without speaking it: `soon` puts it ahead of the others.
  prepare(text, { soon = false, ...opts } = {}) {
    if (!enabled || !text) return
    if (soon) _ahead.unshift(..._items(text, opts))
    else _ahead.push(..._items(text, opts))
    _prepareAhead()
  },

  // Cut off the voices. The crowd and the music are hall.js's.
  stop() { _clearSpeech() },
}
