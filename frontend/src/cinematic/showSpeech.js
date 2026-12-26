// What is said around the darts in broadcast view: walk-ons, the face-off, and
// winning a leg, a set or the match. Names go in lines of their own, so the rest
// can be recorded in advance (scripts/make_caller_pack.py) and is never late.

const mate = (text, delivery = 'plain') => ({ text, delivery, who: 'mate' })
const big = (text) => ({ text, delivery: 'big' })

// How each arena starts the evening, brings a player on, and brings on the next.
const ARENA_LINES = {
  home: ['Right, you lot. Settle down!', 'Coming through, from the kitchen...', 'And next, through that door...'],
  club: ['Order, please! Best of order!', 'Next up, to the oche...', 'And, from the other end of the bar...'],
  medium: ['Ladies and gentlemen!', 'Please welcome, to the stage...', 'And now... their opponent!'],
  large: ['Good evening! And welcome, to the biggest stage of them all!', 'Please welcome, to the stage...', 'And now... their opponent!'],
}
const ONE_OF_MANY = 'And now...'   // with three players or more there is no "opponent"

export const openLine = (venue) => big(ARENA_LINES[venue][0])
export const welcomeLine = (venue) => big(ARENA_LINES[venue][1])
export const nextLine = (venue, players) => big(players > 2 ? ONE_OF_MANY : ARENA_LINES[venue][2])
export const nameLine = (name) => ({ text: `${name}!`, delivery: 'roar' })
export const nickLine = (nick) => big(`${nick}!`)

// The commentator on the more unusual entrances.
export const ENTRANCE_REMARKS = {
  auto: mate('They’ll be here all night at this rate.', 'warm'),
  rookie: mate('Oh, bless. This one can’t get to the oche fast enough.', 'warm'),
  legend: mate('Look at that. They could do this all day.', 'warm'),
  techno: mate('I can feel that one in my fillings!', 'excited'),
  rock: mate('Somebody check the insurance.', 'warm'),
}

export const FACE_OFF = {
  first: mate('These two have never met. That changes tonight.', 'tense'),
  level: mate('It doesn’t get any closer than this. They’re dead level.', 'tense'),
  revenge: mate('A rivalry, renewed. And one of them is out for revenge.', 'tense'),
}
export const faceOffLine = (h2h) => (
  h2h.never_met ? FACE_OFF.first : h2h.a_wins === h2h.b_wins ? FACE_OFF.level : FACE_OFF.revenge)

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth']
const LAST = 'latest'   // should a match ever go on longer than that
export const nth = (n) => NTH[n - 1] ?? LAST
export const wonLine = (what, n) => big(`And the ${nth(n)} ${what}...`)   // then the name
export const MATCH_WON = big('And the match!')
export const FINAL_WON = big('And the title!')
export const SET_REMARK = mate('Oh, that was special. The set is in the bag!', 'excited')

// Every line above without a name in it.
export const showLines = () => [
  ...Object.values(ARENA_LINES).flat().map(big), big(ONE_OF_MANY),
  ...Object.values(ENTRANCE_REMARKS), ...Object.values(FACE_OFF),
  ...[...NTH, LAST].flatMap((n) => [big(`And the ${n} leg...`), big(`And the ${n} set...`)]),
  MATCH_WON, FINAL_WON, SET_REMARK,
]
