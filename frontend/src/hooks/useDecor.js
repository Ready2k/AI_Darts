import { useEffect } from 'react'
import { post } from '../config/api'
import { useArtStyle } from '../config/artStyle'
import { getAvatar } from '../config/avatars'
import { sharedGear } from '../config/gear'

// What phones need from this browser: the drawing style, the gear earned here
// and the characters its own players use.
function decor(avatarMap, art) {
  return {
    art, gear: sharedGear(),
    characters: Object.fromEntries(Object.entries(avatarMap).map(([name, id]) => {
      const { name: nickname, look, bg, theme, catchphrase } = getAvatar(id)
      return [name, { name: nickname, look, bg, theme, catchphrase }]
    })),
  }
}

// Keeps an open party up to date with them.
export function useDecor(avatarMap, party) {
  const art = useArtStyle()
  const open = !!party
  useEffect(() => { if (open) post('/party/decor', decor(avatarMap, art)) }, [open, avatarMap, art])
}
