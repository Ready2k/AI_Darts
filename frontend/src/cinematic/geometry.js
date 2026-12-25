// Shared geometry for the broadcast board: board-mm ↔ SVG pixel space.
export const SIZE = 500
export const C = SIZE / 2
export const SCALE = 1.2 // px per mm — double ring (170mm) lands at r=204px

// Board-mm → percentage position inside the SVG (for zoom transform origins).
export function mmToPct([x, y]) {
  return [((C + x * SCALE) / SIZE) * 100, ((C - y * SCALE) / SIZE) * 100]
}

const ROTS = [-7, 6, 13]   // slight per-dart tilt so three darts don't overlap perfectly
export const dartTilt = (i) => ROTS[i % ROTS.length]

// Game-state darts → what BroadcastBoard draws. Darts without a position
// (scored by keyboard or an older game) are left off the board. `look` draws the
// thrower's own darts; without it they are plain ones in `color`. `picked` is
// set on every dart while one is being corrected, and true for that one.
export function toBoardDarts(turn, color = '#f2e6c6', look) {
  return (turn || []).filter((d) => d.pos).map((d, i) => ({
    id: `d${i}-${Math.round(d.pos[0])}-${Math.round(d.pos[1])}`,
    x: d.pos[0], y: d.pos[1], rot: dartTilt(i), color, look, picked: d.picked,
  }))
}
