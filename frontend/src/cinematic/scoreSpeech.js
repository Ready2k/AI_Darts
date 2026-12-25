// Turns a visit total into what the caller says and how, and a finish into words.
import { deliveryForScore } from './voices.js'

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

// 0 to 999
export function numberWords(n) {
  if (n === 0) return 'zero'
  if (n < 20) return ONES[n]
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
  return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${numberWords(n % 100)}` : ''}`
}

export const GAME_SHOT = { text: 'Game shot!', delivery: 'roar' }
export const GAME_ON = { text: 'Game on!', delivery: 'big' }

// A player's walk-on: "Introducing... Sam. The Slammer!"
export const walkOnCall = (name, nick) => ({
  text: `<speak>Introducing... <break time="200ms"/> ${name}. <break time="50ms"/> ${nick}!</speak>`, delivery: 'big',
})

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1)

export function visitCall(total, { bust = false, legWon = false } = {}) {
  if (bust || (!total && !legWon)) return { text: 'No score!', delivery: 'low' }
  const words = capital(numberWords(total))
  if (legWon) return { text: `<speak>Game shot! <break time="150ms"/> ${words}!</speak>`, delivery: 'roar' }
  return { text: total >= 100 ? `${words}!` : `${words}.`, delivery: deliveryForScore(total) }
}

// "T19" → "triple nineteen". Labels come from checkout.py.
function dartWords(label) {
  if (label === 'DBull') return 'bullseye'
  if (label === 'Bull') return 'outer bull'
  const [, ring, n] = /^([TD]?)(\d+)$/.exec(label) ?? []
  if (!n) return label
  return { T: 'triple ', D: 'double ', '': 'single ' }[ring] + numberWords(Number(n))
}

// What to throw to finish: "Triple nineteen, double ten."
export const routeCall = (route) => ({ text: `${capital(route.map(dartWords).join(', '))}.`, delivery: 'tense' })
export const requireCall = (need) => ({ text: `You require ${numberWords(need)}.`, delivery: 'tense' })

// Every line the caller can need that has no name in it, for the recordings
// made by scripts/make_caller_pack.py. `routes` is every finish checkout.py gives.
export function callerLines(routes) {
  const darts = [0, 25, 50, ...Array.from({ length: 20 }, (_, i) => [i + 1, 2 * i + 2, 3 * i + 3]).flat()]
  const totals = new Set(darts.flatMap((a) => darts.flatMap((b) => darts.map((c) => a + b + c))))
  const finishes = Array.from({ length: 170 }, (_, i) => i + 1)
  return [
    ...[...totals].map((n) => visitCall(n)),
    visitCall(0, { bust: true }),
    GAME_SHOT, GAME_ON, { text: 'Introducing...', delivery: 'big' },
    ...finishes.map((n) => ({ text: `${capital(numberWords(n))}!`, delivery: 'roar' })),
    ...finishes.map(requireCall),
    ...routes.map(routeCall),
  ]
}
