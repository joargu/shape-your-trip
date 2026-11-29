import { useMemo, useState } from 'react'
import { roofSlots } from '../trip/engine.js'
import { SeatedFigure } from './StickFigure.jsx'
import { wobble } from './pencil.js'
import { t } from '../i18n.js'
import './Scene.css'

// Top-down cutaway of the car, standing upright with the front at the bottom,
// so the seated figures face you: seats with people, the trunk with bags at the
// top and the roof box beside it. What doesn't fit is shown in the trip view.
//
// The car is laid out in "lengthwise" coordinates (x runs rear to front, y runs
// from the driver's side across) and then turned upright with one SVG transform.
// People and labels are drawn afterwards at the mapped positions so they stay upright.

const VB_W = 340
const MIRROR_X = 332 // screen x = MIRROR_X - lengthwise y (driver ends up on the right)
const BODY_Y = 92
const BODY_H = 176

// Lines are drawn in the same hand-drawn pencil style as the "Your trip" landscape.
// This drawing is shown smaller than the landscape, so the wobble is scaled up to look the same size.
const WOBBLE = 0.5
// Rounded rectangle as path data (pencil.js has no arcs, so the corners are curves).
function roundRect(x, y, w, h, r) {
  const c = Math.min(r, w / 2, h / 2)
  return `M${x + c} ${y} H${x + w - c} Q${x + w} ${y} ${x + w} ${y + c} V${y + h - c} Q${x + w} ${y + h} ${x + w - c} ${y + h} H${x + c} Q${x} ${y + h} ${x} ${y + h - c} V${y + c} Q${x} ${y} ${x + c} ${y} Z`
}
const Box = ({ x, y, w, h, r, className }) => <path d={wobble(roundRect(x, y, w, h, r), WOBBLE)} className={className} />

const SEAT_ROWS = { 2: [2], 3: [2, 2], 4: [2, 2], 5: [2, 3], 6: [2, 2, 2], 7: [2, 2, 3], 8: [2, 3, 3], 9: [3, 3, 3] }

function layoutSeats(car, x0, bodyW) {
  const hood = 76
  const rowW = 80
  // Seats per row, front row first. Live Sixt cars run from 2-seaters to 9-seat vans.
  const perRow = SEAT_ROWS[Math.min(9, Math.max(2, car.seats || 5))]
  const rows = perRow.length
  const cabinEnd = x0 + bodyW - hood
  const cabinStart = cabinEnd - rows * rowW
  const seats = []
  perRow.forEach((n, r) => {
    const cx = cabinEnd - rowW * (r + 0.5)
    // Two seats sit apart; in a row of three the middle seat is filled last. The first lane up front is the driver's.
    const lanes = n === 2 ? [0.27, 0.73] : [0.2, 0.8, 0.5]
    lanes.forEach((ly, i) => seats.push({ x: cx, y: BODY_Y + BODY_H * ly, front: r === 0, driver: r === 0 && i === 0 }))
  })
  return { seats, cabinStart, cabinEnd }
}

function placePeople(trip, seats) {
  const order = [...seats]
  const placed = []
  const overflow = []
  const take = (pred) => {
    const i = order.findIndex(pred)
    return i >= 0 ? order.splice(i, 1)[0] : null
  }
  // Driver first, then a second adult up front, kids in the back, then the rest.
  for (let a = 0; a < trip.adults; a++) {
    const seat = a === 0 ? take((s) => s.driver) : a === 1 ? take((s) => s.front) : null
    if (seat) placed.push({ kind: 'adult', idx: a, seat, driver: a === 0 })
  }
  trip.children.forEach((c, i) => {
    const seat = take((s) => !s.front) || take(() => true)
    if (seat) placed.push({ kind: 'child', idx: i, seat, child: c })
    else overflow.push({ kind: 'child', idx: i })
  })
  for (let a = 2; a < trip.adults; a++) {
    const seat = take(() => true)
    if (seat) placed.push({ kind: 'adult', idx: a, seat })
    else overflow.push({ kind: 'adult', idx: a })
  }
  return { placed, overflow }
}

// Fill a grid of 2 lanes. Two-slot items take a whole column.
function packGrid(cells, items) {
  const cols = Math.ceil(cells / 2)
  const used = new Set()
  const placed = []
  const rest = []
  const free = (c, l) => c < cols && c * 2 + l < cells && !used.has(`${c}:${l}`)
  for (const it of items.filter((i) => i.size === 2)) {
    let c = 0
    while (c < cols && !(free(c, 0) && free(c, 1))) c++
    if (c < cols) { used.add(`${c}:0`); used.add(`${c}:1`); placed.push({ ...it, col: c, lane: 0, span: 2 }) }
    else rest.push(it)
  }
  for (const it of items.filter((i) => i.size === 1)) {
    let spot = null
    for (let c = 0; c < cols && !spot; c++) for (let l = 0; l < 2 && !spot; l++) if (free(c, l)) spot = { c, l }
    if (spot) { used.add(`${spot.c}:${spot.l}`); placed.push({ ...it, col: spot.c, lane: spot.l, span: 1 }) }
    else rest.push(it)
  }
  return { placed, rest, cols }
}

function Person({ x, y, child, driver, seat, onClick }) {
  const label = child ? 'Child' : driver ? 'Driver' : 'Adult'
  const seatName = { baby: 'Baby seat', toddler: 'Toddler seat', booster: 'Booster seat' }[seat]
  return (
    <g className="scene-item" onClick={onClick}>
      <title>{t('{item} (click to remove)', { item: child && seatName ? `${t(label)} · ${t(seatName)}` : t(label) })}</title>
      {child && seat && seat !== 'none' && (
        <Box x={x - 21} y={y - 23} w={42} h={46} r={11} className="cseat" />
      )}
      <SeatedFigure x={x} y={y} driver={driver} />
      {driver && <path d={wobble(`M${x - 13} ${y + 30} Q${x} ${y + 44} ${x + 13} ${y + 30}`, WOBBLE)} className="wheel" />}
    </g>
  )
}

// A dog lying on its belly, seen from straight above: one smooth outline (head, shoulders, body,
// rump), floppy ears, back feet peeking out and a long tail curving to one side.
// It lies across the car; u runs along the dog (nose first), v across it.
function Dog({ cx, cy, len, wid }) {
  const L = Math.min(len * 0.62, wid * 1.25) // nose to rump
  const c = cx
  const m = cy - L * 0.07 // shift forward so the tail fits too
  const at = (u, v) => `${c + v * L} ${m + u * L}` // dog frame (in body lengths) -> lengthwise car coordinates
  const w = (d) => wobble(d, WOBBLE)
  // Right side from nose to rump, then the same mirrored back to the nose.
  const side = [
    [[-0.56, 0.045], [-0.5, 0.055]], // snout
    [[-0.44, 0.06], [-0.41, 0.11]], // cheeks
    [[-0.38, 0.135], [-0.33, 0.12]], // back of the head
    [[-0.3, 0.1], [-0.27, 0.11]], // neck
    [[-0.23, 0.185], [-0.12, 0.185]], // shoulders
    [[0.12, 0.19], [0.28, 0.15]], // body
    [[0.42, 0.12], [0.42, 0]], // rump
  ]
  const right = side.map(([q, p]) => `Q${at(q[0], q[1])} ${at(p[0], p[1])}`).join(' ')
  const back = [...side].reverse().map(([q], i, arr) => {
    const p = i + 1 < arr.length ? arr[i + 1][1] : [-0.56, 0]
    return `Q${at(q[0], -q[1])} ${at(p[0], -p[1])}`
  }).join(' ')
  const outline = `M${at(-0.56, 0)} ${right} ${back} Z`
  const tail = w(`M${at(0.38, 0)} Q${at(0.56, 0.02)} ${at(0.6, -0.1)} Q${at(0.64, -0.22)} ${at(0.56, -0.3)}`)
  const foot = (sd) => w(`M${at(0.22, sd * 0.14)} Q${at(0.25, sd * 0.24)} ${at(0.34, sd * 0.22)} Q${at(0.4, sd * 0.17)} ${at(0.34, sd * 0.1)}`)
  // Floppy ears hang flat along the sides of the head, past its outline.
  const ear = (sd) => w(`M${at(-0.42, sd * 0.06)} Q${at(-0.43, sd * 0.17)} ${at(-0.34, sd * 0.19)} Q${at(-0.26, sd * 0.2)} ${at(-0.28, sd * 0.13)} Q${at(-0.33, sd * 0.06)} ${at(-0.42, sd * 0.06)} Z`)
  // Front legs stretched forward beside the head, as a dog lies.
  const frontLeg = (sd) => w(`M${at(-0.16, sd * 0.13)} Q${at(-0.3, sd * 0.2)} ${at(-0.47, sd * 0.17)}`)
  return (
    <g className="dog">
      <path d={tail} className="dog-tube-out" style={{ strokeWidth: L * 0.05 + 4 }} />
      <path d={tail} className="dog-tube-in" style={{ strokeWidth: L * 0.05 }} />
      {[-1, 1].map((sd) => <path key={sd} d={foot(sd)} className="dog-fill" />)}
      {[-1, 1].map((sd) => <path key={sd} d={frontLeg(sd)} className="dog-tube-out" style={{ strokeWidth: L * 0.075 + 4 }} />)}
      {[-1, 1].map((sd) => <path key={sd} d={frontLeg(sd)} className="dog-tube-in" style={{ strokeWidth: L * 0.075 }} />)}
      <path d={w(outline)} className="dog-fill" />
      {[-1, 1].map((sd) => <path key={sd} d={ear(sd)} className="dog-ear" />)}
      <ellipse cx={c} cy={m - L * 0.545} rx={L * 0.035} ry={L * 0.024} className="dog-nose" />
    </g>
  )
}

function Bag({ x, y, w, h, kind, onClick, bad }) {
  const label = kind === 'large' ? 'Suitcase' : kind === 'carry' ? 'Bag' : kind === 'dog' ? 'Dog' : 'Skis'
  return (
    <g className="scene-item" onClick={onClick}>
      <title>{t('{item} (click to remove)', { item: t(label) })}</title>
      {kind === 'skis' ? (
        <g>
          <Box x={x + 3} y={y + 3} w={w - 6} h={h - 6} r={6} className={bad ? 'bag bad' : 'bag ghost'} />
          <Box x={x + 8} y={y + h / 2 - 7} w={w - 16} h={4} r={2} className="ski" />
          <Box x={x + 8} y={y + h / 2 + 3} w={w - 16} h={4} r={2} className="ski" />
        </g>
      ) : kind === 'dog' ? (
        <g>
          <Box x={x + 3} y={y + 3} w={w - 6} h={h - 6} r={10} className={bad ? 'bag bad' : 'bag dog'} />
          <Dog cx={x + w / 2} cy={y + h / 2} len={h - 6} wid={w - 6} />
        </g>
      ) : (
        <g>
          <Box x={x + 3} y={y + 3} w={w - 6} h={h - 6} r={6} className={bad ? 'bag bad' : kind === 'large' ? 'bag' : 'bag small'} />
          <path d={wobble(`M${x + w / 2 - 8} ${y + 9} H${x + w / 2 + 8}`, WOBBLE)} className="handle" />
        </g>
      )}
    </g>
  )
}

// Who sits where, what goes in the trunk and roof box, and what is left over.
export function packCar(trip, resolved) {
  const { car, roofBox, fit } = resolved
  const bodyW = 520 * car.length
  const { seats, cabinStart, cabinEnd } = layoutSeats(car, 0, bodyW)
  const people = placePeople(trip, seats)
  const items = []
  if (trip.dog) items.push({ kind: 'dog', size: 2 })
  for (let i = 0; i < trip.luggage.large; i++) items.push({ kind: 'large', size: 2 })
  for (let i = 0; i < trip.luggage.carry; i++) items.push({ kind: 'carry', size: 1 })
  const skisInside = trip.skis > 0 && !roofBox && fit.skisInside
  if (skisInside) for (let i = 0; i < trip.skis; i++) items.push({ kind: 'skis', size: 1 })
  const trunk = packGrid(car.trunk, items)
  let roof = { placed: [], rest: trunk.rest, cols: 2 }
  if (roofBox) roof = packGrid(roofSlots(trip), trunk.rest)
  const skisOutside = trip.skis > 0 && !roofBox && !skisInside
  const overflow = [
    ...people.overflow.map((p) => ({ kind: p.kind, idx: p.idx })),
    ...roof.rest.map((b) => ({ kind: b.kind })),
    ...(skisOutside ? Array.from({ length: trip.skis }, () => ({ kind: 'skis' })) : []),
  ]
  return { bodyW, seats, cabinStart, cabinEnd, people, trunk, roof, overflow }
}

export default function Scene({ trip, resolved, onAdd, onRemove }) {
  const [dragOver, setDragOver] = useState(false)
  const { car, roofBox, fit } = resolved
  const model = useMemo(() => packCar(trip, resolved), [trip, resolved])
  const { bodyW } = model
  const x0 = 0

  const trunkX = x0 + 28 // clear of the rounded rear corners
  const trunkW = model.cabinStart - 10 - trunkX
  const trunkY = BODY_Y + 16
  const trunkH = BODY_H - 32
  const cellW = trunkW / model.trunk.cols
  const cellH = trunkH / 2

  const roofX = model.cabinStart + 6
  const roofW = model.cabinEnd - model.cabinStart - 12
  const roofY = 18
  const roofH = 62

  const trunkLabelY = 18
  const carTop = 30 // rear of the car
  const vbH = carTop + bodyW + 12

  // Lengthwise coordinates -> upright screen coordinates (rear at the top, front at the bottom).
  const map = (x, y) => [MIRROR_X - y, carTop + x]
  const upright = `matrix(0 1 -1 0 ${MIRROR_X} ${carTop})`
  const center = map(0, BODY_Y + BODY_H / 2)[0]
  const roofTop = map(roofX, roofY + roofH / 2)
  const over = fit.need > fit.cap

  return (
    <div
      className={`scene ${dragOver ? 'drag-over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); const k = e.dataTransfer.getData('text/plain'); if (k) onAdd(k) }}
    >
      <svg viewBox={`0 0 ${VB_W} ${vbH}`} role="img" aria-label={t('{car} seen from above, front at the bottom, with your passengers and luggage', { car: t(car.name) })}>
        <g transform={upright}>
          {roofBox && (
            <g>
              <Box x={roofX} y={roofY} w={roofW} h={roofH} r={22} className="roofbox" />
              {trip.skis > 0 && Array.from({ length: Math.min(trip.skis, 4) }, (_, i) => (
                <Box key={i} x={roofX + 14} y={roofY + 10 + i * 11} w={roofW - 28 - (model.roof.placed.length ? 50 : 0)} h={5} r={2.5} className="ski" />
              ))}
              {model.roof.placed.map((b, i) => (
                <Bag key={i} kind={b.kind} x={roofX + roofW - 58 - b.col * 40} y={roofY + 6 + b.lane * 25} w={38} h={b.span * 25} onClick={() => onRemove(b.kind)} />
              ))}
            </g>
          )}
          <Box x={x0} y={BODY_Y} w={bodyW} h={BODY_H} r={58} className="body" />
          <Box x={model.cabinStart - 6} y={BODY_Y + 8} w={model.cabinEnd - model.cabinStart + 12} h={BODY_H - 16} r={24} className="cabin" />
          <path d={wobble(`M${model.cabinEnd + 10} ${BODY_Y + 22} Q${model.cabinEnd + 34} ${BODY_Y + BODY_H / 2} ${model.cabinEnd + 10} ${BODY_Y + BODY_H - 22}`, WOBBLE)} className="windscreen" />
          <Box x={trunkX - 4} y={trunkY - 4} w={trunkW + 8} h={trunkH + 8} r={26} className="trunk" />
          {Array.from({ length: car.trunk }, (_, i) => {
            const c = Math.floor(i / 2)
            const l = i % 2
            return <Box key={i} x={trunkX + c * cellW + 3} y={trunkY + l * cellH + 3} w={cellW - 6} h={cellH - 6} r={6} className="slot" />
          })}
          {model.trunk.placed.map((b, i) => (
            <Bag key={i} kind={b.kind} x={trunkX + b.col * cellW} y={trunkY + b.lane * cellH} w={cellW} h={b.span * cellH} onClick={() => onRemove(b.kind)} />
          ))}
          {model.seats.map((s, i) => <Box key={i} x={s.x - 24} y={s.y - 22} w={48} h={44} r={12} className="seat" />)}
        </g>

        {roofBox && <text x={roofTop[0]} y={roofTop[1] - 8} className="tiny accent" textAnchor="middle">{t('ROOF BOX')}</text>}
        <text x={center} y={trunkLabelY} className={`tiny ${over ? 'bad-text' : 'muted'}`} textAnchor="middle">{over ? '! ' : ''}{t('TRUNK')} · {over ? `${fit.need}/${fit.cap}` : `${Math.min(fit.need, car.trunk)}/${car.trunk}`} {t('slots')}</text>
        {model.people.placed.map((p) => {
          const [x, y] = map(p.seat.x, p.seat.y)
          return (
            <Person
              key={`${p.kind}${p.idx}`}
              x={x} y={y}
              child={p.kind === 'child'} driver={p.driver} seat={p.child?.seat}
              onClick={() => onRemove(p.kind, p.idx)}
            />
          )
        })}
      </svg>
      {dragOver && <div className="drop-hint">{t('Drop to pack it')}</div>}
    </div>
  )
}
