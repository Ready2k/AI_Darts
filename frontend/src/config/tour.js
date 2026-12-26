// The computer players on the tour. Who they are and how well they play is
// decided in src/tour.py, which knows them by the same ids; this is how they
// look and walk on. `name` is what the announcer calls them.
import { LOOKS } from './looks'

const plain = { ...LOOKS.pubguy, hat: 'none', beard: 'none' }
const PEOPLE = {
  dave: ['Dave Next Door', { name: 'The Borrower', look: { ...plain, hair: 'side', shirt: '#2f5fb3', skin: '#f0c8a0', specs: 'round' }, bg: '#7fa8cf', theme: 'pub', walkOn: 'local', catchphrase: 'Came round to borrow a drill. Never left.' }],
  pat: ['Auntie Pat', { name: 'The Caravan', look: { ...plain, build: 'mid', hair: 'curl', hairColour: '#b9bcc2', shirt: '#d8568c', specs: 'round', held: 'none', extra: 'scarf' }, bg: '#e3b04b', theme: 'pub', walkOn: 'auto', catchphrase: 'Won a caravan at darts in 1987. Mentions it.' }],
  kev: ['Kev from Work', { name: 'The Nine to Five', look: { ...plain, build: 'slim', hat: 'beanie', hatColour: '#e8772e', beard: 'stubble', shirt: '#3a4452', skin: '#a56a42' }, bg: '#8cbf98', theme: 'pub', walkOn: 'rookie', catchphrase: 'Says he’s rusty. Brought his own darts.' }],
  local: ['The Local', { name: 'Last Orders', look: LOOKS.pubguy, bg: '#7fa8cf', theme: 'pub', walkOn: 'local', catchphrase: 'That’s their stool, that’s their board.' }],
  hammer: ['The Hammer', { name: 'The Demolition Job', look: LOOKS.hammer, bg: '#e3b04b', theme: 'rockstar', walkOn: 'party', catchphrase: 'Throws hard, scores in lumps.' }],
  ninja: ['Shadow Dart', { name: 'The Quiet One', look: LOOKS.ninja, bg: '#8cbf98', theme: 'ninja', walkOn: 'lights', catchphrase: 'You won’t hear them coming.' }],
  viking: ['Iron Dane', { name: 'The Longship', look: LOOKS.viking, bg: '#365a78', theme: 'viking', walkOn: 'pyro', catchphrase: 'Loud on the way in, louder on a 180.' }],
  posh: ['Lord Double', { name: 'The Silver Spoon', look: LOOKS.posh, bg: '#8cbf98', theme: 'fanfare', walkOn: 'royal', catchphrase: 'Never misses a double and never lets you forget it.' }],
  rockstar: ['The Axe Man', { name: 'Three Chords', look: LOOKS.rockstar, bg: '#c4222e', theme: 'riff', walkOn: 'rock', catchphrase: 'Wants an encore. Don’t give them one.' }],
  cyber: ['Neon Shark', { name: 'The Deep End', look: LOOKS.cyberpunk, bg: '#b295d0', theme: 'techno', walkOn: 'techno', catchphrase: 'Smells a missed double from the car park.' }],
  machine: ['The Machine', { name: 'Number One in the World', look: LOOKS.machine, bg: '#365a78', theme: 'cyber', walkOn: 'lights', catchphrase: 'Does not blink. Does not miss much either.' }],
  cowboy: ['Lone Shooter', { name: 'High Noon', look: LOOKS.cowboy, bg: '#e3b04b', theme: 'cowboy', walkOn: 'auto', catchphrase: 'Quick on the draw, slow on the doubles.' }],
  wizard: ['Grand Magus', { name: 'The Conjurer', look: LOOKS.wizard, bg: '#d98a72', theme: 'wizard', walkOn: 'legend', catchphrase: 'Finishes from places you’ve never been.' }],
}

export const tourId = (id) => `tour:${id}`
export const TOUR_PERSONAS = Object.entries(PEOPLE).map(([id, [, persona]]) => ({ id: tourId(id), ...persona }))
// Player name to persona id, for a match on the tour.
export const TOUR_AVATARS = Object.fromEntries(Object.entries(PEOPLE).map(([id, [name]]) => [name, tourId(id)]))

// The rest of the ranking only has names, so each name gets a face of its own.
const pick = (list, n) => list[n % list.length]
export function rankedFace(name) {
  const n = [...name].reduce((sum, c) => sum * 7 + c.charCodeAt(0), 0) % 9973
  const beard = /Trev|Stan|Ken|Mo/.test(name) ? pick(['tache', 'full', 'none'], n) : 'none'
  return {
    bg: pick(['#7fa8cf', '#e3b04b', '#d98a72', '#8cbf98', '#b295d0'], n),
    look: { ...plain, held: 'none', beard, skin: pick(['#f0c8a0', '#c98a5c', '#7d4c2e', '#e0a878'], n), shirt: pick(['#2f5fb3', '#c4222e', '#2f8f5b'], n),
      hair: pick(['crop', 'curl', 'long', 'bun', 'side', 'afro', 'quiff'], n), hairColour: pick(['#1d1a1a', '#8a5a33', '#b9bcc2'], n >> 2) },
  }
}
