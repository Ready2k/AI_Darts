// How the four arenas in config/venues.js look and sound. Each says where its crowd sits, what the room looks like, and
// how much kit it has: lights, fire, and how big everything sounds.
// All of it is drawn in the same 1600 by 900 space, with the door and the aisle
// in the same place, so every entrance works in every room.
const W = 1600,
  TAU = Math.PI * 2,
  INK = '#17130e'
const mix = (a, b, t) => a + (b - a) * t
export const aisleHalf = (y) => mix(62, 330, (y - 440) / 460)
const box = (g, x, y, w, h, fill, line = 5) => {
  g.fillStyle = fill
  g.fillRect(x, y, w, h)
  if (line) {
    g.strokeStyle = INK
    g.lineWidth = line
    g.strokeRect(x, y, w, h)
  }
}
const round = (g, x, y, w, h, r, fill, line = 5) => {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fillStyle = fill
  g.fill()
  if (line) {
    g.strokeStyle = INK
    g.lineWidth = line
    g.stroke()
  }
}
const disc = (g, x, y, r, fill, line = 0) => {
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fillStyle = fill
  g.fill()
  if (line) {
    g.strokeStyle = INK
    g.lineWidth = line
    g.stroke()
  }
}
export const strip = (g, from, to, half, fill) => {
  g.fillStyle = fill
  g.beginPath()
  g.moveTo(800 - half(from), from)
  g.lineTo(800 + half(from), from)
  g.lineTo(800 + half(to), to)
  g.lineTo(800 - half(to), to)
  g.fill()
}
const pint = (g, x, y, s = 1) => {
  g.save()
  g.translate(x, y)
  g.scale(s, s)
  g.beginPath()
  g.moveTo(-13, -44)
  g.lineTo(13, -44)
  g.lineTo(10, 0)
  g.lineTo(-10, 0)
  g.closePath()
  g.fillStyle = '#d9942b'
  g.fill()
  g.strokeStyle = INK
  g.lineWidth = 4
  g.stroke()
  g.beginPath()
  g.ellipse(0, -44, 14, 7, 0, 0, TAU)
  g.fillStyle = '#f8f1de'
  g.fill()
  g.stroke()
  g.restore()
}
function bulbs(g, t, from, to, y, sag, n, colours, on = 1) {
  g.strokeStyle = '#17130e'
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(from, y)
  g.quadraticCurveTo((from + to) / 2, y + sag * 2, to, y)
  g.stroke()
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      x = mix(from, to, u),
      yy = y + sag * 4 * u * (1 - u)
    g.globalAlpha = on * (0.7 + 0.3 * Math.sin(t * 1.6 + i * 1.9))
    disc(g, x, yy + 7, 7, colours[i % colours.length])
  }
  g.globalAlpha = 1
}
function truss(g, y) {
  g.strokeStyle = '#3b5f50'
  g.lineWidth = 6
  g.beginPath()
  g.moveTo(0, y)
  g.lineTo(W, y)
  g.moveTo(0, y + 28)
  g.lineTo(W, y + 28)
  g.stroke()
  g.lineWidth = 3
  g.beginPath()
  for (let x = 0; x < W; x += 56) {
    g.moveTo(x, y)
    g.lineTo(x + 28, y + 28)
    g.lineTo(x + 56, y)
  }
  g.stroke()
}
// Rows of seats either side of the aisle, `wide` being how far out they reach.
const rows = (list, wide = 830) =>
  list.flatMap(([y, s], row) =>
    [-1, 1].flatMap((side) => {
      const out = [],
        step = 92 * s
      for (let x = aisleHalf(y) + 46 * s + (row % 2) * step * 0.4; x < wide + step * (wide > 800); x += step)
        out.push({ row, y, s, side, x, step, edge: x < aisleHalf(y) + step })
      return out
    }),
  )
const spots = (list) => list.map(([row, x, y, s]) => ({ row, x: Math.abs(x - 800), side: x < 800 ? -1 : 1, y, s, step: 0 }))

export const ROOMS = {
  home: {
    title: 'DARTS NIGHT',
    seats: () =>
      spots([
        [0, 455, 418, 0.56],
        [0, 555, 414, 0.54],
        [0, 1050, 416, 0.56],
        [0, 1150, 420, 0.56],
        [0, 1250, 414, 0.54],
        [1, 95, 640, 0.92],
        [1, 215, 632, 0.95],
        [1, 340, 642, 0.92],
        [1, 1262, 640, 0.92],
        [1, 1385, 632, 0.95],
        [1, 1508, 642, 0.92],
      ]),
    rail: [150, 1450],
    signs: 3,
    fire: 0,
    sparks: 0.5,
    beams: [],
    sound: { room: 0.12, wet: 0, boom: 0.25, low: 5200, high: 170, clips: '_home', murmur: 0.8 },
    wall(g, t) {
      g.fillStyle = '#c98b4a'
      g.fillRect(0, 0, W, 440)
      g.fillStyle = '#d99d58'
      for (let x = 20; x < W; x += 80) g.fillRect(x, 0, 40, 440)
      g.fillStyle = '#efe2c4'
      g.fillRect(0, 0, W, 26)
      g.fillRect(0, 414, W, 28)
      // window, with the street outside
      box(g, 96, 110, 236, 210, '#1d3557', 6)
      disc(g, 268, 166, 22, '#f2e6c6')
      g.strokeStyle = '#efe2c4'
      g.lineWidth = 10
      g.strokeRect(96, 110, 236, 210)
      g.beginPath()
      g.moveTo(214, 110)
      g.lineTo(214, 320)
      g.stroke()
      for (const [x, d] of [
        [62, 1],
        [366, -1],
      ]) {
        g.fillStyle = '#17784a'
        g.strokeStyle = INK
        g.lineWidth = 5
        g.beginPath()
        g.moveTo(x, 84)
        g.lineTo(x + 86 * d, 84)
        g.quadraticCurveTo(x + 60 * d, 240, x + 26 * d, 350)
        g.lineTo(x, 350)
        g.closePath()
        g.fill()
        g.stroke()
      }
      g.strokeStyle = '#6b3f22'
      g.lineWidth = 9
      g.beginPath()
      g.moveTo(44, 84)
      g.lineTo(384, 84)
      g.stroke()
      // shelf with the family silver, and a picture that never hung straight
      box(g, 1230, 236, 300, 16, '#7a4a28')
      for (const [x, c] of [
        [1270, '#e2b53c'],
        [1335, '#b9bcc2'],
      ]) {
        box(g, x - 10, 222, 20, 12, '#3a2718', 4)
        g.beginPath()
        g.moveTo(x - 22, 178)
        g.lineTo(x + 22, 178)
        g.quadraticCurveTo(x + 18, 216, x, 220)
        g.quadraticCurveTo(x - 18, 216, x - 22, 178)
        g.fillStyle = c
        g.fill()
        g.lineWidth = 4
        g.stroke()
      }
      round(g, 1400, 176, 34, 60, 4, '#2f5fb3', 4)
      round(g, 1436, 168, 30, 68, 4, '#c4222e', 4)
      round(g, 1468, 182, 32, 54, 4, '#17784a', 4)
      g.save()
      g.translate(1390, 330)
      g.rotate(-0.06)
      box(g, -58, -44, 116, 82, '#efe2c4', 7)
      g.fillStyle = '#8fb8d8'
      g.fillRect(-44, -31, 88, 32)
      g.fillStyle = '#5f8f57'
      g.fillRect(-44, 1, 88, 24)
      g.restore()
      bulbs(g, t, 0, 470, 44, 14, 12, ['#ffd98a', '#d8568c', '#7fc4c0'])
      bulbs(g, t, 1130, W, 44, 14, 12, ['#ffd98a', '#7fc4c0', '#d8568c'])
    },
    floor(g) {
      g.fillStyle = '#6f5236'
      g.fillRect(0, 440, W, 460)
      g.strokeStyle = 'rgba(0,0,0,.16)'
      g.lineWidth = 3
      g.beginPath()
      for (let i = -14; i < 15; i++) {
        g.moveTo(800 + i * 58, 440)
        g.lineTo(800 + i * 230, 900)
      }
      g.stroke()
      strip(g, 462, 900, (y) => aisleHalf(y) * 0.98, '#efe2c4')
      strip(g, 468, 900, (y) => aisleHalf(y) * 0.9, '#a5342f')
      strip(g, 480, 900, (y) => aisleHalf(y) * 0.72, '#c65a3a')
      strip(g, 492, 900, (y) => aisleHalf(y) * 0.5, '#a5342f')
    },
    // What stands in front of each row: the kitchen worktop, then a sofa each side.
    cover(g, row) {
      if (row === 0)
        for (const [x, w] of [
          [400, 232],
          [968, 350],
        ]) {
          box(g, x, 474, w, 92, '#efe2c4')
          box(g, x - 8, 460, w + 16, 18, '#6b3f22')
          pint(g, x + 40, 460, 0.6)
          pint(g, x + w - 50, 460, 0.6)
          round(g, x + w / 2 - 26, 446, 52, 14, 6, '#efc040', 4)
        }
      if (row === 1)
        for (const [x, c] of [
          [-40, '#2f6f8f'],
          [1150, '#2f6f8f'],
        ]) {
          round(g, x, 672, 490, 190, 40, c, 7)
          round(g, x + 22, 694, 214, 150, 24, '#3f86a8', 5)
          round(g, x + 254, 694, 214, 150, 24, '#3f86a8', 5)
          round(g, x - 14, 700, 56, 176, 24, c, 7)
          round(g, x + 448, 700, 56, 176, 24, c, 7)
        }
    },
    sheet(g, s) {
      // the banner: an old bedsheet and a pot of paint
      g.strokeStyle = '#efe2c4'
      g.lineWidth = 5
      g.beginPath()
      g.moveTo(450, 58)
      g.lineTo(486, 92)
      g.moveTo(1150, 58)
      g.lineTo(1114, 92)
      g.stroke()
      g.beginPath()
      g.moveTo(480, 88)
      g.quadraticCurveTo(800, 116, 1120, 88)
      g.lineTo(1110, 262)
      g.quadraticCurveTo(950, 284, 800, 268)
      g.quadraticCurveTo(640, 286, 490, 262)
      g.closePath()
      g.fillStyle = '#f4eddc'
      g.fill()
      g.strokeStyle = INK
      g.lineWidth = 5
      g.stroke()
      g.save()
      g.translate(800, 188)
      g.rotate(-0.02)
      g.fillStyle = s.colour === '#f2e6c6' ? '#17130e' : s.colour
      g.strokeStyle = 'rgba(23,19,14,.55)'
      g.lineWidth = 3
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '700 102px "Barlow Condensed"'
      g.fillText(s.text, 0, 0, 580)
      g.strokeText(s.text, 0, 0, 580)
      g.restore()
    },
  },

  club: {
    title: 'LEAGUE NIGHT',
    seats: () =>
      rows(
        [
          [452, 0.44],
          [540, 0.62],
          [662, 0.84],
        ],
        700,
      ).filter((f) => f.row || f.x > 190),
    rail: 7,
    signs: 4,
    fire: 0,
    sparks: 0.65,
    beams: [430, 800, 1170],
    sound: { room: 0.5, wet: 0.2, boom: 0.5, low: 9000, high: 90, clips: '_club', murmur: 0.9 },
    wall(g, t) {
      g.fillStyle = '#7b2f2a'
      g.fillRect(0, 0, W, 300)
      g.fillStyle = '#5a3520'
      g.fillRect(0, 300, W, 142)
      g.fillStyle = '#6d4329'
      for (let x = 8; x < W; x += 74) g.fillRect(x, 314, 58, 116)
      g.fillStyle = '#3d2415'
      g.fillRect(0, 0, W, 34)
      for (const x of [180, 560, 1040, 1420]) g.fillRect(x - 17, 0, 34, 60)
      g.fillRect(0, 294, W, 12)
      // the bar
      box(g, 40, 96, 330, 190, '#3d2415', 7)
      for (const y of [172, 244]) {
        g.fillStyle = '#8a5a33'
        g.fillRect(48, y, 314, 9)
      }
      for (let i = 0; i < 18; i++) {
        const x = 64 + (i % 9) * 33,
          y = i < 9 ? 172 : 244
        round(
          g,
          x,
          y - 46 + (i % 3) * 6,
          17,
          46 - (i % 3) * 6,
          5,
          ['#17784a', '#d9942b', '#c4222e', '#8fb8d8', '#efe2c4'][i % 5],
          3,
        )
        g.fillStyle = INK
        g.fillRect(x + 5, y - 54 + (i % 3) * 6, 7, 9)
      }
      // team photos and the honours board
      for (const [x, y, w] of [
        [1250, 110, 96],
        [1364, 96, 120],
        [1258, 206, 110],
        [1390, 204, 84],
      ]) {
        box(g, x, y, w, 70, '#e2b53c', 4)
        g.fillStyle = '#efe2c4'
        g.fillRect(x + 8, y + 8, w - 16, 54)
        for (let i = 0; i < 4; i++)
          (disc(g, x + 20 + (i * (w - 40)) / 3, y + 36, 7, ['#8a5a33', '#c98a5c', '#e0a878', '#7d4c2e'][i]),
            g.fillRect(x, y, 0, 0))
      }
      const flags = ['#c4222e', '#f2e6c6', '#17784a', '#efc040']
      for (const [from, to] of [
        [0, 480],
        [1120, W],
      ])
        for (let i = 0; i < 11; i++) {
          const u = i / 10.5,
            x = mix(from, to, u),
            y = 38 + 90 * u * (1 - u) * 1.4 + Math.sin(t * 1.3 + i) * 1.5
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + 40, y + 2)
          g.lineTo(x + 20, y + 44)
          g.closePath()
          g.fillStyle = flags[i % 4]
          g.fill()
          g.strokeStyle = INK
          g.lineWidth = 3
          g.stroke()
        }
      for (const x of [430, 800, 1170]) {
        box(g, x - 20, 34, 40, 26, '#222', 4)
      }
    },
    floor(g) {
      g.fillStyle = '#4a2233'
      g.fillRect(0, 440, W, 460)
      g.fillStyle = '#5d2c40'
      for (let r = 0; r < 9; r++) {
        const y = 456 + r * r * 5.6,
          s = 0.3 + r * 0.12
        for (let x = (r % 2) * 60 * s - 20; x < W; x += 120 * s) {
          g.beginPath()
          g.ellipse(x, y, 26 * s, 12 * s, 0, 0, TAU)
          g.fill()
        }
      }
      strip(g, 440, 900, (y) => aisleHalf(y) * 0.9, '#8a6238')
      g.strokeStyle = 'rgba(0,0,0,.2)'
      g.lineWidth = 3
      g.beginPath()
      for (let i = -3; i < 4; i++) {
        g.moveTo(800 + i * 16, 440)
        g.lineTo(800 + i * 85, 900)
      }
      g.stroke()
    },
    cover(g, row) {
      const [y, s, xs] = [
        [474, 0.5, [250, 390, 1210, 1350]],
        [585, 0.72, [150, 330, 500, 1100, 1270, 1450]],
        [735, 0.98, [70, 300, 1300, 1530]],
      ][row]
      for (const x of xs) {
        g.fillStyle = '#2a170d'
        g.fillRect(x - 7 * s, y, 14 * s, 110 * s)
        g.beginPath()
        g.ellipse(x, y, 96 * s, 26 * s, 0, 0, TAU)
        g.fillStyle = '#9a6a3c'
        g.fill()
        g.strokeStyle = INK
        g.lineWidth = 5 * s
        g.stroke()
        pint(g, x - 40 * s, y + 2, 0.85 * s)
        pint(g, x + 26 * s, y - 6 * s, 0.85 * s)
        disc(g, x + 60 * s, y + 4 * s, 9 * s, '#efe2c4', 3 * s)
      }
    },
    sheet(g, s) {
      // the specials board
      box(g, 474, 84, 652, 196, '#8a5a33', 6)
      g.fillStyle = '#1e2a25'
      g.fillRect(490, 100, 620, 164)
      g.fillStyle = '#f2e6c6'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '700 98px "Barlow Condensed"'
      g.globalAlpha = 0.93
      g.fillText(s.text.toUpperCase(), 800, 180, 580)
      g.strokeStyle = s.colour
      g.lineWidth = 6
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(560, 242)
      g.quadraticCurveTo(800, 230, 1040, 244)
      g.stroke()
      g.globalAlpha = 1
    },
  },

  medium: {
    title: 'COUNTY OPEN',
    seats: () =>
      rows([
        [448, 0.42],
        [508, 0.53],
        [588, 0.68],
        [694, 0.87],
      ]),
    rail: 11,
    signs: 8,
    fire: 0.7,
    sparks: 1,
    beams: [150, 410, 670, 930, 1190, 1450],
    sound: { room: 1, wet: 0.3, boom: 0.8, low: 14000, high: 40, clips: '', murmur: 0.85, hall: 0.75 },
    // Crash barriers with the sponsor's boards on them.
    front(g) {
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const x = 800 + side * (276 + i * 176) - (side < 0 ? 170 : 0)
          box(g, x, 742, 170, 74, ['#17784a', '#f4eddc', '#c4222e', '#f4eddc'][i], 5)
          g.fillStyle = i % 2 ? '#17130e' : '#f4eddc'
          g.font = '700 40px "Barlow Condensed"'
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillText(['TREBLE TEAS', 'OCHE & SONS', 'BULL’S PIES', 'DOUBLE GLAZING'][i], x + 85, 780, 150)
        }
    },
    wall(g) {
      g.fillStyle = '#9fb4ae'
      g.fillRect(0, 0, W, 440)
      g.fillStyle = '#8aa19a'
      for (let y = 60; y < 440; y += 34) g.fillRect(0, y, W, 3)
      for (let y = 0; y < 11; y++) for (let x = (y % 2) * 34; x < W; x += 68) g.fillRect(x, 60 + y * 34, 3, 34)
      g.fillStyle = '#17784a'
      g.fillRect(0, 330, W, 40)
      // wall bars, a hoop folded away, and curtains round the door
      for (const x of [60, 1380]) {
        box(g, x, 130, 160, 200, '#c08a4e', 5)
        g.strokeStyle = '#7a4a28'
        g.lineWidth = 8
        for (let y = 150; y < 325; y += 24) {
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + 160, y)
          g.stroke()
        }
      }
      for (const x of [345, 1255]) {
        box(g, x - 66, 128, 132, 88, '#f4eddc', 5)
        g.strokeStyle = '#c4222e'
        g.lineWidth = 5
        g.strokeRect(x - 26, 160, 52, 38)
        g.beginPath()
        g.ellipse(x, 220, 30, 9, 0, 0, TAU)
        g.stroke()
        g.strokeStyle = '#f4eddc'
        g.lineWidth = 3
        g.beginPath()
        for (let i = -2; i < 3; i++) {
          g.moveTo(x + i * 14, 224)
          g.lineTo(x + i * 9, 262)
        }
        g.stroke()
      }
      g.fillStyle = '#1b2f4a'
      g.fillRect(600, 284, 400, 158)
      g.fillStyle = '#25405f'
      for (let x = 606; x < 1000; x += 34) g.fillRect(x, 284, 16, 158)
      truss(g, 28)
    },
    floor(g) {
      g.fillStyle = '#b98246'
      g.fillRect(0, 440, W, 460)
      g.strokeStyle = 'rgba(80,45,15,.28)'
      g.lineWidth = 2
      g.beginPath()
      for (let i = -26; i < 27; i++) {
        g.moveTo(800 + i * 34, 440)
        g.lineTo(800 + i * 150, 900)
      }
      g.stroke()
      g.strokeStyle = '#f4eddc'
      g.lineWidth = 7
      g.beginPath()
      g.ellipse(800, 640, 560, 120, 0, 0, TAU)
      g.stroke()
      g.strokeStyle = '#2f5fb3'
      g.beginPath()
      g.moveTo(0, 560)
      g.lineTo(W, 560)
      g.stroke()
      strip(g, 440, 900, aisleHalf, '#2b4a6b')
    },
  },

  large: {
    title: 'BIG STAGE DARTS',
    seats: () =>
      rows([
        [430, 0.4],
        [470, 0.47],
        [520, 0.56],
        [582, 0.68],
        [660, 0.82],
        [756, 0.99],
      ]),
    rail: 13,
    signs: 10,
    fire: 1.1,
    sparks: 1.15,
    beams: Array.from({ length: 12 }, (_, i) => 60 + i * 134.5),
    tiers: true,
    sound: { room: 1.9, wet: 0.5, boom: 1, low: 18000, high: 20, clips: '', murmur: 1, hall: 1.12 },
    wall(g, t, a) {
      const sky = g.createLinearGradient(0, 0, 0, 440)
      sky.addColorStop(0, '#0f2a20')
      sky.addColorStop(1, '#25584a')
      g.fillStyle = sky
      g.fillRect(0, 0, W, 440)
      if (a.tier)
        for (let k = 0; k < 2; k++) {
          const y = k ? 262 : 118
          a.tierRow(g, t, k, y)
          g.fillStyle = k ? '#17392c' : '#12301f'
          g.fillRect(0, y + 116, W, 26)
          g.fillStyle = a.tint
          g.globalAlpha = 0.85
          g.fillRect(0, y + 116, W, 5)
          g.globalAlpha = 1
        }
      g.fillStyle = '#0a1a13'
      g.fillRect(440, 60, 720, 380)
      // an arch of lights round the door, running with the music
      const n = 34,
        lit = a.live ? Math.floor(a.beat() * 4) : -1
      for (let i = 0; i < n; i++) {
        const an = Math.PI + (i / (n - 1)) * Math.PI,
          x = 800 + Math.cos(an) * 176,
          y = 446 + Math.sin(an) * 164
        disc(g, x, y, 7, lit >= 0 && (i + lit) % 4 === 0 ? '#fff6da' : a.tint)
      }
      truss(g, 20)
    },
    floor(g) {
      g.fillStyle = '#10291e'
      g.fillRect(0, 440, W, 460)
      strip(g, 440, 900, aisleHalf, '#2f6a52')
    },
    // Two more screens, high on each side.
    wings(g, a) {
      for (const [x, lean] of [
        [34, 0.03],
        [1246, -0.03],
      ]) {
        g.save()
        g.translate(x + 160, 170)
        g.rotate(lean)
        g.fillStyle = '#07130e'
        g.fillRect(-168, -86, 336, 156)
        const s = a.screen
        g.fillStyle = s.colour
        g.fillRect(-160, -78, 320, 140)
        g.fillStyle = s.ink
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.font = '700 60px "Barlow Condensed"'
        g.fillText(s.text, 0, -4, 290)
        g.restore()
      }
    },
  },
}
