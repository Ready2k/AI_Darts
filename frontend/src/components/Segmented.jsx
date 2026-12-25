// A row of mutually exclusive choices. `options` is [value, label] pairs.
export default function Segmented({ label, options, value, onChange, className = '' }) {
  return (
    <div role="group" aria-label={label} className={`flex flex-wrap gap-1 ${className}`}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" onClick={() => onChange(v)} aria-pressed={v === value}
          className={`flex-1 min-h-11 px-4 rounded-md border font-semibold whitespace-nowrap transition-colors ${
            v === value ? 'bg-sisal border-sisal text-ink' : 'bg-baize border-line text-sisal hover:border-mute'}`}>
          {text}
        </button>
      ))}
    </div>
  )
}
