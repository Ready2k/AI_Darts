// The arenas, for pickers. The ids are the server's (src/venues.py); how each
// looks and sounds is in cinematic/rooms.js.
export const VENUES = [
  { id: 'home', name: 'The front room', about: 'Your mates, a sofa and a bedsheet banner' },
  { id: 'club', name: 'The Crooked Dart', about: 'League night in the back room of a pub' },
  { id: 'medium', name: 'The leisure centre', about: 'A county open: folding seats, borrowed lights' },
  { id: 'large', name: 'The Big Stage', about: 'The world final: two tiers, thousands of people' },
]
export const DEFAULT_VENUE = 'large'

// Where a match is played: the tour decides for its own matches.
export function venueOf(game) {
  const id = game?.tour?.venue ?? game?.venue
  return VENUES.some((v) => v.id === id) ? id : DEFAULT_VENUE
}
