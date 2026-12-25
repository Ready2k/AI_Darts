// Gives a neural voice some performance. Kokoro reads every line at the same
// level, so this bends the recording afterwards: `pitch` raises or lowers it
// without the chipmunk effect, and `hold` draws out the vowels at the end, for
// "one hundred and eightyyy". `grip` (0 to 1) holds the voice near its middle
// note, so a shout stays up instead of trailing off like speech. It works on plain samples and needs no audio
// hardware (pitch-synchronous overlap-add: cut the voice into single cycles and
// lay them back down closer together, further apart, or more than once).

const HOP = 0.01           // seconds between pitch readings
const LOW = 65, HIGH = 380 // Hz a speaking voice stays within

const at = (points, x) => {
  if (points.length === 1) return points[0]
  const p = Math.min(Math.max(x, 0), 1) * (points.length - 1)
  const i = Math.min(Math.floor(p), points.length - 2)
  return points[i] + (points[i + 1] - points[i]) * (p - i)
}

// Period in samples every HOP seconds, or 0 where there is no clear note.
function readPeriods(pcm, rate) {
  const skip = 3   // a third of the samples is plenty for finding a pitch
  const n = Math.floor(pcm.length / skip)
  const s = new Float32Array(n)
  for (let i = 0; i < n; i++) s[i] = (pcm[i * skip] + pcm[i * skip + 1] + pcm[i * skip + 2]) / 3
  const r = rate / skip
  const min = Math.floor(r / HIGH), max = Math.ceil(r / LOW)
  const size = Math.round(r * 0.03)
  const out = []
  for (let c = 0; c < n; c += r * HOP) {
    const start = Math.round(c - (size + max) / 2)
    if (start < 0 || start + size + max >= n) { out.push(0); continue }
    let e0 = 0
    for (let i = 0; i < size; i++) e0 += s[start + i] ** 2
    if (e0 / size < 1e-4) { out.push(0); continue }
    const score = new Float32Array(max + 1)
    let best = 0
    for (let lag = min; lag <= max; lag++) {
      let sum = 0, e1 = 0
      for (let i = 0; i < size; i++) { const b = s[start + i + lag]; sum += s[start + i] * b; e1 += b * b }
      score[lag] = sum / Math.sqrt(e0 * e1 + 1e-12)
      if (score[lag] > best) best = score[lag]
    }
    if (best < 0.6) { out.push(0); continue }
    // The first strong peak: a longer one is usually the same note counted twice.
    let lag = min
    while (lag < max && !(score[lag] > best * 0.9 && score[lag] >= score[lag + 1])) lag++
    out.push(lag * skip)
  }
  // A single odd reading between two that agree is a mistake.
  return out.map((p, i) => {
    const near = [out[i - 1] ?? p, p, out[i + 1] ?? p].sort((a, b) => a - b)
    return near[1]
  })
}

export function shapeVoice(pcm, rate, { pitch = [1], hold = 1, grip = 0 } = {}) {
  if (hold === 1 && !grip && pitch.every((p) => p === 1)) return pcm
  const periods = readPeriods(pcm, rate)
  const periodAt = (i) => periods[Math.min(periods.length - 1, Math.round(i / rate / HOP))] || 0
  const plain = Math.round(rate * 0.006)

  // One mark per cycle, on its loudest point so neighbouring cycles line up.
  const marks = []
  let pos = 0
  while (pos < pcm.length) {
    const period = periodAt(pos)
    if (period && marks.length) {
      let peak = pos
      for (let i = Math.max(0, Math.round(pos - period * 0.2)); i < Math.min(pcm.length, pos + period * 0.2); i++) {
        if (pcm[i] > pcm[peak]) peak = i
      }
      if (peak > marks[marks.length - 1].i) pos = peak
    }
    marks.push({ i: pos, period: period || plain, voiced: period > 0 })
    pos += period || plain
  }
  const voiced = marks.filter((m) => m.voiced)
  if (!voiced.length) return pcm
  const first = voiced[0].i, last = voiced[voiced.length - 1].i
  const middle = voiced.map((m) => m.period).sort((a, b) => a - b)[voiced.length >> 1]

  const out = new Float32Array(Math.ceil(pcm.length * Math.max(1, hold) + rate))
  let from = 0, to = 0, k = 0
  while (from < pcm.length) {
    while (k < marks.length - 1 && Math.abs(marks[k + 1].i - from) <= Math.abs(marks[k].i - from)) k++
    const { i, period, voiced: sung } = marks[k]
    const x = (from - first) / (last - first || 1)
    const step = sung ? period / Math.min(2, at(pitch, x) * (period / middle) ** grip) : period
    const centre = Math.round(to)
    for (let j = -period + 1; j < period; j++) {
      const src = i + j, dst = centre + j
      if (src < 0 || src >= pcm.length || dst < 0 || dst >= out.length) continue
      out[dst] += pcm[src] * (0.5 + 0.5 * Math.cos((Math.PI * j) / period)) * (step / period)
    }
    to += step
    // Only the last third is held, and only where there is a note to hold.
    from += step / (sung && x > 0.66 ? hold : 1)
  }
  return out.subarray(0, Math.min(out.length, Math.round(to)))
}
