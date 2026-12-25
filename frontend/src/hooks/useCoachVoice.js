import { useEffect, useRef } from 'react'
import { sound } from '../cinematic/audio'

// Units and shorthand the voices would stumble over.
const spoken = (text) => text.replace(/(\d+)%/g, '$1 percent').replace(/ mm\b/g, ' millimetres')

// Reads out what the coach says in a drill, on the main screen. A newer line
// replaces one that is still waiting.
export function useCoachVoice(game) {
  const { step, say } = game.practice
  const said = useRef(null)
  const key = `${step}:${say.n}:${say.text}`
  useEffect(() => {
    if (said.current === key) return
    said.current = key
    sound.say(spoken(say.text), { who: 'coach', delivery: 'warm', tag: 'coach', priority: true })
  }, [key, say.text])
  useEffect(() => () => sound.unsay('coach'), [])
}
