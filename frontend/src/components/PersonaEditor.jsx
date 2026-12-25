import { useState } from 'react'
import { Trash2, Check } from 'lucide-react'
import Dialog from './Dialog'
import Caricature, { Accessory } from '../art/Caricature'
import {
  VARIANT_IDS, ACCESSORY_IDS, THEME_IDS,
  saveCustomPersona, deleteCustomPersona, isCustomId,
} from '../config/avatars'

const BG_SWATCHES = ['#8aa9d6', '#b48ad6', '#9fd1a8', '#d6a98a', '#6a8dac', '#c49a5a', '#7c3f91', '#4a7a6a', '#d67a7a', '#3a3f55']

// Modal to author/edit a custom persona. `persona` = existing persona to edit
// (custom or a built-in used as a starting template), or null for a fresh one.
// onSave(savedPersona) fires after persist; onClose dismisses.
export default function PersonaEditor({ persona, onSave, onClose }) {
  const editingCustom = persona && isCustomId(persona.id)
  const [name, setName] = useState(persona?.name || '')
  const [variant, setVariant] = useState(persona?.variant || 'pubguy')
  const [bg, setBg] = useState(persona?.bg || BG_SWATCHES[0])
  const [theme, setTheme] = useState(persona?.theme || 'fanfare')
  const [accessories, setAccessories] = useState(persona?.accessories?.length ? persona.accessories : ['darts'])
  const [catchphrase, setCatchphrase] = useState(persona?.catchphrase || '')

  const toggleAccessory = (a) => {
    setAccessories((cur) =>
      cur.includes(a) ? cur.filter((x) => x !== a) : cur.length >= 3 ? cur : [...cur, a],
    )
  }

  const save = () => {
    const saved = saveCustomPersona({
      // Editing a custom keeps its id; editing a built-in template forks a new custom.
      id: editingCustom ? persona.id : undefined,
      name, variant, bg, theme, accessories, catchphrase,
    })
    onSave?.(saved)
  }

  const remove = () => {
    if (editingCustom) { deleteCustomPersona(persona.id); onSave?.(null) }
  }

  const label = 'block text-mute mb-1'

  return (
    <Dialog title={editingCustom ? 'Edit character' : 'New character'} onClose={onClose}>
        <div className="flex flex-col sm:flex-row gap-5">
          {/* Live preview card */}
          <div className="shrink-0 mx-auto sm:mx-0">
            <div className="w-40 rounded-2xl border border-line overflow-hidden" style={{ background: bg }}>
              <Caricature variant={variant} framing="full" className="w-full" />
            </div>
            <div className="text-center mt-2 font-semibold">
              {name || 'Nickname'}
            </div>
            <div className="flex justify-center gap-1.5 mt-2">
              {accessories.map((a) => (
                <span key={a} className="w-7 h-7 rounded-md bg-baize border border-line p-0.5">
                  <Accessory type={a} />
                </span>
              ))}
            </div>
          </div>

          {/* Controls */}
          <div className="flex-1 space-y-4">
            <div>
              <label htmlFor="persona-name" className={label}>Nickname</label>
              <input id="persona-name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)}
                placeholder="e.g. The Hammer" className="field w-full" />
            </div>

            <div>
              <span className={label}>Character</span>
              <div className="flex flex-wrap gap-2 mt-1">
                {VARIANT_IDS.map((v) => (
                  <button key={v} onClick={() => setVariant(v)}
                    className={`w-11 h-11 rounded-lg border overflow-hidden transition-all ${
                      variant === v ? 'border-sisal ring-2 ring-sisal' : 'border-line hover:border-mute'}`}
                    style={{ background: bg }} title={v} aria-label={v} aria-pressed={variant === v}>
                    <Caricature variant={v} framing="bust" className="w-full h-full" />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-4">
              <div className="flex-1">
                <span className={label}>Card colour</span>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {BG_SWATCHES.map((c) => (
                    <button key={c} onClick={() => setBg(c)}
                      className={`w-9 h-9 rounded-md border-2 ${bg === c ? 'border-white' : 'border-transparent'}`}
                      style={{ background: c }} title={c} aria-label={`Colour ${c}`} aria-pressed={bg === c} />
                  ))}
                </div>
              </div>
              <div className="w-32">
                <label htmlFor="persona-theme" className={label}>Walk-on theme</label>
                <select id="persona-theme" value={theme} onChange={(e) => setTheme(e.target.value)} className="field w-full capitalize">
                  {THEME_IDS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div>
              <span className={label}>Accessories (up to 3)</span>
              <div className="flex flex-wrap gap-2 mt-1">
                {ACCESSORY_IDS.map((a) => {
                  const on = accessories.includes(a)
                  return (
                    <button key={a} onClick={() => toggleAccessory(a)}
                      className={`w-11 h-11 rounded-md border p-1 transition-all ${
                        on ? 'border-sisal bg-line' : 'border-line bg-baize hover:border-mute'}`}
                      title={a} aria-label={a} aria-pressed={on}>
                      <Accessory type={a} />
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <label htmlFor="persona-catchphrase" className={label}>Walk-on catchphrase (MC shouts it)</label>
              <input id="persona-catchphrase" value={catchphrase} maxLength={60} onChange={(e) => setCatchphrase(e.target.value)}
                placeholder="e.g. Let's have a look at that!" className="field w-full" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {editingCustom ? (
            <button onClick={remove}
              className="btn bg-transparent">
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button onClick={onClose} className="btn bg-transparent">
              Cancel
            </button>
            <button onClick={save}
              className="btn bg-sisal border-sisal text-ink">
              <Check className="w-3.5 h-3.5" /> Save character
            </button>
          </div>
        </div>
    </Dialog>
  )
}
