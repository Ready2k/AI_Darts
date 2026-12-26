// Compact per-mode boards that sit under the main scores: one row per player,
// one column per number, inning or round.

const TARGETS = [20, 19, 18, 17, 16, 15, 25]

const headCls = 'px-1 sm:px-2 py-1 font-score font-bold text-xl'
const rowCls = (hot) => (hot ? 'bg-sisal text-ink' : 'text-sisal')

// Chalk marks: slash, cross, then circled when closed.
function Marks({ n }) {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 mx-auto" role="img" aria-label={`${n} of 3 marks`}
      fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      {n >= 1 && <path d="M6 18 18 6" />}
      {n >= 2 && <path d="M6 6l12 12" />}
      {n >= 3 && <circle cx="12" cy="12" r="10" />}
    </svg>
  )
}

// Legs won, where no score panel shows them.
function Legs({ game, player }) {
  return (
    <>
      <span className="ml-2 inline-flex gap-1 align-middle" role="img" aria-label={`${player.legs} of ${game.legs_to_win} legs`}>
        {Array.from({ length: game.legs_to_win }, (_, i) => (
          <span key={i} className={`w-2.5 h-2.5 rounded-full border-2 border-current ${i < player.legs ? 'bg-current' : ''}`} />
        ))}
      </span>
      {game.sets_to_win > 1 && <span className="ml-2 font-medium whitespace-nowrap">Sets {player.sets}</span>}
    </>
  )
}

function Table({ label, head, children }) {
  return (
    <div className="overflow-x-auto rounded-lg bg-panel">
      <table className="w-full text-center tabular-nums" aria-label={label}>
        <thead className="text-mute"><tr>{head}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function CricketBoard({ game, hot, showLegs }) {
  const players = game.players
  const dead = (t) => players.every((p) => (p.state?.marks?.[t] ?? 0) >= 3)
  return (
    <Table label="Cricket marks" head={(
      <>
        <th scope="col" className="text-left px-2 sm:px-4 font-medium">Player</th>
        {TARGETS.map((t) => (
          <th key={t} scope="col" className={`${headCls} ${dead(t) ? 'line-through opacity-50' : 'text-sisal'}`}>{t === 25 ? 'Bull' : t}</th>
        ))}
        <th scope="col" className="px-2 sm:px-4 font-medium">Points</th>
      </>
    )}>
      {players.map((p, i) => (
        <tr key={i} className={rowCls(i === hot)}>
          <th scope="row" className="text-left px-2 sm:px-4 py-1.5 font-semibold">{p.name}{showLegs && <Legs game={game} player={p} />}</th>
          {TARGETS.map((t) => (
            <td key={t} className={dead(t) ? 'opacity-50' : ''}><Marks n={p.state?.marks?.[t] ?? 0} /></td>
          ))}
          <td className={headCls}>{p.score}</td>
        </tr>
      ))}
    </Table>
  )
}

function BaseballBoard({ game, hot, showLegs }) {
  const n = game.rounds ?? 9
  const cur = Math.min(game.round ?? 1, n)
  const innings = Array.from({ length: n }, (_, i) => i + 1)
  return (
    <Table label="Runs by inning" head={(
      <>
        <th scope="col" className="text-left px-2 sm:px-4 font-medium">Inning</th>
        {innings.map((i) => (
          <th key={i} scope="col" className={`${headCls} ${i === cur && !game.over ? 'text-sisal underline underline-offset-4' : ''}`}>{i}</th>
        ))}
        <th scope="col" className="px-2 sm:px-4 font-medium">Runs</th>
      </>
    )}>
      {game.players.map((p, pi) => (
        <tr key={pi} className={rowCls(pi === hot)}>
          <th scope="row" className="text-left px-2 sm:px-4 py-1.5 font-semibold">{p.name}{showLegs && <Legs game={game} player={p} />}</th>
          {innings.map((i) => <td key={i} className="px-2">{p.state?.innings?.[i - 1] ?? (i < cur ? 0 : '')}</td>)}
          <td className={headCls}>{p.score}</td>
        </tr>
      ))}
    </Table>
  )
}

function KillerBoard({ game, hot, showLegs }) {
  const max = game.lives ?? Math.max(1, ...game.players.map((p) => p.state?.lives ?? 1))
  return (
    <Table label="Killer lives" head={(
      <>
        <th scope="col" className="text-left px-2 sm:px-4 font-medium">Player</th>
        <th scope="col" className="px-2 font-medium">Number</th>
        <th scope="col" className="px-2 font-medium">Lives</th>
        <th scope="col" className="px-2 sm:px-4 font-medium">Status</th>
      </>
    )}>
      {game.players.map((p, i) => {
        const s = p.state ?? {}
        return (
          <tr key={i} className={`${rowCls(i === hot)} ${s.out ? 'opacity-45 animate-knockout' : ''}`}>
            <th scope="row" className={`text-left px-2 sm:px-4 py-1.5 font-semibold ${s.out ? 'line-through' : ''}`}>{p.name}{showLegs && <Legs game={game} player={p} />}</th>
            <td className={headCls}>{s.number}</td>
            <td>
              <span className="inline-flex gap-1.5 align-middle" role="img" aria-label={`${s.lives ?? 0} of ${max} lives`}>
                {Array.from({ length: max }, (_, k) => (
                  <span key={k} className={`w-3.5 h-3.5 rounded-full border-2 border-treble ${k < (s.lives ?? 0) ? 'bg-treble' : ''}`} />
                ))}
              </span>
            </td>
            <td className="px-2 sm:px-4 font-semibold">
              {s.out ? 'Out' : s.killer ? 'Killer' : game.arm_mode === 'marks' ? `Armed ${s.arm ?? 0} of 3` : 'Not armed'}
            </td>
          </tr>
        )
      })}
    </Table>
  )
}

function HalveItStrip({ game }) {
  const cur = Math.min(game.round ?? 1, game.tasks?.length ?? 1) - 1
  return (
    <ol aria-label="Rounds" className="flex flex-wrap justify-center gap-1">
      {(game.tasks ?? []).map((t, i) => (
        <li key={i} aria-current={i === cur && !game.over ? 'step' : undefined}
          className={`px-3 py-1 rounded-md font-score font-bold text-xl ${
            i === cur && !game.over ? 'bg-sisal text-ink' : i < cur || game.over ? 'text-mute line-through' : 'bg-panel'}`}>
          {t}
        </li>
      ))}
    </ol>
  )
}

// `hot` is the index of the player to light up: whoever is throwing, or the winner.
export default function ModeBoard({ game, hot, showLegs = false }) {
  switch (game.mode) {
    case 'Cricket': return <CricketBoard game={game} hot={hot} showLegs={showLegs && game.legs_to_win > 1} />
    case 'Baseball': return <BaseballBoard game={game} hot={hot} showLegs={showLegs && game.legs_to_win > 1} />
    case 'Killer': return <KillerBoard game={game} hot={hot} showLegs={showLegs && game.legs_to_win > 1} />
    case 'Halve It': return <HalveItStrip game={game} />
    default: return null
  }
}
