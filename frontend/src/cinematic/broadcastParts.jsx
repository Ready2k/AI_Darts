// Shared broadcast-style presentational pieces used by both the scripted
// CinematicDemo and the live CinematicGame view: the blister-pack walk-on
// card, the flanking match-side caricatures, the lower-third score panel,
// the confetti burst, and the full cin-* stylesheet.
import { useMemo, useRef, useState, useEffect } from 'react'
import { Trophy, RotateCcw } from 'lucide-react'
import Caricature, { KitIcon } from '../art/Caricature'
import BroadcastBoard from './BroadcastBoard'
import { mmToPct } from './geometry'
import { THEME_CSS, themeFor } from './modeThemes'
import { shortLabel } from '../gameInfo'
import { LOOKS } from '../config/looks'

export const HEART = 'M12,21 C5,16 2,11 2,7.5 C2,4.5 4.5,2.5 7,2.5 C9,2.5 10.8,3.6 12,5.4 ' +
  'C13.2,3.6 15,2.5 17,2.5 C19.5,2.5 22,4.5 22,7.5 C22,11 19,16 12,21 Z'

// ── Walk-on: blister-pack player card ───────────────────────────────────────
export function WalkOnCard({ pl }) {
  const look = pl.look || LOOKS[pl.variant] || LOOKS.pubguy
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center gap-10 px-6">
      {/* Entrance spotlight + strobe sweep behind the blister-pack card. */}
      <div className="cin-walkon-spot" style={{ '--glow': pl.color }} />
      <div className="cin-walkon-strobe" />
      <div className="cin-card" style={{ '--glow': pl.color }}>
        <div className="cin-card-tab" />
        <svg className="cin-card-heart" viewBox="0 0 24 24"><path d={HEART} fill={pl.color} /></svg>
        <div className="text-center pt-2 px-6">
          <div className="text-ink font-score font-bold text-4xl leading-none">{pl.name}</div>
          <div className="mt-1 text-dim font-semibold">{pl.nick}</div>
        </div>
        <div className="flex gap-3 px-5 pb-4 pt-4 flex-1 min-h-0">
          <div className="cin-blister flex-1" style={{ background: pl.cardBg }}>
            <Caricature look={pl.look} variant={pl.variant} pose="idle" className="w-full h-full" />
            <div className="cin-blister-shine" />
          </div>
          <div className="flex flex-col gap-3 w-20 justify-center">
            {['darts', look.held].filter((item) => item !== 'none').map((item) => (
              <div key={item} className="cin-acc"><KitIcon look={look} item={item} /></div>
            ))}
          </div>
        </div>
        <div className="text-center pb-4 px-4 text-dim font-medium">{pl.bio}</div>
      </div>
      <div className="max-w-sm hidden md:block">
        <div className="font-score font-bold text-8xl leading-[0.9] cin-rise">{pl.name}</div>
        <div className="text-3xl text-mute mt-4 cin-rise2">“{pl.nick}”</div>
      </div>
    </div>
  )
}

// ── Match-side characters flanking the board ───────────────────────────────
export function SideChar({ pl, pose, side, active, defeated }) {
  const finalPose = defeated ? 'defeated' : pose
  // A defeated/eliminated player slumps and trudges off-frame toward the wings.
  const slumpCls = defeated ? `cin-slump ${side === 'left' ? 'cin-slump-left' : 'cin-slump-right'}` : ''
  const motionCls = finalPose === 'idle' ? 'cin-bob' : ['proud', 'wince', 'sulk'].includes(finalPose) ? `cin-${finalPose}` : ''
  return (
    <div className={`cin-sidechar max-sm:hidden ${side === 'left' ? 'left-[2%]' : 'right-[2%]'} ${slumpCls}`}
      style={{
        opacity: active || finalPose !== 'idle' ? 1 : 0.55,
        filter: active ? 'none' : 'saturate(0.6)',
      }}>
      <div className={defeated ? 'cin-slump-inner' : motionCls}>
        <Caricature look={pl.look} variant={pl.variant} pose={finalPose}
          className="w-full" flip={side === 'right'} />
      </div>
      <div className="text-center mt-1">
        <span className={`px-3 py-1 rounded-md font-semibold ${active ? 'bg-sisal text-ink' : 'bg-panel text-mute'}`}>{pl.name}</span>
      </div>
    </div>
  )
}

// ── How-to-play card (shown after the walk-ons, before the match) ───────────
export function RulesCard({ rules, players = [], onStart, theme }) {
  return (
    <div className={`absolute inset-0 z-20 flex items-center justify-center px-6 ${theme?.cls || ''}`}>
      <div className="cin-rules">
        {theme?.emblem && <div className="th-emblem">{theme.emblem}</div>}
        <div className="cin-rules-title cin-rise2">{rules.title}</div>
        <div className="text-xl text-dim mb-6 cin-rise3">{rules.tagline}</div>
        <ul className="space-y-3 text-left max-w-xl mx-auto">
          {rules.lines.map((l, i) => (
            <li key={i} className="flex items-start gap-3 cin-rise3"
              style={{ animationDelay: `${0.4 + i * 0.12}s` }}>
              <span className="w-7 h-7 rounded-full shrink-0 grid place-items-center bg-ink text-sisal font-score font-bold text-lg">{i + 1}</span>
              <span className="text-lg leading-snug">{l}</span>
            </li>
          ))}
        </ul>
        {players.length > 0 && <p className="mt-6 text-dim">{players.map((p) => p.name).join(' v ')}</p>}
        <button type="button" onClick={onStart} className="btn-go mt-6 mx-auto cin-rise3">Let’s play</button>
      </div>
    </div>
  )
}

// ── Head-to-head "tale of the tape" ─────────────────────────────────────────
// Shown briefly between the walk-ons and the rules card for 2-player games.
// `h2h` is the /api/h2h payload ({a_wins, b_wins, meetings, last_winner,
// never_met}); `a`/`b` are the cinPlayers (a = h2h.a). Degrades gracefully when
// h2h is null (renders nothing) — the caller must guard the phase too.
function H2HSide({ pl, wins, side }) {
  return (
    <div className={`flex-1 flex flex-col items-center gap-2 ${side === 'r' ? 'order-3' : ''}`}>
      <div className="w-24 h-24 rounded-full overflow-hidden shrink-0"
        style={{ background: pl.cardBg }}>
        <Caricature look={pl.look} variant={pl.variant} pose="idle" framing="bust" className="w-full h-full" />
      </div>
      <div className="font-score font-bold text-3xl truncate max-w-[12rem]">{pl.name}</div>
      <div className="font-score font-bold text-8xl leading-none tabular-nums">{wins}</div>
      <div className="text-dim">{wins === 1 ? 'win' : 'wins'}</div>
    </div>
  )
}

export function H2HCard({ a, b, h2h, onContinue }) {
  if (!a || !b || !h2h) return null
  const meetings = h2h.meetings || 0
  const tale =
    h2h.never_met ? 'First meeting'
    : `${meetings} previous meeting${meetings === 1 ? '' : 's'}`
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center px-6">
      <div className="cin-h2h">
        <div className="cin-h2h-tale cin-rise2">{tale}</div>
        <div className="flex items-stretch justify-center gap-2 mt-6">
          <H2HSide pl={a} wins={h2h.a_wins || 0} side="l" />
          <div className="order-2 flex flex-col items-center justify-center px-2">
            <div className="font-score font-bold text-4xl text-dim leading-none">v</div>
            {!h2h.never_met && h2h.last_winner && (
              <div className="mt-3 text-dim text-center">Last won by<br /><strong className="text-ink">{h2h.last_winner}</strong></div>
            )}
          </div>
          <H2HSide pl={b} wins={h2h.b_wins || 0} side="r" />
        </div>
        {onContinue && (
          <button type="button" onClick={onContinue} className="btn-go mt-6 mx-auto cin-rise3">Continue</button>
        )}
      </div>
    </div>
  )
}

// ── Lower-third scoreboard ──────────────────────────────────────────────────
// `sub` overrides the default "avg N" sub-line for modes where a 3-dart average
// is meaningless (e.g. ATC progress). `legs`/`legsToWin` render best-of leg
// pips under the score in multi-leg matches; single-leg games show nothing.
export function Panel({ pl, score, sub, legs = 0, legsToWin = 1, sets = 0, setsToWin = 1, stat, active, visitDarts, won, mirror = false }) {
  const avg = stat.darts ? ((3 * stat.pts) / stat.darts).toFixed(1) : '–'
  const hot = active || won
  return (
    <section aria-label={pl.name} aria-current={active ? 'true' : undefined}
      className={`@container flex-1 min-w-0 max-sm:basis-[45%] rounded-lg transition-colors duration-300 ${hot ? 'bg-sisal text-ink' : 'bg-panel'}`}>
      <div className={`h-full flex items-center gap-3 max-sm:flex-col-reverse max-sm:items-start max-sm:gap-1 px-4 @max-2xs:px-2.5 py-3 ${
        mirror ? 'sm:flex-row-reverse sm:text-right' : ''}`}>
      <div className="w-14 h-14 rounded-full overflow-hidden shrink-0 max-lg:hidden @max-xs:hidden" style={{ background: pl.cardBg }}>
        <Caricature look={pl.look} variant={pl.variant} pose={won ? 'celebrate' : 'idle'} framing="bust" className="w-full h-full" />
      </div>
      <div className="min-w-0 max-w-full sm:flex-1">
        <h2 className="font-score font-bold text-2xl leading-tight truncate">
          {pl.name} {won && <Trophy className="inline w-5 h-5 -mt-1" />}
        </h2>
        <p className={`truncate ${hot ? 'text-dim' : 'text-mute'}`}>{sub ?? `Average ${avg}`}</p>
        <div className={`flex gap-1.5 mt-1 ${mirror ? 'sm:justify-end' : ''}`}>
          {[0, 1, 2].map((i) => {
            const d = visitDarts[i]
            const unsure = d?.confidence && d.confidence !== 'confirmed'
            return (
              <span key={i} title={unsure ? 'Not every camera saw this dart' : undefined}
                className={`min-w-9 sm:min-w-11 sm:@max-sm:min-w-0 sm:@max-sm:flex-1 h-8 px-1 sm:@max-sm:px-0 rounded grid place-items-center border-2 font-score font-bold text-lg sm:@max-2xs:text-base leading-none ${
                  !d ? 'border-dashed border-current opacity-25' : unsure ? 'border-treble' : 'border-current'}`}>
                {d ? shortLabel(d.label) + (unsure ? '?' : '') : ''}
              </span>
            )
          })}
        </div>
      </div>
      <div className="flex sm:flex-col items-center gap-2 sm:gap-1 shrink-0">
        <div className="font-score font-bold text-5xl sm:text-7xl @max-2xs:text-5xl leading-[0.85] tabular-nums">{score}</div>
        {legsToWin > 1 && (
          <div className="flex gap-1" role="img" aria-label={`${legs} of ${legsToWin} legs`}>
            {Array.from({ length: legsToWin }, (_, k) => (
              <span key={k} className={`w-2.5 h-2.5 rounded-full border-2 border-current ${k < legs ? 'bg-current' : ''}`} />
            ))}
          </div>
        )}
        {setsToWin > 1 && <div className="font-semibold leading-none whitespace-nowrap">Sets {sets}</div>}
      </div>
      </div>
    </section>
  )
}

// ── Winner card for the scripted demo ───────────────────────────────────────
// The live game uses components/Winner.jsx, which can start a rematch.
// `stats` is an array of [label, value] pairs.
export function WinnerCard({ winner, stats = [], onReplay, onExit }) {
  if (!winner) return null
  return (
    <div className="cin-winner">
      <div className="w-36 h-36 mx-auto mb-4 rounded-full overflow-hidden" style={{ background: winner.cardBg }}>
        <Caricature look={winner.look} variant={winner.variant} pose="celebrate" framing="bust" className="w-full h-full" />
      </div>
      <div className="font-score font-bold text-6xl leading-none">{winner.name} wins</div>
      <div className="text-dim text-lg mt-1">“{winner.nick}”</div>
      <dl className="flex flex-wrap justify-center gap-x-8 gap-y-3 mt-6">
        {stats.map(([k, v]) => (
          <div key={k} className="flex flex-col-reverse">
            <dt className="text-dim">{k}</dt>
            <dd className="font-score font-bold text-4xl leading-none tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap justify-center gap-3 mt-7">
        <button type="button" onClick={onReplay} className="btn-quiet gap-2"><RotateCcw className="w-4 h-4" /> Replay the winning dart</button>
        <button type="button" onClick={onExit} className="btn-go">Done</button>
      </div>
    </div>
  )
}

// ── Slow-motion replay of the winning dart ─────────────────────────────────
//   winner – the broadcast `pl` shape for the champion
//   pos    – [x_mm, y_mm] of the winning dart
//   rot    – dart tilt
//   mode   – game mode, for the caption
//   onDone – called once the replay has finished
export function WinReplay({ winner, pos, rot = 6, mode = 'X01', onDone }) {
  const [zoom, setZoom] = useState(null)
  const [showDart, setShowDart] = useState(false)
  const shakeRef = useRef(null)
  const doneRef = useRef(onDone)
  useEffect(() => { doneRef.current = onDone }, [onDone])

  const [px, py] = pos
  useEffect(() => {
    const [ox, oy] = mmToPct([px, py])
    const timers = [
      [0, () => setZoom({ transform: 'scale(2.05)', transformOrigin: `${ox}% ${oy}%` })],
      [950, () => setShowDart(true)],
      [1850, () => shakeRef.current?.animate?.([
        { transform: 'translate(0,0)' }, { transform: 'translate(4px,-3px)' },
        { transform: 'translate(-3px,2px)' }, { transform: 'translate(2px,-1.5px)' },
        { transform: 'translate(0,0)' },
      ], { duration: 380, easing: 'ease-out' })],
      [3150, () => setZoom(null)],
      [3950, () => doneRef.current?.()],
    ].map(([ms, fn]) => setTimeout(fn, ms))
    return () => timers.forEach(clearTimeout)
  }, [px, py])

  const darts = showDart
    ? [{ id: 'win', x: px, y: py, color: winner.color, look: winner.look, rot, slow: true, win: true }]
    : []

  return (
    <div className="absolute inset-0 z-[55] flex items-center justify-center bg-pit/90">
      <div className="cin-zoom h-full max-h-[64vh] aspect-square" style={zoom || {}}>
        <div ref={shakeRef} className="w-full h-full">
          <BroadcastBoard darts={darts} />
        </div>
      </div>
      <div className="cin-replay-badge">Replay</div>
      <div className="cin-winscene-headline">{themeFor(mode).headline}</div>
    </div>
  )
}

// ── Confetti burst ──────────────────────────────────────────────────────────
export function Confetti({ colors: palette } = {}) {
  const pieces = useMemo(() => {
    // Pure index-based hash keeps this render-pure (and the burst identical each run).
    const rnd = (i, salt) => {
      const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
      return x - Math.floor(x)
    }
    const colors = palette && palette.length
      ? palette
      : ['#f2e6c6', '#c4222e', '#17784a', '#e2c044']
    return Array.from({ length: 130 }, (_, i) => ({
      left: rnd(i, 1) * 100,
      delay: rnd(i, 2) * 2.5,
      dur: 2.8 + rnd(i, 3) * 2.4,
      w: 5 + rnd(i, 4) * 7,
      h: 8 + rnd(i, 5) * 8,
      sway: `${rnd(i, 6) * 160 - 80}px`,
      color: colors[i % colors.length],
    }))
  }, [palette])
  return (
    <div className="cin-confetti">
      {pieces.map((p, i) => (
        <i key={i} style={{
          left: `${p.left}%`, width: p.w, height: p.h, background: p.color,
          animationDuration: `${p.dur}s`, animationDelay: `${p.delay}s`, '--sway': p.sway,
        }} />
      ))}
    </div>
  )
}

// ── Full broadcast stylesheet (shared by demo + live cinematic game) ─────────
export const CSS = `
/* Arena backdrop: baize green under two roving spotlights. */
.cin-bg { position:absolute; inset:0; background:
  radial-gradient(120% 90% at 50% -10%, #1f4a37 0%, var(--color-baize) 55%, var(--color-pit) 100%); }
.cin-spot { position:absolute; width:160vmax; height:160vmax; left:50%; top:-80vmax;
  margin-left:-80vmax; pointer-events:none; }
.cin-spot-a { background: conic-gradient(from 175deg at 50% 50%,
  transparent 0deg, rgba(242,230,198,.07) 4deg, transparent 9deg,
  transparent 22deg, rgba(242,230,198,.05) 26deg, transparent 31deg);
  animation: cin-sweep 11s ease-in-out infinite alternate; }
.cin-spot-b { background: conic-gradient(from 168deg at 50% 50%,
  transparent 0deg, rgba(242,230,198,.04) 5deg, transparent 11deg);
  animation: cin-sweep 13s ease-in-out -4s infinite alternate-reverse; }
@keyframes cin-sweep { from { transform: rotate(-16deg); } to { transform: rotate(16deg); } }

@keyframes cin-blink { 50% { opacity:.5; } }

.cin-title-text { font-family:var(--font-score); font-size:clamp(56px, 12vw, 160px); line-height:.9; font-weight:700;
  color:var(--color-sisal); animation: cin-pop-in .8s cubic-bezier(.2,1.4,.3,1) both; }
@keyframes cin-pop-in { 0% { opacity:0; transform:scale(.82) translateY(30px); } 100% { opacity:1; transform:none; } }
.cin-rise  { animation: cin-up .7s .05s both ease-out; }
.cin-rise2 { animation: cin-up .7s .3s both ease-out; }
.cin-rise3 { animation: cin-up .7s .55s both ease-out; }
@keyframes cin-up { from { opacity:0; transform:translateY(26px); } to { opacity:1; transform:translateY(0); } }

.cin-card { width:min(21.25rem, 80vw); height:min(35rem, 78vh); background:var(--color-sisal); border-radius:12px;
  position:relative; display:flex; flex-direction:column;
  box-shadow: 0 30px 90px rgba(0,0,0,.5);
  animation: cin-card-in 1s cubic-bezier(.2,1.3,.3,1) both, cin-card-float 4.5s 1s ease-in-out infinite alternate; }
@keyframes cin-card-in { 0% { opacity:0; transform:perspective(900px) rotateY(42deg) translateY(70px) scale(.82); }
  100% { opacity:1; transform:perspective(900px) rotateY(-4deg); } }
@keyframes cin-card-float { from { transform:perspective(900px) rotateY(-4deg) translateY(0); }
  to { transform:perspective(900px) rotateY(6deg) translateY(-8px); } }
.cin-walkon-spot { position:absolute; inset:0; pointer-events:none; z-index:0;
  background:
    radial-gradient(60% 80% at 50% 120%, var(--glow, #fff) 0%, transparent 60%),
    conic-gradient(from 270deg at 50% 110%, transparent 64deg,
      rgba(255,255,255,.16) 84deg, transparent 96deg,
      transparent 264deg, rgba(255,255,255,.16) 276deg, transparent 288deg);
  opacity:.35; mix-blend-mode:screen;
  animation: cin-walkon-spot-in .8s ease-out both, cin-walkon-spot-sway 4.5s 0.8s ease-in-out infinite alternate; }
@keyframes cin-walkon-spot-in { from { opacity:0; } to { opacity:.35; } }
@keyframes cin-walkon-spot-sway { from { transform:rotate(-5deg); } to { transform:rotate(5deg); } }
.cin-walkon-strobe { position:absolute; inset:0; pointer-events:none; z-index:1;
  background:linear-gradient(105deg, transparent 40%, rgba(255,255,255,.22) 50%, transparent 60%);
  mix-blend-mode:screen; animation: cin-walkon-strobe 2.6s ease-in-out infinite; }
@keyframes cin-walkon-strobe { 0% { transform:translateX(-120%); } 55%,100% { transform:translateX(120%); } }
.cin-card-tab { width:4rem; height:1rem; background:#d9cdb0; border-radius:0 0 12px 12px;
  margin:0 auto 6px; box-shadow:inset 0 -2px 4px rgba(0,0,0,.15); }
.cin-card-tab::after { content:''; display:block; width:1.625rem; height:7px; border-radius:62.4375rem;
  background:var(--color-pit); margin:4px auto 0; }
.cin-card-heart { position:absolute; top:0.875rem; right:1rem; width:1.625rem; height:1.625rem; }
.cin-blister { border-radius:18px; position:relative; overflow:hidden; padding:10px;
  box-shadow: inset 0 0 0 4px rgba(255,255,255,.55), inset 0 12px 34px rgba(255,255,255,.35), 0 4px 12px rgba(0,0,0,.18); }
.cin-blister-shine { position:absolute; inset:0; pointer-events:none;
  background:linear-gradient(115deg, transparent 32%, rgba(255,255,255,.5) 46%, transparent 60%);
  animation: cin-sheen 2.8s ease-in-out infinite; }
@keyframes cin-sheen { 0% { transform:translateX(-130%); } 55%, 100% { transform:translateX(130%); } }
.cin-acc { background:#f6efdd; border-radius:12px; padding:5px; aspect-ratio:1;
  box-shadow: inset 0 0 0 3px rgba(255,255,255,.6), 0 2px 6px rgba(0,0,0,.12); }

.cin-board-glow { position:absolute; width:100cqh; height:100cqh; border-radius:50%;
  background:radial-gradient(circle, rgba(242,230,198,.1), transparent 65%); filter:blur(10px); }
.cin-zoom { transition: transform .95s cubic-bezier(.5,0,.2,1); will-change: transform;
  filter: drop-shadow(0 26px 60px rgba(0,0,0,.7)); }

/* The match stage. Its board and the players beside it are sized from it (cqw and
   cqh), so they take whatever the bar above and the scores below leave. */
.cin-stage { container-type:size; }
.cin-board { width:min(100cqw, 100cqh - 1rem); aspect-ratio:1; }
.cin-sidechar { position:absolute; bottom:0;
  width:max(100px, min((100cqw - 100cqh) * .42, (100cqh - 3rem) * .66));
  transition: opacity .4s, filter .4s; z-index:5; }
.cin-bob { animation: cin-bob 2.6s ease-in-out infinite; }
@keyframes cin-bob { 0%, 100% { transform:translateY(0); } 50% { transform:translateY(-6px); } }

.cin-proud, .cin-wince, .cin-sulk { transform-origin:50% 100%; }
.cin-proud { animation: cin-proud .5s cubic-bezier(.3,1.6,.6,1) both; }
@keyframes cin-proud { from { transform:scale(1); } to { transform:scale(1.1); } }
.cin-wince { animation: cin-wince .4s ease-out; }
@keyframes cin-wince { 0%, 100% { transform:translateX(0); } 25% { transform:translateX(-7px); } 60% { transform:translateX(5px); } }
.cin-sulk { animation: cin-sulk .7s ease-out both; }
@keyframes cin-sulk { from { transform:scaleY(1); } to { transform:scaleY(.95); } }

.cin-replay-badge { position:absolute; top:16%; left:50%; transform:translateX(-50%);
  padding:4px 18px; border-radius:6px; background:var(--color-treble); color:#fff;
  font-family:var(--font-score); font-weight:700; font-size:1.5rem; animation: cin-blink 1s infinite; z-index:20; }
.cin-winscene-headline { position:absolute; bottom:9%; left:50%; transform:translateX(-50%);
  font-family:var(--font-score); font-weight:700; font-size:clamp(32px, 6vw, 80px); line-height:1; text-align:center;
  white-space:nowrap; color:var(--color-sisal); text-shadow:0 6px 1.875rem rgba(0,0,0,.7);
  animation: cin-up .5s .3s both; z-index:21; }
.cin-banner { position:absolute; bottom:5%; left:50%; transform:translateX(-50%);
  padding:6px 24px; border-radius:6px; background:var(--color-pit);
  font-family:var(--font-score); font-weight:600; font-size:1.625rem;
  white-space:nowrap; animation: cin-up .45s both; z-index:20; }
.cin-drama { position:absolute; top:13%; left:50%;
  padding:0 .4em; border-radius:6px; background:var(--color-treble); color:#fff;
  font-family:var(--font-score); font-size:clamp(1.75rem, 4.4vw, 3.5rem); font-weight:700; white-space:nowrap;
  animation: cin-drama-in .5s cubic-bezier(.2,1.4,.3,1) both; z-index:20; }
@keyframes cin-drama-in { 0% { opacity:0; transform:translateX(-50%) scale(2.4); }
  100% { opacity:1; transform:translateX(-50%) scale(1); } }

.cin-hint { margin-bottom:6px; padding:4px 1.5rem; border-radius:6px; background:var(--color-sisal); color:var(--color-ink);
  font-family:var(--font-score); font-weight:700; font-size:1.875rem; line-height:1.2; white-space:pre-wrap; text-align:center;
  animation: cin-up .4s both; z-index:30; }

.cin-bigcall { font-family:var(--font-score); font-size:clamp(90px, 22vw, 300px); font-weight:700; line-height:.85; text-align:center;
  color:var(--color-sisal); text-shadow:0 10px 44px rgba(0,0,0,.6); animation: cin-call-in .55s cubic-bezier(.2,1.5,.3,1) both; }
.cin-bigcall-sub { margin-top:0.875rem; padding:0 .5em; border-radius:6px; background:var(--color-treble); color:#fff; text-align:center;
  font-family:var(--font-score); font-weight:700; font-size:clamp(24px, 4vw, 56px); animation: cin-up .5s .15s both; }
@keyframes cin-call-in { 0% { opacity:0; transform:scale(2.6); } 60% { opacity:1; transform:scale(.96); }
  100% { transform:scale(1); } }
.cin-flash { position:absolute; inset:0; background:#fff; animation: cin-flash-out .6s ease-out both; }
@keyframes cin-flash-out { 0% { opacity:.35; } 100% { opacity:0; } }

/* FEAT stinger — nine-darter / high checkout. Distinct themed treatment so a
   rare feat reads bigger and brighter than a routine GAME SHOT. */
.cin-feat { display:flex; flex-direction:column; align-items:center; text-align:center;
  padding:.5em 2em .7em; border-radius:12px; background:var(--color-treble); color:#fff;
  font-family:var(--font-score); font-weight:700; animation: cin-feat-in .55s cubic-bezier(.2,1.5,.3,1) both; }
.cin-feat-text { font-size:clamp(80px, 18vw, 240px); line-height:.9; }
.cin-feat-sub { font-size:clamp(24px, 4vw, 56px); line-height:1.1; }
@keyframes cin-feat-in { 0% { opacity:0; transform:scale(2.8) rotate(-4deg); }
  55% { opacity:1; transform:scale(.95) rotate(1deg); } 100% { transform:scale(1) rotate(0); } }

.cin-confetti { position:absolute; inset:0; overflow:hidden; pointer-events:none; z-index:45; }
.cin-confetti i { position:absolute; top:-6vh; border-radius:2px; opacity:.95;
  animation-name: cin-fall; animation-timing-function: linear; animation-iteration-count: infinite; }
@keyframes cin-fall { 0% { transform:translateY(-6vh) rotate(0) translateX(0); }
  100% { transform:translateY(115vh) rotate(680deg) translateX(var(--sway, 0px)); } }

.cin-rules { width:min(42.5rem, 92vw); max-height:calc(100dvh - 9.375rem); overflow:auto; border-radius:12px; padding:1.875rem 2.25rem; text-align:center;
  background:var(--color-sisal); color:var(--color-ink); animation: cin-pop-in .6s cubic-bezier(.2,1.4,.3,1) both; }
/* A small laptop: keep the button that starts the match in sight. */
@media (min-width:64rem) and (max-height:46rem) {
  .cin-rules { padding:1rem 2.25rem 1.25rem; }
  .cin-rules .th-emblem { font-size:2.75rem; margin:0; }
  .cin-rules .cin-rules-title { font-size:3.5rem; }
  .cin-rules .text-xl { margin-bottom:1rem; }
  .cin-rules li + li { margin-top:.5rem; }
  .cin-rules p { margin-top:.75rem; }
  .cin-rules .btn-go { margin-top:.75rem; min-height:3.25rem; }
}
.cin-h2h { width:min(40rem, 92vw); border-radius:12px; padding:1.875rem 2.125rem 1.75rem; text-align:center;
  background:var(--color-sisal); color:var(--color-ink); animation: cin-pop-in .6s cubic-bezier(.2,1.4,.3,1) both; }
.cin-h2h-tale { font-family:var(--font-score); font-size:clamp(2rem, 5vw, 3.25rem); font-weight:700; line-height:1; }
.cin-rules-title { font-family:var(--font-score); font-size:clamp(3.5rem, 9vw, 6.5rem); line-height:.9; font-weight:700; }
.cin-winner { width:min(35rem, 94vw); border-radius:12px; padding:1.875rem 1.75rem; text-align:center;
  background:var(--color-sisal); color:var(--color-ink); animation: cin-pop-in .6s cubic-bezier(.2,1.4,.3,1) both; }

/* ── Losing / elimination: SideChar slump + trudge off-frame ──────────────── */
/* The defeated pose (sagging shoulders) is the static beat; on top we settle
   the whole figure down, dim it, and shuffle it toward the wings. The inner
   wrapper adds a slow body-sag bob so it never looks frozen. */
.cin-slump { animation: cin-slump-settle 1.1s ease-out both; }
.cin-slump-left  { animation: cin-slump-settle 1.1s ease-out both, cin-trudge-left  6s 1.1s ease-in-out infinite; }
.cin-slump-right { animation: cin-slump-settle 1.1s ease-out both, cin-trudge-right 6s 1.1s ease-in-out infinite; }
.cin-slump-inner { animation: cin-slump-sag 3.4s 1.1s ease-in-out infinite; transform-origin: 50% 100%; }
@keyframes cin-slump-settle {
  0%   { transform: translateY(0) scale(1); }
  100% { transform: translateY(14px) scale(.94); opacity:.85; } }
@keyframes cin-slump-sag {
  0%,100% { transform: translateY(0) rotate(0); }
  50%     { transform: translateY(5px) rotate(-1.5deg); } }
/* Slow shuffle off toward each wing, then a tiny dejected bob back — never fully
   leaves so the panel/label stay readable. */
@keyframes cin-trudge-left {
  0%   { transform: translateY(14px) scale(.94) translateX(0); }
  60%  { transform: translateY(14px) scale(.94) translateX(-26%); }
  100% { transform: translateY(14px) scale(.94) translateX(-18%); } }
@keyframes cin-trudge-right {
  0%   { transform: translateY(14px) scale(.94) translateX(0); }
  60%  { transform: translateY(14px) scale(.94) translateX(26%); }
  100% { transform: translateY(14px) scale(.94) translateX(18%); } }

/* ── Crowd silhouettes ────────────────────────────────────────────────────── */
/* A darkened band of heads behind the stage. A constant gentle sway idles; the
   .cin-crowd-react modifier bounces/roars on big moments. */
.cin-crowd { position:absolute; left:0; right:0; bottom:0; height:clamp(64px, 14vh, 150px);
  pointer-events:none; z-index:2; overflow:hidden;
  -webkit-mask-image: linear-gradient(to top, #000 60%, transparent);
  mask-image: linear-gradient(to top, #000 60%, transparent); }
.cin-crowd svg { width:100%; height:100%; display:block; }
.cin-crowd-sway { transform-origin: 50% 100%; animation: cin-crowd-sway 5.5s ease-in-out infinite; }
@keyframes cin-crowd-sway {
  0%,100% { transform: translateX(0) skewX(0deg); }
  50%     { transform: translateX(1.4%) skewX(-.6deg); } }
.cin-crowd-react .cin-crowd-sway { animation: cin-crowd-roar 1.1s ease-out; }
@keyframes cin-crowd-roar {
  0%   { transform: translateY(0) scaleY(1); }
  18%  { transform: translateY(-9px) scaleY(1.06); }
  40%  { transform: translateY(-3px) scaleY(1.02); }
  62%  { transform: translateY(-6px) scaleY(1.04); }
  100% { transform: translateY(0) scaleY(1); } }
` + THEME_CSS
