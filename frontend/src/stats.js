// Words and pictures for the detailed stats and the coach. The numbers come
// from src/player_stats.py.

export const longLabel = (label) => (
  label === 'DBull' ? 'bullseye' : label === 'Bull' ? 'outer bull' : label === 'Miss' ? 'off the board'
    : label[0] === 'T' ? `treble ${label.slice(1)}` : label[0] === 'D' ? `double ${label.slice(1)}` : `single ${label}`)
export const capital = (text) => text[0].toUpperCase() + text.slice(1)
export const percent = (part, whole) => (whole ? Math.round((100 * part) / whole) : 0)

// "low and left", or '' when it is too little to mention.
export function direction(dx, dy) {
  const words = []
  if (Math.abs(dy) >= 3) words.push(dy < 0 ? 'low' : 'high')
  if (Math.abs(dx) >= 3) words.push(dx < 0 ? 'left' : 'right')
  return words.join(' and ')
}

const HEAT = [[122, 22, 32], [196, 34, 46], [240, 133, 58], [250, 235, 190]]
export const HEAT_CSS = `linear-gradient(90deg, ${HEAT.map((c) => `rgb(${c})`).join(', ')})`
function heatColour(t) {
  const k = Math.min(2.999, Math.max(0, t) * 3)
  const i = Math.floor(k)
  return HEAT[i].map((c, j) => c + (HEAT[i + 1][j] - c) * (k - i))
}

// Draws an n × n picture as a data URL. `at(i, j)` gives [heat 0..1, opacity 0..1].
function paint(n, at) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const pen = canvas.getContext('2d')
  const image = pen.createImageData(n, n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [heat, opacity] = at(i, j)
      image.data.set([...heatColour(heat), opacity * 255], 4 * (j * n + i))
    }
  }
  pen.putImageData(image, 0, 0)
  return canvas.toDataURL()
}

// Where darts land most: each one spreads a little over its surroundings.
export function heatPicture(darts, half) {
  const step = 3, blur = darts.length > 300 ? 6 : 8, reach = Math.ceil((3 * blur) / step)
  const n = Math.round((2 * half) / step)
  const grid = new Float32Array(n * n)
  for (const [x, y] of darts) {
    const ci = (x + half) / step, cj = (half - y) / step
    for (let j = Math.max(0, Math.floor(cj - reach)); j < Math.min(n, cj + reach); j++) {
      for (let i = Math.max(0, Math.floor(ci - reach)); i < Math.min(n, ci + reach); i++) {
        grid[j * n + i] += Math.exp((-((i + 0.5 - ci) ** 2 + (j + 0.5 - cj) ** 2) * step * step) / (2 * blur * blur))
      }
    }
  }
  const top = grid.reduce((a, b) => Math.max(a, b), 1e-9)
  return paint(n, (i, j) => { const t = grid[j * n + i] / top; return [t, Math.min(0.95, Math.max(0, (t - 0.04) * 4))] })
}

// What each spot is worth if you aim there. Spots off the board are below 0.
export function aimPicture({ grid, low, high }) {
  return paint(grid.length, (i, j) => [(grid[j][i] - low) / (high - low || 1), grid[j][i] < 0 ? 0 : 0.92])
}

// The target in words, for reading from the oche.
export function targetText({ kind, target }) {
  if (!target) return 'Finished'
  if (target.spot) return 'The yellow ring'
  if (kind === 'round') return `Any ${target.label}`
  return capital(longLabel(target.label))
}

// Minutes for the drills still to do.
export const minutesLeft = (session) =>
  session.drills.reduce((sum, d, i) => sum + (session.results[i] ? 0 : d.minutes), 0)
