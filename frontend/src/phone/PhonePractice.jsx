import Avatar from '../components/Avatar'
import { CoachSays, DrillBoard, DrillFacts, Pips } from '../components/Drill'
import { dartsPulled } from '../gameInfo'
import FixDart from './FixDart'
import { useAsk } from './useAsk'
import { targetText } from '../stats'

// A drill, held in the hand at the oche. The board and the coach's voice are
// with the computer.
export default function PhonePractice({ ask, name, game, avatars, mayControl }) {
  const { busy, error, send } = useAsk(ask)
  const { practice, players: [player] } = game
  const last = practice.step + 1 >= practice.titles.length
  const darts = game.turn?.length ? game.turn : dartsPulled(game) ? [] : game.display_turn ?? []
  return (
    <div className="flex flex-col gap-4 flex-1">
      <div className="flex items-center gap-3">
        <Avatar id={avatars[player.name]} className="w-12 h-12" />
        <div className="min-w-0">
          <p className="text-mute leading-tight">{player.name === name ? 'You' : player.name}, drill {practice.step + 1} of {practice.titles.length}</p>
          <p className="font-semibold leading-tight">{practice.title}</p>
        </div>
      </div>
      <h1 className="font-score font-bold text-5xl leading-none">{targetText(practice)}</h1>
      <CoachSays text={practice.say.text} />
      <DrillBoard practice={practice} darts={darts} className="max-w-[min(100%,46dvh)] mx-auto" />
      <Pips pips={practice.pips} />
      <DrillFacts facts={practice.facts} />
      {mayControl && (
        <div className="sticky -bottom-4 -mx-4 -mb-4 mt-auto px-4 py-3 bg-baize border-t border-line flex flex-col gap-2">
          {error && <p role="alert" className="font-semibold">{error}</p>}
          <button type="button" className={game.over ? 'btn-go w-full' : 'btn'} disabled={busy} onClick={() => send('practice/next')}>
            {!game.over ? 'Skip this drill' : last ? 'Finish session' : `Next: ${practice.titles[practice.step + 1]}`}
          </button>
          <div className="grid grid-cols-2 gap-2 [&>:only-child]:col-span-2">
            <FixDart ask={ask} game={game} />
            <button type="button" className="btn" disabled={busy} onClick={() => send('end')}>Stop practising</button>
          </div>
        </div>
      )}
    </div>
  )
}
