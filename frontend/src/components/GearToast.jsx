import { useEffect, useState } from 'react'
import { LockOpen, X } from 'lucide-react'
import { earnGear } from '../config/gear'

const LASTS = 7000   // ms

// Watches the game for special gear being earned, and says so.
export default function GearToast({ game }) {
  const [gear, setGear] = useState([])

  // Deferred, like the other game watchers, so a dart's own update paints first.
  useEffect(() => {
    const timer = setTimeout(() => {
      const fresh = earnGear(game)
      if (fresh.length) setGear((shown) => [...shown, ...fresh])
    }, 0)
    return () => clearTimeout(timer)
  }, [game])

  useEffect(() => {
    if (!gear.length) return undefined
    const timer = setTimeout(() => setGear([]), LASTS)
    return () => clearTimeout(timer)
  }, [gear])

  return (
    <div role="status" className="fixed z-50 inset-x-0 bottom-24 flex justify-center px-3 pointer-events-none">
      {gear.length > 0 && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-sisal text-ink border-2 border-ink pl-4 py-2">
          <LockOpen className="w-5 h-5 shrink-0" />
          <p><strong className="font-semibold">Unlocked: {gear.map((g) => g.name).join(', ')}.</strong> Wear it in the character creator.</p>
          <button type="button" onClick={() => setGear([])} aria-label="Dismiss" className="w-11 h-11 grid place-items-center">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  )
}
