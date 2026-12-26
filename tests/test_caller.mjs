// What the caller says, when the commentator is supportive, and whether the
// recordings still match the wording. Run from the repo root: node tests/test_caller.mjs
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { callerLines, numberWords, requireCall, routeCall, visitCall } from '../frontend/src/cinematic/scoreSpeech.js'
import { faceOffLine, nextLine, showLines, wonLine } from '../frontend/src/cinematic/showSpeech.js'
import { commentatorLines } from '../frontend/src/cinematic/commentary.js'
import { shapeVoice } from '../frontend/src/cinematic/shapeVoice.js'
import { supportFor } from '../frontend/src/cinematic/support.js'
import { DELIVERY, KOKORO_VOICES, voiceFor } from '../frontend/src/cinematic/voices.js'

let failed = 0
const check = (name, ok) => { console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}`); if (!ok) failed++ }

check('route in words', routeCall(['T19', 'D10']).text === 'Triple nineteen, double ten.')
check('singles and bulls', routeCall(['17', 'Bull', 'DBull']).text === 'Single seventeen, outer bull, bullseye.')
check('numbers', numberWords(170) === 'one hundred and seventy' && numberWords(97) === 'ninety-seven' && numberWords(301) === 'three hundred and one')
check('requires', requireCall(40).text === 'You require forty.')
check('nothing scored', visitCall(0).text === 'No score!' && visitCall(60, { bust: true }).text === 'No score!')
check('energy follows the score', ['low', 'plain', 'lift', 'big', 'roar'].join() === [26, 60, 100, 140, 180].map((n) => visitCall(n).delivery).join())
check('commentator is someone else', KOKORO_VOICES.every((v) => v.mate !== v.id && voiceFor('mate', v.id) === v.mate))
check('the coach is neither of them', KOKORO_VOICES.every((v) => ![v.id, v.mate].includes(voiceFor('coach', v.id))))
check('a phone keeps its voice', voiceFor('phone:Sam', 'bm_george') === voiceFor('phone:Sam', 'bm_george') && voiceFor('phone:Sam', 'bm_george') !== 'bm_george')

check('the third player is nobody’s opponent', nextLine('large', 2).text.includes('opponent') && !nextLine('large', 3).text.includes('opponent'))
check('legs are counted', wonLine('leg', 3).text === 'And the third leg...' && wonLine('set', 40).text === 'And the latest set...')
check('the face-off knows the record', new Set([{ never_met: true }, { a_wins: 2, b_wins: 2 }, { a_wins: 1, b_wins: 2 }].map((h) => faceOffLine(h).text)).size === 3)
{
  const recorded = new Set(showLines().map((l) => l.text))
  check('every leg and set can be called', Array.from({ length: 30 }, (_, i) => i + 1).every((n) => recorded.has(wonLine('leg', n).text) && recorded.has(wonLine('set', n).text)))
}

const visit = (points, extra = {}) => ({
  mode: 'X01', dart_seq: 6, current: 1, last_thrower: 0, turn: [], message: '', players: [{ name: 'Sam', score: 400 }, { name: 'Kim', score: 380 }],
  display_turn: points.map((p) => ({ points: p, label: String(p) })), ...extra })
const support = (game) => supportFor({}, game, () => 0)
check('low score', support(visit([5, 1, 1])) === 'supportLow')
check('good score', support(visit([20, 20, 20])) === 'supportGood')
check('coming back', support(visit([20, 20, 20], { players: [{ name: 'Sam', score: 400 }, { name: 'Kim', score: 100 }] })) === 'supportChase')
check('bust', support(visit([20], { message: 'BUST!' })) === 'supportBust')
check('a ton has its own line', support(visit([60, 20, 20])) === null)
check('nothing for the computer', support(visit([5, 1, 1], { players: [{ name: 'AI', score: 400, is_ai: true }, { name: 'Kim', score: 380 }] })) === null)
check('not every time', supportFor({}, visit([5, 1, 1]), () => 0.99) === null)

// A steady 150 Hz buzz.
const buzz = Float32Array.from({ length: 24000 }, (_, i) => ((i % 160) / 160 - 0.5) * 0.6)
check('unchanged when asked for nothing', shapeVoice(buzz, 24000) === buzz)
check('holding makes it longer', shapeVoice(buzz, 24000, { hold: 2 }).length > 30000)
check('raising keeps the length', Math.abs(shapeVoice(buzz, 24000, { pitch: [1.2] }).length - 24000) < 500)
check('silence is safe', shapeVoice(new Float32Array(5000), 24000, { hold: 2 }).length === 5000)

const routes = JSON.parse(execFileSync('python3', ['-c', `
import json, sys; sys.path.insert(0, "src"); import checkout
print(json.dumps(sorted({tuple(r) for o in (True, False) for s in range(1, 181) for d in (1, 2, 3) if (r := checkout.suggest(s, d, o))})))`]))
const wanted = [...callerLines(routes), ...showLines(), ...commentatorLines()].map((l) => `${DELIVERY[l.delivery].speed}|${l.text}`)
for (const { id } of KOKORO_VOICES.filter((v) => v.pack)) {
  const index = JSON.parse(readFileSync(`frontend/public/voices/${id}.json`))
  const missing = [...new Set(wanted)].filter((w) => !index[w])
  check(`${id} has every line recorded${missing.length ? ` (missing ${missing.length}, e.g. ${missing[0]})` : ''}`, !missing.length)
  check(`${id} is complete`, statSync(`frontend/public/voices/${id}.bin`).size === Object.values(index).reduce((n, [, size]) => n + size, 0))
}
process.exit(failed ? 1 : 0)
