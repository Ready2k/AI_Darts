import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

// Native modal dialog: focus trap, Escape and the backdrop come from the browser.
export default function Dialog({ title, onClose, wide = false, children }) {
  const ref = useRef(null)
  useEffect(() => { if (!ref.current.open) ref.current.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      onClick={(e) => { if (e.target === ref.current) ref.current.close() }}
      className={`m-auto rounded-lg bg-panel text-sisal w-[calc(100vw-32px)] ${wide ? 'max-w-6xl' : 'max-w-2xl'}`}>
      <div className="p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="heading">{title}</h2>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="btn px-0 w-11 bg-transparent">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
