import { Fragment } from 'react'
import { euro } from '../trip/engine.js'
import { MODES } from '../trip/catalog.js'
import { t } from '../i18n.js'
import { AGE_GROUPS, ageGroupOf, childrenBySeat } from '../trip/childSeats.js'

// Dragging into the car uses the browser's drag-and-drop, which needs a mouse. On touch screens
// the grip is hidden and + and − do the packing.
export const canDrag = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches

const TRAY = [
  { kind: 'adult', label: 'Adult', count: (t) => t.adults, min: 1, group: 'people' },
  // Children need a child seat up to 12; older ones count as adults.
  { kind: 'child', label: 'Child', note: '12 and under', count: (t) => t.children.length, min: 0, group: 'people' },
  { kind: 'large', label: 'Suitcase', count: (t) => t.luggage.large, min: 0, group: 'bags' },
  { kind: 'carry', label: 'Small bag', count: (t) => t.luggage.carry, min: 0, group: 'bags' },
  { kind: 'skis', label: 'Skis', count: (t) => t.skis, min: 0, group: 'bags' },
  { kind: 'dog', label: 'Dog', count: (t) => (t.dog ? 1 : 0), min: 0, max: 1, group: 'bags' },
]

// full: { people, bags } set when no car fits and the picture already shows as many extras as it can.
export function PackingTray({ trip, onAdd, onRemove, full = {} }) {
  return (
    <div className="tray" aria-label={t('Add people and luggage')}>
      {TRAY.map((it) => {
        const n = it.count(trip)
        const capped = !!full[it.group]
        return (
          <Fragment key={it.kind}>
            <div
              className={`tray-item ${canDrag ? 'can-drag' : ''}`}
              draggable={canDrag}
              onDragStart={canDrag ? (e) => { e.dataTransfer.setData('text/plain', it.kind); e.dataTransfer.effectAllowed = 'copy' } : undefined}
              title={canDrag ? t('Drag into the car or use + and −') : undefined}
            >
              {canDrag && <span className="grip" aria-hidden="true">⋮⋮</span>}
              <span className="tray-label">{t(it.label)}{it.note && <span className="tray-note">{t(it.note)}</span>}</span>
              <button type="button" className="step" aria-label={t('Remove {item}', { item: t(it.label) })} disabled={n <= it.min} onClick={() => onRemove(it.kind)}>−</button>
              <span className="tray-count">{n}</span>
              <button type="button" className="step" aria-label={t('Add {item}', { item: t(it.label) })} disabled={(it.max != null && n >= it.max) || capped} title={capped ? t('No car fits more. Remove something to see cars that fit.') : undefined} onClick={() => onAdd(it.kind)}>+</button>
            </div>
            {it.kind === 'child' && n > 0 && <ChildAges trip={trip} onAdd={onAdd} onRemove={onRemove} capped={!!full.people} />}
          </Fragment>
        )
      })}
    </div>
  )
}

// Under "Child": how many children are in each age group, which decides the seat Sixt offers.
function ChildAges({ trip, onAdd, onRemove, capped }) {
  const counts = childrenBySeat(trip.children)
  return (
    <div className="tray-ages" role="group" aria-label={t('Children by age')}>
      {AGE_GROUPS.map((g) => {
        const n = counts[g.seat]
        const last = trip.children.map(ageGroupOf).lastIndexOf(g.seat)
        return (
          <div key={g.seat} className="tray-age">
            <span className="tray-label">{t(g.label)}<span className="tray-note">{t(g.seatName)}</span></span>
            <button type="button" className="step" aria-label={t('Remove a child aged {age}', { age: t(g.label) })} disabled={n === 0} onClick={() => onRemove('child', last)}>−</button>
            <span className="tray-count">{n}</span>
            <button type="button" className="step" aria-label={t('Add a child aged {age}', { age: t(g.label) })} disabled={capped} onClick={() => onAdd('child', g.seat)}>+</button>
          </div>
        )
      })}
    </div>
  )
}

export function ModeChips({ mode, onChange }) {
  return (
    <div className="modes" role="group" aria-label="Trip type">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          className={`mode ${mode === m.id ? 'on' : ''}`}
          aria-pressed={mode === m.id}
          onClick={() => onChange(mode === m.id ? null : m.id)}
        >
          <span aria-hidden="true">{m.icon}</span> {m.label}
        </button>
      ))}
    </div>
  )
}

export function CarOptions({ statuses, autoId, override, onPick }) {
  return (
    <div className="cars">
      <div className="cars-head">
        <span className="eyebrow">Cars for this trip</span>
        {override && <button type="button" className="link" onClick={() => onPick(null)}>Let us choose</button>}
      </div>
      <div className="car-row">
        {statuses.map(({ car, fits, needsBox, problem, chosen }) => (
          <button
            key={car.id}
            type="button"
            className={`car ${chosen ? 'chosen' : ''} ${fits ? '' : 'nofit'}`}
            onClick={() => onPick(car.id)}
            aria-pressed={chosen}
          >
            <span className="car-name">{car.name}</span>
            <span className="car-ex">{car.example.replace(' or similar', '')}</span>
            <span className="car-price">{euro(car.perDay)}<small>/day</small></span>
            <span className={`car-tag ${fits ? '' : 'bad'}`}>
              {!fits ? problem : car.id === autoId ? 'Best fit' : needsBox ? 'Fits with roof box' : 'Fits'}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
