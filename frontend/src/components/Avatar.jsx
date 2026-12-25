import Caricature from '../art/Caricature'
import { getAvatar } from '../config/avatars'

// Round head-and-shoulders portrait for a persona id.
export default function Avatar({ id, className = 'w-12 h-12' }) {
  const persona = getAvatar(id)
  return (
    <span className={`block shrink-0 rounded-full overflow-hidden ${className}`} style={{ background: persona.bg }}>
      <Caricature variant={persona.variant} framing="bust" className="w-full h-full" />
    </span>
  )
}
