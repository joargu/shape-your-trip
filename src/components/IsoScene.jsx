import { useMemo, useRef, useState, useEffect } from 'react'
import { StickFigure } from './StickFigure.jsx'
import { packCar } from './Scene.jsx'
import { CITIES } from '../trip/catalog.js'
import { wobble, wobbleCircle } from './pencil.js'
import './IsoScene.css'
import { t, plural } from '../i18n.js'

// "Your trip" view, drawn like a doodle: light ink lines straight on the page, no
// background, every line simply ending. Colour accents are few: a yellow sun and
// white clouds, or in winter a white sun and blue clouds, plus the orange travellers. The road runs at an
// isometric angle. The car itself is a real photo from Sixt (set `isoImage` on each
// car, see trip/isoCars.js); every car gets one, a similar car's if Sixt has none.

// How many people and bags that don't fit the picture can show beside the car. The packing
// tray stops adding more once these are reached (see Cars.jsx), so the scene never gets crowded.
export const MAX_WAITING = 4
export const MAX_BAGS_LEFT = 6

const W = 360
const H = 300
const VIEW_TOP = H * 0.03 // the top 3% of the drawing is cropped off
const VIEW_H = H * 0.77 // ...and the bottom 20%, leaving 77% of the height
const CX = 180
const CY = 168
const COS = 0.866

const INK = '#ece7df'
const BG = '#161513' // the page colour behind the drawing
const CYAN = '#2fb8d6'
const SUN = '#f2bf1a'

// u runs along the road (toward the front right), v across it (toward the viewer).
const iso = (u, v) => [CX + (u - v) * COS, CY + (u + v) * 0.5]

// The road sits in the same place in every scene, sloping gently down to the right.
// slope matches the bottom line of the isometric car photos (tyres drop 24 px over 201 px).
// carLift: how far the tyres sit above the near edge, so the car drives on the road.
const ROAD = { x0: 40, x1: 330, y0: 150, slope: 0.119, half: 27, bottom: 9, carLift: 10 } // bottom: offset of the near edge
// Where the beach umbrella stands: on the right, in front of the water.
// Winter-only layout: mountains [x offset, y offset, size], back pines [x, y, size, gap], front pines [x, y, size].
const WINTER = { mountains: [15, 0, 1], backPines: [294, 130, 0.9, 24], frontPines: [280, 235, 1.6] }

// Hills-only layout (the default scene): each tree is [x, y, size].
const HILLS = { trees: [[52, 97, 0.7], [318, 149, 1], [333, 224, 1.7]] }

// Snowflakes sway with one shared speed (seconds one way), each starting at a different point,
// and fall from top to bottom in FALL_SECONDS.
const FLAKE_SECONDS = 2.6
const FALL_SECONDS = 14
// Snow appears at cloud height and is gone well before the bottom of the picture.
const SNOW_TOP = 30
const SNOW_BOTTOM = 250

// Snowflakes placed by hand in the open spaces, so they don't cover other shapes.
// Each is [x, y, size, turn, front]. Front flakes fall in front of the car (and are a bit bigger,
// as if closer); the others fall behind it and stop at its roof line.
const SNOWFLAKES = [
  [18, 58, 4.5, 0.1], [100, 14, 3.5, 0.5], [160, 58, 5, 0.3, true], [245, 24, 4, 0.7], [342, 84, 3.5, 0.2],
  [22, 132, 4, 0.6], [140, 192, 4, 0.4], [232, 212, 5, 0.55, true], [24, 206, 5, 0.35], [172, 234, 4.5, 0.8],
  // extra columns so the falling snow covers the width evenly
  [62, 150, 3.5, 0.45], [206, 108, 4, 0.15], [292, 168, 4.5, 0.75], [318, 268, 3.5, 0.5], [118, 96, 4.5, 0.65, true],
].map(([x, y, r, turn, front = false]) => ({ x, y, r: front ? r * 1.25 : r, turn, front }))

// Length of the car swap animation (drive out + drive in), in milliseconds. Keep in step with index.css.
const SWAP_MS = 1300

// Size of the stick figures in this view.
const FIGURE_SCALE = 0.7
// Waiting children, relative to an adult.
const CHILD_SCALE = 0.7
// Fixed nudges [x, y] and turns per traveller, so the group doesn't stand in a perfect row.
const SCATTER = [[0, 0], [1, 6], [4, -3], [2, 5], [5, 8], [1, -2], [4, 5], [0, 1]]
const TURN = [0, 1, 0, -1, 1, 0, -1, 0]

const BEACH_UMBRELLA = [232, 104]
const roadY = (x, off = 0) => ROAD.y0 + (x - ROAD.x0) * ROAD.slope + off
// Scales a drawing around its base point.
const grow = (x, y, k) => `translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`
const line = (a, b) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)} L${b[0].toFixed(1)} ${b[1].toFixed(1)}`

function Cloud({ x, y, s = 1, color = INK }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d={wobble('M0 0 c-15 0 -15 -10 0 -10 c3 -11 20 -13 26 -4 c7 -9 22 -6 24 3 c13 0 13 11 0 11 z', s)}
      fill="none" stroke={color} strokeWidth={2 / s}
    />
  )
}

// All rays move the same distance at the same speed (one way takes RAY_SECONDS);
// each starts at a different point so they don't move together.
const RAY_SECONDS = 1.8
const RAY_DRIFT = 1.8
// Per ray: where in the loop it starts (seconds).
const RAY_OFFSETS = [0.4, 1.9, 2.8, 0.9, 3.0, 1.3, 0.1, 2.3]

function Sun({ x, y, color = SUN }) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4 + 0.3
    // Each ray drifts in and out along its own direction (see .sun-ray in index.css).
    // Same speed for all, but each starts at a different point so they don't move together.
    const drift = RAY_DRIFT
    const delay = RAY_OFFSETS[i]
    return (
      <path
        key={i}
        className={color === SUN ? 'sun-ray' : undefined} // only the yellow sun moves; white line drawings stay still
        style={{ '--dx': `${(Math.cos(a) * drift).toFixed(2)}px`, '--dy': `${(Math.sin(a) * drift).toFixed(2)}px`, animationDuration: `${RAY_SECONDS}s`, animationDelay: `${-delay}s` }}
        d={wobble(`M${x + Math.cos(a) * 20} ${y + Math.sin(a) * 20} L${x + Math.cos(a) * (i % 2 ? 27 : 31)} ${y + Math.sin(a) * (i % 2 ? 27 : 31)}`)}
      />
    )
  })
  return (
    <g stroke={color} strokeWidth={2.2} fill="none" strokeLinecap="round">
      <path d={wobbleCircle(x, y, 14)} />
      {rays}
    </g>
  )
}

// Filled with the page colour so lines behind the tree (like the road) don't show through.
function Pine({ at, snow, scale = 1 }) {
  const [x, y] = at
  return (
    <g transform={grow(x, y, scale)}>
      <path d={wobble(`M${x} ${y - 34} L${x - 11} ${y - 8} L${x + 11} ${y - 8} Z`, scale)} fill={BG} />
      <path d={wobble(`M${x} ${y - 8} L${x} ${y}`, scale)} />
      {snow && <path d={wobble(`M${x - 5} ${y - 22} l3 3 l2 -3 l3 3 l2 -3`, scale)} />}
    </g>
  )
}

// The top is filled with the page colour so lines behind it don't show through.
function RoundTree({ at, scale = 1 }) {
  const [x, y] = at
  return (
    <g transform={grow(x, y, scale)}>
      <path d={wobble(`M${x} ${y} L${x} ${y - 12}`, scale)} />
      <path d={wobbleCircle(x, y - 22, 11, scale)} fill={BG} />
    </g>
  )
}

function Palm({ at, scale = 1 }) {
  const [x, y] = at
  const t = [x - 2, y - 36]
  return (
    <g transform={grow(x, y, scale)}>
      <path d={wobble(`M${x} ${y} Q${x + 4} ${y - 18} ${t[0]} ${t[1]}`, scale)} />
      <path d={wobble(`M${t[0]} ${t[1]} q-12 -2 -17 7 M${t[0]} ${t[1]} q13 -3 17 6 M${t[0]} ${t[1]} q-5 -10 -13 -10 M${t[0]} ${t[1]} q7 -10 15 -8`, scale)} />
    </g>
  )
}


// `cover` fills the canopy with the page colour so lines behind it are hidden.
function Umbrella({ at, scale = 1, cover }) {
  const [x, y] = at
  return (
    <g transform={grow(x, y, scale)}>
      {cover && <path d={wobble(`M${x - 20} ${y - 34} Q${x - 4} ${y - 62} ${x + 26} ${y - 46} L${x + 26} ${y - 43} Q${x + 3} ${y - 36} ${x - 20} ${y - 33} Z`, scale)} fill={cover} stroke="none" />}
      <path d={wobble(`M${x} ${y} L${x + 4} ${y - 42}`, scale)} />
      <path d={wobble(`M${x - 20} ${y - 34} Q${x - 4} ${y - 62} ${x + 26} ${y - 46}`, scale)} />
      <path d={wobble(`M${x - 20} ${y - 34} q7 3 12 -2 q7 2 11 -4 q8 2 12 -2 q6 1 11 -2`, scale)} />
      <path d={wobble(`M${x + 4} ${y - 55} L${x - 8} ${y - 36} M${x + 4} ${y - 55} L${x + 14} ${y - 40}`, scale)} />
    </g>
  )
}

function Shell({ at }) {
  const [x, y] = at
  return <path d={wobble(`M${x - 5} ${y} q5 -8 10 0 z M${x - 2} ${y} l1 -4 M${x + 2} ${y} l-1 -4`)} />
}

// A six-armed snowflake with a small V near the tip of each arm.
function Flake({ x, y, r = 5, turn = 0, delay = 0, stop = H }) {
  // Same falling speed for every flake: a shorter path takes less time.
  const fallSecs = (FALL_SECONDS * (Math.min(stop, SNOW_BOTTOM) - SNOW_TOP)) / (SNOW_BOTTOM - SNOW_TOP)
  let d = ''
  for (let i = 0; i < 6; i++) {
    const a = turn + (i * Math.PI) / 3
    const ex = x + Math.cos(a) * r
    const ey = y + Math.sin(a) * r
    d += `M${x} ${y} L${ex.toFixed(1)} ${ey.toFixed(1)} `
    // branch: from 60% along the arm, angled back by 40 degrees on each side
    const bx = x + Math.cos(a) * r * 0.6
    const by = y + Math.sin(a) * r * 0.6
    for (const side of [-1, 1]) {
      const b = a + side * 0.7
      d += `M${bx.toFixed(1)} ${by.toFixed(1)} L${(bx + Math.cos(b) * r * 0.38).toFixed(1)} ${(by + Math.sin(b) * r * 0.38).toFixed(1)} `
    }
  }
  // Wrapped in a group that drifts gently in place (see .flake in index.css).
  return (
    // Outer group falls slowly from the top of the picture to the bottom and starts over;
    // the start point is set so the flake is at its hand-placed spot when the page loads.
    // A flake whose path crosses the car stops (and fades) where it reaches the car's roof line,
    // so it never seems to fall through the car. Speed stays the same for every flake.
    <g
      className="flake-fall"
      style={{
        '--from': `${SNOW_TOP - y}px`,
        '--to': `${Math.min(stop, SNOW_BOTTOM) - y}px`,
        animationDuration: `${fallSecs}s`,
        animationDelay: `${-Math.min(1, Math.max(0, (y - SNOW_TOP) / (Math.min(stop, SNOW_BOTTOM) - SNOW_TOP))) * fallSecs}s`,
      }}
    >
      <g className="flake" style={{ animationDelay: `${-delay}s` }}>
        <path d={d} stroke={CYAN} strokeWidth={1} strokeLinecap="round" fill="none" />
      </g>
    </g>
  )
}

// Sun and clouds sit in the same place in every scene; only their colours change.
function Sky({ mode }) {
  const winter = mode === 'winter'
  return (
    <g>
      <Sun x={300} y={36} color={winter ? INK : SUN} />
      <Cloud x={40} y={34} s={0.9} color={winter ? CYAN : INK} />
      <Cloud x={176} y={24} s={0.7} color={winter ? CYAN : INK} />
    </g>
  )
}

function Backdrop({ mode }) {
  if (mode === 'winter') {
    return (
      <g transform={`translate(${WINTER.mountains[0]} ${WINTER.mountains[1]}) ${grow(166, 112, WINTER.mountains[2])}`}>
        {/* Smaller mountain on the left, partly behind the bigger one */}
        <path d={wobble('M20 112 L78 62 L125 100')} />
        <path d={wobble('M64 74 l7 5 l7 -5 l7 6 l8 -6')} />
        <path d={wobble('M110 112 L196 44 L290 112')} />
        <path d={wobble('M176 60 l9 6 l8 -5 l8 6 l8 -5 l7 -2')} />
      </g>
    )
  }
  if (mode === 'beach') {
    return (
      <g>
        <path d={wobble('M36 72 H324')} />
        <path d={wobble('M52 81 h40 M130 79 h34 M190 82 h22 M300 80 h24')} />
        <path d={wobble('M30 94 q30 -6 60 0 t60 0 t60 0 t60 0 t60 0')} />
      </g>
    )
  }
  if (mode === 'business') {
    const windows = (x, y, cols, rows) => Array.from({ length: cols * rows }, (_, i) => `M${x + (i % cols) * 9} ${y + Math.floor(i / cols) * 11} h4`).join(' ')
    return (
      <g>
        <path d={wobble('M30 112 V48 H66 V112 M74 112 V66 H100 V112 M206 112 V44 H238 V112 M246 112 V80 H286 V112 M294 112 V86 H318 V112')} />
        <path d={wobble(windows(38, 56, 3, 5) + windows(80, 74, 2, 3) + windows(214, 52, 3, 5) + windows(254, 88, 4, 2))} strokeWidth={1.6} />
      </g>
    )
  }
  return <path d={wobble('M30 104 Q80 86 140 102 T250 98 T330 102')} />
}

// allAboard: a bigger car exists (e.g. a live Sixt offer), so nobody waits beside the car.
// warning: replaces the built-in "no car fits" text.
// option / options / onNext: which of the cars that fit is shown; onNext selects the next one.
export default function IsoScene({ trip, resolved, children, allAboard = false, warning = null, option = 0, options = 1, onNext, onPrev, onChoose }) {
  const { car: given } = resolved
  // A photo loaded from sixt.com that fails (offline, blocked) is replaced by the bundled
  // photo of a similar car (isoFallback, see isoCars.js), so there is always a car on the road.
  const [badPhoto, setBadPhoto] = useState('')
  const car = given.isoImage && given.isoImage === badPhoto && given.isoFallback ? { ...given, ...given.isoFallback } : given
  const pack = useMemo(() => {
    const p = packCar(trip, resolved)
    return allAboard ? { ...p, overflow: [] } : p
  }, [trip, resolved, allAboard])
  const mode = trip.mode
  // Where the travel party stands: in a loose group along the road, high enough that their feet
  // (and the scatter below) stay inside the cropped picture.
  const at = (u, v) => {
    const x = 82 + (u + 46) * 1.75
    return [x, roadY(x, ROAD.bottom) + 48 + (v - PV) * 0.8]
  }

  // Travel party: who fits stands in a row in front of the car, the rest waits apart.
  const PV = 72
  const people = trip.adults + trip.children.length
  const waiting = pack.overflow.filter((o) => o.kind === 'adult' || o.kind === 'child').slice(0, MAX_WAITING)
  const left = waiting.length
  const bagsLeft = pack.overflow.filter((o) => o.kind !== 'adult' && o.kind !== 'child')
  // Everyone with a seat (and the dog) is in the car, so only people without a seat stand outside,
  // with the bags that don't fit split into a small pile on either side of them.
  // The whole group is centred in front of the car.
  const step = 14 // spacing between travellers
  const bagStep = 8 // spacing between bags in a pile (two per row)
  const bagsShown = bagsLeft.slice(0, MAX_BAGS_LEFT)
  const piles = [bagsShown.slice(0, Math.ceil(bagsShown.length / 2)), bagsShown.slice(Math.ceil(bagsShown.length / 2))]
  const pileW = (pile) => (pile.length ? (Math.min(pile.length, 2) - 1) * bagStep + 11 : 0) // incl. gap to the people
  // Waiting children are drawn smaller than adults and stand a little closer together.
  const gaps = waiting.map((w) => (w.kind === 'child' ? step * 0.8 : step))
  const peopleW = gaps.slice(0, -1).reduce((sum, g) => sum + g, 0)
  const groupW = pileW(piles[0]) + peopleW + pileW(piles[1])
  const centreU = 4 // in front of the car
  let u = centreU - groupW / 2
  const bagSpots = []
  const pile = (bags, u0, dir) => bags.forEach((b, i) => bagSpots.push({ ...b, at: at(u0 + dir * (i % 2) * bagStep, PV - 4 + Math.floor(i / 2) * 8) }))
  if (piles[0].length) { pile(piles[0], u + (Math.min(piles[0].length, 2) - 1) * bagStep, -1); u += pileW(piles[0]) }
  const party = []
  waiting.forEach((w, i) => { party.push({ u, waiting: true, child: w.kind === 'child' }); u += gaps[i] })
  // u is now one step past the last person; the right pile starts a bag's gap after them.
  if (piles[1].length) pile(piles[1], waiting.length ? u - gaps[gaps.length - 1] + 11 : u, 1)

  const place = trip.to ? CITIES[trip.to].name : null

  // Car spot: centred on the road, sized by category.
  // drawn a bit larger than the road grid so the car reads well; isoScale enlarges photos
  // that still have empty space around the car
  const carW = 236 * car.length * (car.isoImage ? car.isoScale || 1 : 1)
  const carH = carW * (car.isoAspect || 0.55)
  // Photo position: the tyres sit just inside the near edge of the road.
  const ground = car.isoGround || [0.12, 0.8]
  // Lined up with the road
  const carX = 189

  const photoX = carX - carW / 2
  const photoY = roadY(photoX + ground[0] * carW, ROAD.bottom) - 2 - ROAD.carLift - ground[1] * carH

  const flakes = SNOWFLAKES

  // Where a falling flake at screen x meets the top of the car (or the bottom of the picture).
  const carStopY = (x) => {
    const top = car.isoTop
    if (!top || !car.isoImage) return H
    const t = ((x - photoX) / carW) * (top.length - 1)
    if (t < 0 || t > top.length - 1) return H
    const i = Math.floor(t)
    const a = top[i]
    const b = top[Math.min(i + 1, top.length - 1)]
    if (a == null && b == null) return H
    const f = a == null ? b : b == null ? a : a + (b - a) * (t - i)
    return photoY + f * carH + 3
  }

  // isoFor() always gives a photo; a car without one (shouldn't happen) is left out, never a placeholder.
  const carShape = car.isoImage
    ? <image href={car.isoImage} x={photoX} y={photoY} width={carW} height={carH} preserveAspectRatio="xMidYMax meet" onError={() => setBadPhoto(car.isoImage)} />
    : null

  // Swiping through the cars that fit. The car on screen drives off (kept as it looked) while
  // onNext selects the next one, which drives in.
  const [swap, setSwap] = useState(null)
  const startX = useRef(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const swapTo = (fn) => {
    if (swap || options < 2 || !fn) return
    setSwap({ id: Date.now(), out: carShape })
    fn()
    timer.current = setTimeout(() => setSwap(null), SWAP_MS)
  }
  // The car changed from outside (picked from the list): slide the new one in like an arrow press.
  const shown = useRef({ id: car.id, shape: carShape })
  useEffect(() => {
    if (shown.current.id !== car.id && !swap) {
      setSwap({ id: Date.now(), out: shown.current.shape })
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setSwap(null), SWAP_MS)
    }
    shown.current = { id: car.id, shape: carShape }
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const nextCar = () => swapTo(onNext)
  const prevCar = () => swapTo(onPrev || onNext)
  const onPointerDown = (e) => { startX.current = e.clientX }
  const swiped = useRef(false) // a swipe also ends with a click on the car; that click must not choose it
  const onPointerUp = (e) => {
    if (startX.current == null) return
    swiped.current = Math.abs(e.clientX - startX.current) > 40
    if (swiped.current) nextCar()
    startX.current = null
  }
  const choose = () => { if (swiped.current) { swiped.current = false; return } if (onChoose && !swap) onChoose() }

  return (
    <div className={`iso ${options > 1 ? 'has-arrows' : ''}`} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { startX.current = null }}>
      {options > 1 && (
        <>
          <button type="button" className="iso-arrow prev" onClick={prevCar} disabled={!!swap} aria-label={t('Previous car')}>‹</button>
          <button type="button" className="iso-arrow next" onClick={nextCar} disabled={!!swap} aria-label={t('Next car')}>›</button>
        </>
      )}
      <svg viewBox={`0 ${VIEW_TOP} ${W} ${VIEW_H}`} role="img" aria-label={`${place ? t('Your trip to {place}', { place }) : t('Your trip')}: ${plural(people, 'the car with 1 traveller', 'the car with {n} travellers')}${left ? t(', {n} without a seat', { n: left }) : ''}`}>
        <g fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Sky mode={mode} />
          <Backdrop mode={mode} />

          {/* Road */}
          <path d={wobble(line([ROAD.x0 + 10, roadY(ROAD.x0 + 10, -ROAD.half)], [ROAD.x1 + 18, roadY(ROAD.x1 + 18, -ROAD.half)]))} />
          <path d={wobble(line([ROAD.x0 - 26, roadY(ROAD.x0 - 26, ROAD.bottom)], [ROAD.x1 - 24, roadY(ROAD.x1 - 24, ROAD.bottom)]))} />

          {/* Scenery behind the road (the car drives in front of it) */}
          {mode === 'winter' && (() => {
            const [bx, by, bs, gap] = WINTER.backPines
            return <g><Pine at={[bx, by]} scale={bs} snow /><Pine at={[bx + gap * bs, by + 4]} scale={bs} snow /></g>
          })()}
          {mode === 'beach' && <Umbrella at={BEACH_UMBRELLA} scale={1.15} cover={BG} />}
          {!mode && <g>{HILLS.trees.slice(0, 2).map(([x, y, k], i) => <RoundTree key={i} at={[x, y]} scale={k} />)}</g>}
        </g>

        {/* Snow falls behind the car, travellers and front trees, so it never covers them */}
        {mode === 'winter' && flakes
          .filter((f) => !f.front)
          .map((f, i) => <Flake key={i} {...f} stop={carStopY(f.x)} delay={(f.x * 0.037 + f.y * 0.021) % FLAKE_SECONDS} />)}
        {/* The car. While swapping, the old one drives off to the right and the next one drives in from the left. */}
        {swap
          ? (
            <g key={swap.id}>
              <g className="car-drive car-out">{swap.out}</g>
              <g className="car-drive car-in">{carShape}</g>
            </g>
          )
          : onChoose
            ? <g className="car-click" role="button" tabIndex={0} aria-label={t('Choose this car')} onClick={choose}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChoose() } }}>{carShape}</g>
            : <g>{carShape}</g>}

        {/* A few flakes fall in front of the car, all the way down */}
        {mode === 'winter' && flakes
          .filter((f) => f.front)
          .map((f, i) => <Flake key={`front${i}`} {...f} delay={(f.x * 0.037 + f.y * 0.021) % FLAKE_SECONDS} />)}

        {/* Scenery in front of the road: always drawn over the car, also while it drives in and out */}
        <g fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          {mode === 'winter' && (() => {
            const [fx, fy, fs] = WINTER.frontPines
            return <g><Pine at={[fx, fy]} scale={fs} snow /><Pine at={[fx + 22 * fs, fy + 6]} scale={fs} snow /></g>
          })()}
          {mode === 'beach' && <g><Palm at={[314, 237]} scale={1.6} /><Shell at={[36, 194]} /><Shell at={[44, 226]} /></g>}
          {(mode === 'business' || !mode) && (() => { const [x, y, k] = HILLS.trees[2]; return <RoundTree at={[x, y]} scale={k} /> })()}

          {/* Bags that don't fit, left on the ground beside the car */}
          {bagSpots.map((b, i) => {
            const [x, y] = b.at
            const h = b.kind === 'large' ? 12 : 8
            return <path key={i} fill={BG} d={wobble(`M${x - 6} ${y} h12 v-${h} h-12 z M${x - 2} ${y - h} v-3 h4 v3`)} />
          })}
        </g>

        {/* Travel party, in front of the car */}
        {party.map((p, i) => {
          // A loose group, not a line-up: small fixed nudges per person, some turned slightly.
          const [bx, by] = at(p.u, PV)
          const [jx, jy] = SCATTER[i % SCATTER.length]
          const x = bx + jx
          const y = by + jy
          if (p.dog) {
            return (
              <g key={i} fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round">
                <ellipse cx={x} cy={y - 6} rx={7} ry={4.5} />
                <circle cx={x + 7} cy={y - 11} r={3.5} />
                <path d={`M${x - 4} ${y - 2} v3 M${x + 3} ${y - 2} v3 M${x - 7} ${y - 7} q-4 -2 -4 -6`} />
              </g>
            )
          }
          return <StickFigure key={i} x={x} y={y} scale={FIGURE_SCALE * (p.child ? CHILD_SCALE : 1)} facing={p.waiting ? -1 : TURN[i % TURN.length]} mood={p.waiting ? 'waiting' : 'happy'} waiting={p.waiting} delay={i * 1.7} />
        })}

      </svg>
      {/* Only happens when even the largest car can't take everyone, since the smallest car that
          fits is always picked automatically. NoFitHelp follows up below it. */}
      {resolved.noCarFits && pack.overflow.length > 0 && (
        <p className="iso-warning" role="status">
          <span className="iso-warning-icon" aria-hidden="true">!</span>
          <span>
            {warning || (left > 0
              ? t('No car fits {people} people. Our largest car seats {seats}.', { people, seats: car.seats })
              : t('No car fits all of this luggage, even our largest one with a roof box.'))}
            {!warning && left > 0 && bagsLeft.length > 0 && ` ${t('The luggage doesn’t all fit either.')}`}
          </span>
        </p>
      )}
      {/* Follow-up under the warning, e.g. undo or help planning separate bookings (NoFitHelp) */}
      {resolved.noCarFits && children}
      {options > 1 && (
        <div className="iso-swap">
          <span className="iso-count">{t('Option {n} of {total}', { n: option + 1, total: options })}</span>
          <span className="iso-hint">{t('Tap the arrows for another car or click the car to select it')}</span>
        </div>
      )}
      {options <= 1 && onChoose && !resolved.noCarFits && (
        <div className="iso-swap"><span className="iso-hint">{t('Click the car to select it')}</span></div>
      )}
    </div>
  )
}
