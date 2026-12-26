import { useState } from 'react'
import { Plus, Pencil } from 'lucide-react'
import ArtStylePicker from './ArtStylePicker'
import Avatar from './Avatar'
import Dialog from './Dialog'
import PersonaEditor from './PersonaEditor'
import WalkOnPreview from '../cinematic/WalkOnPreview'
import { getAllPersonas, getAvatar, isCustomId } from '../config/avatars'

// The player's portrait; pressing it opens every persona to choose from.
export default function AvatarPicker({ selectedId, onChange, playerName, kit }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)   // { persona } | null
  const selected = getAvatar(selectedId)

  const onSaved = (saved) => {
    setEditing(null)
    if (saved) onChange(saved.id)
    else onChange(getAllPersonas()[0].id)        // deleted → fall back
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-full"
        aria-label={`Change character for ${playerName || 'player'}, now ${selected.name}`}>
        <Avatar id={selectedId} kit={kit} />
      </button>
      {open && (
        <Dialog title="Choose a character" onClose={() => setOpen(false)}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(6.875rem,1fr))] gap-2">
            {getAllPersonas().map((p) => (
              <button key={p.id} type="button" onClick={() => { onChange(p.id); setOpen(false) }}
                aria-pressed={p.id === selected.id}
                className={`flex flex-col items-center gap-2 p-3 rounded-md border font-semibold leading-tight ${
                  p.id === selected.id ? 'bg-sisal border-sisal text-ink' : 'bg-baize border-line hover:border-mute'}`}>
                <Avatar id={p.id} className="w-16 h-16" />
                {p.name}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="text-mute font-semibold">Drawing style, for everyone</span>
            <ArtStylePicker />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => { setOpen(false); setEditing({ persona: null }) }}>
              <Plus className="w-4 h-4" /> New character
            </button>
            <button type="button" className="btn" onClick={() => { setOpen(false); setEditing({ persona: selected }) }}>
              <Pencil className="w-4 h-4" /> {isCustomId(selected.id) ? `Edit ${selected.name}` : `Copy ${selected.name}`}
            </button>
          </div>
        </Dialog>
      )}
      {editing && (
        <PersonaEditor persona={editing.persona} playerName={playerName} Preview={WalkOnPreview} onSave={onSaved} onClose={() => setEditing(null)} />
      )}
    </>
  )
}
