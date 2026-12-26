import { useState } from 'react'
import { Check, Lock, Play, Shuffle, Trash2, Undo2 } from 'lucide-react'
import Dialog from './Dialog'
import Caricature, { DartShape } from '../art/Caricature'
import { saveCustomPersona, deleteCustomPersona, isCustomId } from '../config/avatars'
import { useArtStyle } from '../config/artStyle'
import { lockedBy } from '../config/gear'
import { TUNE_FOR, TUNE_NAMES, WALK_ONS, walkOnOf } from '../config/walkons'
import { CARD_COLOURS, COLOURS, LOOKS, PARTS, randomLook, takesPrint, withoutLocked } from '../config/looks'

const TABS = [
  ['Head', ['head', 'skin', 'eyes', 'nose', 'mouth']],
  ['Hair', ['hair', 'hairColour', 'beard']],
  ['Hats and specs', ['hat', 'hatColour', 'specs']],
  ['Body', ['build', 'top', 'print', 'shirt', 'trim', 'legs']],
  ['Hands and extras', ['hands', 'held', 'extra']],
  ['Darts', ['flight', 'flightPrint', 'flightColour', 'flightDetail', 'barrel']],
  ['Walk-on', []],
]
const POSES = [['idle', 'Ready'], ['aim', 'Aiming'], ['celebrate', 'Winning'], ['defeated', 'Beaten']]

// The bit of the character each option's picture zooms in on.
const CROPS = {
  eyes: '46 54 108 60', nose: '56 66 88 64', mouth: '50 96 100 68', beard: '10 60 180 180', specs: '30 44 140 80',
  build: '-30 130 260 154', top: '20 134 160 116', print: '20 134 160 116', extra: '0 134 200 120', hands: '6 190 76 70', held: '-36 110 200 170',
}

function OptionPicture({ part, look }) {
  const art = useArtStyle()   // these are too small for the arcade style
  if (part === 'flight' || part === 'flightPrint') {
    return <svg viewBox="-34 -14 68 82" className="w-full h-full" aria-hidden="true"><DartShape look={look} /></svg>
  }
  // Leave out what would hide the part being chosen.
  const shown = part === 'hair' ? { ...look, hat: 'none' } : part === 'hands' ? { ...look, held: 'none', build: 'mid' } : look
  return <Caricature look={shown} art={art === 'pixel' ? 'ink' : art} framing={CROPS[part] || '-10 -20 220 204'} className="w-full h-full" />
}

// `lockFor(option)` says how to earn an option that can't be picked yet.
function Swatches({ label, colours, value, onPick, lockFor = () => null }) {
  const locks = colours.map(lockFor)
  return (
    <fieldset>
      <legend className="text-mute font-semibold mb-1.5">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {colours.map((c, i) => (
          <button key={c} type="button" onClick={() => onPick(c)} aria-pressed={value === c} disabled={!!locks[i]}
            aria-label={`${label} ${i + 1}${locks[i] ? `, locked: ${locks[i]}` : ''}`}
            className={`w-11 h-11 grid place-items-center rounded-full border-3 border-panel ring-offset-0 ${value === c ? 'ring-3 ring-sisal' : 'ring-1 ring-line hover:ring-mute'}`}
            style={{ background: c }}>{locks[i] && <Lock className="w-5 h-5 text-ink" />}</button>
        ))}
      </div>
      {locks.map((how, i) => how && <p key={colours[i]} className="text-mute mt-1.5">Locked colour: {how.toLowerCase()} to earn it.</p>)}
    </fieldset>
  )
}

function Options({ part, look, bg, onPick, lockFor }) {
  const [label, options] = PARTS[part]
  if (part === 'print' && !takesPrint(look)) {
    return <p className="text-mute">Patterns go on the darts shirt, T-shirt and hoodie.</p>
  }
  return (
    <fieldset className="min-w-0">
      <legend className="text-mute font-semibold mb-1.5">{label}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
        {Object.entries(options).map(([id, name]) => {
          const on = look[part] === id
          const lock = lockFor(id)
          return (
            <button key={id} type="button" onClick={() => onPick(id)} aria-pressed={on} disabled={!!lock}
              className={`flex flex-col rounded-md border-2 overflow-hidden text-sm leading-tight ${
                on ? 'bg-sisal border-sisal text-ink font-semibold' : `bg-baize border-transparent ${lock ? 'text-mute' : 'hover:border-mute'}`}`}>
              <span className={`block h-20 ${lock ? 'opacity-45' : ''}`} style={{ background: bg }}><OptionPicture part={part} look={{ ...look, [part]: id }} /></span>
              <span className="block w-full px-0.5 py-1.5">
                {name}
                {lock && <span className="block font-semibold text-sisal"><Lock className="inline w-3.5 h-3.5 -mt-0.5" /> {lock}</span>}
              </span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

// The character creator. `persona` = the character to edit (a built-in is copied
// into a new one), or null to start fresh. onSave(savedPersona) fires after it is
// stored, or with null after a delete; onClose dismisses. A phone passes its own
// `save`, since its player lives on the server: that one is edited, never copied.
// `Preview` plays the walk-on; phones have none, as they have no sound.
export default function PersonaEditor({ persona, onSave, onClose, save: keep, playerName, Preview }) {
  const editingCustom = persona && isCustomId(persona.id)
  const editing = editingCustom || !!keep
  const [tab, setTab] = useState(0)
  const [pose, setPose] = useState('idle')
  const [look, setLook] = useState(() => (editing ? persona.look : withoutLocked(persona?.look || LOOKS.hammer)))
  const [past, setPast] = useState([])
  const [name, setName] = useState(persona?.name || '')
  const [bg, setBg] = useState(persona?.bg || CARD_COLOURS[1])
  const [theme, setTheme] = useState(persona?.theme || 'fanfare')
  const [walkOn, setWalkOn] = useState(() => walkOnOf(persona))
  const [watching, setWatching] = useState(false)
  const [catchphrase, setCatchphrase] = useState(persona?.catchphrase || '')

  const change = (next) => { setPast((p) => [...p.slice(-59), look]); setLook(next) }
  const pick = (key) => (value) => { if (look[key] !== value) change({ ...look, [key]: value }) }
  // A saved character keeps the gear it was saved with.
  const lockFor = (key) => (option) => (editing && persona.look[key] === option ? null : lockedBy(key, option))
  const undo = () => { setLook(past[past.length - 1]); setPast(past.slice(0, -1)) }

  const save = () => onSave?.((keep || saveCustomPersona)({
    // Editing a custom keeps its id; editing a built-in copies it into a new one.
    id: editingCustom ? persona.id : undefined,
    name, look, bg, theme, walkOn, catchphrase,
  }))
  const remove = () => { deleteCustomPersona(persona.id); onSave?.(null) }

  const label = 'block text-mute font-semibold mb-1'
  const [, keys] = TABS[tab]

  return (
    <Dialog title={keep ? 'Your player' : editingCustom ? 'Edit character' : 'New character'} wide onClose={onClose}>
      <div className="grid md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] gap-5 items-start">
        <div>
          <div className="rounded-lg overflow-hidden" style={{ background: bg }}>
            <Caricature look={look} pose={pose} className="block w-full h-[min(46vh,23.75rem)] max-md:h-60 pt-3" />
            <div className="bg-sisal text-ink px-4 py-3 break-words">
              <div className="heading">{name || 'Nickname'}</div>
              {catchphrase && <div className="text-dim">“{catchphrase}”</div>}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-2.5" role="group" aria-label="Try a pose">
            {POSES.map(([id, text]) => (
              <button key={id} type="button" onClick={() => setPose(id)} aria-pressed={pose === id}
                className={`btn px-1 text-sm ${pose === id ? 'bg-sisal border-sisal text-ink' : ''}`}>{text}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            <button type="button" className="btn px-2" onClick={undo} disabled={!past.length}><Undo2 className="w-4 h-4" /> Undo</button>
            <button type="button" className="btn px-2" onClick={() => change(randomLook())}><Shuffle className="w-4 h-4" /> Surprise me</button>
          </div>
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Part to change">
            {TABS.map(([text], i) => (
              <button key={text} type="button" onClick={() => setTab(i)} aria-pressed={i === tab}
                className={`btn px-3 ${i === tab ? 'bg-sisal border-sisal text-ink' : 'bg-baize'}`}>{text}</button>
            ))}
          </div>
          {/* A fixed height, so the dialog doesn't jump between tabs. */}
          <div className="flex flex-col gap-4 md:h-[min(58vh,35rem)] md:overflow-y-auto p-1 -m-1">
            {keys.map((key) => (COLOURS[key]
              ? <Swatches key={key} label={COLOURS[key][0]} colours={COLOURS[key][1]} value={look[key]} onPick={pick(key)} lockFor={lockFor(key)} />
              : <Options key={key} part={key} look={look} bg={bg} onPick={pick(key)} lockFor={lockFor(key)} />))}
            {!keys.length && (
              <>
                <div>
                  <label htmlFor="persona-name" className={label}>Nickname</label>
                  <input id="persona-name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. The Hammer" className="field w-full" />
                </div>
                <div>
                  <label htmlFor="persona-catchphrase" className={label}>Walk-on line the caller shouts</label>
                  <input id="persona-catchphrase" value={catchphrase} maxLength={60} onChange={(e) => setCatchphrase(e.target.value)}
                    placeholder="e.g. Let’s have a look at that!" className="field w-full" />
                </div>
                <fieldset className="min-w-0">
                  <legend className={label}>Entrance</legend>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
                    {Object.entries(WALK_ONS).map(([id, [title, about]]) => (
                      <button key={id} type="button" aria-pressed={walkOn === id}
                        onClick={() => { setWalkOn(id); if (TUNE_FOR[id]) setTheme(TUNE_FOR[id]) }}
                        className={`text-left px-3 py-2 rounded-md border ${walkOn === id ? 'bg-sisal border-sisal text-ink' : 'bg-baize border-line hover:border-mute'}`}>
                        <span className="block font-semibold">{title}</span>
                        <span className="block text-[0.9375rem] leading-tight">{about}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <label htmlFor="persona-theme" className={label}>Walk-on music</label>
                  <div className="flex flex-wrap gap-2">
                    <select id="persona-theme" value={theme} onChange={(e) => setTheme(e.target.value)} className="field flex-1">
                      {Object.entries(TUNE_NAMES).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                    </select>
                    {Preview && <button type="button" className="btn" onClick={() => setWatching(true)}><Play className="w-4 h-4" /> Watch the walk-on</button>}
                  </div>
                </div>
                <Swatches label="Card colour" colours={CARD_COLOURS} value={bg} onPick={setBg} />
              </>
            )}
          </div>
        </div>
      </div>

      {watching && <Preview player={{ name: playerName || name || 'New Player', nick: name || 'New Player', look, cardBg: bg, theme, walkOn, catchphrase }} onClose={() => setWatching(false)} />}

      <div className="flex flex-wrap items-center gap-2 sticky bottom-0 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 px-5 sm:px-6 py-3 bg-panel border-t border-line">
        {editingCustom && (
          <button type="button" onClick={remove} className="btn bg-transparent"><Trash2 className="w-4 h-4" /> Delete</button>
        )}
        <div className="flex gap-2 ml-auto">
          <button type="button" onClick={onClose} className="btn bg-transparent">Cancel</button>
          <button type="button" onClick={save} className="btn bg-treble border-treble text-white"><Check className="w-4 h-4" /> Save character</button>
        </div>
      </div>
    </Dialog>
  )
}
