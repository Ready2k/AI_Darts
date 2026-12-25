import DartChoice from './DartChoice'

// Shown by both match views while a dart is being corrected. The board takes
// the click that says where it really landed.
export default function CorrectBar({ input, players, className = '' }) {
  return (
    <div role="group" aria-label="Correct a dart" className={`flex flex-wrap items-center gap-x-6 gap-y-2 ${className}`}>
      <p role="status" className="font-score font-semibold text-2xl leading-tight">Pick the wrong dart, then click where it really landed.</p>
      <DartChoice visits={input.visits} players={players} seq={input.chosen.seq} onChoose={input.choose} />
      <button type="button" className="btn" onClick={input.remove}>There was no dart</button>
    </div>
  )
}
