// Characters: who a player can be. A persona is
//   { id, name (nickname), look, bg (card colour), theme, walkOn, catchphrase? }
// `look` is what art/Caricature.jsx draws (see config/looks.js); `theme` is the
// walk-on tune and `walkOn` the entrance (config/walkons.js). The built-ins
// below are fixed; players make their own in components/PersonaEditor.jsx, saved
// in this browser's localStorage. See getAllPersonas().
import { LOOKS, cleanLook } from './looks'
import { TOUR_PERSONAS } from './tour'
import { TUNE_NAMES, WALK_ONS, walkOnOf } from './walkons'

export const AVATARS = [
  { id: 'pubguy',   name: 'The Local',      look: LOOKS.pubguy,   bg: '#7fa8cf', theme: 'pub', walkOn: 'local' },
  { id: 'hammer',   name: 'The Hammer',     look: LOOKS.hammer,   bg: '#e3b04b', theme: 'rockstar', walkOn: 'party', catchphrase: 'Mind your fingers!' },
  { id: 'cyberpunk',name: 'Neon Shark',     look: LOOKS.cyberpunk,bg: '#b295d0', theme: 'techno', walkOn: 'techno' },
  { id: 'ninja',    name: 'Shadow Dart',    look: LOOKS.ninja,    bg: '#8cbf98', theme: 'ninja', walkOn: 'lights' },
  { id: 'wizard',   name: 'Grand Magus',    look: LOOKS.wizard,   bg: '#d98a72', theme: 'wizard', walkOn: 'legend' },
  { id: 'viking',   name: 'Iron Dane',      look: LOOKS.viking,   bg: '#365a78', theme: 'viking', walkOn: 'pyro' },
  { id: 'cowboy',   name: 'Lone Shooter',   look: LOOKS.cowboy,   bg: '#e3b04b', theme: 'cowboy', walkOn: 'auto' },
  { id: 'rockstar', name: 'The Axe Man',    look: LOOKS.rockstar, bg: '#c4222e', theme: 'riff', walkOn: 'rock' },
  { id: 'posh',     name: 'Lord Double',    look: LOOKS.posh,     bg: '#8cbf98', theme: 'fanfare', walkOn: 'royal' },
  // Recurring AI nemesis. `isNemesis` flags it for setup (forces the player name
  // to NEMESIS_NAME so the backend's nemesis ramp + trash-talk engage).
  { id: 'nemesis',  name: 'The Machine',    look: LOOKS.machine,  bg: '#365a78', theme: 'cyber', walkOn: 'lights',
    catchphrase: 'The Machine does not miss.', isNemesis: true },
]

// The recurring nemesis's fixed in-game player name — must match ai.NEMESIS_NAME
// on the backend so its difficulty ramp + trash-talk are recognised.
export const NEMESIS_NAME = 'The Machine'
export const NEMESIS_AVATAR_ID = 'nemesis'

const STORE_KEY = 'darts.personas'
const CUSTOM_PREFIX = 'custom:'

export function isCustomId(id) {
  return typeof id === 'string' && id.startsWith(CUSTOM_PREFIX)
}

// Read the custom-persona list from localStorage, robust to malformed/missing
// data (returns [] on any problem).
export function getCustomPersonas() {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(STORE_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    if (!Array.isArray(arr)) return []
    // Characters saved before looks existed only name a built-in variant.
    return arr.filter((p) => p && typeof p.id === 'string' && (p.look || p.variant))
      .map((p) => ({ ...p, look: cleanLook(p.look, Object.hasOwn(LOOKS, p.variant) ? LOOKS[p.variant] : undefined) }))
  } catch {
    return []
  }
}

function writeCustomPersonas(list) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list))
  } catch {
    /* storage unavailable / quota — non-fatal */
  }
}

// Characters the server sends for players on phones, keyed `phone:<player name>`.
// Held here, outside React, so getAvatar() finds them wherever it is called.
let guests = {}
const guestId = (name) => `phone:${name}`
export function setGuests(characters) {
  guests = Object.fromEntries(Object.entries(characters ?? {}).map(([name, p]) =>
    [guestId(name), { ...p, id: guestId(name), name: p.name || name, look: cleanLook(p.look) }]))
}

// The player-name → persona-id map for a game: characters made on phones come
// before the ones chosen on this screen.
export function withGuests(avatarMap, characters) {
  const ids = Object.fromEntries(Object.keys(characters ?? {}).map((name) => [name, guestId(name)]))
  return { [NEMESIS_NAME]: NEMESIS_AVATAR_ID, ...avatarMap, ...ids }
}

// Built-ins + custom, for pickers.
export function getAllPersonas() {
  return [...AVATARS, ...getCustomPersonas()]
}

// Create or update a custom persona. Returns the saved persona (with id).
export function saveCustomPersona(p) {
  const id = isCustomId(p.id) ? p.id : `${CUSTOM_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const clean = {
    id,
    name: ((p.name || '').trim().slice(0, 24)) || 'New Player',
    look: cleanLook(p.look),
    bg: /^#[0-9a-fA-F]{3,8}$/.test(p.bg || '') ? p.bg : '#7fa8cf',
    theme: Object.hasOwn(TUNE_NAMES, p.theme ?? '') ? p.theme : 'fanfare',
    walkOn: Object.hasOwn(WALK_ONS, p.walkOn ?? '') ? p.walkOn : 'classic',
    catchphrase: (p.catchphrase || '').trim().slice(0, 60),
  }
  const list = getCustomPersonas().filter((q) => q.id !== id)
  list.push(clean)
  writeCustomPersonas(list)
  return clean
}

export function deleteCustomPersona(id) {
  writeCustomPersonas(getCustomPersonas().filter((q) => q.id !== id))
}

// What is sent about a character when it goes from a phone to the server or back.
export const draftOf = (p) =>
  ({ name: p.name, look: p.look, bg: p.bg, theme: p.theme, walkOn: walkOnOf(p), catchphrase: p.catchphrase })

// Resolve any persona id (built-in or custom) → persona, falling back to the
// first built-in so callers always get a usable shape.
export function getAvatar(id) {
  return guests[id] || [...getAllPersonas(), ...TOUR_PERSONAS].find((a) => a.id === id) || AVATARS[0]
}
