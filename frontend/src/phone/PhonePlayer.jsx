import { useState } from 'react'
import { Pencil, Shuffle } from 'lucide-react'
import Caricature from '../art/Caricature'
import Avatar from '../components/Avatar'
import PersonaEditor from '../components/PersonaEditor'
import { AVATARS, getAvatar } from '../config/avatars'
import { randomLook } from '../config/looks'
import { useAsk } from './useAsk'

const presets = AVATARS.filter((a) => !a.isNemesis)
const draftOf = ({ name, look, bg, theme, catchphrase }) => ({ name, look, bg, theme, catchphrase })

export default function PhonePlayer({ ask, name, avatars, onLeave }) {
  const { busy, error, send } = useAsk(ask)
  const [editing, setEditing] = useState(false)
  const persona = getAvatar(avatars[name])
  const wear = (next) => { send('character', draftOf(next)) }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg overflow-hidden" style={{ background: persona.bg }}>
        <Caricature look={persona.look} pose="idle" className="block w-full h-[36dvh] pt-3" />
        <div className="bg-sisal text-ink px-4 py-3">
          <h1 className="heading">{name}</h1>
          <p className="text-dim">{persona.name}{persona.catchphrase ? `: “${persona.catchphrase}”` : ''}</p>
        </div>
      </div>
      <button type="button" className="btn-go" onClick={() => setEditing(true)}><Pencil className="w-5 h-5" /> Change my player</button>
      <button type="button" className="btn" disabled={busy} onClick={() => wear({ ...persona, look: randomLook() })}><Shuffle className="w-4 h-4" /> Surprise me</button>
      {error && <p role="alert" className="font-semibold">{error}</p>}
      <section>
        <h2 className="heading mb-2">Or start from one of these</h2>
        <div className="grid grid-cols-3 gap-2">
          {presets.map((p) => (
            <button key={p.id} type="button" disabled={busy} onClick={() => wear(p)}
              className="flex flex-col items-center gap-1.5 rounded-md border border-line p-2 font-semibold text-[15px] leading-tight">
              <Avatar id={p.id} className="w-14 h-14" />{p.name}
            </button>
          ))}
        </div>
      </section>
      <button type="button" className="btn bg-transparent mt-4" onClick={onLeave}>Leave the game</button>
      {editing && <PersonaEditor persona={persona} save={draftOf} onClose={() => setEditing(false)} onSave={(draft) => { wear(draft); setEditing(false) }} />}
    </div>
  )
}
