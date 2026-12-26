// The one audio context everything is played through.
let ctx = null

// Browsers only start sound after a click. Until then the context's clock stands
// still, so anything that waits for a sound must not wait on that clock alone.
export function audioContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}
