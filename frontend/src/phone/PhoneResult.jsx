import Caricature from '../art/Caricature'
import { getAvatar } from '../config/avatars'
import { gameTitle, winStats } from '../gameInfo'
import Figures from './Figures'
import { useAsk } from './useAsk'

export default function PhoneResult({ ask, name, party, game, avatars, mayStart }) {
  const { busy, error, send } = useAsk(ask)
  const me = game.players.find((p) => p.name === name)
  const shown = me ?? game.players.find((p) => p.name === game.winner) ?? game.players[0]
  const won = game.winner === shown.name
  const persona = getAvatar(avatars[shown.name])
  const beaten = game.players.filter((p) => p !== me)
  const title = !me ? `${game.winner} wins`
    : !won ? `${game.winner} beat you`
      : beaten.length === 1 ? `You beat ${beaten[0].name}` : 'You win'

  return (
    <div className="flex flex-col gap-4 flex-1">
      <div className="rounded-lg overflow-hidden h-[34dvh] shrink-0" style={{ background: persona.bg }}>
        <Caricature look={persona.look} pose={won ? 'celebrate' : 'defeated'} className="w-full h-full pt-3" />
      </div>
      <div>
        <p className="text-mute font-semibold">{gameTitle(game)}</p>
        <h1 className="title break-words">{title}</h1>
      </div>
      <Figures items={winStats(game, shown)} />
      {mayStart ? (
        <>
          {party.rematch && <button type="button" className="btn-go" disabled={busy} onClick={() => send('rematch')}>Rematch</button>}
          <button type="button" className="btn min-h-13" disabled={busy} onClick={() => send('lobby')}>Pick another game</button>
        </>
      ) : <p className="text-mute">{party.people[0].name} can start the next game.</p>}
      {error && <p role="alert" className="font-semibold">{error}</p>}
    </div>
  )
}
