import { useEffect, useMemo, useRef, useState } from 'react'
import CarImage from '../components/CarImage.jsx'
import { Seat, Bag, Gear, Bolt, Info } from '../components/Icons.jsx'
import { resolveLocation, perDay, totalOf } from '../api/sixt.js'
import { findOffers, loadMore, needs } from '../search/offers.js'
import { dayCount, parseIso } from '../search/parse.js'

const fmt = (v) => '€' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const nice = (s) => parseIso(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

const CHIPS = [
  ['cheapest', 'Cheapest', (w) => w.cheapest, (w) => ({ cheapest: !w.cheapest })],
  ['electric', 'Electric', (w) => w.electric, (w) => ({ electric: !w.electric, noEv: false })],
  ['bags4', 'Fits 4 bags', (w) => w.bags4, (w) => ({ bags4: !w.bags4 })],
  ['suv', 'SUV', (w) => w.group === 'SUV', (w) => ({ group: w.group === 'SUV' ? '' : 'SUV' })],
  ['auto', 'Automatic', (w) => w.trans === 'automatic', (w) => ({ trans: w.trans === 'automatic' ? '' : 'automatic' })],
]

function why(o, list, n) {
  const cheapest = list[0] === o
  if (cheapest && o.is_electric) return 'Cheapest car that fits your search, and it’s electric.'
  if (cheapest) return `Cheapest car with room for ${n.pax} ${n.pax === 1 ? 'person' : 'people'}${n.bags ? ` and ${n.bags} bags` : ''}.`
  return `Best value for space: ${o.bags_count} bags for ${fmt(perDay(o))} a day.`
}

export default function Cars({ search, trip, want, setWant, onPick, onEdit }) {
  const [state, setState] = useState({ status: 'loading', result: null, error: '' })
  const [more, setMore] = useState(false)
  const baseRef = useRef(null)
  const n = needs(trip)
  const days = dayCount(search.from, search.to)
  const key = JSON.stringify([search.place, search.from, search.to, search.time, n, want])

  useEffect(() => {
    const ctrl = new AbortController()
    setState((s) => ({ ...s, status: 'loading', error: '' }))
    ;(async () => {
      try {
        const loc = await resolveLocation(search.place, ctrl.signal)
        const base = { loc, from: search.from, to: search.to, time: search.time }
        baseRef.current = base
        const result = await findOffers(base, trip, want, ctrl.signal)
        setState({ status: 'ok', result, error: '' })
      } catch (e) {
        if (e.name !== 'AbortError') setState({ status: 'error', result: null, error: e.message })
      }
    })()
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const { result } = state
  const list = result?.offers || []
  const dropped = result?.dropped || []
  const rx = useMemo(() => {
    if (!dropped.length) return null
    const all = [...(result.kept || []), ...dropped].map((c) => c.label).join(', ')
    return { all, dropped: dropped.map((c) => c.label).join(' and ') }
  }, [result, dropped])

  const showMore = async () => {
    setMore(true)
    try { setState((s) => ({ ...s })); const next = await loadMore(baseRef.current, result); setState({ status: 'ok', result: next, error: '' }) }
    catch (e) { setState((s) => ({ ...s, error: e.message })) } finally { setMore(false) }
  }

  return (
    <section className="s-cars">
      <div className="cars-head">
        <div>
          <div className="eyebrow">Step 2 of 3</div>
          <h1>Choose your car</h1>
          <div className="trip">
            <span>{search.place}</span><span>{nice(search.from)} → {nice(search.to)}, {search.time}</span>
            <span>{days} day{days > 1 ? 's' : ''}</span><span>{n.pax} {n.pax === 1 ? 'person' : 'people'}</span>
          </div>
        </div>
        <button type="button" className="btn ghost" onClick={onEdit}>Edit search</button>
      </div>

      <div className="chips" role="group" aria-label="Quick filters">
        {CHIPS.map(([k, label, on, flip]) => (
          <button key={k} type="button" className="chip" aria-pressed={!!on(want)} onClick={() => setWant((w) => ({ ...w, ...flip(w) }))}>
            {k === 'electric' && <Bolt />}{label}
          </button>
        ))}
      </div>

      {state.status === 'ok' && <div className="count">{list.length} of {result.total} offers shown{result.canMore ? '' : ''}</div>}
      {rx && <div className="relaxed" role="status"><Info /><div>No car matches all of <b>{rx.all}</b>. These are the closest matches without <b>{rx.dropped}</b>.</div></div>}

      {state.status === 'error' && (
        <div className="empty">Couldn’t reach Sixt: {state.error}<br /><button type="button" className="btn ghost" onClick={() => setWant((w) => ({ ...w }))} style={{ marginTop: 10 }}>Try again</button></div>
      )}
      {state.status === 'loading' && !result && <div className="cards">{[0, 1, 2].map((i) => <div key={i} className="card skeleton" />)}</div>}
      {state.status === 'ok' && !list.length && <div className="empty">No cars available for this search. Try other dates or a different branch.</div>}

      {list.length > 0 && (
        <div className={`cards ${state.status === 'loading' ? 'stale' : ''}`}>
          {list.map((o, i) => (
            <button key={o.offer_id} type="button" className={`card ${i === 0 ? 'top-pick' : ''}`} onClick={() => onPick(o)} aria-label={`Choose ${o.title}`}>
              <div className="badges">
                {i === 0 && <span className="badge pick">Best match</span>}
                {o.is_electric && <span className="badge ev">Electric</span>}
                {o.is_hybrid && <span className="badge ev">Hybrid</span>}
              </div>
              <CarImage offer={o} />
              <h3>{o.title}</h3>
              <div className="sub">{o.subtitle}</div>
              <div className="specs">
                <span><Seat />{o.passengers_count}</span><span><Bag />{o.bags_count}</span>
                <span><Gear />{o.transmission_display}</span>{o.is_electric && <span><Bolt />Electric</span>}
              </div>
              {i === 0 && <div className="why"><b>Why this car?</b> {why(o, list, n)}</div>}
              <div className="price-row">
                <div className="ppd">{fmt(perDay(o))}<small> /day</small></div>
                <div className="tot">{fmt(totalOf(o))} total<br />{days} day{days > 1 ? 's' : ''}, taxes incl.</div>
              </div>
            </button>
          ))}
        </div>
      )}
      {result?.canMore && state.status === 'ok' && (
        <div className="more"><button type="button" className="btn ghost" onClick={showMore} disabled={more}>{more ? 'Loading…' : 'Show more cars'}</button></div>
      )}
    </section>
  )
}
