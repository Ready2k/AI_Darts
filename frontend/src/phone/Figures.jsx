// A short row of [label, value] figures.
export default function Figures({ items }) {
  return (
    <dl className={`grid gap-2 ${items.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {items.map(([label, value]) => (
        <div key={label} className="rounded-md bg-panel px-3 py-2.5 flex flex-col-reverse justify-end">
          <dt className="text-mute text-[15px]">{label}</dt>
          <dd className="font-score font-bold text-3xl leading-none tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
