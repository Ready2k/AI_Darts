// How the crowd takes each dart in broadcast view, and that every arena, entrance
// and tune the pickers offer exists. Run from the repo root: node tests/test_crowd.mjs
import { existsSync, readFileSync } from 'node:fs'
import { crowdReaction, onMatchDart } from '../frontend/src/cinematic/crowdMood.js'
import { ROOMS } from '../frontend/src/cinematic/rooms.js'
import { TUNES } from '../frontend/src/cinematic/tunes.js'
import { VENUES, venueOf } from '../frontend/src/config/venues.js'
import { TUNE_NAMES, WALK_ONS, walkOnOf } from '../frontend/src/config/walkons.js'
import { reactionTo, rematchPayload } from '../frontend/src/gameInfo.js'

let failed = 0
const check = (name, ok) => { console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}`); if (!ok) failed++ }

const D = (points, label = `Single ${points}`) => ({ points, label })
const game = (seq, more = {}) => ({
  mode: 'X01', dart_seq: seq, current: 0, turn: [], display_turn: [], double_out: true, message: '', legs_to_win: 2, sets_to_win: 1,
  players: [{ name: 'Sam', score: 301, legs: 0, sets: 0 }, { name: 'Alex', score: 301, legs: 0, sets: 0 }], ...more,
})
const visit = (darts, more) => crowdReaction(game(3), game(4, { display_turn: darts, current: 1, last_thrower: 0, ...more }))
const T20 = D(60, 'Triple 20')

check('nothing new, no reaction', crowdReaction(game(3), game(3)) === null && crowdReaction(null, game(1)) === null)
check('an undo is not a dart', crowdReaction(game(4), game(3, { display_turn: [T20] })) === null)
check('a 180 brings the house down', visit([T20, T20, T20])?.sound === 'roar')
check('a ton gets a cheer', visit([T20, D(20), D(20)])?.sound === 'cheer')
check('26 does not', visit([D(20), D(5), D(1)]) === null)
check('a bust gets an aww', visit([T20], { message: 'BUST!' })?.sound === 'aww')
check('a leg gets a roar', visit([D(40, 'Double 20')], { message: 'Sam wins the leg!' })?.sound === 'roar')
const on40 = game(3)
on40.players[0] = { ...on40.players[0], score: 40 }
check('a missed double gets an ooh', crowdReaction(on40, game(4, { display_turn: [D(20)], turn: [D(20)] }))?.sound === 'ooh')

const close = (legs) => ({ checkout: ['D20'], players: [{ name: 'Sam', score: 40, legs, sets: 0 }, { name: 'Alex', score: 80, legs: 1, sets: 0 }] })
check('match dart', onMatchDart(game(9, close(1))) && !onMatchDart(game(9, close(0))) && !onMatchDart(game(9, { ...close(1), sets_to_win: 2 })))
check('a leg is worth arms in the air', reactionTo(game(3), game(4, { display_turn: [D(40, 'Double 20')], last_thrower: 0, message: 'Sam wins the leg!' }))?.pose === 'celebrate')

check('every arena can be drawn', VENUES.every(({ id }) => ROOMS[id]) && Object.keys(ROOMS).length === VENUES.length)
const python = readFileSync('src/venues.py', 'utf8').match(/VENUES = \((.*)\)/)[1]
check('and the server knows the same ones', python === VENUES.map(({ id }) => `"${id}"`).join(', '))
check('arena of a match', venueOf({ venue: 'club' }) === 'club' && venueOf({}) === 'large' && venueOf({ venue: 'moon' }) === 'large')
check('the tour decides for its own', venueOf({ venue: 'large', tour: { venue: 'home' } }) === 'home')
check('a rematch stays in it', rematchPayload(game(9, { venue: 'club' })).venue === 'club')
const sounds = ['roar', 'cheer', 'applause', 'ooh', 'aww', 'hey', 'murmur']
check('each has its sounds', VENUES.every(({ id }) => sounds.every((s) => existsSync(`frontend/public/hall/${s}${ROOMS[id].sound.clips ?? ''}.mp3`))))
check('every tune exists', Object.keys(TUNE_NAMES).every((id) => TUNES[id]))
check('every entrance too', (() => {
  const show = readFileSync('frontend/src/cinematic/show.js', 'utf8')
  return Object.keys(WALK_ONS).every((id) => new RegExp(`^  ${id}: \\{`, 'm').test(show))
})())
check('older characters get an entrance', walkOnOf({ theme: 'cyber' }) === 'lights' && walkOnOf({ theme: '?' }) === 'classic' && walkOnOf({ theme: 'pub', walkOn: 'rock' }) === 'rock')

console.log(failed ? `${failed} failed` : 'All passed.')
process.exit(failed ? 1 : 0)
