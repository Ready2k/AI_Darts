import { useEffect, useRef } from 'react'
import { sound } from '../cinematic/audio'
import { requireCall, routeCall } from '../cinematic/scoreSpeech'
import { load, store } from '../config/storage'

export const finishCallsOn = () => load('callFinish', 1) === 1
export const setFinishCallsOn = (on) => store('callFinish', on ? 1 : 0)

// Whether the caller reads out a finish for whoever is throwing. The computer
// needs no telling.
export const callsFinish = (game) =>
  !!game?.checkout?.length && !game.over && !game.players[game.current]?.is_ai && finishCallsOn()

const AFTER_SCORE = 1100   // ms: the last visit's score is called first
const AFTER_DART = 200

// Reads out the way to finish: "Sam, you require ninety-seven. Triple nineteen,
// double twenty." as a visit starts, then what is left after each dart.
export function useFinishCall(game, ready = true) {
  const said = useRef(null)
  const timer = useRef(null)
  useEffect(() => () => { clearTimeout(timer.current); sound.unsay('finish') }, [])
  useEffect(() => {
    const calling = ready && callsFinish(game) && !game.review
    const starting = !game?.turn?.length
    const route = calling ? routeCall(game.checkout).text : null
    const player = game?.players?.[game.current]
    const need = game?.mode === 'Gotcha' ? game.target_score - player?.score : player?.score
    // Correcting an earlier dart can change the score without a new dart.
    const key = calling && `${game.current}:${starting ? `visit ${game.dart_seq} from ${need}` : route}`
    if (key && key === said.current) return
    said.current = key
    clearTimeout(timer.current)
    sound.unsay('finish')
    if (!calling) return

    const line = starting
      ? `<speak>${player.name}. <break time="50ms"/> ${requireCall(need).text} <break time="120ms"/> ${route}</speak>`
      : route
    const how = { delivery: 'tense', tag: 'finish', ttl: 8000 }
    sound.prepare(line, { ...how, soon: true })
    timer.current = setTimeout(() => sound.say(line, how), starting ? AFTER_SCORE : AFTER_DART)
  }, [game, ready])
}
