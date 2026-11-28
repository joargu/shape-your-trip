import { useMemo, useState } from 'react'
import { roofSlots } from '../trip/engine.js'
import { t } from '../i18n.js'

// Top-down cutaway of the car: seats with people, the trunk with bags,
// the roof box above, and anything that doesn't fit on the ground below.

const VB_W = 720
const VB_H = 356
const BODY_Y = 92
const BODY_H = 176

function layoutSeats(car, x0, bodyW) {
  const hood = 104
  const rowW = 94
  const rows = car.seats > 5 ? 3 : 2
  const cabinEnd = x0 + bodyW - hood
  const cabinStart = cabinEnd - rows * rowW
  const seats = []
  for (let r = 0; r < rows; r++) {
    const cx = cabinEnd - rowW * (r + 0.5)
    const lanes = r === 0 ? [0.27, 0.73] : (rows === 3 && r === 1 ? [0.27, 0.73] : [0.2, 0.8, 0.5])
    lanes.forEach((ly) => seats.push({ x: cx, y: BODY_Y + BODY_H * ly, front: r === 0, driver: r === 0 && ly === 0.27 }))
  }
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
  const s = child ? 0.75 : 1
  return (
    <g className="scene-item" onClick={onClick} transform={`translate(${x} ${y})`}>
      <title>{t('{item} (click to remove)', { item: t(child ? 'Child' : driver ? 'Driver' : 'Adult') })}</title>
      {child && seat && seat !== 'none' && (
        <g>
          <rect x={-27} y={-24} width={50} height={48} rx={10} className="cseat" />
          <text x={-2} y={36} transform="rotate(-90 -2 36)" className="tiny accent" textAnchor="middle">{t({ baby: 'Baby seat', toddler: 'Toddler seat', booster: 'Booster seat' }[seat] || seat)}</text>
        </g>
      )}
      <ellipse cx={-4 * s} cy={0} rx={13 * s} ry={20 * s} className="shoulders" />
      <circle cx={2 * s} cy={0} r={9.5 * s} className="head" />
      {driver && <path d="M 26 -14 A 16 16 0 0 1 26 14" className="wheel" />}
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
          <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} rx={6} className={bad ? 'bag bad' : 'bag ghost'} />
          <rect x={x + 8} y={y + h / 2 - 7} width={w - 16} height={4} rx={2} className="ski" />
          <rect x={x + 8} y={y + h / 2 + 3} width={w - 16} height={4} rx={2} className="ski" />
        </g>
      ) : kind === 'dog' ? (
        <g>
          <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} rx={10} className={bad ? 'bag bad' : 'bag dog'} />
          <ellipse cx={x + w / 2} cy={y + h / 2} rx={Math.min(w, h) / 2 - 12} ry={Math.min(w, h) / 2 - 18} className="dogbody" />
          <circle cx={x + w / 2 + Math.min(w, h) / 2 - 12} cy={y + h / 2} r={8} className="dogbody" />
        </g>
      ) : (
        <g>
          <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} rx={6} className={bad ? 'bag bad' : kind === 'large' ? 'bag' : 'bag small'} />
          <rect x={x + w / 2 - 9} y={y + 7} width={18} height={4} rx={2} className="handle" />
        </g>
      )}
      {w >= 64 && <text x={x + w / 2} y={y + h / 2 + 4} transform={`rotate(-90 ${x + w / 2} ${y + h / 2 + 4})`} className="tiny" textAnchor="middle">{t(label)}</text>}
    </g>
  )
}

export default function Scene({ trip, resolved, onAdd, onRemove }) {
  const [dragOver, setDragOver] = useState(false)
  const { car, roofBox, fit } = resolved
  const bodyW = 600 * car.length
  const x0 = (VB_W - bodyW) / 2

  const model = useMemo(() => {
    const { seats, cabinStart, cabinEnd } = layoutSeats(car, x0, bodyW)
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
    return { seats, cabinStart, cabinEnd, people, trunk, roof, skisOutside }
  }, [trip, car, roofBox, fit.skisInside, x0, bodyW])

  const trunkX = x0 + 16
  const trunkW = model.cabinStart - 10 - trunkX
  const trunkY = BODY_Y + 16
  const trunkH = BODY_H - 32
  const cellW = trunkW / model.trunk.cols
  const cellH = trunkH / 2

  const roofX = model.cabinStart + 6
  const roofW = model.cabinEnd - model.cabinStart - 12
  const roofY = 18
  const roofH = 62

  const overflow = [
    ...model.people.overflow.map((p) => ({ kind: p.kind, idx: p.idx })),
    ...model.roof.rest.map((b) => ({ kind: b.kind })),
    ...(model.skisOutside ? Array.from({ length: trip.skis }, () => ({ kind: 'skis' })) : []),
  ]

  const flakes = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ x: (i * 97) % VB_W, y: (i * 53) % VB_H, r: 1 + (i % 3) })), [])

  return (
    <div
      className={`scene ${dragOver ? 'drag-over' : ''} mode-${trip.mode || 'none'}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); const k = e.dataTransfer.getData('text/plain'); if (k) onAdd(k) }}
    >
      <svg viewBox={`0 0 ${VB_H} ${VB_W}`} role="img" aria-label={t('{car} seen from above, front at the bottom, with your passengers and luggage', { car: t(car.name) })}>
        <g transform={`translate(${VB_H} 0) rotate(90)`}>
        {trip.mode === 'winter' && flakes.map((f, i) => <circle key={i} cx={f.x} cy={f.y} r={f.r} className="flake" />)}
        {trip.mode === 'beach' && <circle cx={VB_W - 46} cy={46} r={26} className="sun" />}

        {/* Roof box lane */}
        {roofBox && (
          <g>
            <rect x={roofX} y={roofY} width={roofW} height={roofH} rx={22} className="roofbox" />
            {trip.skis > 0 && Array.from({ length: Math.min(trip.skis, 4) }, (_, i) => (
              <rect key={i} x={roofX + 14} y={roofY + 10 + i * 11} width={roofW - 28 - (model.roof.placed.length ? 50 : 0)} height={5} rx={2.5} className="ski" />
            ))}
            {model.roof.placed.map((b, i) => (
              <Bag key={i} kind={b.kind} x={roofX + roofW - 58 - b.col * 40} y={roofY + 6 + b.lane * 25} w={38} h={b.span * 25} onClick={() => onRemove(b.kind)} />
            ))}
          </g>
        )}

        {/* Body */}
        <rect x={x0} y={BODY_Y} width={bodyW} height={BODY_H} rx={58} className="body" />
        <rect x={model.cabinStart - 6} y={BODY_Y + 8} width={model.cabinEnd - model.cabinStart + 12} height={BODY_H - 16} rx={24} className="cabin" />
        <path d={`M ${model.cabinEnd + 10} ${BODY_Y + 22} Q ${model.cabinEnd + 34} ${BODY_Y + BODY_H / 2} ${model.cabinEnd + 10} ${BODY_Y + BODY_H - 22}`} className="windscreen" />
        <rect x={trunkX - 4} y={trunkY - 4} width={trunkW + 8} height={trunkH + 8} rx={18} className="trunk" />

        {/* Empty trunk slots */}
        {Array.from({ length: car.trunk }, (_, i) => {
          const c = Math.floor(i / 2)
          const l = i % 2
          return <rect key={i} x={trunkX + c * cellW + 3} y={trunkY + l * cellH + 3} width={cellW - 6} height={cellH - 6} rx={6} className="slot" />
        })}
        {model.trunk.placed.map((b, i) => (
          <Bag key={i} kind={b.kind} x={trunkX + b.col * cellW} y={trunkY + b.lane * cellH} w={cellW} h={b.span * cellH} onClick={() => onRemove(b.kind)} />
        ))}

        {/* Seats and people */}
        {model.seats.map((s, i) => <rect key={i} x={s.x - 22} y={s.y - 24} width={44} height={48} rx={12} className="seat" />)}
        {model.people.placed.map((p) => (
          <Person
            key={`${p.kind}${p.idx}`}
            x={p.seat.x} y={p.seat.y}
            child={p.kind === 'child'} driver={p.driver} seat={p.child?.seat}
            onClick={() => onRemove(p.kind, p.idx)}
          />
        ))}

        {/* Things that don't fit */}
        {overflow.length > 0 && (
          <g>
            {overflow.map((o, i) => (
              o.kind === 'adult' || o.kind === 'child'
                ? <Person key={i} x={x0 + 24 + i * 52} y={VB_H - 24} child={o.kind === 'child'} onClick={() => onRemove(o.kind, o.idx)} />
                : <Bag key={i} kind={o.kind} bad x={x0 + i * 52} y={VB_H - 38} w={48} h={36} onClick={() => onRemove(o.kind)} />
            ))}
          </g>
        )}
        </g>
        {/* Labels live outside the rotated group so they stay readable */}
        <text x={VB_H / 2} y={x0 - 10} textAnchor="middle" className="tiny muted">
          {t('TRUNK')} {fit.need > fit.cap ? `· ${fit.need}/${fit.cap}` : `· ${Math.min(fit.need, car.trunk)}/${car.trunk}`} {t('slots')}
        </text>
        {roofBox && <text x={VB_H - roofY} y={roofX - 6} textAnchor="end" className="tiny accent">{t('ROOF BOX')}</text>}
        {overflow.length > 0 && <text x={8} y={x0 - 10} className="tiny bad-text">{t("DOESN'T FIT")}</text>}
      </svg>
      {dragOver && <div className="drop-hint">{t('Drop to pack it')}</div>}
    </div>
  )
}

// Who sits where, what goes in the trunk and roof box, and what is left over.
// Used by the "Your trip" drawing (IsoScene) to show who and what doesn't fit.
export function packCar(trip, resolved) {
  const { car, roofBox, fit } = resolved
  const bodyW = 600 * car.length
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
