// What a character can look like. A "look" is a flat object: one option id per
// part in PARTS and one hex colour per slot in COLOURS. art/Caricature.jsx draws
// every option listed here, so add an option in both places.

import { lockedBy } from './gear'

export const PARTS = {
  head: ['Head shape', { round: 'Round', square: 'Square', long: 'Long', jowl: 'Jowly', point: 'Pointed' }],
  build: ['Build', { slim: 'Slim', mid: 'Regular', broad: 'Broad', belly: 'Belly' }],
  hair: ['Hairstyle', { none: 'Bald', crop: 'Crop', quiff: 'Quiff', side: 'Side part', curl: 'Curls', afro: 'Afro', long: 'Long', bun: 'Top bun', braids: 'Braids', mohawk: 'Mohawk' }],
  eyes: ['Eyes', { open: 'Friendly', focus: 'Focused', sleepy: 'Sleepy', wide: 'Startled', wink: 'Wink' }],
  mouth: ['Mouth', { smile: 'Smile', grin: 'Grin', flat: 'Deadpan', smirk: 'Smirk', tongue: 'Tongue out' }],
  nose: ['Nose', { soft: 'Button', big: 'Big', long: 'Long', red: 'Ruddy' }],
  beard: ['Facial hair', { none: 'None', stubble: 'Stubble', tache: 'Moustache', curl: 'Handlebar', goatee: 'Goatee', full: 'Full', wizard: 'Epic', mask: 'Mask' }],
  hat: ['Hat', { none: 'None', cap: 'Flat cap', beanie: 'Beanie', band: 'Headband', cowboy: 'Stetson', top: 'Top hat', viking: 'Viking', wizard: 'Wizard', crown: 'Crown' }],
  specs: ['Eyewear', { none: 'None', round: 'Round', shades: 'Shades', visor: 'Visor', mono: 'Monocle', patch: 'Eye patch' }],
  top: ['Top', { polo: 'Darts shirt', tee: 'T-shirt', hoodie: 'Hoodie', vest: 'Waistcoat', jacket: 'Jacket' }],
  print: ['Pattern', { plain: 'Plain', hoops: 'Hoops', stripes: 'Stripes', halves: 'Halves', sash: 'Sash', checks: 'Checks', flames: 'Flames' }],
  extra: ['Worn', { none: 'None', chain: 'Gold chain', medal: 'Medal', scarf: 'Scarf', cape: 'Cape' }],
  hands: ['Hands', { toy: 'Toy grip', fingers: 'Fingers', mitt: 'Mittens' }],
  held: ['In the other hand', { none: 'Nothing', pint: 'Pint', trophy: 'Trophy', finger: 'Foam finger', axe: 'Axe', guitar: 'Guitar' }],
  flight: ['Flight shape', { std: 'Standard', kite: 'Kite', slim: 'Slim', pear: 'Pear', bat: 'Bat' }],
  flightPrint: ['Flight pattern', { plain: 'Plain', split: 'Split', target: 'Target', bolt: 'Bolt' }],
}

const SKIN = ['#f8dcc4', '#f0c8a0', '#e0a878', '#c98a5c', '#a56a42', '#7d4c2e', '#573420', '#8fbf7a']
const HAIR = ['#1d1a1a', '#4a2f1f', '#8a5a33', '#c98f3c', '#ecd08a', '#b5452a', '#b9bcc2', '#f1eee6', '#a855f7', '#1fa3a0']
const CLOTH = ['#c4222e', '#e8772e', '#efc040', '#2f8f5b', '#1f7f8c', '#2f5fb3', '#6d3fb0', '#d8568c', '#f2e6c6', '#8d97a3', '#3a4452', '#1c1c22', '#8a5a33']
const METAL = ['#aeb7c0', '#d9a93a', '#2a2d33', '#c4222e', '#2f8fd0']
export const CARD_COLOURS = ['#7fa8cf', '#e3b04b', '#d98a72', '#8cbf98', '#b295d0', '#c4222e', '#f2e6c6', '#365a78']

export const COLOURS = {
  skin: ['Skin', SKIN],
  hairColour: ['Hair colour', HAIR],
  hatColour: ['Hat colour', CLOTH],
  shirt: ['Main colour', CLOTH],
  trim: ['Second colour', CLOTH],
  legs: ['Trousers', CLOTH],
  flightColour: ['Flight colour', CLOTH],
  flightDetail: ['Flight detail', CLOTH],
  barrel: ['Barrel', METAL],
}

// Waistcoats and jackets are drawn without a pattern.
export const takesPrint = (look) => look.top !== 'vest' && look.top !== 'jacket'

const PLAIN = {
  head: 'round', build: 'mid', hair: 'none', eyes: 'open', mouth: 'smile', nose: 'soft', beard: 'none',
  hat: 'none', specs: 'none', top: 'polo', print: 'plain', extra: 'none', hands: 'toy', held: 'none',
  flight: 'std', flightPrint: 'plain',
  skin: SKIN[2], hairColour: HAIR[1], hatColour: CLOTH[0], shirt: CLOTH[0], trim: CLOTH[8], legs: CLOTH[10],
  flightColour: CLOTH[0], flightDetail: CLOTH[2], barrel: METAL[0],
}

// Looks of the built-in characters, keyed by variant.
export const LOOKS = {
  hammer: { ...PLAIN, head: 'square', build: 'belly', hair: 'quiff', hairColour: HAIR[5], eyes: 'focus', mouth: 'smirk', nose: 'big',
    beard: 'curl', print: 'flames', shirt: CLOTH[11], trim: CLOTH[1], extra: 'chain', held: 'pint', flightPrint: 'bolt', barrel: METAL[1] },
  pubguy: { ...PLAIN, build: 'belly', skin: SKIN[1], hair: 'crop', hairColour: HAIR[2], beard: 'full', hat: 'cap', hatColour: CLOTH[9],
    shirt: CLOTH[3], held: 'pint' },
  cyberpunk: { ...PLAIN, head: 'point', skin: SKIN[4], hair: 'mohawk', hairColour: HAIR[8], mouth: 'flat', specs: 'visor', top: 'jacket',
    shirt: CLOTH[4], trim: CLOTH[7], flight: 'kite', flightColour: CLOTH[7] },
  ninja: { ...PLAIN, build: 'slim', skin: SKIN[1], hair: 'crop', hairColour: HAIR[0], eyes: 'focus', beard: 'mask', hat: 'band', top: 'hoodie',
    shirt: CLOTH[10], trim: CLOTH[0], flight: 'bat', flightColour: CLOTH[11], flightDetail: CLOTH[0] },
  wizard: { ...PLAIN, head: 'long', nose: 'long', hair: 'long', hairColour: HAIR[7], beard: 'wizard', hat: 'wizard', hatColour: CLOTH[6],
    top: 'tee', shirt: CLOTH[6], trim: CLOTH[2], extra: 'cape' },
  viking: { ...PLAIN, build: 'broad', hair: 'braids', hairColour: HAIR[3], mouth: 'grin', beard: 'full', hat: 'viking', hatColour: CLOTH[9],
    top: 'vest', shirt: CLOTH[12], held: 'axe' },
  cowboy: { ...PLAIN, head: 'square', skin: SKIN[3], hair: 'side', beard: 'tache', hat: 'cowboy', hatColour: CLOTH[12], print: 'checks',
    legs: CLOTH[5], extra: 'scarf' },
  rockstar: { ...PLAIN, build: 'slim', skin: SKIN[5], hair: 'long', hairColour: HAIR[0], mouth: 'tongue', beard: 'goatee', hat: 'band',
    specs: 'shades', top: 'jacket', shirt: CLOTH[11], trim: CLOTH[0], legs: CLOTH[11], held: 'guitar', flightColour: CLOTH[2] },
  posh: { ...PLAIN, head: 'long', skin: SKIN[0], hair: 'side', hairColour: HAIR[6], mouth: 'smirk', nose: 'long', beard: 'curl', hat: 'top',
    hatColour: CLOTH[11], specs: 'mono', top: 'vest', shirt: CLOTH[6], trim: CLOTH[2], held: 'trophy' },
  // The Machine: steel skin, so it never looks like a person.
  machine: { ...PLAIN, head: 'square', build: 'broad', skin: '#9aa6b2', mouth: 'flat', specs: 'visor', top: 'jacket', shirt: CLOTH[11],
    trim: CLOTH[0], legs: CLOTH[11], flight: 'slim', flightColour: CLOTH[11], flightDetail: CLOTH[0], flightPrint: 'split', barrel: METAL[2] },
}

const HEX = /^#[0-9a-f]{6}$/i

// A complete, drawable look from anything (saved data may be old or damaged).
export function cleanLook(raw, fallback = LOOKS.pubguy) {
  const look = {}
  for (const [key, [, options]] of Object.entries(PARTS)) look[key] = Object.hasOwn(options, raw?.[key]) ? raw[key] : fallback[key]
  for (const key of Object.keys(COLOURS)) look[key] = HEX.test(raw?.[key]) ? raw[key] : fallback[key]
  return look
}

// The look without gear that hasn't been earned: a new character starts here.
export function withoutLocked(look) {
  const free = { ...look }
  for (const key of Object.keys(look)) if (lockedBy(key, look[key])) free[key] = PLAIN[key]
  return free
}

// ── Team kits, for cups ─────────────────────────────────────────────────────
// A kit is a pattern and two colours; heads, hats and darts stay the player's.
export const KITS = [
  { name: 'Red sash', print: 'sash', shirt: CLOTH[0], trim: CLOTH[8] },
  { name: 'Blue hoops', print: 'hoops', shirt: CLOTH[5], trim: CLOTH[8] },
  { name: 'Green halves', print: 'halves', shirt: CLOTH[3], trim: CLOTH[2] },
  { name: 'Black and gold', print: 'stripes', shirt: CLOTH[11], trim: CLOTH[2] },
  { name: 'Purple checks', print: 'checks', shirt: CLOTH[6], trim: CLOTH[7] },
  { name: 'Orange hoops', print: 'hoops', shirt: CLOTH[1], trim: CLOTH[11] },
  { name: 'Teal sash', print: 'sash', shirt: CLOTH[4], trim: CLOTH[1] },
  { name: 'Cream stripes', print: 'stripes', shirt: CLOTH[8], trim: CLOTH[0] },
]

// The look in a team kit, or unchanged when there is none (or it is damaged).
export function wearKit(look, kit) {
  if (!Object.hasOwn(PARTS.print[1], kit?.print) || !HEX.test(kit.shirt) || !HEX.test(kit.trim)) return look
  return { ...look, top: takesPrint(look) ? look.top : 'polo', print: kit.print, shirt: kit.shirt, trim: kit.trim }
}

const pick = (list) => list[Math.floor(Math.random() * list.length)]

export function randomLook() {
  const look = {}
  for (const [key, [, options]] of Object.entries(PARTS)) look[key] = pick(Object.keys(options).filter((id) => !lockedBy(key, id)))
  for (const [key, [, colours]] of Object.entries(COLOURS)) look[key] = pick(colours.filter((c) => !lockedBy(key, c)))
  // Keep the pattern visible, and hats and eyewear from hiding every face.
  if (look.trim === look.shirt) look.trim = look.shirt === CLOTH[8] ? CLOTH[0] : CLOTH[8]
  if (look.flightDetail === look.flightColour) look.flightDetail = look.flightColour === CLOTH[2] ? CLOTH[11] : CLOTH[2]
  if (Math.random() < 0.4) look.hat = 'none'
  if (Math.random() < 0.5) look.specs = 'none'
  return look
}
