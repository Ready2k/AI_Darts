import { useState } from 'react'
import Caricature from '../art/Caricature'
import { getAvatar } from '../config/avatars'
import { cleanLook } from '../config/looks'
import { useFetched } from '../hooks/useFetched'

// Everyone who has thrown darts here, whoever played last first, plus a place
// for someone new.
export default function PlayerPicker({ avatarMap, current, onPick, large = false, action = 'Coach them' }) {
  const people = useFetched('/coach/players')
  const [name, setName] = useState('')
  if (people.failed) return <p className="text-lg">The server can’t be reached.</p>
  if (!people.data) return <p className="text-lg text-mute">Loading players…</p>
  return (
    <div className="flex flex-col gap-5">
      {people.data.length > 0 && (
        <ul className={`grid gap-3 ${large ? 'grid-cols-[repeat(auto-fill,minmax(min(9.375rem,100%),1fr))] lg:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] lg:gap-5' : 'grid-cols-[repeat(auto-fill,minmax(9.375rem,1fr))]'}`}>
          {people.data.map((p) => {
            const { look, bg } = p.character ? { ...p.character, look: cleanLook(p.character.look) } : getAvatar(avatarMap[p.name])
            return (
              <li key={p.name}>
                <button type="button" onClick={() => onPick(p.name)} disabled={p.name === current}
                  className="w-full rounded-lg overflow-hidden text-left bg-baize border-2 border-line enabled:hover:border-sisal disabled:border-sisal">
                  <span className={`block h-32 ${large ? 'lg:h-56' : ''}`} style={{ background: bg }}><Caricature look={look} framing="bust" className="w-full h-full" /></span>
                  <span className="block px-3 py-2">
                    <span className="block font-score font-bold text-2xl leading-tight truncate">{p.name}</span>
                    <span className="block text-mute text-[0.9375rem]">{p.name === current ? 'Practising now' : `${p.darts} darts seen`}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onPick(name.trim()) }}>
        <label className="flex flex-col gap-1 text-mute">Someone new
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name" autoComplete="off" className="field" />
        </label>
        <button className="btn min-h-12" disabled={!name.trim()}>{action}</button>
      </form>
    </div>
  )
}
