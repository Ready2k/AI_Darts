// How every character is drawn: one choice for the whole app, kept in this
// browser. art/Caricature.jsx reads it, so nothing has to pass it down.
import { useSyncExternalStore } from 'react'
import { load, store } from './storage'

export const ART_STYLES = [['ink', 'Comic ink'], ['flat', 'Clean cut'], ['pixel', 'Arcade']]

const KEY = 'artStyle'
const known = (style) => ART_STYLES.some(([id]) => id === style)
const listeners = new Set()
let current = load(KEY, 'ink')
if (!known(current)) current = 'ink'

export function setArtStyle(style) {
  current = style
  store(KEY, style)
  listeners.forEach((tell) => tell())
}

const subscribe = (tell) => { listeners.add(tell); return () => listeners.delete(tell) }
export const useArtStyle = () => useSyncExternalStore(subscribe, () => current)
