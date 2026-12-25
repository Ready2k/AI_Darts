// Per-mode visual identity for the cinematic broadcast: accent colour, an
// emblem, a themed entrance class for the rules card, and the win-shot call.
// Keeps every game mode feeling distinct in the intro, the lower-third, and the
// win/lose moments. Consumed by CinematicGame + broadcastParts.

export const MODE_THEMES = {
  'X01': {
    accent: '#e2c044',
    emblem: '🎯',
    cls: 'th-x01',
    win: { text: 'GAME SHOT', sub: 'AND THE MATCH' },
    confetti: ['#f2e6c6', '#c4222e', '#17784a', '#e2c044'],
    // Caption under the slow-motion replay of the winning dart.
    headline: 'GAME SHOT',
  },
  'Cricket': {
    accent: '#7fb86b',
    emblem: '🦗',
    cls: 'th-cricket',
    win: { text: 'GAME SHOT', sub: 'CLOSED OUT' },
    confetti: ['#7fb86b', '#a7f3d0', '#f2e6c6', '#e2c044'],
    headline: 'CLOSED OUT',
  },
  'Around the Clock': {
    accent: '#e2c044',
    emblem: '🕛',
    cls: 'th-clock',
    win: { text: 'FULL CLOCK', sub: 'ROUND THE WORLD' },
    confetti: ['#e2c044', '#fde68a', '#f2e6c6', '#4fb3bf'],
    headline: 'FULL CLOCK',
  },
  'Shanghai': {
    accent: '#d9646c',
    emblem: '🏮',
    cls: 'th-shanghai',
    win: { text: 'GAME SHOT', sub: 'TOP OF THE TABLE' },
    confetti: ['#d9646c', '#fecdd3', '#f2e6c6', '#e2c044'],
    headline: 'TOP OF THE TABLE',
  },
  'Count Up': {
    accent: '#a58bd6',
    emblem: '📈',
    cls: 'th-countup',
    win: { text: 'TOP SCORE', sub: 'HIGHEST WINS' },
    confetti: ['#a58bd6', '#ddd6fe', '#f2e6c6', '#7fb86b'],
    headline: 'TOP SCORE',
  },
  'Killer': {
    accent: '#e08a3c',
    emblem: '💀',
    cls: 'th-killer',
    win: { text: 'LAST ONE STANDING', sub: 'WINNER' },
    confetti: ['#e08a3c', '#fdba74', '#f2e6c6', '#ef4444'],
    headline: 'LAST ONE STANDING',
  },
  'Halve It': {
    accent: '#d9646c',
    emblem: '🪓',
    cls: 'th-halveit',
    win: { text: 'UNHALVED', sub: 'SURVIVED THE CHOP' },
    confetti: ['#d9646c', '#fda4af', '#f2e6c6', '#e2c044'],
    headline: 'SURVIVED THE CHOP',
  },
  'Gotcha': {
    accent: '#7fb86b',
    emblem: '🎣',
    cls: 'th-gotcha',
    win: { text: 'GOTCHA!', sub: 'BANG ON THE NUMBER' },
    confetti: ['#7fb86b', '#bbf7d0', '#f2e6c6', '#4fb3bf'],
    headline: 'GOTCHA!',
  },
  'Baseball': {
    accent: '#6aa3d0',
    emblem: '⚾',
    cls: 'th-baseball',
    win: { text: 'HOME RUN', sub: 'WINS THE BALL GAME' },
    confetti: ['#6aa3d0', '#bfdbfe', '#f2e6c6', '#d9646c'],
    headline: 'WINS THE BALL GAME',
  },
  "Bob's 27": {
    accent: '#e2c044',
    emblem: '🎲',
    cls: 'th-bobs27',
    win: { text: 'GAUNTLET RUN', sub: 'DOUBLES MASTER' },
    confetti: ['#e2c044', '#fef08a', '#f2e6c6', '#e08a3c'],
    headline: 'GAUNTLET RUN',
  },
  'Scram': {
    accent: '#4fb3bf',
    emblem: '🛡️',
    cls: 'th-scram',
    win: { text: 'SCRAMMED', sub: 'BIGGEST HALF WINS' },
    confetti: ['#4fb3bf', '#99f6e4', '#f2e6c6', '#a58bd6'],
    headline: 'SCRAMMED',
  },
}

export const themeFor = (mode) => MODE_THEMES[mode] || MODE_THEMES['X01']

// CSS for the themed rules-card emblem entrances + win flourishes. Appended to
// the shared cin-* stylesheet (see broadcastParts CSS).
export const THEME_CSS = `
.th-emblem { font-size:clamp(46px, 9vw, 84px); line-height:1; margin-bottom:6px;
  filter: drop-shadow(0 6px 18px rgba(0,0,0,.5)); display:inline-block; }
.th-x01     .th-emblem { animation: th-pulse 1.8s ease-in-out infinite; }
.th-cricket .th-emblem { animation: th-hop 1.4s ease-in-out infinite; }
.th-clock   .th-emblem { animation: th-spin 6s linear infinite; }
.th-shanghai .th-emblem { animation: th-sway 2.4s ease-in-out infinite; transform-origin:50% 0; }
.th-countup .th-emblem { animation: th-rise 1.8s ease-in-out infinite; }
.th-killer  .th-emblem { animation: th-shake 2.2s ease-in-out infinite; }
.th-halveit .th-emblem { animation: th-chop 1.8s ease-in-out infinite; transform-origin:80% 80%; }
.th-gotcha  .th-emblem { animation: th-sway 2.2s ease-in-out infinite; transform-origin:50% 0; }
.th-baseball .th-emblem { animation: th-hop 1.3s ease-in-out infinite; }
.th-bobs27  .th-emblem { animation: th-pulse 1.6s ease-in-out infinite; }
.th-scram   .th-emblem { animation: th-shake 2.6s ease-in-out infinite; }
@keyframes th-chop { 0%,55%,100%{ transform:rotate(0);} 70%{ transform:rotate(-38deg);} 82%{ transform:rotate(6deg);} }
@keyframes th-pulse { 0%,100%{ transform:scale(1);} 50%{ transform:scale(1.14);} }
@keyframes th-hop   { 0%,100%{ transform:translateY(0) rotate(-4deg);} 50%{ transform:translateY(-12px) rotate(4deg);} }
@keyframes th-spin  { to { transform:rotate(360deg);} }
@keyframes th-sway  { 0%,100%{ transform:rotate(-9deg);} 50%{ transform:rotate(9deg);} }
@keyframes th-rise  { 0%,100%{ transform:translateY(4px) scale(.98);} 50%{ transform:translateY(-8px) scale(1.06);} }
@keyframes th-shake { 0%,92%,100%{ transform:translateX(0) rotate(0);} 94%{ transform:translateX(-4px) rotate(-6deg);} 96%{ transform:translateX(4px) rotate(6deg);} 98%{ transform:translateX(-3px) rotate(-4deg);} }

.cin-elim { font-size:clamp(54px, 12vw, 150px); font-weight:900; line-height:.9; text-align:center;
  color:#fff; background:var(--color-treble); padding:.05em .3em .1em; font-family:var(--font-score);
  animation: cin-elim-in .5s cubic-bezier(.2,1.5,.3,1) both; }
.cin-elim-sub { margin-top:8px; font-weight:800; text-align:center;
  color:var(--color-sisal); font-size:clamp(20px,3vw,40px); animation: cin-up .5s .15s both; }
@keyframes cin-elim-in { 0%{ opacity:0; transform:scale(2.6) rotate(-8deg);} 60%{ opacity:1; transform:scale(.94) rotate(2deg);} 100%{ transform:scale(1) rotate(0);} }
`
