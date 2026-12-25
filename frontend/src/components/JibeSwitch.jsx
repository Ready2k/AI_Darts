import { MessageCircle, MessageCircleOff } from 'lucide-react'
import { post } from '../config/api'

// Turns jibes from phones off, or back on, during a match.
export default function JibeSwitch({ party }) {
  if (!party) return null
  const off = party.rules.jibes === 'off'
  return (
    <button type="button" className="btn" onClick={() => post('/party/rules', { jibes: off ? 'spoken' : 'off' })}>
      {off ? <><MessageCircle className="w-4 h-4" /> Allow jibes</> : <><MessageCircleOff className="w-4 h-4" /> Mute jibes</>}
    </button>
  )
}
