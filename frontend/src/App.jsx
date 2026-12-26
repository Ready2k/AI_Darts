import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useGame } from './hooks/useGame'
import { useDecor } from './hooks/useDecor'
import { useConfig } from './hooks/useConfig'
import { useThrowAnimation } from './hooks/useThrowAnimation'
import { ThrowState } from './config/timing'
import { API_URL, post } from './config/api'
import { withGuests } from './config/avatars'
import { load, store } from './config/storage'
import { TOUR_AVATARS } from './config/tour'
import GearToast from './components/GearToast'
import JibeBubble from './components/JibeBubble'
import ReviewDialog from './components/ReviewDialog'
import CinematicDemo from './cinematic/CinematicDemo'
import CinematicGame from './cinematic/CinematicGame'
import { unlockAudio, sound } from './cinematic/audio'
import { GAME_SHOT, visitCall } from './cinematic/scoreSpeech'
import { SCRIPTS } from './cinematic/scripts'
import Play from './screens/Play'
import Lobby from './screens/Lobby'
import Match from './screens/Match'
import Tour from './screens/Tour'
import Cups from './screens/Cups'
import Stats from './screens/Stats'
import Coach from './screens/Coach'
import Practice from './screens/Practice'
import SettingsScreen from './screens/SettingsScreen'

const NAV = [['play', 'Play'], ['tour', 'Tour'], ['cups', 'Cups'], ['stats', 'Stats'], ['coach', 'Coach'], ['settings', 'Settings']]

const hasGame = (g) => g && g.running !== false && Array.isArray(g.players)

function App() {
  const [screen, setScreen] = useState('play')   // play | tour | cups | stats | coach | settings | match | lobby
  const game = useGame()
  const [config, saveConfig] = useConfig()
  // Player-name → avatar-id map. Persisted so a mid-match reload keeps the
  // caricatures; merged on each new game so past players keep their look.
  const [avatarMap, setAvatarMap] = useState(() => load('avatarMap', {}))
  const [demoScript, setDemoScript] = useState(null)
  const [broadcast, setBroadcast] = useState(() => load('cinematicMode', 0) === 1)
  // The game in play when a new one was requested. Until the server sends the
  // new one, the match screen would flash the old game (and skip the walk-ons).
  // A game with no darts thrown isn't stale: a restart may look identical to it.
  const [staleGame, setStaleGame] = useState(null)

  // Turning the broadcast on is a user gesture, so it can unlock audio and
  // switch the caller on.
  const chooseView = (on) => {
    setBroadcast(on)
    store('cinematicMode', on ? 1 : 0)
    if (on) { unlockAudio(); sound.setEnabled(true) }
  }

  const { animState, currentDart, triggerThrow, triggerWalkOn } = useThrowAnimation()
  const pendingAnnouncement = useRef(null)

  const launchDemo = useCallback(() => {
    unlockAudio()
    setDemoScript(SCRIPTS[Math.floor(Math.random() * SCRIPTS.length)])
  }, [])

  useEffect(() => {
    window.addEventListener('start-demo', launchDemo)
    return () => window.removeEventListener('start-demo', launchDemo)
  }, [launchDemo])

  // animatingTurn holds the full set of darts to show on the board during a
  // throw animation. Cleared in onScored. Needed for the 3rd dart: game.turn
  // resets to [] synchronously in the backend, so we capture display_turn
  // (which includes the just-completed visit via _last_visit_turn) before it
  // disappears from the game state.
  const [animatingTurn, setAnimatingTurn] = useState(null)
  const [displayedGame, setDisplayedGame] = useState(game)
  const uiGame = displayedGame || game
  // Latest mode, read by the animation-driven sound effect without re-subscribing.
  const gameModeRef = useRef(uiGame?.mode)
  useEffect(() => { gameModeRef.current = uiGame?.mode }, [uiGame?.mode])

  // Dart detection via dart_seq (monotonic) rather than turn.length so that
  // the 3rd dart of a visit is detected even after game.turn has reset to [].
  useEffect(() => {
    if (!hasGame(game) || !hasGame(displayedGame)) {
      setTimeout(() => { setAnimatingTurn(null); setDisplayedGame(game) }, 0)
      return
    }

    const prevSeq = displayedGame.dart_seq ?? 0
    const nextSeq = game.dart_seq ?? 0

    if (nextSeq > prevSeq) {
      // New dart — get it from display_turn (handles the 3rd-dart reset case)
      const dispTurn = game.display_turn || game.turn || []
      const newDart = dispTurn[dispTurn.length - 1]
      // Capture game in a const so the closure below always sees this snapshot
      const capturedGame = game

      // Compute visit-total announcement when this dart ends the visit.
      // turn resets to [] in the backend on turn completion, so an empty turn
      // with a non-empty display_turn means the visit just finished.
      const turnOver = (capturedGame.turn?.length ?? 1) === 0
      const isX01 = (capturedGame.mode ?? 'X01') === 'X01'
      if (turnOver && dispTurn.length > 0) {
        const visitTotal = dispTurn.reduce((sum, d) => sum + (d.points || 0), 0)
        const isBust = capturedGame.message?.includes('BUST') ?? false
        const isLegWon = capturedGame.message?.includes('wins') ?? false
        if (isX01) {
          // In X01 the visit total IS the score, so call it out.
          pendingAnnouncement.current = {
            ...visitCall(visitTotal, { bust: isBust, legWon: isLegWon }),
            visitTotal,
            legWon: isLegWon,
          }
        } else if (!capturedGame.practice && (isLegWon || capturedGame.over)) {
          // Other modes: the dart face-values aren't the score, so never read
          // the total out — only celebrate the game shot.
          pendingAnnouncement.current = { ...GAME_SHOT, visitTotal: 0, legWon: true }
        } else {
          pendingAnnouncement.current = null
        }
      } else {
        pendingAnnouncement.current = null
      }

      setTimeout(() => {
        if (!newDart) { setDisplayedGame(capturedGame); return }
        setAnimatingTurn(dispTurn)
        triggerThrow({
          dartResult: newDart,
          mode: 'detected',
          onScored: () => {
            setAnimatingTurn(null)
            setDisplayedGame(capturedGame)
          },
        })
      }, 0)
    } else if (nextSeq < prevSeq) {
      // Undo or game reset
      setTimeout(() => { setAnimatingTurn(null); setDisplayedGame(game) }, 0)
    } else if (game !== displayedGame) {
      // Same dart_seq but the game object changed — a non-dart state update such
      // as Killer numbers being assigned in the spin phase, or a config tweak.
      // No animation involved, so just sync it straight through.
      setTimeout(() => setDisplayedGame(game), 0)
    }
    // Player changes are handled automatically via setDisplayedGame(game) in onScored
  }, [game, triggerThrow, displayedGame])

  // Walk-on animation when the active player changes (fires after onScored updates displayedGame)
  const prevPlayerRef = useRef(-1)
  useEffect(() => {
    if (!hasGame(displayedGame) || displayedGame.over) { prevPlayerRef.current = -1; return }
    if (prevPlayerRef.current !== displayedGame.current) {
      prevPlayerRef.current = displayedGame.current
      triggerWalkOn()
    }
  }, [displayedGame, triggerWalkOn])

  // Sound effects tied to the throw animation lifecycle
  useEffect(() => {
    if (animState === ThrowState.THROWING) {
      // Killer darts are "fired" — a gunshot instead of the usual whoosh.
      if (gameModeRef.current === 'Killer') sound.gunshot()
      else sound.whoosh()
    } else if (animState === ThrowState.IMPACT) {
      sound.thud()
    } else if (animState === ThrowState.SCORING && currentDart) {
      const ann = pendingAnnouncement.current
      if (ann) {
        pendingAnnouncement.current = null
        if (ann.legWon) sound.cheer(true)
        else if (ann.visitTotal >= 100) sound.cheer(false)
        sound.say(ann.text, { delivery: ann.delivery, priority: ann.legWon })
      }
    } else if (animState === ThrowState.CELEBRATING) {
      sound.cheer(true)
    }
  }, [animState, currentDart])

  const rememberAvatars = (avatars) => {
    const next = { ...avatarMap, ...avatars }
    store('avatarMap', next)
    setAvatarMap(next)
  }
  const goToMatch = () => { setStaleGame(game?.dart_seq ? game : null); setScreen('match') }

  const live = hasGame(game)
  const party = game?.party
  // On the tour the computer players come with their own characters.
  const onTour = !!game?.tour
  const ownAvatars = useMemo(() => (onTour ? { ...avatarMap, ...TOUR_AVATARS } : avatarMap), [avatarMap, onTour])
  const avatars = withGuests(ownAvatars, game?.characters)
  useDecor(ownAvatars, party)

  // A phone started a game: show it, whatever is on this screen.
  const [seenStarts, setSeenStarts] = useState(null)
  if (party && live && party.starts !== seenStarts) {
    // Reloading this page mid-match doesn't count as a start.
    if (seenStarts != null) goToMatch()
    setSeenStarts(party.starts)
  } else if (party && !live && seenStarts == null) setSeenStarts(party.starts)
  // Closing and reopening the server starts the count again.
  if (!party && seenStarts != null) setSeenStarts(null)

  // Resolves to whether phones can join. The full show goes on this screen.
  const openParty = async () => {
    chooseView(true)
    const res = party ? { ok: true } : await post('/party/open')
    if (res?.ok) setScreen('lobby')
    return !!res?.ok
  }
  const [practising, setPractising] = useState(null)   // whose session the Coach screen shows
  const [touring, setTouring] = useState(null)         // and whose career the Tour screen shows
  const onPractice = live && !!uiGame?.practice
  const leaveMatch = (to) => {
    if (to === 'tour') setTouring(uiGame.tour.player)
    setScreen(to === 'play' && party ? 'lobby' : to)
  }
  // The phones' lobby is home while a party is open: a game that ends goes back to it.
  const onLobby = !!party && (screen === 'lobby' || (screen === 'match' && !live))
  const onMatch = screen === 'match' && live && hasGame(uiGame) && (!staleGame || (game !== staleGame && uiGame !== staleGame))
  const shownScreen = screen === 'match' || screen === 'lobby' ? 'play' : screen

  return (
    <>
      {onMatch ? (
        uiGame.practice ? (
          <Practice game={uiGame} config={config} avatarMap={avatars} throwing={animatingTurn} onNavigate={(to) => {
            setPractising(uiGame.players[0].name)
            setScreen(to)
          }} />
        ) : broadcast ? (
          <CinematicGame
            game={uiGame} avatarMap={avatars} handsFree={!!party} animState={animState} throwing={animatingTurn}
            config={config}
            cameraSrc={config.source !== 'autodarts' && config.cameras_present ? `${API_URL}/stream/detect` : null}
            onExit={() => chooseView(false)}
            onNavigate={leaveMatch}
            onPause={(paused) => post('/game/pause', { paused })}
          />
        ) : (
          <Match game={uiGame} config={config} avatarMap={avatars} throwing={animatingTurn}
            onBroadcast={() => chooseView(true)} onNavigate={leaveMatch} />
        )
      ) : onLobby ? (
        <Lobby party={party} avatars={avatars} live={live && !game.over} onNavigate={setScreen} />
      ) : (
        <div className="min-h-dvh flex flex-col">
          <header className="bg-pit">
            <div className="max-w-[120rem] mx-auto px-4 sm:px-8 flex flex-wrap items-center gap-x-6 gap-y-1 py-2">
              <span className="font-score font-bold text-3xl">Big Stage Darts</span>
              <nav aria-label="Main" className="flex gap-1 max-sm:order-last max-sm:w-full">
                {NAV.map(([id, label]) => (
                  <button key={id} type="button" onClick={() => setScreen(id)} aria-current={shownScreen === id ? 'page' : undefined}
                    className={`min-h-11 px-1 sm:px-4 rounded-md font-semibold max-sm:flex-1 max-sm:text-[0.9375rem] ${
                      shownScreen === id ? 'bg-sisal text-ink' : 'text-sisal hover:bg-panel'}`}>{label}</button>
                ))}
              </nav>
              {party && <button type="button" onClick={() => setScreen('lobby')} className="btn ml-auto">Phone lobby</button>}
              {live && (
                <button type="button" onClick={() => setScreen('match')} className={`btn ${party ? '' : 'ml-auto'}`}>
                  {onPractice ? 'Back to practice' : game.over ? 'See result' : 'Back to match'}
                </button>
              )}
            </div>
          </header>
          {config.offline && (
            <p role="alert" className="bg-treble text-white font-semibold px-4 sm:px-8 py-3 text-center">
              The server isn’t running. Start it with ./start.sh (start.bat on Windows) and this page will reconnect.
            </p>
          )}
          <main className="flex-1 w-full max-w-[120rem] mx-auto px-4 sm:px-8 py-6 sm:py-8 short:py-4 flex flex-col">
            {shownScreen === 'play' && (
              <Play config={config} onPhones={openParty} onStarted={(avatars) => { rememberAvatars(avatars); goToMatch() }} />
            )}
            {shownScreen === 'tour' && (
              <Tour avatarMap={avatars} picked={touring} onPick={setTouring} game={live ? game : null}
                onStart={() => { unlockAudio(); goToMatch() }} onBack={() => setScreen('match')}
                onCoach={() => { setPractising(touring); setScreen('coach') }} />
            )}
            {shownScreen === 'cups' && (
              <Cups cup={game?.tournament} game={live ? game : null} avatarMap={avatars}
                onStart={async (cup, avatars) => { unlockAudio(); rememberAvatars(avatars); await post('/tournament/new', cup); goToMatch() }}
                onPlay={async () => { unlockAudio(); await post('/tournament/next'); goToMatch() }}
                onNavigate={setScreen} />
            )}
            {shownScreen === 'stats' && <Stats onNavigate={setScreen} />}
            {shownScreen === 'coach' && (
              <Coach avatarMap={avatars} picked={practising} onPick={setPractising}
                blocked={live && !game.over && !game.practice} onStart={() => { unlockAudio(); goToMatch() }} />
            )}
            {shownScreen === 'settings' && (
              <SettingsScreen config={config} onSaveConfig={saveConfig} hasLiveGame={live && !game.over}
                broadcast={broadcast} onBroadcast={chooseView} onDemo={launchDemo} />
            )}
          </main>
        </div>
      )}

      {demoScript && <CinematicDemo script={demoScript} onExit={() => setDemoScript(null)} />}
      <GearToast game={uiGame} />
      <JibeBubble jibe={party?.jibe} spoken={party?.rules.jibes === 'spoken'} game={onMatch ? uiGame : null} avatars={avatars} />
      {hasGame(uiGame) && uiGame.review && <ReviewDialog game={uiGame} />}
    </>
  )
}

export default App
