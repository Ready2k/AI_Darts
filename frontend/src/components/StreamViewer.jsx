import { useState, useEffect } from 'react'
import { API_URL, post } from '../config/api'

// Live MJPEG from the backend. Mounting it is what starts that camera worker.
// With `interactive`, mouse and keyboard events are sent back to the worker.
export default function StreamViewer({ scriptName, interactive = false, className = '' }) {
  const [src] = useState(() => `${API_URL}/stream/${scriptName}?t=${Date.now()}`)

  useEffect(() => {
    if (!interactive) return
    const onKey = (e) => {
      // Typing, and pressing a focused button, belong to the page.
      if (e.target.closest?.('input, select') || e.key === 'Escape') return
      if (e.target.closest?.('button') && ['Enter', ' '].includes(e.key)) return
      post(`/event/${scriptName}`, { type: 'keydown', key: e.key })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [scriptName, interactive])

  const mouse = (e, type) => {
    const img = e.currentTarget.querySelector('img')
    if (!interactive || !img) return
    const rect = img.getBoundingClientRect()
    const nw = img.naturalWidth || 960
    const nh = img.naturalHeight || 540
    const scale = Math.min(rect.width / nw, rect.height / nh)
    const ox = (rect.width - nw * scale) / 2
    const oy = (rect.height - nh * scale) / 2
    post(`/event/${scriptName}`, {
      type, x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale,
    })
  }

  return (
    <div className={`flex items-center justify-center bg-pit rounded-md overflow-hidden ${interactive ? 'touch-none' : ''} ${className}`}
      onPointerDown={(e) => mouse(e, 'mousedown')}
      onPointerMove={(e) => e.buttons > 0 && mouse(e, 'mousemove')}
      onPointerUp={(e) => mouse(e, 'mouseup')}>
      <img src={src} alt="Live camera feed" className="w-full h-full object-contain pointer-events-none" />
    </div>
  )
}
