import Caricature from '../art/Caricature'
import { getAvatar } from '../config/avatars'
import { wearKit } from '../config/looks'

// Round head-and-shoulders portrait for a persona id. With a team `kit` it
// steps back far enough to show the shirt.
const KIT_FRAMING = '-12 -14 224 224'
export default function Avatar({ id, kit, pose, className = 'w-12 h-12' }) {
  const persona = getAvatar(id)
  return (
    <span className={`block shrink-0 rounded-full overflow-hidden ${className}`} style={{ background: persona.bg }}>
      <Caricature look={wearKit(persona.look, kit)} pose={pose} framing={kit ? KIT_FRAMING : 'bust'} className="w-full h-full" />
    </span>
  )
}
