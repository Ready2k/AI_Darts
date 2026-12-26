// Who speaks, and how. Two people work the match: the caller (scores, finishes,
// walk-ons) and a commentator with a contrasting voice (everything said about
// the darts). Jibes from phones get voices of their own.

// Every voice of the free Kokoro model that suits the job. `mate` is the
// commentator who sits next to that caller. The ones with a `pack` have every
// score and finish recorded, so they never keep anyone waiting.
export const KOKORO_VOICES = [
  { id: 'bm_george',   label: 'George, the big-match caller', lang: 'en-GB', mate: 'bf_emma', pack: true },
  { id: 'bm_lewis',    label: 'Lewis, deep and steady',       lang: 'en-GB', mate: 'bf_emma', pack: true },
  { id: 'bm_daniel',   label: 'Daniel, crisp',                lang: 'en-GB', mate: 'bf_emma' },
  { id: 'bm_fable',    label: 'Fable, the storyteller',       lang: 'en-GB', mate: 'bf_isabella' },
  { id: 'bf_emma',     label: 'Emma, warm',                   lang: 'en-GB', mate: 'bm_george', pack: true },
  { id: 'bf_isabella', label: 'Isabella, polished',           lang: 'en-GB', mate: 'bm_fable' },
  { id: 'am_fenrir',   label: 'Fenrir, the ring announcer',   lang: 'en-US', mate: 'bf_emma' },
  { id: 'am_michael',  label: 'Michael, relaxed',             lang: 'en-US', mate: 'af_heart' },
  { id: 'af_heart',    label: 'Heart, bright',                lang: 'en-US', mate: 'am_michael' },
]
const PHONE_VOICES = ['am_puck', 'bf_alice', 'bm_lewis', 'af_bella', 'bm_fable', 'af_heart', 'am_fenrir', 'bf_lily']

// `who` is 'caller', 'mate', 'coach', 'fan:<n>' (somebody in the crowd), or
// 'phone:<name>', which always sounds the same for the same person.
export function voiceFor(who, callerId) {
  if (who === 'mate') return KOKORO_VOICES.find((v) => v.id === callerId)?.mate ?? 'bf_emma'
  if (who === 'coach') return callerId === 'bm_lewis' ? 'bm_george' : 'bm_lewis'
  if (who?.startsWith('fan:')) return PHONE_VOICES[Number(who.slice(4)) % PHONE_VOICES.length]
  if (who?.startsWith('phone:')) {
    const others = PHONE_VOICES.filter((v) => v !== callerId)
    const sum = [...who].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7)
    return others[sum % others.length]
  }
  return callerId
}

// How a line is performed. speed: how fast it is read. pitch, hold, grip: see
// shapeVoice.js. loud: 1 is ordinary speech. Bend gently: the further from the
// recording, the more artificial it sounds.
export const DELIVERY = {
  plain:   { speed: 1,    pitch: [1],                     hold: 1,   grip: 0,    loud: 1 },
  low:     { speed: 0.9,  pitch: [0.98, 0.95],            hold: 1,   grip: 0,    loud: 0.9 },
  lift:    { speed: 1,    pitch: [1.03, 1.08, 1.1],       hold: 1.1, grip: 0.15, loud: 1.15 },
  big:     { speed: 0.95, pitch: [1.06, 1.12, 1.18],      hold: 1.3, grip: 0.3,  loud: 1.3 },
  roar:    { speed: 0.85, pitch: [1.08, 1.14, 1.28, 1.32], hold: 1.7, grip: 0.5,  loud: 1.45 },
  tense:   { speed: 0.94, pitch: [1, 1.03, 1.01],         hold: 1,   grip: 0,    loud: 1 },
  warm:    { speed: 1,    pitch: [1.02, 1.01],            hold: 1,   grip: 0,    loud: 0.95 },
  excited: { speed: 1.08, pitch: [1.06, 1.12, 1.08],      hold: 1,   grip: 0.1,  loud: 1.15 },
}

// The caller's energy follows the score.
export const deliveryForScore = (total) => (
  total >= 180 ? 'roar' : total >= 140 ? 'big' : total >= 100 ? 'lift' : total < 30 ? 'low' : 'plain')
