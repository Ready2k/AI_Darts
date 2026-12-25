import { useCallback, useEffect, useRef, useState } from 'react'

// Standard dartboard order around the wheel (clockwise from the top).
export const WHEEL = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
export const SEG = 360 / WHEEL.length     // 18°
export const SPIN_MS = 3500

// Where the wheel stands. `roll(number, onLanded)` turns it to a number.
export function useWheel() {
  const [rot, setRot] = useState(0)
  const [rolling, setRolling] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const roll = useCallback((number, onLanded) => {
    // Bring the number under the left-pointing needle (270° clockwise).
    const desired = 270 - WHEEL.indexOf(number) * SEG
    const jitter = Math.random() * 10 - 5            // ±5° (inside the wedge)
    setRot((cur) => cur + 360 * 4 + (((desired - cur) % 360) + 360) % 360 + jitter)
    setRolling(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { setRolling(false); onLanded() }, SPIN_MS)
  }, [])
  return { rot, rolling, roll }
}
