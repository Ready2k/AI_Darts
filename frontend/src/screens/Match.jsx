import { useState } from 'react'
import { ArrowLeft, Camera, Pause, Play, Undo2 } from 'lucide-react'
import JibeSwitch from '../components/JibeSwitch'
import AutodartsStatus from '../components/AutodartsStatus'
import Avatar from '../components/Avatar'
import CameraDialog from '../components/CameraDialog'
import CorrectBar from '../components/CorrectBar'
import Dialog from '../components/Dialog'
import ModeBoard from '../components/ModeBoard'
import StreamViewer from '../components/StreamViewer'
import Winner from '../components/Winner'
import BroadcastBoard from '../cinematic/BroadcastBoard'
import KillerSpin from '../cinematic/KillerSpin'
import { toBoardDarts } from '../cinematic/geometry'
import { getAvatar } from '../config/avatars'
import { useBoardInput } from '../hooks/useBoardInput'
import { useFinishCall } from '../hooks/useFinishCall'
import { useIntroStage } from '../hooks/useIntroStage'
import { useReaction } from '../hooks/useReaction'
import { post } from '../config/api'
import { allSpun, boardTargets, checkoutText, cupKit, dartsPulled, gameTitle, hasModeBoard, panelScore, panelSub, shortLabel, lastThrower } from '../gameInfo'

function DartSlots({ darts, active }) {
  return (
    <div className="flex gap-1.5 w-full max-w-72">
      {[0, 1, 2].map((i) => {
        const d = darts[i]
        const unsure = d?.confidence && d.confidence !== 'confirmed'
        return (
          <span key={i} title={unsure ? 'Not every camera saw this dart' : undefined}
            className={`flex-1 min-h-9 sm:min-h-11 grid place-items-center rounded-md border-2 font-score font-bold text-xl sm:text-2xl ${
              !d ? 'border-dashed border-current opacity-25'
                : unsure ? 'border-treble' : active ? 'border-ink' : 'border-line'}`}>
            {d ? shortLabel(d.label) + (unsure ? '?' : '') : ''}
          </span>
        )
      })}
    </div>
  )
}

function PlayerPanel({ game, player, avatar, pose, active, darts, compact }) {
  const sub = panelSub(game, player)
  const score = panelScore(game, player)
  const quiet = active ? 'text-dim' : 'text-mute'
  const thrown = darts.reduce((sum, d) => sum + (d.points || 0), 0)
  const isX01 = (game.mode ?? 'X01') === 'X01'
  return (
    <section aria-label={player.name} aria-current={active ? 'true' : undefined}
      className={`min-w-0 rounded-lg p-3 sm:p-5 flex flex-col gap-1 sm:gap-2 transition-colors ${compact ? '' : 'lg:justify-center'} ${
        active ? 'bg-sisal text-ink' : 'bg-panel'} ${player.state?.out ? 'opacity-45' : ''}`}>
      <div className="flex items-center gap-3 min-w-0">
        <Avatar id={avatar} kit={cupKit(game, player.name)} pose={pose} className={`max-sm:hidden ${compact ? 'w-10 h-10' : 'w-14 h-14'}`} />
        <h2 className={`font-score font-bold leading-tight truncate ${compact ? 'text-2xl' : 'text-2xl sm:text-4xl'}`}>{player.name}</h2>
        {game.legs_to_win > 1 && (
          <span className="ml-auto shrink-0 flex gap-1" role="img" aria-label={`${player.legs} of ${game.legs_to_win} legs`}>
            {Array.from({ length: game.legs_to_win }, (_, i) => (
              <span key={i} className={`w-3 h-3 rounded-full border-2 ${active ? 'border-ink' : 'border-mute'} ${
                i < player.legs ? (active ? 'bg-ink' : 'bg-mute') : ''}`} />
            ))}
          </span>
        )}
      </div>
      <div className={`font-score font-bold tabular-nums leading-[0.85] py-1 ${
        compact ? 'text-6xl lg:text-7xl' : 'text-[clamp(72px,14vw,220px)]'}`}>{score}</div>
      <p className={`font-medium ${quiet}`}>{sub ?? (player.darts ? `Average ${player.avg.toFixed(1)}` : 'No average yet')}</p>
      {(active || darts.length > 0) && <DartSlots darts={darts} active={active} />}
      {!compact && (
        <p className={`min-h-6 ${quiet}`}>{isX01 && darts.length > 0 ? `${active ? 'This' : 'Last'} visit ${thrown}` : ''}</p>
      )}
    </section>
  )
}

// One line that always says what to do or what just happened.
function statusLine({ game, config, input }) {
  const player = game.players[game.current]
  const finish = checkoutText(game)
  if (finish) return `${player.name} can finish: ${finish}`
  if (/BUST|wins|HALVED|GOTCHA|KNOCKS|OUT|EXTRA|SWAP/.test(game.message || '')) return game.message
  if (config.source !== 'autodarts' && config.awaiting_clear) return 'Take out your darts.'
  if (input.manual && input.onPick) return `${player.name} to throw. Click the board to score each dart.`
  return `${player.name} to throw`
}

export default function Match({ game, config, avatarMap, throwing, onBroadcast, onNavigate }) {
  const [dialog, setDialog] = useState(null)   // 'end' | 'cameras' | null
  const input = useBoardInput(game, config)
  const reaction = useReaction(game)
  useFinishCall(game)

  // Killer with phones: everyone draws a number first, in this view too.
  const [drawn, setDrawn] = useState(() => allSpun(game))
  if (game.over && drawn) setDrawn(false)        // a rematch draws again
  const spinning = !!game.party && game.mode === 'Killer' && !game.over && !game.dart_seq && !drawn
  useIntroStage(spinning ? 'spin' : null, game.party?.go, () => setDrawn(true))

  if (game.over) return <Winner game={game} avatarMap={avatarMap} onNavigate={onNavigate} />

  if (spinning) {
    return (
      <div className="relative h-dvh">
        <KillerSpin game={game} auto onConfirm={() => setDrawn(true)} />
      </div>
    )
  }

  const { players, current } = game
  const midVisit = throwing ?? (game.turn?.length ? game.turn : null)
  const shown = midVisit ?? game.display_turn ?? []
  const shownFor = midVisit ? current : lastThrower(game)
  // Once the darts are out, clear them from the board and from the panel of
  // whoever throws next. The board shows them again to correct one.
  const pulled = !midVisit && dartsPulled(game)
  const onBoard = input.visit ?? { player: shownFor, darts: pulled ? [] : shown }
  const duel = players.length <= 2
  const ownCameras = config.source !== 'autodarts'

  const panel = (i) => (
    <PlayerPanel key={i} game={game} player={players[i]} avatar={avatarMap[players[i].name]} active={i === current}
      pose={reaction?.index === i ? reaction.pose : undefined}
      compact={!duel} darts={(i === shownFor || players.length === 1) && !(pulled && i === current) ? shown : []} />
  )
  // Killer's panels already say everything its table would.
  const table = hasModeBoard(game) && game.mode !== 'Killer'
  const tableHeight = !table ? 0 : game.mode === 'Halve It' ? 50 : 60 + 38 * players.length
  const board = (
    <div key="board" style={{ '--table': `${tableHeight}px` }} className="max-lg:col-span-2 max-lg:order-last flex flex-col items-center justify-center gap-2 min-w-0">
      <div className={`w-full aspect-square rounded-full max-w-[min(92vw,560px)] lg:w-[min(46vw,calc(100dvh-190px-var(--table)))] lg:max-w-none ${
        input.correcting ? 'ring-4 ring-treble' : ''}`}>
        <BroadcastBoard darts={toBoardDarts(onBoard.darts, undefined, getAvatar(avatarMap[players[onBoard.player]?.name]).look)} targets={boardTargets(game)} onPick={input.onPick} />
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh lg:h-dvh flex flex-col gap-3 p-3 sm:p-4">
      <header className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onNavigate('play')} className="btn px-3" aria-label="Leave the match screen; the game keeps going">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="heading px-1 mr-auto">{gameTitle(game)}</h1>
        {game.autodarts && !ownCameras && <AutodartsStatus status={game.autodarts} />}
        <button type="button" className="btn" onClick={input.undo}><Undo2 className="w-4 h-4" /> Undo dart</button>
        <button type="button" className={`btn ${input.correcting ? 'bg-sisal border-sisal text-ink' : ''}`}
          disabled={!input.canCorrect} onClick={input.toggleCorrect} aria-pressed={input.correcting}>
          {input.correcting ? 'Cancel correction' : 'Correct a dart'}
        </button>
        <button type="button" className="btn" onClick={() => post('/game/pause', { paused: !game.paused })}>
          {game.paused ? <><Play className="w-4 h-4" /> Resume</> : <><Pause className="w-4 h-4" /> Pause</>}
        </button>
        <JibeSwitch party={game.party} />
        <button type="button" className="btn" onClick={onBroadcast}>Broadcast view</button>
        <button type="button" className="btn" onClick={() => setDialog('end')}>End game</button>
      </header>

      <main className={`flex-1 min-h-0 grid grid-cols-2 gap-3 ${game.paused ? 'opacity-40' : ''} ${
        players.length === 2 ? 'lg:grid-cols-[1fr_auto_1fr]' : 'lg:grid-cols-[1fr_auto]'}`}>
        {players.length === 2 && <>{panel(0)}{board}{panel(1)}</>}
        {players.length === 1 && <><div className="col-span-2 lg:col-span-1 grid">{panel(0)}</div>{board}</>}
        {players.length > 2 && (
          <>
            <div className="col-span-2 lg:col-span-1 grid grid-cols-2 gap-3 lg:auto-rows-fr">{players.map((_, i) => panel(i))}</div>
            {board}
          </>
        )}
      </main>

      {table && <ModeBoard game={game} hot={current} />}

      <footer className="flex items-center gap-3 rounded-lg bg-panel p-2 pl-4 min-h-16">
        {input.correcting ? <CorrectBar input={input} players={players} className="flex-1" /> : (
          <p role="status" className="flex-1 font-score font-semibold text-2xl sm:text-3xl leading-tight">
            {game.paused ? 'Paused' : statusLine({ game, config, input })}
          </p>
        )}
        {/* Our own detection only runs once its stream is opened, so the
            thumbnail is what starts scoring, not just a picture. Without
            cameras, opening it would only start a worker that gives up. */}
        {ownCameras && config.cameras_present && dialog !== 'cameras' && (
          <div className="relative shrink-0">
            <StreamViewer scriptName="detect" interactive className="w-20 sm:w-24 aspect-video" />
            <button type="button" onClick={() => setDialog('cameras')} aria-label="Enlarge the camera view"
              className="absolute inset-0 grid place-items-center rounded-md bg-pit/40 hover:bg-pit/10">
              <Camera className="w-5 h-5" />
            </button>
          </div>
        )}
      </footer>

      {dialog === 'cameras' && <CameraDialog kind="detect" onClose={() => setDialog(null)} />}
      {dialog === 'end' && (
        <Dialog title="End this game?" onClose={() => setDialog(null)}>
          <p className="text-mute">The game stops here and no result is saved.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-go text-[22px]" onClick={() => { post('/game/end'); onNavigate('play') }}>End game</button>
            <button type="button" className="btn" onClick={() => setDialog(null)}>Keep playing</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
