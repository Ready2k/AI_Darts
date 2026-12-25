import { useEffect, useRef } from 'react'
import Avatar from './Avatar'
import { sound } from '../cinematic/audio'

// A cheer or a jibe from a phone, over whatever the main screen is showing. In a two-player
// match it comes from the sender's side. The server takes it away again.
export default function JibeBubble({ jibe, spoken, game, avatars }) {
  const said = useRef(null)
  const { n, name, text, cheer } = jibe ?? {}
  useEffect(() => {
    if (!n || said.current === n) return
    said.current = n
    if (cheer) sound.cheer(false)
    if (spoken) sound.say(text, { who: `phone:${name}`, delivery: cheer ? 'excited' : 'warm', ttl: 5000 })
  }, [n, name, text, cheer, spoken])

  if (!jibe) return null
  const index = game?.players.length === 2 ? game.players.findIndex((p) => p.name === name) : -1
  const place = index === 0 ? 'justify-start' : index === 1 ? 'justify-end' : 'justify-center'
  return (
    <div role="status" className={`fixed z-[70] inset-x-0 top-20 px-4 sm:px-8 flex pointer-events-none ${place}`}>
      <div key={n} className={`animate-pop max-w-[min(40rem,100%)] flex items-center gap-4 rounded-2xl text-ink border-4 border-ink ${cheer ? 'bg-sisal' : 'bg-white'} pl-3 pr-6 py-3`}>
        <Avatar id={avatars[name]} className="w-20 h-20" />
        <div className="min-w-0">
          <p className="text-dim font-semibold">{name}</p>
          <p className="font-score font-bold text-3xl sm:text-5xl leading-none [overflow-wrap:anywhere]">{text}</p>
        </div>
      </div>
    </div>
  )
}
