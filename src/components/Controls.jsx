import { euro } from '../trip/engine.js'
import { MODES } from '../trip/catalog.js'
import { t } from '../i18n.js'

const TRAY = [
  { kind: 'adult', label: 'Adult', count: (t) => t.adults, min: 1 },
  // Children need a child seat up to 12; older ones count as adults.
  { kind: 'child', label: 'Child', note: '12 and under', count: (t) => t.children.length, min: 0 },
  { kind: 'large', label: 'Suitcase', count: (t) => t.luggage.large, min: 0 },
  { kind: 'carry', label: 'Small bag', count: (t) => t.luggage.carry, min: 0 },
  { kind: 'skis', label: 'Skis', count: (t) => t.skis, min: 0 },
  { kind: 'dog', label: 'Dog', count: (t) => (t.dog ? 1 : 0), min: 0, max: 1 },
]

export function PackingTray({ trip, onAdd, onRemove }) {
  return (
    <div className="tray" aria-label={t('Add people and luggage')}>
      {TRAY.map((it) => {
        const n = it.count(trip)
        return (
          <div
            key={it.kind}
            className="tray-item"
            draggable
            onDragStart={(e) => { e.dataTransfer.setData('text/plain', it.kind); e.dataTransfer.effectAllowed = 'copy' }}
            title={t('Drag into the car or use + and −')}
          >
            <span className="grip" aria-hidden="true">⋮⋮</span>
            <span className="tray-label">{t(it.label)}{it.note && <span className="tray-note">{t(it.note)}</span>}</span>
            <button type="button" className="step" aria-label={t('Remove {item}', { item: t(it.label) })} disabled={n <= it.min} onClick={() => onRemove(it.kind)}>−</button>
            <span className="tray-count">{n}</span>
            <button type="button" className="step" aria-label={t('Add {item}', { item: t(it.label) })} disabled={it.max != null && n >= it.max} onClick={() => onAdd(it.kind)}>+</button>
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
