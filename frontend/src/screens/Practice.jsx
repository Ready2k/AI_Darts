import { useState } from 'react'
import { ArrowLeft, Undo2 } from 'lucide-react'
import AutodartsStatus from '../components/AutodartsStatus'
import Avatar from '../components/Avatar'
import CorrectBar from '../components/CorrectBar'
import Dialog from '../components/Dialog'
import { CoachSays, DrillBoard, DrillFacts, Pips } from '../components/Drill'
import PlayerPicker from '../components/PlayerPicker'
import StreamViewer from '../components/StreamViewer'
import { post } from '../config/api'
import { useBoardInput } from '../hooks/useBoardInput'
import { useCoachVoice } from '../hooks/useCoachVoice'
import { dartsPulled } from '../gameInfo'
import { targetText } from '../stats'

// One drill, filling the window like a match. The board scores the darts.
export default function Practice({ game, config, avatarMap, throwing, onNavigate }) {
  const [switching, setSwitching] = useState(false)
  const input = useBoardInput(game, config)
  useCoachVoice(game)
  const { practice, players } = game
  const [player] = players
  const last = practice.step + 1 >= practice.titles.length
  const ownCameras = config.source !== 'autodarts'
  const darts = input.visit?.darts ?? throwing ?? (game.turn?.length ? game.turn : dartsPulled(game) ? [] : game.display_turn ?? [])

  const leave = () => { post('/game/end'); onNavigate('coach') }
  const next = async () => { await post('/coach/next'); if (last) onNavigate('coach') }

  return (
    <div className="min-h-dvh lg:h-dvh flex flex-col gap-3 p-3 sm:p-4">
      <header className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={leave} className="btn px-3" aria-label="Leave practice"><ArrowLeft className="w-5 h-5" /></button>
        <Avatar id={avatarMap[player.name]} className="w-11 h-11" />
        <h1 className="heading mr-auto truncate">{player.name}</h1>
        {game.autodarts && !ownCameras && <AutodartsStatus status={game.autodarts} />}
        <button type="button" className="btn" onClick={input.undo}><Undo2 className="w-4 h-4" /> Undo dart</button>
        <button type="button" className={`btn ${input.correcting ? 'bg-sisal border-sisal text-ink' : ''}`}
          disabled={!input.canCorrect} onClick={input.toggleCorrect} aria-pressed={input.correcting}>
          {input.correcting ? 'Cancel correction' : 'Correct a dart'}
        </button>
        <button type="button" className="btn" onClick={() => setSwitching(true)}>Switch player</button>
      </header>

      <main className="flex-1 min-h-0 lg:[container-type:size] grid lg:grid-cols-[auto_minmax(0,1fr)] gap-6 lg:gap-12 items-center lg:px-6">
        <div className={`w-full max-w-[35rem] mx-auto lg:max-w-none lg:w-[min(52cqw,100cqh)] ${input.correcting ? 'rounded-full ring-4 ring-treble' : ''}`}>
          <DrillBoard practice={practice} darts={darts} onPick={input.onPick} />
        </div>
        <div className="flex flex-col gap-5 lg:gap-7 short:gap-4 max-w-2xl">
          <div>
            <p className="text-mute text-lg">Drill {practice.step + 1} of {practice.titles.length}: {practice.title}</p>
            <h2 className="font-score font-bold text-[clamp(2.75rem,6vw,7rem)] leading-none">{targetText(practice)}</h2>
          </div>
          <CoachSays text={practice.say.text} />
          {input.correcting ? <CorrectBar input={input} players={players} className="rounded-lg bg-panel p-4" /> : (
            <>
              <Pips pips={practice.pips} />
              <DrillFacts facts={practice.facts} />
            </>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={game.over ? 'btn-go' : 'btn'} onClick={next}>{!game.over ? 'Skip this drill' : last ? 'Finish session' : `Next: ${practice.titles[practice.step + 1]}`}</button>
            {ownCameras && config.cameras_present && <StreamViewer scriptName="detect" interactive className="w-24 aspect-video" />}
          </div>
          {ownCameras && config.awaiting_clear && <p className="text-mute">Take out your darts.</p>}
          {input.manual && !game.over && <p className="text-mute">Nothing is watching the board. Click where each dart lands.</p>}
        </div>
      </main>

      {switching && (
        <Dialog title="Who’s practising?" onClose={() => setSwitching(false)}>
          <p className="text-mute">Everyone gets their own drills. {player.name}’s darts so far are kept.</p>
          <PlayerPicker avatarMap={avatarMap} current={player.name} onPick={async (name) => { await post('/coach/start', { name }); setSwitching(false) }} />
        </Dialog>
      )}
    </div>
  )
}
