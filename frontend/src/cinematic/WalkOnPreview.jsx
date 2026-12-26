import { useEffect, useReducer, useRef, useState } from 'react'
import { sound, unlockAudio } from './audio'
import ShowStage from './ShowStage'
import { BLANK, makeShow } from './show'
import { DEFAULT_VENUE } from '../config/venues'

// One short walk-on over the whole window, for somebody choosing theirs.
// `player` is what show.js needs: { name, nick, look, cardBg, theme, walkOn, catchphrase }.
export default function WalkOnPreview({ player, onClose }) {
  const box = useRef(null), stage = useRef(null)
  const [scene, setScene] = useReducer((s, patch) => ({ ...s, ...patch }), BLANK)
  const [players] = useState([player])
  useEffect(() => {
    if (!box.current.open) box.current.showModal()
    unlockAudio()
    const show = makeShow({ ui: setScene, getArena: () => stage.current.arena(), getActors: () => stage.current.actors() })
    show.play('walk', { venue: DEFAULT_VENUE, players, i: 0, first: true, brief: true }).then((done) => { if (done) box.current?.close() })
    return () => { show.stop(); sound.stop() }
  }, [players])
  return (
    <dialog ref={box} aria-label="Walk-on" onClose={(e) => { e.stopPropagation(); onClose() }}
      className="m-0 w-screen h-dvh max-w-none max-h-none bg-pit text-sisal overflow-hidden">
      <ShowStage ref={stage} players={players} scene={scene} playing />
      <button type="button" className="btn absolute top-4 right-4 z-30" onClick={() => box.current.close()}>Close</button>
    </dialog>
  )
}
