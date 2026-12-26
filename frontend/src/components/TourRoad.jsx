// The road from the front room to the big stage, at night. Places that haven't
// opened yet stand dark. On a small screen it scrolls.
import { useEffect, useRef } from 'react'
import Caricature from '../art/Caricature'

const INK = '#17130e', LIT = '#ffd98a', OFF = '#1d3d30'
const line = { stroke: INK, strokeWidth: 5, strokeLinejoin: 'round' }
const sign = { textAnchor: 'middle', fontWeight: 700, fontFamily: 'Barlow Condensed' }

function Window({ x, y, w, h, on }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={on ? LIT : OFF} {...line} />
      <path d={`M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}`} stroke={INK} strokeWidth="4" />
    </g>
  )
}

function House({ on }) {
  return (
    <g>
      <rect x="205" y="238" width="30" height="70" fill={on ? '#8e3a2c' : '#1f3f32'} {...line} />
      <rect x="80" y="330" width="190" height="150" fill={on ? '#c9774f' : '#234a3a'} {...line} />
      <path d="M58 334L175 244L292 334Z" fill={on ? '#7a2a24' : '#1b3a2d'} {...line} />
      <Window x={100} y={358} w={66} h={62} on={on} />
      <rect x="196" y="380" width="50" height="100" fill={on ? '#1f7f8c' : '#1b3a2d'} {...line} />
      <circle cx="236" cy="434" r="4" fill={LIT} />
    </g>
  )
}

function Pub({ on }) {
  return (
    <g>
      <rect x="425" y="300" width="270" height="180" fill={on ? '#e8d6a6' : '#28503f'} {...line} />
      <path d="M405 304L440 214H680L715 304Z" fill={on ? '#4a2f1f' : '#1b3a2d'} {...line} />
      <path d="M425 372H695M480 300v72M560 300v72M640 300v72" stroke={on ? '#4a2f1f' : INK} strokeWidth="9" />
      <Window x={446} y={392} w={64} h={54} on={on} />
      <Window x={610} y={392} w={64} h={54} on={on} />
      <rect x="534" y="386" width="52" height="94" fill={on ? '#17784a' : '#1b3a2d'} {...line} />
      <path d="M695 318h52" stroke={INK} strokeWidth="7" />
      <g transform="rotate(-9 738 320)">
        <rect x="712" y="322" width="62" height="70" fill={on ? '#c4222e' : '#1b3a2d'} {...line} />
        <circle cx="743" cy="357" r="19" fill={on ? '#f2e6c6' : OFF} {...line} strokeWidth="4" />
        <circle cx="743" cy="357" r="8" fill={on ? '#17784a' : INK} />
      </g>
    </g>
  )
}

// A flat roof, a wall of glass and the slide from the pool.
function LeisureCentre({ on }) {
  const slide = 'M1046 236C1046 176 1150 180 1144 246S1064 300 1072 352S1150 372 1142 432'
  return (
    <g>
      <path d={slide} fill="none" stroke={INK} strokeWidth="38" strokeLinecap="round" />
      <path d={slide} fill="none" stroke={on ? '#efc040' : '#28503f'} strokeWidth="28" strokeLinecap="round" />
      <rect x="820" y="300" width="250" height="180" fill={on ? '#8fb8c4' : '#28503f'} {...line} />
      <rect x="804" y="224" width="282" height="80" fill={on ? '#1f7f8c' : '#1f4233'} {...line} />
      <text x="945" y="279" fontSize="43" {...sign} fill={on ? '#f2e6c6' : '#4d7a66'}>LEISURE CENTRE</text>
      {[836, 888, 1006].map((x) => <rect key={x} x={x} y="326" width="44" height="110" fill={on ? LIT : OFF} {...line} />)}
      <rect x="944" y="326" width="50" height="154" fill={on ? '#c4222e' : '#1b3a2d'} {...line} />
      <path d="M969 326v154" stroke={INK} strokeWidth="4" />
    </g>
  )
}

function Dome({ on }) {
  return (
    <g>
      {on && <g opacity=".5">{[[1250, -230], [1350, -90], [1450, 60], [1530, 190]].map(([x, d]) =>
        <path key={x} d={`M${x} 260L${x + d - 34} -10H${x + d + 34}Z`} fill="url(#tour-beam)" />)}</g>}
      <path d="M1196 480V300Q1390 120 1584 300V480Z" fill={on ? '#2f8f6b' : '#28503f'} {...line} />
      <path d="M1196 300Q1390 120 1584 300Z" fill={on ? '#17784a' : '#1f4233'} {...line} />
      <path d="M1268 252L1282 300M1330 218L1336 300M1390 210V300M1450 218L1444 300M1512 252L1498 300" stroke={INK} strokeWidth="4" />
      <rect x="1226" y="314" width="328" height="66" fill={on ? '#c4222e' : '#1b3a2d'} {...line} />
      <text x="1390" y="364" fontSize="50" {...sign} fill={on ? '#f2e6c6' : '#4d7a66'}>THE BIG STAGE</text>
      {[1216, 1276, 1336, 1412, 1472, 1532].map((x) => <rect key={x} x={x} y="402" width="36" height="78" fill={on ? LIT : OFF} {...line} strokeWidth="4" />)}
    </g>
  )
}

const MIDDLES = [175, 570, 965, 1390]   // of the buildings, out of 1600
const LABELS = [[2, 20], [26, 22], [50, 22], [74, 25]]   // left and width, in %
const STANDS = [330, 762, 1175, 1175]   // where the player waits

export default function TourRoad({ career, look, picked, onPick }) {
  const { at, points, venues } = career
  const box = useRef(null)
  useEffect(() => {
    const b = box.current
    b.scrollLeft = (b.scrollWidth * MIDDLES[at]) / 1600 - b.clientWidth / 2
  }, [at])
  return (
    <div className="overflow-x-auto rounded-lg bg-pit" ref={box}>
      <div className="relative max-lg:min-w-[58rem]">
        <svg viewBox="0 60 1600 560" aria-hidden="true" className="block w-full">
          <defs>
            <linearGradient id="tour-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a1a13" /><stop offset="1" stopColor="#2a6650" /></linearGradient>
            <linearGradient id="tour-beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#f2e6c6" /><stop offset="1" stopColor="#f2e6c6" stopOpacity="0" /></linearGradient>
          </defs>
          <rect width="1600" height="640" fill="url(#tour-sky)" />
          {Array.from({ length: 46 }, (_, i) => <circle key={i} cx={(i * 397) % 1600} cy={60 + ((i * 83) % 190)} r={i % 5 ? 1.8 : 3} fill="#f2e6c6" opacity=".7" />)}
          <circle cx="352" cy="132" r="40" fill="#f2e6c6" /><circle cx="336" cy="122" r="36" fill="#143226" />
          <path d="M0 400Q190 270 420 380T860 350T1260 370T1600 330V640H0Z" fill="#1d4a39" />
          <path d="M0 450Q260 360 560 440T1100 420T1600 440V640H0Z" fill="#173d2f" />
          <House on={at >= 0} /><Pub on={at >= 1} /><LeisureCentre on={at >= 2} /><Dome on={at >= 3} />
          <path d="M0 480H1600V640H0Z" fill="#10291e" /><path d="M0 478H1600" stroke={INK} strokeWidth="5" />
          <path d="M0 500H1600V556H0Z" fill="#33403b" /><path d="M0 528H1600" stroke="#f2e6c6" strokeWidth="5" strokeDasharray="44 34" opacity=".7" />
        </svg>
        <div className="absolute w-[8.4%] bottom-[13%] -translate-x-1/2 aspect-[330/383] pointer-events-none" style={{ left: `${STANDS[at] / 16}%` }}>
          <Caricature look={look} pose="proud" framing="full" className="w-full h-full overflow-visible" />
        </div>
        {venues.map((v, i) => (
          <button key={v.id} type="button" aria-pressed={picked === i} onClick={() => onPick(i)}
            style={{ left: `${LABELS[i][0]}%`, width: `${LABELS[i][1]}%` }}
            className={`absolute bottom-[2%] min-h-11 px-2 py-1 rounded-md border text-center ${picked === i ? 'bg-sisal border-sisal text-ink' : 'bg-pit border-line hover:border-mute'}`}>
            <span className="block font-score font-bold text-xl short:text-lg leading-tight">{v.name}</span>
            <span className="block text-[0.9375rem] leading-tight">{v.open ? v.size : `Opens in ${v.at - points} points`}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
