import { useState } from 'react'
import Caricature from '../art/Caricature'
import Avatar from '../components/Avatar'
import Dialog from '../components/Dialog'
import PlayerPicker from '../components/PlayerPicker'
import Segmented from '../components/Segmented'
import TourRoad from '../components/TourRoad'
import { post } from '../config/api'
import { getAvatar } from '../config/avatars'
import { COACH_LOOK, COACH_NAME } from '../config/coach'
import { load } from '../config/storage'
import { rankedFace, tourId } from '../config/tour'
import { useFetched } from '../hooks/useFetched'

const TABS = [['road', 'The road'], ['ranks', 'Ranking'], ['career', 'Career']]
const sentence = (s) => s[0].toUpperCase() + s.slice(1)
const midSentence = (s) => s[0].toLowerCase() + s.slice(1)

function howFar({ wins, of }) {
  if (wins === of) return of === 1 ? 'Won' : 'Won it all'
  if (of === 1) return 'Lost'
  return ['Lost the final', 'Lost the semi-final', 'Lost the quarter-final'][of - wins - 1]
}

function Says({ title, text, pose = 'idle', className = '', children }) {
  return (
    <section className={`rounded-lg bg-panel grid sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] gap-x-7 items-end px-5 sm:px-7 pt-6 ${className}`}>
      <Caricature look={COACH_LOOK} pose={pose} framing="0 -22 200 222" className="w-full max-h-64 max-sm:order-2 max-sm:max-h-44" />
      <div className="flex flex-col items-start gap-3 self-center pb-6">
        <p className="heading">{COACH_NAME} says</p>
        <h1 className="title text-balance max-sm:text-[2.125rem]">{title}</h1>
        <p className="text-lg max-w-[62ch]">{text}</p>
        {children}
      </div>
    </section>
  )
}

function Progress({ career }) {
  const { venues, at, points } = career
  const next = venues[at + 1]
  if (!next) return <p className="font-semibold">{points} points. Every venue is open.</p>
  const share = (points - venues[at].at) / (next.at - venues[at].at)
  return (
    <div className="w-full max-w-lg">
      <div className="h-3.5 rounded-full bg-pit overflow-hidden"><div className="h-full rounded-full bg-sisal" style={{ width: `${Math.max(3, 100 * share)}%` }} /></div>
      <p className="mt-1.5">{points} points. {next.name} opens at {next.at}.</p>
    </div>
  )
}

// One venue: who is waiting there, and the button that starts or carries on a night.
function Venue({ career, index, blocked, live, busy, error, onPlay, onLeave, onBack }) {
  const v = career.venues[index]
  const { night } = career
  const tonight = night?.venue === index
  const round = tonight ? night.round : 0
  return (
    <section aria-label={v.name} className="rounded-lg bg-sisal text-ink p-5 sm:p-6 flex flex-col gap-3.5">
      <div>
        <h2 className="font-score font-bold text-4xl leading-none">{v.name}</h2>
        <p className="mt-2">{v.about}</p>
      </div>
      <ol className="flex flex-col gap-2">
        {v.route.map((foe, n) => {
          const beaten = n < round
          return (
            <li key={foe.id} className={`flex items-center gap-3 rounded-md p-2 ${tonight && n === round ? 'bg-ink/10' : ''} ${beaten ? 'opacity-55' : ''}`}>
              <Avatar id={tourId(foe.id)} className="w-12 h-12" />
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-lg leading-tight">{foe.name}</span>
                <span className="block text-dim">{v.route.length > 1 ? `${sentence(foe.round)}, averages` : 'Averages'} {foe.average.toFixed(0)}</span>
              </span>
              <span className="text-right text-dim leading-tight">{beaten ? 'Beaten' : v.open && <>You win<br /><b className="text-ink">{Math.round(foe.odds * 100)} in 100</b></>}</span>
            </li>
          )
        })}
      </ol>
      <p>{v.won ? 'Won before' : 'Prize'}: {midSentence(v.prize)}. Winning it all is worth {v.points.at(-1)} points{v.points.length > 2 ? `, going out first ${v.points[0]}` : `, losing ${v.points[0]}`}.</p>
      <div className="flex flex-wrap items-center gap-3 mt-auto">
        {live ? <button type="button" className="btn-go" onClick={onBack}>Back to the match</button>
          : !v.open ? <p className="font-semibold text-lg">Opens in {v.at - career.points} points.</p>
            : night && !tonight ? <p className="font-semibold text-lg">Finish the night at {career.venues[night.venue].name} first.</p>
              : (
                <button type="button" className="btn-go" disabled={busy || blocked} onClick={() => onPlay(index)}>
                  {!tonight ? v.go : round ? `Play the ${v.route[round].round}` : 'Play the first match'}
                </button>
              )}
        {tonight && !live && <button type="button" className="btn-quiet" disabled={busy || blocked} onClick={onLeave}>Go home</button>}
      </div>
      {(error || (blocked && v.open)) && <p role="status" className="font-semibold">{error ?? 'A match is being played. Finish it or end it first.'}</p>}
      {v.others.length > 0 && <p className="text-dim">Also in the draw: {v.others.join(', ')}.</p>}
      {v.open && !night && v.points.length > 2 && <p className="text-dim">You can stop after any match and carry on another day.</p>}
    </section>
  )
}

function Road({ career, avatar, onCoach, ...venue }) {
  const [picked, setPicked] = useState(career.night?.venue ?? career.at)
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:items-start">
      <div className="flex flex-col gap-6 min-w-0 max-lg:contents">
        <TourRoad career={career} look={getAvatar(avatar).look} picked={picked} onPick={setPicked} />
        <Says className="max-lg:order-last" title={career.title} text={career.text} pose={career.nights.at(-1)?.wins === career.nights.at(-1)?.of && career.nights.length ? 'proud' : 'idle'}>
          <Progress career={career} />
          <button type="button" className="btn mt-1" onClick={onCoach}>Practise with {COACH_NAME}</button>
        </Says>
      </div>
      <Venue career={career} index={picked} {...venue} />
    </div>
  )
}

function Ranking({ career, avatarMap }) {
  const rows = career.ranking
  return (
    <section className="max-w-3xl">
      <h1 className="title">Tour ranking</h1>
      <p className="text-lg text-mute mt-2 mb-5">Points from tour nights, against {career.computers} computer players. Your points never go down.</p>
      <ol>
        {rows.map((r, i) => {
          const face = r.person ? getAvatar(avatarMap[r.name]) : r.id ? getAvatar(tourId(r.id)) : rankedFace(r.name)
          const gap = i > 0 && rows[i - 1].place !== r.place - 1
          return (
            <li key={r.place} className={`flex items-center gap-4 px-3 py-1.5 border-b border-line ${gap ? 'mt-6 border-t' : ''} ${r.person ? 'bg-sisal text-ink rounded-md' : ''}`}>
              <span className="w-8 text-right font-score font-bold text-2xl tabular-nums">{r.place}</span>
              <span className="block shrink-0 rounded-full overflow-hidden w-10 h-10" style={{ background: face.bg }}><Caricature look={face.look} framing="bust" className="w-full h-full" /></span>
              <span className="flex-1 min-w-0 font-semibold text-lg truncate">{r.name}</span>
              <span className="tabular-nums font-semibold">{r.points}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Career({ career }) {
  const { nights, start, average, venues } = career
  const gain = average - start
  const top = Math.max(start, ...nights.map((n) => n.average ?? 0))
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-16">
      <section>
        <h1 className="title">{!nights.length ? 'Nothing here yet' : gain >= 1 ? `${gain.toFixed(1)} better than your opponents expect` : 'Every night so far'}</h1>
        <p className="text-lg text-mute mt-2 mb-5 max-w-[62ch]">
          Opponents are set from an average of {start.toFixed(1)}. You average {average.toFixed(1)} now. {nights.some((n) => n.venue) ? 'They stay put, so getting better is how you beat them.' : 'They settle on your first night out, and stay put after that.'}
        </p>
        <ol className="flex flex-col gap-3">
          {nights.map((n, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,13rem)_minmax(0,1fr)_3rem] items-center gap-3">
              <span><span className="block font-semibold leading-tight">{venues[n.venue].name}</span><span className="block text-mute text-[0.9375rem]">{howFar(n)}, +{n.gained}</span></span>
              <span className={`h-6 rounded-r ${n.wins === n.of ? 'bg-treble' : 'bg-mute'}`} style={{ width: `${(100 * (n.average ?? 0)) / top}%` }} />
              <span className="text-right tabular-nums font-semibold">{n.average?.toFixed(1) ?? '–'}</span>
            </li>
          ))}
        </ol>
        {nights.length > 0 && <p className="text-mute mt-4">Your three-dart average each night, oldest first. Red nights were won outright.</p>}
      </section>
      <section>
        <h2 className="heading mb-3">Prizes</h2>
        <ul>
          {venues.map((v) => (
            <li key={v.id} className={`flex flex-wrap justify-between gap-x-4 py-2.5 border-b border-line ${v.won ? '' : 'text-mute'}`}>
              <span className={v.won ? 'font-semibold' : ''}>{v.prize}</span><span>{v.won ? `Won at ${v.name}` : `Win ${v.name}`}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function PlayerTour({ name, avatarMap, live, blocked, onStart, onBack, onSwitch, onCoach }) {
  const [visit, setVisit] = useState(0)     // goes up to fetch again
  const { data: career, failed, error: refused } = useFetched(`/tour?name=${encodeURIComponent(name)}&visit=${visit}`)
  const [tab, setTab] = useState('road')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [leaving, setLeaving] = useState(false)
  if (failed) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-xl">{refused ?? 'The tour needs the server, and it can’t be reached.'}</p>
        <button type="button" className="btn" onClick={onSwitch}>Switch player</button>
      </div>
    )
  }
  if (!career) return <p className="text-xl text-mute">Finding {name} on the road…</p>

  const send = async (path, body, then) => {
    setBusy(true)
    setError(null)
    const res = await post(path, { name, ...body })
    setBusy(false)
    if (res?.ok) then()
    else setError(await res?.json().then((d) => d.detail, () => null) ?? 'That didn’t work. Is the server running?')
  }
  const play = (venue) => send('/tour/play', { venue, debug: load('debugRecording', false) }, onStart)
  const who = (
    <div className="flex items-center gap-3">
      <Avatar id={avatarMap[career.name] ?? avatarMap[name]} className="w-11 h-11" />
      <p className="leading-tight"><span className="block font-semibold text-lg">{career.name}</span><span className="text-mute">No. {career.place} in the world</span></p>
      <button type="button" className="btn" onClick={onSwitch}>Switch player</button>
    </div>
  )

  if (career.needs) {
    return (
      <div className="flex flex-col gap-6">
        {who}
        <Says title="Let me see you throw first"
          text={`I pick opponents who are right for you, so I need ${career.needs} more of your darts at 501. Play a leg on your own. If it ends sooner, play another.`}>
          {live ? <button type="button" className="btn-go" onClick={onBack}>Back to the leg</button>
            : <button type="button" className="btn-go" disabled={busy || blocked} onClick={() => play(null)}>Throw a leg of 501</button>}
          {(error || blocked) && <p role="status" className="font-semibold">{error ?? 'A match is being played. Finish it or end it first.'}</p>}
        </Says>
      </div>
    )
  }

  const { night, venues } = career
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        {who}
        <Segmented label="Tour" options={TABS} value={tab} onChange={setTab} />
      </div>
      {tab === 'road' && (
        <Road key={visit} career={career} avatar={avatarMap[career.name] ?? avatarMap[name]} live={live} blocked={blocked} busy={busy} error={error}
          onPlay={play} onLeave={() => setLeaving(true)} onBack={onBack} onCoach={onCoach} />
      )}
      {tab === 'ranks' && <Ranking career={career} avatarMap={avatarMap} />}
      {tab === 'career' && <Career career={career} />}
      {leaving && night && (
        <Dialog title="Go home for the night?" onClose={() => setLeaving(false)}>
          <p className="text-mute">{night.round
            ? `You keep ${venues[night.venue].points[night.round]} points for getting this far, and someone else plays the ${venues[night.venue].route[night.round].round}. To carry on another day instead, just leave it: your place is kept.`
            : 'You haven’t won a match yet, so the night doesn’t count and you can pick another venue.'}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-go text-[1.375rem]" disabled={busy}
              onClick={() => { setLeaving(false); send('/tour/leave', {}, () => setVisit(visit + 1)) }}>Go home</button>
            <button type="button" className="btn" onClick={() => setLeaving(false)}>Stay</button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

// A career for one player against the computer. `live`: their tour match is on
// the board. `blocked`: another match is.
export default function Tour({ avatarMap, picked, onPick, game, ...rest }) {
  if (picked) {
    const playing = game && !game.over && !game.practice
    const live = playing && game.tour?.player.toLowerCase() === picked.toLowerCase()
    return <PlayerTour key={picked} name={picked} avatarMap={avatarMap} live={live} blocked={playing && !live} onSwitch={() => onPick(null)} {...rest} />
  }
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="title">Whose tour is it?</h1>
        <p className="text-lg text-mute mt-2">From a front room to the world final, against the computer. Everyone has a career of their own.</p>
      </div>
      <PlayerPicker large avatarMap={avatarMap} onPick={onPick} action="Start the tour" />
    </div>
  )
}
