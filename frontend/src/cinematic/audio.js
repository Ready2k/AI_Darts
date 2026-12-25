// Demo sound design: WebAudio-synthesised dart thuds / whooshes / crowd swells,
// plus SpeechSynthesis for the referee and MC. No audio assets needed.
// Kokoro in-browser neural TTS is the primary speech backend unless one of this
// computer's own voices is selected; speechSynthesis is the fallback.

import { shapeVoice } from './shapeVoice'
import { DELIVERY, KOKORO_VOICES, voiceFor } from './voices'

let ctx = null
let noiseBuf = null
let enabled = true

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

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

// ── Crowd ambience bed ───────────────────────────────────────────────────────
// Real audio crowd bed consisting of two looping layers: crowd-ambient.mp3 (pub murmur)
// and crowd-active.mp3 (louder crowd play-time). We crossfade between them based on
// the intensity (setIntensity). A one-shot crowd-roar.mp3 is triggered on big moments.
//
// MEMORY: the two beds are long (76s and 198s) and `decodeAudioData` expands an
// mp3 to float32 PCM — 27 MB and 70 MB respectively, ~97 MB resident for two
// files that are 6.6 MB on disk. That is the single largest allocation in the
// tab and it made the cinematic UI marginal on 3–4 GB tablets. So the beds are
// STREAMED through <audio> + MediaElementAudioSourceNode, which the browser
// pulls progressively and never holds as full PCM. Gain/crossfade/looping all
// behave identically; the only thing a media element can't do is the
// playbackRate layering used for the one-shots below, which is why roar/chant
// stay as decoded AudioBuffers.
const BED_SRC = {
  ambient: '/crowd-ambient.mp3?v=2',
  active:  '/crowd-active.mp3?v=2',
}

// One-shots, decoded to AudioBuffer (they're pitch-shifted and layered).
// Loaded lazily on first use rather than eagerly at match start: `chant` in
// particular only fires on a nine-darter, so most matches never pay its 7 MB.
const ONESHOT_SRC = {
  roar:  '/crowd-roar.mp3?v=2',
  chant: '/Nine_Dart_Looped_End.mp3?v=2',
}

const crowdState = {
  running: false,
  base: 0.45,       // current resting intensity (0..1)

  // Audio nodes
  ambientGain: null,
  activeGain: null,
  masterGain: null,
}

// Streamed beds: { el, node, gain } per key, created once and reused across
// start/stop. A media element may only be passed to createMediaElementSource
// ONCE — a second call on the same element throws — so these are cached rather
// than rebuilt each start.
const _beds = {}

// Lazily-decoded one-shot buffers, plus in-flight promises so concurrent
// callers share a single fetch+decode.
const _oneshots = {}
const _oneshotLoads = {}

let _clinkInterval = null

function playGlassClink(t) {
  const c = ac(); if (!c) return
  try {
    const osc1 = c.createOscillator()
    const osc2 = c.createOscillator()
    const gain = c.createGain()
    
    osc1.type = 'sine'
    const f1 = 2500 + Math.random() * 900
    const f2 = f1 * 1.14
    osc1.frequency.setValueAtTime(f1, t)
    osc2.frequency.setValueAtTime(f2, t)
    
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.01, t + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
    
    osc1.connect(gain)
    osc2.connect(gain)
    gain.connect(c.destination)
    
    osc1.start(t)
    osc2.start(t)
    osc1.stop(t + 0.25)
    osc2.stop(t + 0.25)
  } catch {
    // no-op
  }
}

/**
 * Get (creating on first call) the streamed <audio> bed for `key`.
 * Returns { el, node, gain } or null if audio isn't available.
 */
function bed(key) {
  const c = ac()
  if (!c) return null
  if (_beds[key]) return _beds[key]

  try {
    const el = document.createElement('audio')
    el.src = BED_SRC[key]
    el.loop = true
    el.preload = 'auto'
    el.crossOrigin = 'anonymous'
    // Keep it out of the document; it's only an audio source for the graph.
    el.style.display = 'none'

    const node = c.createMediaElementSource(el)
    const gain = c.createGain()
    gain.gain.value = 0
    node.connect(gain)

    _beds[key] = { el, node, gain }
    return _beds[key]
  } catch (err) {
    console.error(`Crowd: failed to create streamed bed "${key}":`, err)
    return null
  }
}

/**
 * Lazily fetch + decode a one-shot into an AudioBuffer, memoised.
 * Concurrent callers share one in-flight load; a failed load is not cached,
 * so a later call retries.
 */
function loadOneshot(key) {
  if (_oneshots[key]) return Promise.resolve(_oneshots[key])
  if (!_oneshotLoads[key]) {
    _oneshotLoads[key] = fetchAudioBuffer(ONESHOT_SRC[key]).then((buf) => {
      if (buf) _oneshots[key] = buf
      else delete _oneshotLoads[key]
      return buf
    })
  }
  return _oneshotLoads[key]
}

async function fetchAudioBuffer(url) {
  const c = ac()
  if (!c) return null
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`)
    const arrayBuffer = await response.arrayBuffer()
    return await c.decodeAudioData(arrayBuffer)
  } catch (err) {
    console.error(`Failed to load audio buffer from ${url}:`, err)
    return null
  }
}

function updateCrossfade(t, duration = 0.6) {
  if (!crowdState.running) return
  const c = ac(); if (!c) return
  
  const v = crowdState.base
  
  // Equal-power crossfade curves
  const ambientVol = Math.cos(v * Math.PI / 2)
  const activeVol = Math.sin(v * Math.PI / 2)
  
  // Scale to appropriate background bed volumes (max 0.08)
  const maxBedVolume = 0.08
  const targetAmbient = ambientVol * maxBedVolume
  const targetActive = activeVol * maxBedVolume

  if (crowdState.ambientGain) {
    const g = crowdState.ambientGain.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(targetAmbient, t + duration)
  }

  if (crowdState.activeGain) {
    const g = crowdState.activeGain.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(targetActive, t + duration)
  }

  if (crowdState.masterGain) {
    const g = crowdState.masterGain.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(1.0, t + duration)
  }
}

export const crowd = {
  async start() {
    if (!enabled) return
    if (crowdState.running) return
    crowdState.running = true
    console.log("Crowd: start() called.")

    const c = ac(); if (!c) return

    const t = c.currentTime
    console.log("Crowd: starting audio sources...")

    // Create master gain for the background bed
    crowdState.masterGain = c.createGain()
    crowdState.masterGain.gain.setValueAtTime(0, t)
    crowdState.masterGain.gain.linearRampToValueAtTime(1, t + 1.2)
    crowdState.masterGain.connect(c.destination)

    // Streamed beds: playback starts as soon as enough has buffered, so there's
    // no up-front decode to wait on. play() is a promise and can reject if the
    // autoplay gate hasn't been cleared — non-fatal, the bed just stays silent.
    const ambient = bed('ambient')
    if (ambient) {
      crowdState.ambientGain = ambient.gain
      ambient.gain.connect(crowdState.masterGain)
      ambient.el.play().catch((err) =>
        console.warn("Crowd: ambient bed blocked from playing:", err))
    }

    const active = bed('active')
    if (active) {
      crowdState.activeGain = active.gain
      active.gain.connect(crowdState.masterGain)
      active.el.play().catch((err) =>
        console.warn("Crowd: active bed blocked from playing:", err))
    }

    updateCrossfade(t)

    // Start random background glass clinks for pub atmosphere
    if (_clinkInterval) clearInterval(_clinkInterval)
    _clinkInterval = setInterval(() => {
      if (!crowdState.running) return
      if (Math.random() < 0.35) {
        const timeOffset = Math.random() * 2.0
        const ctx_ = ac()
        if (ctx_) playGlassClink(ctx_.currentTime + timeOffset)
      }
    }, 7000)
  },

  stop() {
    console.log("Crowd: stop() called.")
    crowdState.running = false
    const c = ctx
    const t = c ? c.currentTime : 0

    if (_clinkInterval) {
      clearInterval(_clinkInterval)
      _clinkInterval = null
    }

    // Pause (don't tear down) the streamed beds — the element + its
    // MediaElementAudioSourceNode are reused on the next start(), and the
    // browser keeps the buffered audio rather than refetching it.
    const pauseBeds = () => {
      for (const key of Object.keys(BED_SRC)) {
        const b = _beds[key]
        if (!b) continue
        try { b.el.pause(); b.el.currentTime = 0 } catch { /* not ready yet */ }
        try { b.gain.disconnect() } catch { /* already disconnected */ }
      }
    }

    if (c && crowdState.masterGain) {
      try {
        crowdState.masterGain.gain.cancelScheduledValues(t)
        crowdState.masterGain.gain.setValueAtTime(crowdState.masterGain.gain.value, t)
        crowdState.masterGain.gain.linearRampToValueAtTime(0.0001, t + 0.3)
        setTimeout(pauseBeds, 350)
      } catch { /* node already disconnected */
        pauseBeds()
      }
    } else {
      pauseBeds()
    }

    crowdState.ambientGain = null
    crowdState.activeGain = null
    crowdState.masterGain = null
  },

  setIntensity(v) {
    crowdState.base = Math.max(0, Math.min(1, v))
    if (!enabled || !crowdState.running) return
    const c = ac(); if (!c) return
    updateCrossfade(c.currentTime, 0.6)
  },

  hush() {
    if (!enabled || !crowdState.running || !crowdState.masterGain) return
    const c = ac(); if (!c) return
    const t = c.currentTime
    const g = crowdState.masterGain.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value, t)
    g.linearRampToValueAtTime(0.05, t + 0.5) // fade bed down to 5% volume
  },

  roar(type = 'normal') {
    console.log(`Crowd: roar(${type}) triggered. running:`, crowdState.running, "enabled:", enabled)
    if (!enabled || !crowdState.running) return
    // Lazily decoded on first roar. Previously this bailed out when the buffer
    // hadn't loaded yet, silently swallowing the roar; now it loads and then
    // plays. Re-check `running` after the await — the phase may have changed.
    loadOneshot('roar').then((buf) => {
      if (buf && enabled && crowdState.running) crowd._playRoar(type, buf)
    })
  },

  _playRoar(type, roarBuffer) {
    const c = ac(); if (!c) return
    const t = c.currentTime

    // Define layers based on the roar type to create a rich, dense crowd sound
    let layers
    if (type === '180') {
      layers = [
        { delay: 0.0, rate: 1.0, gain: 0.35 },
        { delay: 0.08, rate: 1.06, gain: 0.25 }
      ]
    } else if (type === 'nine-darter') {
      layers = [
        { delay: 0.0, rate: 1.0, gain: 0.4 },
        { delay: 0.12, rate: 0.92, gain: 0.3 },   // deep stadium wave
        { delay: 0.25, rate: 1.12, gain: 0.25 }   // ecstatic high-pitched cheer
      ]
    } else if (type === 'win') {
      layers = [
        { delay: 0.0, rate: 1.0, gain: 0.4 },
        { delay: 0.18, rate: 0.95, gain: 0.32 },  // second wave
        { delay: 0.4, rate: 1.05, gain: 0.28 },   // third wave
        { delay: 0.75, rate: 0.88, gain: 0.22 }   // deep stadium rumble/re-swell
      ]
    } else { // 'normal'
      layers = [
        { delay: 0.0, rate: 1.0, gain: 0.28 }
      ]
    }

    // Play each layer
    layers.forEach(layer => {
      try {
        const src = c.createBufferSource()
        src.buffer = roarBuffer
        src.playbackRate.setValueAtTime(layer.rate, t)

        const g = c.createGain()
        g.gain.setValueAtTime(0, t + layer.delay)
        g.gain.linearRampToValueAtTime(layer.gain, t + layer.delay + 0.15)
        
        // Decay envelope depends on type
        let duration = 4.5
        if (type === 'nine-darter') duration = 6.5
        else if (type === 'win') duration = 8.0
        
        g.gain.setValueAtTime(layer.gain, t + layer.delay + duration * 0.3)
        g.gain.exponentialRampToValueAtTime(0.0001, t + layer.delay + duration)

        src.connect(g).connect(c.destination)
        src.start(t + layer.delay)
        src.stop(t + layer.delay + duration + 0.1)
      } catch (err) {
        console.error("Failed to play crowd roar layer:", err)
      }
    })

    // Ensure the bed's masterGain is restored
    if (crowdState.masterGain) {
      const g = crowdState.masterGain.gain
      g.cancelScheduledValues(t)
      g.setValueAtTime(g.value, t)
      g.linearRampToValueAtTime(1.0, t + 0.1)
    }

    // Temporarily boost active bed to blend with the roar
    if (crowdState.activeGain) {
      const g = crowdState.activeGain.gain
      g.cancelScheduledValues(t)
      g.setValueAtTime(g.value, t)
      g.linearRampToValueAtTime(0.12, t + 0.3)
      g.linearRampToValueAtTime(Math.sin(crowdState.base * Math.PI / 2) * 0.08, t + 3.0)
    }
  },

  singChant(type = 'chase-the-sun') {
    console.log(`Crowd: singing chant "${type}" triggered.`)
    if (!enabled) return
    // Fully lazy: the chant only fires on a nine-darter / win, so most matches
    // never fetch or decode it at all.
    loadOneshot('chant').then((buf) => {
      if (buf && enabled) crowd._playChant(type, buf)
    })
  },

  _playChant(type, chantBuffer) {
    const c = ac(); if (!c) return
    const t = c.currentTime

    try {
      const src = c.createBufferSource()
      src.buffer = chantBuffer

      const gainNode = c.createGain()
      // Fade in over 0.3s
      gainNode.gain.setValueAtTime(0, t)
      gainNode.gain.linearRampToValueAtTime(0.35, t + 0.3)

      let playCount = 1
      if (type === 'chase-the-sun' || type === 'nine-darter' || type === 'win') {
        playCount = 2
      }

      const duration = chantBuffer.duration * playCount
      
      // Safe fade-out: start fade-out at 1.0s before the end, but no earlier than t + 0.4s
      const fadeStart = Math.max(0.4, duration - 1.0)
      gainNode.gain.setValueAtTime(0.35, t + fadeStart)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t + duration)

      if (playCount > 1) {
        src.loop = true
        src.start(t)
        src.stop(t + duration)
      } else {
        src.loop = false
        src.start(t)
      }

      src.connect(gainNode).connect(c.destination)
    } catch (err) {
      console.error("Failed to play crowd chant:", err)
    }
  }
}

// ── Walk-on theme stings ─────────────────────────────────────────────────────
// A few sequenced oscillator notes per persona vibe. Synth-only; respects mute.
const THEME_SEQS = {
  // Low horn fifths — Viking warhorn.
  viking: { type: 'sawtooth', gain: 0.18, notes: [
    [98.0, 0, 0.5], [147.0, 0, 0.5], [98.0, 0.55, 0.7], [196.0, 0.55, 0.7],
  ] },
  // Power chord — root + fifth + octave, all at once, gritty.
  rockstar: { type: 'square', gain: 0.12, notes: [
    [110, 0, 0.9], [164.8, 0, 0.9], [220, 0, 0.9], [330, 0.18, 0.7],
  ] },
  // Twangy major triad arpeggio — cowboy.
  cowboy: { type: 'triangle', gain: 0.16, notes: [
    [196, 0, 0.25], [246.9, 0.18, 0.25], [293.7, 0.36, 0.45], [392, 0.6, 0.5],
  ] },
  // Mysterious rising minor — ninja / shadow.
  ninja: { type: 'sine', gain: 0.16, notes: [
    [220, 0, 0.3], [261.6, 0.22, 0.3], [329.6, 0.44, 0.6],
  ] },
  // Shimmering arpeggio up — wizard.
  wizard: { type: 'triangle', gain: 0.14, notes: [
    [261.6, 0, 0.22], [329.6, 0.14, 0.22], [392, 0.28, 0.22], [523.3, 0.42, 0.5],
  ] },
  // Bright synth stab — cyberpunk / neon.
  cyber: { type: 'sawtooth', gain: 0.12, notes: [
    [440, 0, 0.18], [440, 0.2, 0.18], [587.3, 0.4, 0.5], [880, 0.4, 0.5],
  ] },
  // Pubby oompah two-note — the local.
  pub: { type: 'square', gain: 0.13, notes: [
    [130.8, 0, 0.28], [196, 0.3, 0.28], [130.8, 0.6, 0.28], [261.6, 0.6, 0.5],
  ] },
  // Regal trumpet fanfare — default / posh.
  fanfare: { type: 'square', gain: 0.13, notes: [
    [392, 0, 0.18], [392, 0.2, 0.18], [392, 0.4, 0.18], [523.3, 0.6, 0.7], [659.3, 0.6, 0.7],
  ] },
}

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
// shapeVoice() and the hall below turn those into a performance.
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
// Every voice goes through the arena: a little warmth and presence as the voice
// is pushed, evened out like a PA system, with the hall coming back behind it.
let _pa = null

function _paSystem(c) {
  if (_pa) return _pa
  const input = c.createGain()
  const rumble = c.createBiquadFilter()
  rumble.type = 'highpass'; rumble.frequency.value = 90
  const presence = c.createBiquadFilter()
  presence.type = 'peaking'; presence.frequency.value = 2800; presence.Q.value = 0.8; presence.gain.value = 4
  const even = c.createDynamicsCompressor()
  even.threshold.value = -22; even.ratio.value = 4; even.attack.value = 0.004; even.release.value = 0.18
  const out = c.createGain()
  out.gain.value = 0.8   // room for a shout and its echo together
  out.connect(c.destination)
  input.connect(rumble).connect(presence).connect(even).connect(out)

  // A hall made of fading noise, duller the longer it rings.
  const secs = 1.8, buf = c.createBuffer(2, c.sampleRate * secs, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let smooth = 0
    for (let i = 0; i < d.length; i++) {
      const x = i / d.length
      const soft = 0.35 + 0.6 * x
      smooth = smooth * soft + (Math.random() * 2 - 1) * (1 - soft)
      d[i] = smooth * Math.exp(-6 * x)
    }
  }
  const hall = c.createConvolver()
  hall.buffer = buf
  const early = c.createDelay(0.2)
  early.delayTime.value = 0.045
  early.connect(hall).connect(out)
  _pa = { input, hallIn: early }
  return _pa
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

  const push = c.createWaveShaper()
  const k = 1 + how.drive * 3
  push.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(k * (i / 512 - 1)) / Math.tanh(k))
  const level = c.createGain()
  level.gain.value = Math.min(1, Math.max(0, item.volume ?? 1)) * (0.75 + 0.25 * how.drive)
  const back = c.createGain()
  back.gain.value = how.hall
  const pa = _paSystem(c)
  src.connect(push).connect(level).connect(pa.input)
  level.connect(back).connect(pa.hallIn)
  return new Promise((resolve) => {
    _current = src
    src.onended = () => { if (_current === src) _current = null; resolve() }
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
let _turn = 0   // goes up when speech is cut off, so an old line can't move the queue on

function _clearSpeech() {
  _speechQ = []
  _speaking = false
  _turn++
  try { _current?.stop() } catch { /* already over */ }
  _current = null
  try { window.speechSynthesis?.cancel() } catch { /* no-op */ }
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
    _speechQ.shift()
  }
  const item = _speechQ.shift()
  if (!item) return
  const turn = _turn
  _speaking = true
  const neural = _isKokoroVoiceSelected() && !_kokoroError
  // While this one is heard, get the next one ready.
  if (neural && _speechQ[0]) _render(item).then(() => _speechQ[0] && _render(_speechQ[0])).catch(() => {})
  const spoken = neural ? _speakNeural(item, turn) : _speakSystem(item, turn)
  spoken.then(() => {
    if (turn !== _turn) return
    _speaking = false
    _drainSpeech()
  })
}

export const sound = {
  get enabled() { return enabled },
  setEnabled(v) {
    enabled = v
    if (!v) {
      _clearSpeech()
      crowd.stop()      // silence the ambience bed on mute
    }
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

  // Crowd swell — bigger=true for 180s and the game shot.
  cheer(big = false) {
    if (!enabled) return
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

  // Walk-on entrance sting — a few sequenced notes themed to the persona.
  // themeId falls back to a regal fanfare for anything unmapped.
  walkOnTheme(themeId) {
    if (!enabled) return
    const c = ac(); if (!c) return
    const seq = THEME_SEQS[themeId] || THEME_SEQS.fanfare
    const t0 = c.currentTime + 0.02
    seq.notes.forEach(([freq, at, dur]) => {
      const o = c.createOscillator()
      o.type = seq.type
      o.frequency.value = freq
      const g = c.createGain()
      const start = t0 + at
      g.gain.setValueAtTime(0.0001, start)
      g.gain.exponentialRampToValueAtTime(seq.gain, start + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur)
      o.connect(g).connect(c.destination)
      o.start(start); o.stop(start + dur + 0.05)
    })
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
  unsay(tag) { _speechQ = _speechQ.filter((i) => i.tag !== tag) },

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

  stop() {
    _clearSpeech()
    crowd.stop()
  },
}
