// The dartboard in millimetres from the bull, right and up being plus: the same
// numbers as src/dartboard.py.

export const SEGMENTS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
export const FULL = 210      // half the width of PlainBoard with the number ring

// What to aim at for a label, in mm with up as plus: as get_target_coord() in src/ai.py.
export function spotOf(label) {
  if (label === 'DBull') return [0, 0]
  if (label === 'Bull') return [11, 0]
  const angle = (SEGMENTS.indexOf(Number(label.replace(/\D/g, ''))) * Math.PI) / 10
  const r = label[0] === 'T' ? 103 : label[0] === 'D' ? 166 : 134.5
  return [r * Math.sin(angle), r * Math.cos(angle)]
}

// The label of the bed at a spot, or "Miss".
export function bedAt(x, y) {
  const r = Math.hypot(x, y)
  if (r <= 6.35) return 'DBull'
  if (r <= 15.9) return 'Bull'
  if (r > 170) return 'Miss'
  const n = SEGMENTS[Math.floor((((Math.atan2(x, y) * 180) / Math.PI + 369) % 360) / 18) % 20]
  return `${r >= 162 ? 'D' : r >= 99 && r <= 107 ? 'T' : ''}${n}`
}

// Which mm on the board a mouse or touch event is over.
export function eventToMm(event, half = FULL) {
  const box = event.currentTarget.getBoundingClientRect()
  const scale = (2 * half) / box.width
  return [(event.clientX - box.left) * scale - half, half - (event.clientY - box.top) * scale]
}
