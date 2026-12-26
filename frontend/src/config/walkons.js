// Entrances and tunes a player can pick for their walk-on. cinematic/show.js
// plays the entrances, cinematic/tunes.js the music.
import { load, store } from './storage.js'

export const WALK_ONS = {
  classic: ['The big entrance', 'Weaving down the aisle past your fans, lights sweeping the hall'],
  lights: ['Lights out', 'Total darkness, phone torches, a heartbeat, then you'],
  pyro: ['Fire and sparks', 'Flames on the beat and fountains down the aisle'],
  party: ['The party', 'Everybody bouncing, beach balls out, confetti everywhere'],
  royal: ['Royal arrival', 'Red carpet, banners from the roof, petals, no hurry at all'],
  auto: ['Signs for the fans', 'Slow, stopping to sign autographs and pose for pictures'],
  rookie: ['Nervous rookie', 'Far too fast, drops a dart, and the spotlight can’t keep up'],
  legend: ['The legend', 'Milks one side, then the other, then silences the lot'],
  techno: ['Techno', 'Lasers, smoke and a hall full of people jumping'],
  rock: ['Rock show', 'Guitar out, amps up, and a slide to the oche on your knees'],
  local: ['Straight from the bar', 'House lights up, a stroll and a nod, pints raised'],
}

// Saved as a character's `theme`: these were its walk-on themes from the start.
export const TUNE_NAMES = {
  pub: 'Pub singalong', techno: 'Hard techno', riff: 'Garage rock', rockstar: 'Stadium rock', cyber: 'Neon pulse',
  ninja: 'Shadow step', wizard: 'Spellbound', viking: 'War drums', cowboy: 'High noon', fanfare: 'Royal fanfare',
}

// The music that belongs to an entrance, put on when it is picked.
export const TUNE_FOR = { techno: 'techno', rock: 'riff' }

// Characters saved before entrances could be picked get one to suit their music.
const ENTRANCE_FOR = {
  pub: 'local', cyber: 'lights', ninja: 'lights', wizard: 'legend', viking: 'pyro', cowboy: 'auto',
  rockstar: 'rock', fanfare: 'royal', techno: 'techno', riff: 'rock',
}
export const walkOnOf = (persona) =>
  (Object.hasOwn(WALK_ONS, persona?.walkOn ?? '') ? persona.walkOn : ENTRANCE_FOR[persona?.theme] ?? 'classic')

export const WALK_LENGTHS = [['full', 'Full'], ['short', 'Short'], ['off', 'None']]
export const walkLength = () => {
  const saved = load('walkOns', 'full')
  return WALK_LENGTHS.some(([id]) => id === saved) ? saved : 'full'
}
export const setWalkLength = (length) => store('walkOns', length)
