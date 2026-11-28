import { CITIES, PRICES } from '../trip/catalog.js'
import { euro, euro2 } from '../trip/engine.js'

const cityOptions = Object.entries(CITIES).sort((a, b) => a[1].name.localeCompare(b[1].name))

function Toggle({ id, on, onChange, disabled, label }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      className={`toggle ${on ? 'on' : ''}`}
      onClick={() => onChange(!on)}
    >
      <span />
    </button>
  )
}

export default function Summary({ trip, resolved, onPatch, onBook, booked }) {
  const { car, km, extras, total, lines, estExtraKmCost } = resolved
  const pct = km.route != null ? Math.min(100, (km.route / km.included) * 100) : 0
  const over = km.route != null && km.route > km.included

  return (
    <section className="summary" aria-label="Your trip">
      <div className="sum-grid">
        <div className="field">
          <label htmlFor="from">From</label>
          <select id="from" value={trip.from || ''} onChange={(e) => onPatch({ from: e.target.value || null })}>
            <option value="">Choose</option>
            {cityOptions.map(([id, c]) => <option key={id} value={id}>{c.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="to">To</label>
          <select id="to" value={trip.to || ''} onChange={(e) => onPatch({ to: e.target.value || null })}>
            <option value="">Choose</option>
            {cityOptions.map(([id, c]) => <option key={id} value={id}>{c.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="start">Pickup</label>
          <input id="start" type="date" value={trip.start} onChange={(e) => e.target.value && onPatch({ start: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="days">Days</label>
          <div className="stepper" id="days">
            <button type="button" aria-label="Fewer days" disabled={trip.days <= 1} onClick={() => onPatch({ days: trip.days - 1 })}>−</button>
            <span>{trip.days}</span>
            <button type="button" aria-label="More days" disabled={trip.days >= 30} onClick={() => onPatch({ days: trip.days + 1 })}>+</button>
          </div>
        </div>
      </div>

      <div className="block">
        <div className="row">
          <div>
            <div className="row-title">Distance</div>
            <div className="reason">
              {km.route == null
                ? `${km.included.toLocaleString('en-GB')} km included. Add a route to check if that's enough.`
                : km.recommended
                  ? `Your route is about ${km.route.toLocaleString('en-GB')} km. Extra km would cost about ${euro(Math.round(km.extraKmCost))}, unlimited costs ${euro2(km.unlimitedCost)}.`
                  : over
                    ? `About ${km.route.toLocaleString('en-GB')} km. A few extra km cost less than unlimited.`
                    : `About ${km.route.toLocaleString('en-GB')} km. The ${km.included.toLocaleString('en-GB')} km included covers it.`}
            </div>
          </div>
          <div className="row-side">
            <span className="price">{km.unlimited ? `+${euro2(PRICES.unlimitedKm)}/day` : 'Included'}</span>
            <Toggle id="unlimited" label="Unlimited km" on={km.unlimited} onChange={(v) => onPatch({ kmChoice: v })} />
          </div>
        </div>
        {km.route != null && (
          <div className="kmbar" aria-hidden="true">
            <div className={`kmfill ${over ? 'over' : ''}`} style={{ width: `${pct}%` }} />
            <span className="kmlabel">{km.unlimited ? 'Unlimited km' : `${km.included.toLocaleString('en-GB')} km included`}</span>
          </div>
        )}
        {km.recommended && <div className="tag good">Saves about {euro(Math.round(km.extraKmCost - km.unlimitedCost))}</div>}
      </div>

      <div className="block">
        <div className="row">
          <div>
            <div className="row-title">Flexible booking</div>
            <div className="reason">Pay at pickup. Free changes and cancellation until 24 hours before.</div>
          </div>
          <div className="row-side">
            <span className="price">+{euro2(PRICES.flex)}/day</span>
            <Toggle id="flex" label="Flexible booking" on={trip.flex} onChange={(v) => onPatch({ flex: v })} />
          </div>
        </div>
      </div>

      {extras.length > 0 && (
        <div className="block">
          <div className="eyebrow">Picked for your trip</div>
          {extras.map((e) => (
            <div className="row" key={e.id}>
              <div>
                <div className="row-title">{e.name} {e.required && !e.locked && <span className="tag">Recommended</span>}</div>
                <div className="reason">{e.reason}</div>
              </div>
              <div className="row-side">
                <span className="price">+{euro2(e.perDay)}/day</span>
                <Toggle id={`x-${e.id}`} label={e.name} on={e.on} disabled={e.locked} onChange={(v) => onPatch({ extras: { [e.id]: v } })} />
              </div>
            </div>
          ))}
        </div>
      )}

      <details className="lines">
        <summary>Price details</summary>
        <ul>
          {lines.map((l) => <li key={l.label}><span>{l.label}</span><span>{euro2(l.amount)}</span></li>)}
        </ul>
        <p className="fine">Demo prices for the prototype.</p>
      </details>

      <div className="total-row">
        <div>
          <div className="total">{euro2(total)}</div>
          <div className="per-day">{euro2(total / trip.days)} per day · {car.name}</div>
          {estExtraKmCost > 0 && <div className="per-day warn">plus about {euro(Math.round(estExtraKmCost))} for extra km</div>}
        </div>
        <button type="button" className="book" onClick={onBook}>{booked ? 'Booked' : 'Book this trip'}</button>
      </div>
    </section>
  )
}
