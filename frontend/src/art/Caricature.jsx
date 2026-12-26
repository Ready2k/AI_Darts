// Caricature players: big head, small body. Pure SVG, assembled from the parts
// of a look (config/looks.js).
//
//   <Caricature look={persona.look} pose="aim" framing="full" />
//
// poses: idle | aim | throw | celebrate | defeated, plus the reactions
//        proud (a 180) | wince (a bust) | sulk (a missed double)
// art: 'ink' (bold outlines, dotted shading), 'flat' (no outlines) or 'pixel'
//      (the ink drawing shrunk onto a small canvas); by default the player's
//      choice in config/artStyle.js. Every outline has the class `ink`, which
//      is how index.css hides them in the flat style.
// framing: 'full' (whole body), 'bust' (head and shoulders) or a viewBox string
// `flip` mirrors the figure but keeps any lettering readable.
import { useEffect, useId, useRef } from 'react'
import { useArtStyle } from '../config/artStyle'
import { LOOKS, takesPrint } from '../config/looks'

const INK = '#17130e'
const LINE = '#2a211b'
const SHADE = 'rgba(0,0,0,0.13)'
const GOLD = '#f0c33c'
const WOOD = '#8a5a33'
const BLACK = '#1c1c22'

// ── Drawing primitives ──────────────────────────────────────────────────────
const inked = { className: 'ink', stroke: INK, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' }
const round = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }

// Outlined shape, plain shape, outlined tube (limbs, moustache), plain stroke.
const Shape = ({ d, fill }) => <path d={d} fill={fill} {...inked} />
const Flat = ({ d, fill = SHADE, opacity }) => <path d={d} fill={fill} opacity={opacity} />
const Tube = ({ d, colour, w }) => (
  <>
    <path d={d} className="ink" stroke={INK} strokeWidth={w + 6} {...round} />
    <path d={d} stroke={colour} strokeWidth={w} {...round} />
  </>
)
const Stroke = ({ d, w = 4.5, colour = LINE }) => <path d={d} stroke={colour} strokeWidth={w} {...round} />
const Blob = ({ x, y, rx, ry = rx, fill }) => <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={fill} {...inked} />
const Dot = ({ x, y, rx, ry = rx, fill }) => <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={fill} />

// useId output can hold characters that break url(#…).
const useSvgId = () => `c${useId().replace(/[^\w-]/g, '')}`

// ── Darts ───────────────────────────────────────────────────────────────────
const FLIGHTS = {
  std: 'M0,20 L-11,13 L-11,-4 L0,0 L11,-4 L11,13Z',
  kite: 'M0,22 L-12,4 L0,-6 L12,4Z',
  slim: 'M0,22 L-6,14 L-6,-8 L0,-4 L6,-8 L6,14Z',
  pear: 'M0,22 C-14,12 -13,-6 0,-4 C13,-6 14,12 0,22Z',
  bat: 'M0,20 L-6,12 L-15,14 L-12,-6 L-5,0 L0,-4 L5,0 L12,-6 L15,14 L6,12Z',
}
// Points down +y: flight around (0,0), middle of the barrel at GRIP_Y, point at TIP_Y.
export const DART_TIP_Y = 62
const DART_GRIP_Y = 39

export function DartShape({ look }) {
  const id = useSvgId()
  const line = { ...inked, strokeWidth: 2 }
  const flight = FLIGHTS[look.flight]
  return (
    <g>
      <path d="M-1.6,18h3.2v14h-3.2z" fill="#454b54" {...line} />
      <path d="M-1,48h2l-1,14z" fill="#dfe4e8" {...line} />
      <path d="M-3.6,31 q3.6,-3 7.2,0 v14 q-1,4 -3.6,5 q-2.6,-1 -3.6,-5z" fill={look.barrel} {...line} />
      <path d="M-3.4,35h6.8M-3.4,39h6.8M-3.4,43h6.8" stroke="rgba(0,0,0,0.33)" strokeWidth="1.3" />
      <clipPath id={id}><path d={flight} /></clipPath>
      <path d={flight} fill={look.flightColour} {...line} />
      <g clipPath={`url(#${id})`}>
        {look.flightPrint === 'split' && <Flat d="M0,-12h20v40h-20z" fill={look.flightDetail} />}
        {look.flightPrint === 'target' && <><Dot x={0} y={6} rx={6.5} fill={look.flightDetail} /><Dot x={0} y={6} rx={3} fill={look.flightColour} /></>}
        {look.flightPrint === 'bolt' && <Flat d="M3,-5 L-6,8 L-1,8 L-3,18 L7,5 L1,5Z" fill={look.flightDetail} />}
        <Flat d="M0,-12h20v40h-20z" />
      </g>
    </g>
  )
}

const HeldDart = ({ look, rot, scale = 1 }) => (
  <g transform={`rotate(${rot}) scale(${scale}) translate(0 ${-DART_GRIP_Y})`}><DartShape look={look} /></g>
)

// ── Things to hold: drawn upright with the gripping point at (0,0) ──────────
const NECK = 'rotate(-38 100 200)'
function HeldItem({ held, flip }) {
  switch (held) {
    case 'pint':
      return (
        <g>
          <Shape d="M-13,-28h26l-4,40h-18z" fill="#e9a126" />
          <Shape d="M-15,-34q4,-9 10,-4q6,-8 11,0q8,-3 9,5v8q-15,5 -30,0z" fill="#fff6dc" />
          <Flat d="M-7,-20h4l1,28h-3z" fill="rgba(255,255,255,0.4)" />
        </g>
      )
    case 'trophy':
      return (
        <g>
          <Tube d="M-14,-32q-14,2 -4,18M14,-32q14,2 4,18" colour={GOLD} w={3} />
          <Shape d="M-16,-38h32q0,26 -13,30v8h8v7h-22v-7h8v-8q-13,-4 -13,-30z" fill={GOLD} />
          <Flat d="M4,-36h9q0,18 -9,26z" />
        </g>
      )
    case 'finger':
      return (
        <g>
          <Shape d="M-15,8v-34q0,-6 6,-6v-28q0,-7 7,-7t7,7v26q12,-1 12,9v33z" fill="#c4222e" />
          <text y="-19" transform={flip ? 'scale(-1 1)' : undefined} textAnchor="middle" fontFamily="var(--font-score, sans-serif)" fontWeight="700" fontSize="17" fill="#fff">180</text>
        </g>
      )
    case 'axe':
      return (
        <g>
          <Shape d="M-3,-58h7v76h-7z" fill={WOOD} />
          <Shape d="M2,-54q-22,-8 -30,8q2,22 30,18z" fill="#b9c2ca" />
          <Flat d="M-28,-46q2,22 30,18v-6q-22,3 -30,-12z" />
        </g>
      )
    default: return null   // nothing, or the guitar, which hangs on the body
  }
}

function Guitar() {
  return (
    <g transform={NECK}>
      <Shape d="M100,176q20,-8 22,10q0,9 5,14q15,28 -27,30q-42,-2 -27,-30q5,-5 5,-14q2,-18 22,-10z" fill="#c4222e" />
      <Dot x={100} y={200} rx={8} fill={BLACK} />
      <Flat d="M96,120h8v82h-8z" fill={WOOD} />
      <Stroke d="M88,218h24" w={4} colour="#e9e2cf" />
    </g>
  )
}

// ── Body ────────────────────────────────────────────────────────────────────
// [half shoulder width, half hem width, half waist width]
const BUILDS = { slim: [32, 35, 36], mid: [39, 44, 44], broad: [52, 52, 46], belly: [44, 60, 56] }

const torsoPath = ([a, b, m]) =>
  `M${100 - a},170 Q100,156 ${100 + a},170 C${100 + m + 4},190 ${100 + b + 2},214 ${100 + b},234 Q100,247 ${100 - b},234 ` +
  `C${100 - b - 2},214 ${100 - m - 4},190 ${100 - a},170Z`

function Print({ print, trim }) {
  switch (print) {
    case 'hoops': return [178, 202, 226].map((y) => <Flat key={y} d={`M20,${y}q80,12 160,0v11q-80,12 -160,0z`} fill={trim} />)
    case 'stripes': return [52, 76, 100, 124, 148].map((x) => <Flat key={x} d={`M${x - 5},150h10v100h-10z`} fill={trim} />)
    case 'halves': return <Flat d="M100,150h80v100h-80z" fill={trim} />
    case 'sash': return <Flat d="M40,158 L64,150 L166,226 L150,250Z" fill={trim} />
    case 'checks': return [0, 1, 2, 3, 4].map((i) => <Flat key={i} d={`M${46 + i * 24},150h11v100h-11zM30,${166 + i * 18}h140v8h-140z`} fill={trim} opacity={0.55} />)
    case 'flames': return (
      <>
        <Flat d="M30,260V214q10,-6 8,-22q14,10 13,22q8,-8 5,-24q17,12 15,28q9,-8 8,-26q16,14 14,30q10,-6 12,-24q12,12 11,26q10,-10 8,-28q15,14 13,26q9,-6 10,-20q12,12 12,58z" fill={trim} />
        <Flat d="M30,260v-26q12,-2 14,-14q9,10 9,18q9,-6 11,-18q10,10 10,20q10,-4 14,-20q9,12 9,20q10,-4 13,-20q10,12 10,20q10,-6 12,-18q10,10 12,38z" fill="#efc040" />
      </>
    )
    default: return null
  }
}

function Torso({ look, id, dots }) {
  const { top, print, shirt, trim, extra } = look
  const build = BUILDS[look.build]
  const [a, b] = build
  const path = torsoPath(build)
  const vest = top === 'vest'
  const jacket = top === 'jacket'
  return (
    <g>
      <clipPath id={`${id}t`}><path d={path} /></clipPath>
      <Shape d={path} fill={vest ? '#f3efe4' : jacket ? trim : shirt} />
      <g clipPath={`url(#${id}t)`}>
        {vest && <Shape d="M30,150H80L100,200L120,150H170V260H30Z" fill={shirt} />}
        {jacket && <><Shape d="M30,150H84L90,260H30Z" fill={shirt} /><Shape d="M170,150H116L110,260H170Z" fill={shirt} /></>}
        {!vest && !jacket && <Print print={print} trim={trim} />}
        <Flat d={`M${100 + a * 0.55},150 Q${100 + b * 0.7},200 ${100 + b * 0.5},250 H190 V150Z`} fill={dots} />
      </g>
      <path d={path} fill="none" {...inked} />

      {top === 'polo' && (
        <>
          <Shape d="M82,160 L100,170 L92,186 L78,168Z" fill={trim} />
          <Shape d="M118,160 L100,170 L108,186 L122,168Z" fill={trim} />
          <Stroke d="M100,172V198" w={2} colour="rgba(0,0,0,0.4)" />
        </>
      )}
      {top === 'tee' && <Tube d="M84,163Q100,178 116,163" colour={trim} w={5} />}
      {top === 'hoodie' && (
        <>
          <Stroke d="M90,170v22M110,170v22" w={3.5} colour={trim} />
          <Shape d="M76,212h48l8,20q-32,6 -64,0z" fill={shirt} />
          <Flat d="M76,212h48l8,20q-32,6 -64,0z" />
        </>
      )}
      {vest && (
        <>
          <Shape d="M100,170l-12,-7v13zM100,170l12,-7v13z" fill={trim} />
          <Dot x={100} y={210} rx={2.4} fill={trim} /><Dot x={100} y={222} rx={2.4} fill={trim} />
        </>
      )}
      {jacket && <><Shape d="M84,160L72,170L86,196L92,176Z" fill={shirt} /><Shape d="M116,160L128,170L114,196L108,176Z" fill={shirt} /></>}

      {extra === 'chain' && <><Tube d="M80,164Q100,206 120,164" colour={GOLD} w={3} /><Blob x={100} y={190} rx={6} fill={GOLD} /></>}
      {extra === 'medal' && (
        <>
          <Shape d="M82,162L98,200H104L118,162L108,166L101,186L92,166Z" fill="#2f5fb3" />
          <Blob x={101} y={206} rx={11} fill={GOLD} /><Dot x={101} y={206} rx={6} fill="#cf9a1e" />
        </>
      )}
      {extra === 'scarf' && (
        <>
          <Shape d="M108,170l20,40l-14,6l-16,-40z" fill="#c4222e" />
          <Shape d="M70,156Q100,172 130,156L134,170Q100,192 66,170Z" fill="#c4222e" />
          <Stroke d="M116,202l8,-4M112,192l8,-4" w={3} colour="#f2e6c6" />
        </>
      )}
    </g>
  )
}

function Legs({ look }) {
  const half = Math.min(BUILDS[look.build][1] - 16, 26) / 2 + 7
  return [-1, 1].map((side) => {
    const x = 100 + side * half
    return (
      <g key={side} className={side < 0 ? 'leg leg-l' : 'leg leg-r'}>
        <Shape d={`M${x - 11},224h22v40h-22z`} fill={look.legs} />
        <Shape d={`M${x - (side < 0 ? 17 : 12)},272 v-6 q2,-7 11,-7 h2 q13,1 15,13Z`} fill={BLACK} />
      </g>
    )
  })
}

// ── Arms and hands ──────────────────────────────────────────────────────────
const FOREARM = 14
const SLEEVE = 22

// An arm is one curve from shoulder to wrist: four [x, y] points of a cubic
// Bézier. The sleeve covers the first `cuff` (0-1) of that same curve and the
// hand carries on in the direction it ends, so nothing can look stuck on.
const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
const curve = ([a, b, c, d]) => `M${a} C${b} ${c} ${d}`
function curveUpTo([a, b, c, d], t) {
  const ab = mix(a, b, t), bc = mix(b, c, t), cd = mix(c, d, t)
  const abc = mix(ab, bc, t), bcd = mix(bc, cd, t)
  return [a, ab, abc, mix(abc, bcd, t)]
}
const curveBetween = (points, from, to) =>
  curveUpTo(curveUpTo(points, to).reverse(), 1 - from / to).reverse()

// `along(n)` is the point n past the wrist, in the direction the arm ends.
function wristOf([, , c, d]) {
  const length = Math.hypot(d[0] - c[0], d[1] - c[1])
  const dx = (d[0] - c[0]) / length
  const dy = (d[1] - c[1]) / length
  return { angle: (Math.atan2(-dx, dy) * 180) / Math.PI, along: (n) => [d[0] + dx * n, d[1] + dy * n] }
}

// Forearm and sleeve. Drawn before the body, which hides the shoulder end.
function Limb({ arm: { points, cuff, sleeve }, skin }) {
  const cut = { fill: 'none', strokeLinecap: 'butt' }
  return (
    <g>
      <path d={curve(points)} className="ink" stroke={INK} strokeWidth={FOREARM + 6} {...cut} />
      <path d={curve(points)} stroke={skin} strokeWidth={FOREARM} {...cut} />
      <path d={curve(curveUpTo(points, cuff + 0.025))} className="ink" stroke={INK} strokeWidth={SLEEVE + 6} {...cut} />
      <path d={curve(curveUpTo(points, cuff))} stroke={sleeve} strokeWidth={SLEEVE} {...cut} />
      <path d={curve(curveBetween(points, cuff - 0.12, cuff))} stroke="rgba(0,0,0,0.2)" strokeWidth={SLEEVE} {...cut} />
    </g>
  )
}

// Hands, drawn with the wrist at (0,0), fingers toward +y and the grip at (0,9).
const TOY_HAND = 'M-6.3,-4H6.3Q14,0 14,9Q14,15 10,20L4,14.5A6,6 0 1 0 -4,14.5L-10,20Q-14,15 -14,9Q-14,0 -6.3,-4Z'

// Thick strokes [path, width] merged into one outlined shape.
const Merged = ({ strokes, colour }) => (
  <>
    {strokes.map(([d, w]) => <path key={d} d={d} className="ink" stroke={INK} strokeWidth={w + 5.4} {...round} />)}
    {strokes.map(([d, w]) => <path key={d} d={d} stroke={colour} strokeWidth={w} {...round} />)}
  </>
)

// `behind` and `front` wrap around whatever is held; `open` is the empty hand.
const HANDS = {
  toy: {
    front: (skin) => <Shape d={TOY_HAND} fill={skin} />,
    open: (skin) => <Shape d={TOY_HAND} fill={skin} />,
  },
  fingers: {
    behind: (skin) => <Merged colour={skin} strokes={[['M0,4V10', 19], ['M7,6L12,17', 6.5]]} />,
    front: (skin) => ['M-10,17H4', 'M-11,10.5H6', 'M-10,4H5'].map((d) => <Merged key={d} colour={skin} strokes={[[d, 5]]} />),
    open: (skin) => <Merged colour={skin} strokes={[['M0,3V8', 17], ['M-6,9L-9,20', 5.5], ['M0,10V24', 5.5], ['M6,9L8.5,20', 5.5], ['M6,3L15,8', 5.5]]} />,
  },
  mitt: {
    behind: (skin) => <Merged colour={skin} strokes={[['M0,4V11', 20]]} />,
    front: (skin) => <Merged colour={skin} strokes={[['M-7,10H4', 13]]} />,
    open: (skin) => <Merged colour={skin} strokes={[['M-1,5V14', 20], ['M6,5L14,10', 8]]} />,
  },
}

// Hand, drawn after the body. `children` is what it holds, with its gripping
// point at (0,0).
function Hand({ arm: { points }, look, children }) {
  const { angle, along } = wristOf(points)
  const { skin } = look
  const hand = HANDS[look.hands]
  const place = `translate(${points[3]}) rotate(${angle}) scale(1.1)`
  // Covers the outline between hand and forearm.
  const wrist = <path d={`M${along(-7)} L${along(1)}`} stroke={skin} strokeWidth={FOREARM} fill="none" />
  if (!children) return <g><g transform={place}>{hand.open(skin)}</g>{wrist}</g>
  return (
    <g>
      {hand.behind && <><g transform={place}>{hand.behind(skin)}</g>{wrist}</>}
      <g transform={`translate(${along(10)})`}>{children}</g>
      <g transform={place}>{hand.front(skin)}</g>
      {!hand.behind && wrist}
    </g>
  )
}

const hasHandItem = (look) => look.held !== 'none' && look.held !== 'guitar'

// Both arms for a pose. Wider builds push the arms out.
function armsFor(look, pose) {
  const [a, b] = BUILDS[look.build]
  const wide = Math.max(a + 4, b)
  const out = (wide - 44) / 3
  const mirror = (points) => points.map(([x, y]) => [200 - x, y])
  const shoulder = 108 - a
  const down = [[shoulder, 182], [94 - wide, 186], [86 - wide, 206], [88 - wide, 226]]
  const up = [[shoulder, 184], [46 - out, 190], [14 - out, 166], [14 - out, 122]]
  const holding = [[shoulder, 182], [104 - wide, 232], [66 - wide, 256], [74 - wide, 184]]
  const aiming = [[200 - shoulder, 184], [166 + out, 208], [214, 212], [192, 146]]
  const throwing = [[200 - shoulder, 182], [156 + out, 186], [176 + out, 176], [198, 154]]

  const onHip = [[200 - shoulder, 182], [132 + wide, 188], [134 + wide, 226], [109 + wide, 222]]
  const toBrow = [[200 - shoulder, 184], [172 + out, 206], [214 + out, 176], [176, 116]]

  const outWide = [[shoulder, 184], [50 - out, 206], [20 - out, 200], [-4 - out, 172]]
  const signing = [[200 - shoulder, 184], [164 + out, 210], [190 + out, 214], [214 + out, 190]]
  const toEar = [[200 - shoulder, 184], [176 + out, 206], [224 + out, 170], [180, 108]]
  const toLips = [[200 - shoulder, 184], [170 + out, 222], [168 + out, 198], [118, 152]]
  const strum = [[200 - shoulder, 184], [170 + out, 206], [160 + out, 236], [118, 222]]

  const shirt = look.top === 'vest' ? '#f3efe4' : look.shirt
  const left = pose === 'celebrate' || pose === 'rockout' ? { points: up, cuff: 0.62 }
    : pose === 'open' ? { points: outWide, cuff: 0.62 }
    : hasHandItem(look) ? { points: holding, cuff: 0.8 }
      : { points: down, cuff: 0.66 }
  const right = pose === 'celebrate' || pose === 'wave' ? { points: mirror(up), cuff: 0.62 }
    : { open: 1, sign: 1, listen: 1, shh: 1, rockout: 1 }[pose] ? { points: { open: mirror(outWide), sign: signing, listen: toEar, shh: toLips, rockout: strum }[pose], cuff: 0.62 }
    : pose === 'aim' ? { points: aiming, cuff: 0.66 }
      : pose === 'throw' ? { points: throwing, cuff: 0.62 }
        : pose === 'proud' ? { points: onHip, cuff: 0.62 }
          : pose === 'wince' ? { points: toBrow, cuff: 0.62 }
            : { points: mirror(down), cuff: 0.66 }
  return {
    left: { ...left, sleeve: shirt },
    right: { ...right, sleeve: takesPrint(look) && look.print === 'halves' ? look.trim : shirt },
  }
}

const HoldingHand = ({ look, arm, pose, flip }) => (
  <Hand arm={arm} look={look}>
    {hasHandItem(look) && (
      <g transform={`translate(0 -3) rotate(${pose === 'celebrate' ? -6 : 5})`}><HeldItem held={look.held} flip={flip} /></g>
    )}
  </Hand>
)

const DART_IN_HAND = { idle: { rot: 58 }, celebrate: { rot: 150 }, aim: { rot: -90, scale: 1.1 } }
const ThrowingHand = ({ look, arm, pose }) => (
  <Hand arm={arm} look={look}>
    {pose === 'sign' && <Shape d="M-5,-26h10v40l-5,10l-5,-10z" fill="#2f5fb3" />}
    {pose === 'shh' && <Shape d="M-6,-34q6,-9 12,0v34h-12z" fill={look.skin} />}
    {DART_IN_HAND[pose] && <HeldDart look={look} {...DART_IN_HAND[pose]} />}
  </Hand>
)
// Hands that come in front of the face; otherwise the head is on top.
const HAND_OVER_FACE = ['aim', 'wince', 'listen', 'shh']

// ── Head ────────────────────────────────────────────────────────────────────
const HEADS = {
  round: [62, 'M100,34 C138,34 162,58 162,92 C162,126 138,150 100,150 C62,150 38,126 38,92 C38,58 62,34 100,34Z'],
  square: [60, 'M100,34 C142,34 160,44 160,80 L159,118 C157,144 142,154 100,154 C58,154 43,144 41,118 L40,80 C40,44 58,34 100,34Z'],
  long: [54, 'M100,30 C134,30 154,54 154,92 C154,134 134,162 100,162 C66,162 46,134 46,92 C46,54 66,30 100,30Z'],
  jowl: [62, 'M100,34 C132,34 148,52 152,80 C156,96 168,106 166,124 C163,146 134,156 100,156 C66,156 37,146 34,124 C32,106 44,96 48,80 C52,52 68,34 100,34Z'],
  point: [60, 'M100,34 C140,34 160,56 160,88 C160,118 130,162 100,162 C70,162 40,118 40,88 C40,56 60,34 100,34Z'],
}

// Hair and hats are drawn for a head 62 wide each side, then squeezed to fit.
const Fitted = ({ w, children }) => <g transform={`translate(${100 - (100 * w) / 62} 0) scale(${w / 62} 1)`}>{children}</g>

const EYELIDS = 'M66,88q0,-13 11,-13t11,13zM112,88q0,-13 11,-13t11,13z'
const Eye = ({ x, tall = 1 }) => (
  <g>
    <Dot x={x} y={88} rx={9} ry={10 * tall} fill="#fff" />
    <Dot x={x + (x < 100 ? 1.5 : -1.5)} y={89} rx={4.8} ry={6 * tall} fill="#231d19" />
    <Dot x={x + 3} y={86} rx={1.6} fill="#fff" />
  </g>
)

function Eyes({ eyes, brow, skin }) {
  switch (eyes) {
    case 'focus': return <><Eye x={77} tall={0.7} /><Eye x={123} tall={0.7} /><Stroke d="M64,72L90,80M136,72L110,80" w={6} colour={brow} /></>
    case 'sleepy': return <><Eye x={77} tall={0.8} /><Eye x={123} tall={0.8} /><Shape d={EYELIDS} fill={skin} /><Flat d={EYELIDS} /><Stroke d="M66,70H88M112,70H134" w={5} colour={brow} /></>
    case 'wide': return <><Eye x={77} tall={1.35} /><Eye x={123} tall={1.35} /><Stroke d="M66,66Q77,56 88,64M112,64Q123,56 134,66" w={5} colour={brow} /></>
    case 'wink': return <><Eye x={77} /><Stroke d="M112,90Q123,82 134,90" /><Stroke d="M65,70Q77,62 88,69M112,76Q123,71 135,76" w={5} colour={brow} /></>
    case 'joy': return <><Stroke d="M67,92Q77,78 87,92M113,92Q123,78 133,92" /><Stroke d="M65,70Q77,62 88,69M112,69Q123,62 135,70" w={5} colour={brow} /></>
    case 'proud': return <><Stroke d="M67,86Q77,95 87,86M113,86Q123,95 133,86" /><Stroke d="M64,72Q76,60 89,68M111,68Q124,60 136,72" w={5.5} colour={brow} /></>
    case 'shut': return <><Stroke d="M67,81L85,89L67,97M133,81L115,89L133,97" w={5} /><Stroke d="M64,70L88,78M136,70L112,78" w={5.5} colour={brow} /></>
    case 'glum': return (
      <>
        <Eye x={77} tall={0.8} /><Eye x={123} tall={0.8} /><Shape d={EYELIDS} fill={skin} /><Flat d={EYELIDS} />
        <Stroke d="M64,72L89,79M136,72L111,79" w={6} colour={brow} />
      </>
    )
    case 'sad': return <><Stroke d="M68,90Q77,96 86,90M114,90Q123,96 132,90" /><Stroke d="M64,80L86,70M136,80L114,70" w={5} colour={brow} /></>
    default: return <><Eye x={77} /><Eye x={123} /><Stroke d="M65,72Q77,65 88,71M112,71Q123,65 135,72" w={5} colour={brow} /></>
  }
}

function Mouth({ mouth }) {
  switch (mouth) {
    case 'grin': return (
      <>
        <Shape d="M78,126Q100,130 122,126Q120,152 100,152Q80,152 78,126Z" fill="#5e1f22" />
        <Flat d="M82,128Q100,132 118,128L117,135Q100,138 83,135Z" fill="#fff" />
        <Dot x={100} y={147} rx={9} ry={4} fill="#d9626a" />
      </>
    )
    case 'flat': return <Stroke d="M84,132H116" />
    case 'teeth': return (
      <>
        <Shape d="M78,127Q100,120 122,127L119,143Q100,137 81,143Z" fill="#fff" />
        <Stroke d="M80,134Q100,128 120,134M90,125V140M100,123V138M110,125V140" w={2} />
      </>
    )
    case 'pout': return <Stroke d="M88,138Q100,127 112,138M94,145H106" />
    case 'smirk': return <Stroke d="M84,133Q104,138 118,125" />
    case 'tongue': return (
      <>
        <Shape d="M80,128Q100,132 120,128Q117,146 100,146Q83,146 80,128Z" fill="#5e1f22" />
        <Shape d="M92,138h16v14q0,8 -8,8t-8,-8z" fill="#e0697a" />
      </>
    )
    case 'frown': return <Stroke d="M84,138Q100,124 116,138" />
    default: return <Stroke d="M82,128Q100,144 118,128" />
  }
}

function Nose({ nose, skin }) {
  switch (nose) {
    case 'big': return <><Shape d="M100,86Q104,98 114,106Q116,120 100,119Q84,120 86,106Q96,98 100,86Z" fill={skin} /><Flat d="M86,109q14,9 28,0q1,10 -14,10t-14,-10z" /></>
    case 'long': return <><Shape d="M96,82Q94,104 90,116Q100,124 110,116Q106,104 104,82Z" fill={skin} /><Flat d="M104,82Q106,104 110,116Q104,121 101,120Z" /></>
    case 'red': return <><Blob x={100} y={108} rx={11} ry={10} fill="#d9584e" /><Dot x={96} y={104} rx={3} ry={2.5} fill="rgba(255,255,255,0.5)" /></>
    default: return <><Blob x={100} y={108} rx={8} ry={7} fill={skin} /><Flat d="M92,109q8,9 16,0q0,7 -8,7t-8,-7z" /></>
  }
}

function Beard({ beard, colour, w }) {
  const l = 100 - w
  const r = 100 + w
  switch (beard) {
    case 'full': return <Shape d={`M${l + 3},100 Q${l + 8},118 78,118 Q100,108 122,118 Q${r - 8},118 ${r - 3},100 C${r + 6},160 134,184 100,184 C66,184 ${l - 6},160 ${l + 3},100Z`} fill={colour} />
    case 'wizard': return (
      <>
        <Shape d={`M${l + 3},100 Q${l + 8},118 78,118 Q100,108 122,118 Q${r - 8},118 ${r - 3},100 C168,160 130,196 108,232 Q100,222 96,236 C72,200 32,160 ${l + 3},100Z`} fill={colour} />
        <Stroke d="M84,160Q86,184 94,204M116,160Q114,180 108,196" w={3} colour={SHADE} />
      </>
    )
    case 'goatee': return <Shape d="M84,142Q100,136 116,142Q118,168 100,172Q82,168 84,142Z" fill={colour} />
    default: return null
  }
}

function Moustache({ beard, colour }) {
  if (beard === 'curl') return <Tube d="M100,121Q84,116 78,126Q66,132 64,118M100,121Q116,116 122,126Q134,132 136,118" colour={colour} w={5} />
  if (beard !== 'tache' && beard !== 'full' && beard !== 'wizard') return null
  return <Shape d="M100,117Q82,112 74,128Q90,132 100,124Q110,132 126,128Q118,112 100,117Z" fill={colour} />
}

function HairBehind({ hair, colour }) {
  switch (hair) {
    case 'long': return <Shape d="M42,70 C14,110 18,170 24,200 Q48,208 62,190 L138,190 Q152,208 176,200 C182,170 186,110 158,70Z" fill={colour} />
    case 'afro': return <Blob x={100} y={72} rx={86} ry={72} fill={colour} />
    case 'curl': return [[38, 74], [34, 98], [162, 74], [166, 98]].map(([x, y]) => <Blob key={`${x},${y}`} x={x} y={y} rx={17} fill={colour} />)
    default: return null
  }
}

function HairFront({ hair, colour, trim }) {
  switch (hair) {
    case 'crop': return <Shape d="M38,86Q34,28 100,26Q166,28 162,86Q154,66 140,58Q100,50 60,58Q46,66 38,86Z" fill={colour} />
    case 'quiff': return <><Shape d="M38,86Q38,56 52,50Q48,14 96,10Q150,2 160,34Q152,34 150,40Q164,58 162,86Q152,60 132,54Q88,62 58,54Q44,64 38,86Z" fill={colour} /><Stroke d="M70,40Q98,20 136,24" w={4} colour="rgba(255,255,255,0.2)" /></>
    case 'side': return <><Shape d="M38,90Q30,30 92,24Q164,20 162,90Q156,68 144,58Q104,62 74,42Q62,62 48,66Q40,74 38,90Z" fill={colour} /><Stroke d="M76,42Q84,34 96,30" w={3} colour={SHADE} /></>
    case 'curl': return (
      <>
        {[[48, 60], [64, 40], [88, 29], [114, 29], [137, 41], [152, 61]].map(([x, y]) => <Blob key={x} x={x} y={y} rx={19} ry={18} fill={colour} />)}
        <Flat d="M50,62Q100,30 150,62Q100,50 50,62Z" fill={colour} />
      </>
    )
    case 'afro': return <Shape d="M38,84Q40,34 100,32Q160,34 162,84Q146,56 100,56Q54,56 38,84Z" fill={colour} />
    case 'long': return <Shape d="M36,104Q26,28 100,24Q174,28 164,104Q158,70 104,44Q48,66 36,104Z" fill={colour} />
    case 'bun': return (
      <>
        <Blob x={100} y={14} rx={21} ry={19} fill={colour} />
        <Shape d="M38,86Q36,28 100,28Q164,28 162,86Q148,56 100,52Q52,56 38,86Z" fill={colour} />
        <Tube d="M88,30Q100,34 112,30" colour={trim} w={5} />
      </>
    )
    case 'braids': return (
      <>
        <Shape d="M38,86Q34,28 100,26Q166,28 162,86Q150,58 100,46Q50,58 38,86Z" fill={colour} />
        {[36, 164].map((x) => (
          <g key={x}>
            {[104, 122, 140, 158].map((y) => <Blob key={y} x={x} y={y} rx={10} ry={11} fill={colour} />)}
            <Blob x={x} y={171} rx={6} ry={4} fill={trim} />
          </g>
        ))}
      </>
    )
    case 'mohawk': return (
      <>
        <Flat d="M40,84Q100,36 160,84Q148,38 100,34Q52,38 40,84Z" fill={colour} opacity={0.25} />
        <Shape d="M74,56Q70,12 86,-2Q92,8 100,-8Q108,8 114,-2Q130,12 126,56Q100,46 74,56Z" fill={colour} />
      </>
    )
    default: return null
  }
}

function Specs({ specs, w }) {
  const l = 100 - w
  const r = 100 + w
  switch (specs) {
    case 'round': return (
      <g fill="rgba(255,255,255,0.2)" stroke={BLACK} strokeWidth="4">
        <circle cx="77" cy="89" r="17" /><circle cx="123" cy="89" r="17" />
        <path d={`M94,87q6,-5 12,0M60,86L${l + 2},82M140,86L${r - 2},82`} fill="none" />
      </g>
    )
    case 'shades': return (
      <>
        <Shape d={`M${l + 2},78H${r - 2}L${r - 6},84Q142,108 124,107Q108,106 103,88H97Q92,106 76,107Q58,108 ${l + 6},84Z`} fill="#15151a" />
        <Stroke d="M66,86l10,12M114,86l10,12" w={4} colour="rgba(255,255,255,0.27)" />
      </>
    )
    case 'visor': return (
      <>
        <Shape d={`M${l},76H${r}V98Q120,106 100,98Q80,106 ${l},98Z`} fill="#15151a" />
        <Stroke d={`M${l + 12},87H${r - 12}`} w={4} colour="#35e0ee" />
      </>
    )
    case 'mono': return (
      <>
        <circle cx="123" cy="89" r="17" fill="rgba(255,255,255,0.2)" stroke="#e0b030" strokeWidth="4" />
        <Stroke d="M138,98Q150,124 142,160" w={2} colour="#e0b030" />
      </>
    )
    case 'patch': return (
      <>
        <Stroke d={`M${l + 4},66L${r - 4},100`} w={4} colour="#15151a" />
        <Shape d="M108,78Q124,72 140,80Q140,104 124,106Q108,102 108,78Z" fill="#15151a" />
      </>
    )
    default: return null
  }
}

const CAP_PEAK = 'M34,78Q100,54 166,78Q172,92 158,90Q100,72 42,90Q28,92 34,78Z'
const HELMET_RIM = 'M32,66Q100,52 168,66V82Q100,68 32,82Z'
function Hat({ hat, colour, trim }) {
  switch (hat) {
    case 'cap': return (
      <>
        <Shape d="M36,76Q34,22 104,22Q164,26 164,76Q100,58 36,76Z" fill={colour} />
        <Shape d={CAP_PEAK} fill={colour} /><Flat d={CAP_PEAK} fill="rgba(0,0,0,0.2)" />
        <Stroke d="M100,23V60M68,28Q60,44 60,66M134,29Q140,44 140,66" w={2} colour="rgba(0,0,0,0.2)" />
        <Blob x={100} y={22} rx={6} ry={4} fill={colour} />
      </>
    )
    case 'beanie': return (
      <>
        <Shape d="M38,70Q38,14 100,12Q162,14 162,70Z" fill={colour} />
        <Stroke d="M70,20Q62,40 62,62M100,14V60M130,20Q138,40 138,62" w={3} colour={SHADE} />
        <Shape d="M32,64Q100,50 168,64V84Q100,70 32,84Z" fill={trim} />
        <Blob x={100} y={8} rx={15} ry={14} fill={trim} />
      </>
    )
    case 'band': return <><Shape d="M158,66l24,-6l-6,12l12,8l-28,2z" fill={colour} /><Shape d="M38,62Q100,46 162,62V78Q100,62 38,78Z" fill={colour} /></>
    case 'cowboy': return (
      <>
        <Shape d="M56,70L62,24Q80,6 100,20Q120,6 138,24L144,70Z" fill={colour} />
        <Flat d="M100,20Q120,6 138,24L144,70H112Z" />
        <Shape d="M57,56Q100,46 143,56L145,70H55Z" fill="#f2e6c6" />
        <Shape d="M-4,54Q22,76 56,68Q100,58 144,68Q178,76 204,54Q196,94 144,88Q100,78 56,88Q4,94 -4,54Z" fill={colour} />
      </>
    )
    case 'top': return (
      <>
        <Shape d="M56,70L50,-6Q100,-16 150,-6L144,70Z" fill={colour} />
        <Shape d="M55,50Q100,60 145,50L144,70H56Z" fill={trim} />
        <Stroke d="M64,6L67,42" w={5} colour="rgba(255,255,255,0.2)" />
        <Shape d="M26,68Q100,52 174,68Q176,82 166,82Q100,68 34,82Q24,82 26,68Z" fill={colour} />
      </>
    )
    case 'viking': return (
      <>
        <Shape d="M42,60Q8,56 10,8Q28,36 60,36Z" fill="#f3ead2" /><Shape d="M158,60Q192,56 190,8Q172,36 140,36Z" fill="#f3ead2" />
        <Shape d="M36,76Q36,16 100,14Q164,16 164,76Z" fill={colour} />
        <Shape d="M93,14h14v88q-7,6 -14,0z" fill={colour} /><Flat d="M100,14h7v88q-3,3 -7,3z" />
        <Shape d={HELMET_RIM} fill={colour} /><Flat d={HELMET_RIM} fill="rgba(0,0,0,0.2)" />
        {[[50, 71], [76, 66], [124, 66], [150, 71]].map(([x, y]) => <Dot key={x} x={x} y={y} rx={3} fill="#f3ead2" />)}
      </>
    )
    case 'wizard': return (
      <>
        <Shape d="M50,72Q78,40 84,-2Q104,-14 134,4Q116,4 116,14Q124,46 150,72Z" fill={colour} />
        <Flat d="M116,14Q124,46 150,72H118Q112,40 104,-6Z" />
        <Flat d="M92,30l4,9l10,1l-7,7l2,10l-9,-5l-9,5l2,-10l-7,-7l10,-1z" fill={GOLD} />
        <Shape d="M14,74Q100,46 186,74Q190,90 170,88Q100,70 30,88Q10,90 14,74Z" fill={colour} />
      </>
    )
    case 'crown': return (
      <>
        <Shape d="M46,62L40,10L68,34L100,0L132,34L160,10L154,62Q100,48 46,62Z" fill={GOLD} />
        <Flat d="M100,0L132,34L160,10L154,62Q128,55 100,55Z" />
        <Blob x={100} y={38} rx={7} ry={8} fill="#c4222e" /><Blob x={68} y={46} rx={5} fill="#2f5fb3" /><Blob x={132} y={46} rx={5} fill="#2f8f5b" />
      </>
    )
    default: return null
  }
}

// Poses with an expression of their own.
const FACES = {
  celebrate: ['joy', 'grin'], defeated: ['sad', 'frown'],
  wave: ['joy', 'grin'], open: ['proud', 'grin'], listen: ['wide', 'grin'], shh: ['proud', 'smirk'], rockout: ['shut', 'tongue'], nervous: ['wide', 'teeth'],
  proud: ['proud', 'grin'], wince: ['shut', 'teeth'], sulk: ['glum', 'pout'],
}

function Head({ look, pose, id, dots }) {
  const { skin, hairColour, hat, beard } = look
  const [w, path] = HEADS[look.head]
  const [eyes, mouth] = FACES[pose] || [look.eyes, look.mouth]
  const showsScalp = hat === 'none' || hat === 'band' || hat === 'crown'
  // Tall hats are narrower than the head, which would show either side of them.
  const tallHat = hat === 'wizard' || hat === 'cowboy' || hat === 'top'
  const clip = `url(#${id}d)`
  return (
    <g>
      <defs>
        <clipPath id={`${id}d`}><path d={path} /></clipPath>
        <clipPath id={`${id}b`}><path d="M-40,67h280v260h-280z" /></clipPath>
        <clipPath id={`${id}k`}><path d="M-20,74h240v240h-240z" /></clipPath>
      </defs>
      <g clipPath={tallHat ? `url(#${id}b)` : undefined}>
        <Blob x={100 - w} y={96} rx={9} ry={12} fill={skin} /><Blob x={100 + w} y={96} rx={9} ry={12} fill={skin} />
        <Flat d={`M${97 - w},92q-4,5 1,9M${103 + w},92q4,5 -1,9`} fill="rgba(0,0,0,0.2)" />
        <Shape d={path} fill={skin} />
        <g clipPath={clip}>
          <Flat d="M150,20C166,70 156,130 96,162H190V20Z" fill={dots} />
          {beard === 'stubble' && <Flat d="M34,108Q100,128 166,108V170H34Z" fill={hairColour} opacity={0.28} />}
          {beard !== 'mask' && <g opacity="0.3"><Dot x={60} y={110} rx={9} ry={7} fill="#e0564f" /><Dot x={140} y={110} rx={9} ry={7} fill="#e0564f" /></g>}
        </g>
        <path d={path} fill="none" {...inked} />
        <Eyes eyes={eyes} brow={hairColour} skin={skin} />
        {beard === 'mask' ? (
          <>
            <g clipPath={clip}><Shape d="M30,108Q100,96 170,108V180H30Z" fill={look.shirt} /><Flat d="M120,100h60v80h-90z" /></g>
            <path d={path} fill="none" {...inked} />
          </>
        ) : (
          <>
            <Beard beard={beard} colour={hairColour} w={w} />
            <Mouth mouth={mouth} />
            <Nose nose={look.nose} skin={skin} />
            <Moustache beard={beard} colour={hairColour} />
          </>
        )}
      </g>
      <g clipPath={showsScalp ? undefined : `url(#${id}k)`}>
        <Fitted w={w}><HairFront hair={look.hair} colour={hairColour} trim={look.trim} /></Fitted>
      </g>
      <Specs specs={look.specs} w={w} />
      <Fitted w={w}><Hat hat={hat} colour={look.hatColour} trim={look.trim} /></Fitted>
    </g>
  )
}

// ── The whole figure ────────────────────────────────────────────────────────
const VIEWS = { full: '-30 -14 260 302', bust: '8 -20 184 184' }
const TILT = {
  listen: 'rotate(9 100 150)', rockout: 'rotate(-11 100 150)', nervous: 'translate(0 7)', open: 'translate(0 -5)',
  defeated: 'rotate(7 100 150) translate(0 6)', celebrate: 'rotate(-4 100 150)',
  proud: 'translate(0 -5)', wince: 'rotate(6 100 150)', sulk: 'rotate(-6 100 150) translate(0 8)',
}
// A proud chest swells from the hem up.
const PUFFED = 'translate(100 236) scale(1.14 1.06) translate(-100 -236)'


function Figure({ look, variant, pose, framing, flip, art, className, style, svgRef }) {
  const id = useSvgId()
  const l = look || LOOKS[variant] || LOOKS.pubguy
  const [a, b] = BUILDS[l.build]
  const dots = `url(#${id}h)`
  const arms = armsFor(l, pose)
  return (
    <svg ref={svgRef} viewBox={VIEWS[framing] || framing} className={`${className} art-${art}`} style={style} aria-hidden="true">
      <defs>
        <pattern id={`${id}h`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="5" height="5" fill={art === 'flat' ? SHADE : 'rgba(0,0,0,0.07)'} />
          {art !== 'flat' && <circle cx="2.5" cy="2.5" r="1.4" fill="rgba(0,0,0,0.33)" />}
        </pattern>
      </defs>
      <g transform={flip ? 'translate(200 0) scale(-1 1)' : undefined}>
        {framing === 'full' && <ellipse cx="100" cy="274" rx={b + 22} ry="8" fill="rgba(0,0,0,0.2)" />}
        {l.extra === 'cape' && (
          <Shape d={`M${104 - a},166 C${60 - b / 2},200 ${40 - b / 2},240 ${34 - b / 3},264 Q100,250 ${166 + b / 3},264 C${160 + b / 2},240 ${140 + b / 2},200 ${96 + a},166Z`} fill={l.trim} />
        )}
        {l.held === 'guitar' && <g transform={NECK}><Shape d="M95,110h10v80h-10z" fill={WOOD} /><Shape d="M91,100h18v14h-18z" fill={BLACK} /></g>}
        <Fitted w={HEADS[l.head][0]}><HairBehind hair={l.hair} colour={l.hairColour} /></Fitted>
        {l.top === 'hoodie' && <Shape d={`M${102 - a},172 Q58,138 100,140 Q142,138 ${98 + a},172Z`} fill={l.shirt} />}
        <Limb arm={arms.left} skin={l.skin} />
        <Limb arm={arms.right} skin={l.skin} />
        <Legs look={l} />
        <Shape d="M88,140h24v28q-12,8 -24,0z" fill={l.skin} />
        <Flat d="M88,146h24v10q-12,8 -24,0z" />
        <g transform={pose === 'proud' ? PUFFED : undefined}>
          <Torso look={l} id={id} dots={dots} />
          {l.held === 'guitar' && <Guitar />}
        </g>
        <HoldingHand look={l} arm={arms.left} pose={pose} flip={flip} />
        {!HAND_OVER_FACE.includes(pose) && <ThrowingHand look={l} arm={arms.right} pose={pose} />}
        {pose === 'defeated' && <g transform="translate(176 276) rotate(82) scale(0.9)"><DartShape look={l} /></g>}
        <g transform={TILT[pose]}><Head look={l} pose={pose} id={id} dots={dots} /></g>
        {HAND_OVER_FACE.includes(pose) && <ThrowingHand look={l} arm={arms.right} pose={pose} />}
      </g>
    </svg>
  )
}

// The arcade style: the figure drawn small, with few colours, on a canvas that
// CSS scales back up in hard squares.
const PIXEL = { full: 2.7, bust: 4 }   // drawing units per pixel
function Pixelated(props) {
  const svg = useRef(null)
  const canvas = useRef(null)
  const drawn = useRef(null)
  const [, , width, height] = (VIEWS[props.framing] || props.framing).split(' ').map(Number)
  const unit = PIXEL[props.framing] || 2.7
  const w = Math.round(width / unit)
  const h = Math.round(height / unit)

  // Runs after every render, but only redraws when the drawing has changed.
  useEffect(() => {
    const copy = svg.current.cloneNode(true)
    copy.setAttribute('width', w)
    copy.setAttribute('height', h)
    copy.setAttribute('shape-rendering', 'crispEdges')
    const source = new XMLSerializer().serializeToString(copy)
    if (source === drawn.current) return
    drawn.current = source
    const picture = new Image()
    picture.onload = () => {
      if (drawn.current !== source || !canvas.current) return
      const pen = canvas.current.getContext('2d', { willReadFrequently: true })
      pen.clearRect(0, 0, w, h)
      pen.drawImage(picture, 0, 0, w, h)
      const pixels = pen.getImageData(0, 0, w, h)
      for (let i = 0; i < pixels.data.length; i++) {
        const value = pixels.data[i]
        pixels.data[i] = i % 4 === 3 ? (value > 110 ? 255 : 0) : Math.round(value / 36) * 36
      }
      pen.putImageData(pixels, 0, 0)
    }
    picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
  })

  return (
    <>
      <Figure {...props} className="hidden" style={undefined} svgRef={svg} />
      <canvas ref={canvas} width={w} height={h} aria-hidden="true" className={props.className}
        style={{ imageRendering: 'pixelated', objectFit: 'contain', ...props.style }} />
    </>
  )
}

export default function Caricature({ pose = 'idle', framing = 'full', flip = false, className = '', art, ...rest }) {
  const chosen = useArtStyle()
  const props = { ...rest, pose, framing, flip, className, art: art || chosen }
  return props.art === 'pixel' ? <Pixelated {...props} /> : <Figure {...props} />
}

// What a character brings to the oche, for the walk-on card: their darts, then
// whatever they hold.
export function KitIcon({ look, item }) {
  if (item === 'darts') {
    return (
      <svg viewBox="-34 -14 68 82" className="w-full h-full" aria-hidden="true">
        {[-18, 0, 18].map((x) => <g key={x} transform={`translate(${x} 0) rotate(${-x / 3})`}><DartShape look={look} /></g>)}
      </svg>
    )
  }
  if (item === 'guitar') return <svg viewBox="30 92 120 142" className="w-full h-full" aria-hidden="true"><g transform={NECK}><Shape d="M95,110h10v80h-10z" fill={WOOD} /><Shape d="M91,100h18v14h-18z" fill={BLACK} /></g><Guitar /></svg>
  return <svg viewBox="-34 -72 68 94" className="w-full h-full" aria-hidden="true"><HeldItem held={item} /></svg>
}
