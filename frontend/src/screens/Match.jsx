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
import { allSpun, boardTargets, checkoutText, cupKit, dartsPulled, gameTitle, hasModeBoard, homeScreen, panelScore, panelSub, shortLabel, lastThrower } from '../gameInfo'

function DartSlots({ darts, active }) {
  return (
    <div className="flex gap-1.5 w-full max-lg:max-w-72">
      {[0, 1, 2].map((i) => {
        const d = darts[i]
        const unsure = d?.confidence && d.confidence !== 'confirmed'
        return (
          <span key={i} title={unsure ? 'Not every camera saw this dart' : undefined}
            className={`slot flex-1 min-w-0 min-h-9 sm:min-h-11 grid place-items-center rounded-md border-2 font-score font-bold leading-none text-xl sm:text-2xl ${
              !d ? 'border-dashed border-current opacity-25'
                : unsure ? 'border-treble' : active ? 'border-ink' : 'border-line'}`}>
            {d ? shortLabel(d.label) + (unsure ? '?' : '') : ''}
          </span>
        )
      })}
    </div>
  )
}

function Legs({ game, player, active, stacked }) {
  if (game.legs_to_win <= 1) return null
  return (
    <span className={`ml-auto shrink-0 flex ${stacked ? 'flex-col items-end gap-1 text-sm leading-none' : 'items-center gap-3'}`}>
      {game.sets_to_win > 1 && <span className="font-semibold whitespace-nowrap">Sets {player.sets}</span>}
      <span className="flex gap-1" role="img" aria-label={`${player.legs} of ${game.legs_to_win} legs`}>
        {Array.from({ length: game.legs_to_win }, (_, i) => (
          <span key={i} className={`w-3 h-3 rounded-full border-2 ${active ? 'border-ink' : 'border-mute'} ${
            i < player.legs ? (active ? 'bg-ink' : 'bg-mute') : ''}`} />
        ))}
      </span>
    </span>
  )
}

// `compact` is for three players or more: on a wide screen the score sits beside
// the name, unless the panel is tall enough to stack them. Sizes on a wide screen come from .score-panel in index.css.
function PlayerPanel({ game, player, avatar, pose, active, darts, compact, chars }) {
  const sub = panelSub(game, player) ?? (player.darts ? `Average ${player.avg.toFixed(1)}` : 'No average yet')
  const score = <div className="score font-score font-bold tabular-nums leading-[0.85] py-1">{panelScore(game, player)}</div>
  const quiet = active ? 'text-dim' : 'text-mute'
  const thrown = darts.reduce((sum, d) => sum + (d.points || 0), 0)
  const isX01 = (game.mode ?? 'X01') === 'X01'
  const face = <Avatar id={avatar} kit={cupKit(game, player.name)} pose={pose} className={`max-sm:hidden ${compact ? 'face w-10 h-10' : 'w-14 h-14 lg:w-[max(3rem,min(20cqw,15cqh))] lg:h-auto lg:aspect-square'}`} />
  const name = <h2 className={`name font-score font-bold leading-tight truncate text-2xl ${compact ? '' : 'sm:text-4xl'}`}>{player.name}</h2>
  const slots = (active || darts.length > 0) && <DartSlots darts={darts} active={active} />
  return (
    <section aria-label={player.name} aria-current={active ? 'true' : undefined} style={{ '--chars': chars }}
      className={`score-panel min-w-0 min-h-0 rounded-lg transition-colors ${compact ? 'p-3 sm:p-4 lg:px-4 lg:py-2.5' : 'score-duel p-3 sm:p-5'} ${
        active ? 'bg-sisal text-ink' : 'bg-panel'} ${player.state?.out ? 'opacity-45' : ''}`}>
      {compact ? (
        <div className="score-row h-full flex flex-col lg:flex-row lg:items-center gap-1 lg:gap-3">
          <div className="score-info lg:flex-1 min-w-0 flex flex-col gap-1 lg:gap-1.5 max-lg:contents">
            <div className="flex items-center gap-3 min-w-0">{face}{name}<Legs game={game} player={player} active={active} stacked /></div>
            <p className={`sub font-medium max-lg:order-2 ${quiet}`}>{sub}</p>
            <div className="max-lg:order-3 empty:hidden">{slots}</div>
          </div>
          {score}
        </div>
      ) : (
        <div className="h-full flex flex-col gap-1 sm:gap-2 lg:justify-evenly">
          <div className="flex items-center gap-3 min-w-0">{face}{name}<Legs game={game} player={player} active={active} /></div>
          {score}
          <p className={`sub font-medium ${quiet}`}>{sub}</p>
          {/* Kept in place on a wide screen, so nothing jumps as the turn passes. */}
          <div className={slots ? '' : 'invisible max-lg:hidden'}>{slots || <DartSlots darts={[]} />}</div>
          {isX01 && <p className={`sub min-h-6 ${quiet}`}>{darts.length > 0 ? `${active ? 'This' : 'Last'} visit ${thrown}` : '\u00a0'}</p>}
        </div>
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

  // Every score is drawn at the size the longest one needs.
  const chars = Math.max(3, ...players.map((p) => String(panelScore(game, p)).length))

  const panel = (i) => (
    <PlayerPanel key={i} game={game} player={players[i]} avatar={avatarMap[players[i].name]} active={i === current}
      pose={reaction?.index === i ? reaction.pose : undefined}
      compact={!duel} chars={chars} darts={(i === shownFor || players.length === 1) && !(pulled && i === current) ? shown : []} />
  )
  // Killer's panels already say everything its table would.
  const table = hasModeBoard(game) && game.mode !== 'Killer' && <ModeBoard game={game} hot={current} />
  // Sized from <main> (cqw, cqh), so it fits whatever the bar above and a table below leave.
  const board = (
    <div key="board" className="max-lg:col-span-2 max-lg:order-last flex flex-col items-center justify-center gap-2 min-w-0">
      <div className={`w-full aspect-square rounded-full max-w-[min(92vw,35rem)] lg:w-[min(48cqw,100cqh)] lg:max-w-none ${
        input.correcting ? 'ring-4 ring-treble' : ''}`}>
        <BroadcastBoard darts={toBoardDarts(onBoard.darts, undefined, getAvatar(avatarMap[players[onBoard.player]?.name]).look)} targets={boardTargets(game)} onPick={input.onPick} />
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh lg:h-dvh flex flex-col gap-3 p-3 sm:p-4">
      <header className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => onNavigate(homeScreen(game))} className="btn px-3" aria-label="Leave the match screen; the game keeps going">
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

      <main className={`flex-1 min-h-0 lg:[container-type:size] grid grid-cols-2 gap-3 ${game.paused ? 'opacity-40' : ''} ${
        players.length === 2 ? 'lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_auto]'}`}>
        {players.length === 2 && <>{panel(0)}{board}{panel(1)}</>}
        {players.length === 1 && <><div className="col-span-2 lg:col-span-1 grid">{panel(0)}</div>{board}</>}
        {players.length > 2 && (
          <>
            <div className="col-span-2 lg:col-span-1 min-h-0 flex flex-col gap-3">
              <div className={`flex-1 min-h-0 grid grid-cols-2 gap-3 lg:auto-rows-fr ${players.length === 3 ? 'lg:grid-cols-1' : table && players.length > 4 ? 'lg:grid-cols-3' : 'lg:[&>:last-child:nth-child(odd)]:col-span-2'}`}>{players.map((_, i) => panel(i))}</div>
              {table}
            </div>
            {board}
          </>
        )}
      </main>

      {duel && table}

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
          <p className="text-mute">{game.tour ? 'The match stops here and doesn’t count. You can play it again.' : 'The game stops here and no result is saved.'}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-go text-[1.375rem]" onClick={() => { post('/game/end'); onNavigate(homeScreen(game)) }}>End game</button>
            <button type="button" className="btn" onClick={() => setDialog(null)}>Keep playing</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
