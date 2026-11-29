import { useEffect, useMemo, useRef, useState } from 'react'
import BackButton from '../components/BackButton.jsx'
import CarImage from '../components/CarImage.jsx'
import Scene, { packCar } from '../components/Scene.jsx'
import { MAX_WAITING, MAX_BAGS_LEFT } from '../components/IsoScene.jsx'
import { PackingTray, canDrag } from '../components/Controls.jsx'
import TripView from '../components/TripView.jsx'
import { useLiveCar, resolveFor, toCar } from '../trip/liveCar.js'
import { fitCheck } from '../trip/engine.js'
import { Seat, Bag, Gear, Bolt, Info } from '../components/Icons.jsx'
import { resolveLocation, perDay, totalOf } from '../api/sixt.js'
import { findOffers, loadMore, needs } from '../search/offers.js'
import { dayCount, parseIso } from '../search/parse.js'
import { t, plural, useLang, eur, niceDate } from '../i18n.js'

const fmt = (v) => eur(v)
const nice = (s) => niceDate(parseIso(s))
const dayWord = (n) => plural(n, '1 day', '{n} days')

const CHIPS = [
  ['cheapest', 'Cheapest', (w) => w.cheapest, (w) => ({ cheapest: !w.cheapest })],
  ['electric', 'Electric', (w) => w.electric, (w) => ({ electric: !w.electric, noEv: false })],
  ['bags4', 'Fits 4 bags', (w) => w.bags4, (w) => ({ bags4: !w.bags4 })],
  ['suv', 'SUV', (w) => w.group === 'SUV', (w) => ({ group: w.group === 'SUV' ? '' : 'SUV' })],
  ['auto', 'Automatic', (w) => w.trans === 'automatic', (w) => ({ trans: w.trans === 'automatic' ? '' : 'automatic' })],
]

// o is the best match (the first card). cheapest: it is also the cheapest offer in the list;
// otherwise cheaper cars were skipped because the skis, the dog or the luggage don't fit in them.
function why(o, cheapest, n) {
  if (!cheapest) return t('Cheapest car that fits everyone and everything you’re bringing.')
  if (o.is_electric) return t('Cheapest car that fits your search, and it’s electric.')
  return t('Cheapest car with room for {n} {who}{bags}.', { n: n.pax, who: t(n.pax === 1 ? 'person' : 'people'), bags: n.bags ? t(' and {n} bags', { n: n.bags }) : '' })
}

// The biggest car Sixt rents: 9 seats, a big trunk and a roof box. Used to judge how much can never
// fit when Sixt hasn't answered yet.
const LARGEST_CAR = { id: 'largest', name: 'Largest car', seats: 9, trunk: 16, length: 1, throughLoad: true, minAge: 18 }

export default function Cars({ onAdd, onRemove, season, loc, resolved, onEditTrip, notice, onDismiss, search, trip, want, setWant, onPick, onEdit }) {
  const [state, setState] = useState({ status: 'loading', result: null, error: '' })
  const [more, setMore] = useState(false)
  const [whyClosed, setWhyClosed] = useState(false)
  const splitRef = useRef(null)
  const baseRef = useRef(null)
  const n = needs(trip)
  const days = dayCount(search.from, search.to)
  const lang = useLang()
  // The same live car as before, now shown here as "Your trip"; the full list sits behind a button.
  const live = useLiveCar(loc, search, trip, want, resolved)
  const pickedOffer = live.state === 'live' ? live.resolved?.car?.offer : null
  const pickedId = pickedOffer?.offer_id
  const shown = live.resolved
  const canChoose = !!pickedOffer && !live.resolved?.noCarFits

  // What doesn't fit waits beside the car in the picture. Stop adding more people or bags once the
  // picture is full, whether from the + buttons or by dragging into the car.
  // While a new answer is loading, the car on screen can be an older, smaller one. So measure against
  // the last car Sixt said was its biggest (nothing fit), or else the biggest car Sixt rents at all.
  const biggest = useRef(null)
  const settled = live.state !== 'loading'
  if (settled) biggest.current = shown?.noCarFits || live.state === 'offline' ? shown : null
  const full = useMemo(() => {
    const measure = settled ? shown : biggest.current || { car: LARGEST_CAR, roofBox: true, fit: fitCheck(LARGEST_CAR, trip, true) }
    if (!measure) return { people: false, bags: false }
    const left = packCar(trip, measure).overflow
    const people = left.filter((o) => o.kind === 'adult' || o.kind === 'child').length
    return { people: people >= MAX_WAITING, bags: left.length - people >= MAX_BAGS_LEFT }
  }, [trip, shown, settled])
  const add = (kind, seat) => {
    if (full.people && (kind === 'adult' || kind === 'child')) return
    if (full.bags && (kind === 'large' || kind === 'carry' || kind === 'skis' || kind === 'dog')) return
    onAdd(kind, seat)
  }
  const key = JSON.stringify([search.place, search.from, search.to, search.time, n, want, lang])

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
  // Best match: the cheapest car that takes everyone and everything (skis, dog, roof box included),
  // the same rule the "Your trip" picture uses to pick its car. It goes first in the list.
  const { list, bestId, bestIsCheapest } = useMemo(() => {
    const offers = result?.offers || []
    const i = offers.findIndex((o) => resolveFor(toCar(o), trip).fit.ok)
    if (i < 0) return { list: offers, bestId: null, bestIsCheapest: false }
    return { list: [offers[i], ...offers.slice(0, i), ...offers.slice(i + 1)], bestId: offers[i].offer_id, bestIsCheapest: i === 0 }
  }, [result, trip])

  // Only whole rows are shown while more cars can still be loaded, so the last row is never half empty.
  // The leftover cars wait and show up together with the next batch. Once everything is loaded, all are shown.
  const gridRef = useRef(null)
  const [cols, setCols] = useState(1)
  const hasList = list.length > 0
  useEffect(() => {
    const el = gridRef.current
    if (!el) return undefined
    const measure = () => setCols(Math.max(1, getComputedStyle(el).gridTemplateColumns.split(' ').length))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [hasList])
  const fullRows = result?.canMore ? Math.floor(list.length / cols) * cols : list.length
  const visible = fullRows > 0 ? list.slice(0, fullRows) : list
  const dropped = result?.dropped || []
  const rx = useMemo(() => {
    if (!dropped.length) return null
    const all = [...(result.kept || []), ...dropped].map((c) => c.label).join(', ')
    return { all, dropped: dropped.map((c) => c.label).join(t(' and ')) }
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
          <div className="steprow"><BackButton onClick={onEdit} /><div className="eyebrow">{t('Step 2 of 3')}</div></div>
          <h1>{t('Choose your car')}</h1>
          <div className="trip">
            <span>{search.place}</span><span>{nice(search.from)} → {nice(search.to)}, {search.time}</span>
            <span>{dayWord(days)}</span><span>{plural(n.pax, '1 person', '{n} people')}</span>
          </div>
        </div>
        {canChoose && (
          <div className="choose">
            <div className="choose-price"><b>{t('{price} total', { price: fmt(totalOf(pickedOffer)) })}</b><small>{fmt(perDay(pickedOffer))}{t('/day')} · {t('extras at checkout')}</small></div>
            <button type="button" className="btn" onClick={() => onPick(pickedOffer)}>{t('Choose this car')} <span aria-hidden="true">→</span></button>
          </div>
        )}
      </div>

      {notice && <div className="relaxed expired" role="alert"><Info /><div>{notice}</div><button type="button" className="link" onClick={onDismiss}>{t('Dismiss')}</button></div>}

      <div className="cars-split" ref={splitRef}>
        <div className="panel-box combo">
          <div className="stage-head">
            <div className="stage-title">{shown.roofBox ? t('{car} + roof box', { car: t(shown.car.name) }) : t(shown.car.name)}</div>
            <div className={`fit-pill ${shown.fit.ok ? 'ok' : 'bad'}`}>{shown.fit.ok ? t('Everything fits') : shown.fit.problems[0]}</div>
          </div>
          <div className="combo-cols">
            <div className="combo-left">
              <div className="eyebrow">{t('Your trip')}</div>
              <TripView bare onChoose={pickedOffer && !live.resolved?.noCarFits ? () => onPick(pickedOffer) : undefined} season={season} place={`${loc?.title || ''} ${search.place}`} trip={trip} live={live} days={days} onEdit={onEditTrip} />
            </div>
            <div className="combo-right">
              <div className="eyebrow">{t('Your car, seen from above')}</div>
              <Scene trip={trip} resolved={shown} onAdd={add} onRemove={onRemove} />
              <p className="hint">{canDrag ? t('Drag items into the car or use + and −. Click anything in the car to take it out.') : t('Use + and − to pack the car. Tap anything in the car to take it out.')}</p>
            </div>
          <div className="combo-party">
            <h3>{t('Who and what is coming')}</h3>
            <PackingTray trip={trip} onAdd={add} onRemove={onRemove} full={full} />
            <p className="note">{n.bags ? t('We’ll look for cars with {pax}+ seats and room for {bags}+ bags.', { pax: n.pax, bags: n.bags }) : t('We’ll look for cars with {pax}+ seats.', { pax: n.pax })}</p>
          </div>
          </div>
        </div>
      </div>

      <div className="chips" role="group" aria-label={t('Quick filters')}>
        {CHIPS.map(([k, label, on, flip]) => (
          <button key={k} type="button" className="chip" aria-pressed={!!on(want)} onClick={() => setWant((w) => ({ ...w, ...flip(w) }))}>
            {k === 'electric' && <Bolt />}{t(label)}
          </button>
        ))}
      </div>

      {state.status === 'ok' && <div className="count">{t('{n} of {total} offers shown', { n: visible.length, total: result.total })}</div>}
      {rx && <div className="relaxed" role="status"><Info /><div>{t('No car matches all of')} <b>{rx.all}</b>. {t('These are the closest matches without')} <b>{rx.dropped}</b>.</div></div>}

      {state.status === 'error' && (
        <div className="empty">{t('Couldn’t reach Sixt: {error}', { error: state.error })}<br /><button type="button" className="btn ghost" onClick={() => setWant((w) => ({ ...w }))} style={{ marginTop: 10 }}>{t('Try again')}</button></div>
      )}
      {state.status === 'loading' && !result && <div className="cards">{[0, 1, 2].map((i) => <div key={i} className="card skeleton" />)}</div>}
      {state.status === 'ok' && !list.length && <div className="empty">{t('No cars available for this search. Try other dates or a different branch.')}</div>}

      {list.length > 0 && (
        <div ref={gridRef} className={`cards ${state.status === 'loading' ? 'stale' : ''}`}>
          {visible.map((o) => (
            <button key={o.offer_id} type="button" className={`card ${o.offer_id === bestId ? 'top-pick' : ''} ${o.offer_id === pickedId ? 'current' : ''}`} onClick={() => { if (live.select) { live.select(o); splitRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) } else onPick(o) }} aria-pressed={o.offer_id === pickedId} aria-label={t('Show {title} in your trip', { title: o.title })}>
              <div className="badges">
                {o.offer_id === bestId && <span className="badge pick">{t('Best match')}</span>}
                {o.is_electric && <span className="badge ev">{t('Electric')}</span>}
                {o.is_hybrid && <span className="badge ev">{t('Hybrid')}</span>}
              </div>
              <div className="card-media">
                <CarImage offer={o} />
                {o.offer_id === bestId && !whyClosed && (
                  <div className="why over">
                    <span><b>{t('Why this car?')}</b> {why(o, bestIsCheapest, n)}</span>
                    <span role="button" tabIndex={0} className="why-x" aria-label={t('Close')}
                      onClick={(e) => { e.stopPropagation(); setWhyClosed(true) }}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setWhyClosed(true) } }}>×</span>
                  </div>
                )}
              </div>
              <h3>{o.title}</h3>
              <div className="sub">{o.subtitle}</div>
              <div className="specs">
                <span><Seat />{o.passengers_count}</span><span><Bag />{o.bags_count}</span>
                <span><Gear />{o.transmission_display}</span>{o.is_electric && <span><Bolt />{t('Electric')}</span>}
              </div>
              <div className="price-row">
                <div className="ppd">{fmt(perDay(o))}<small> {t('/day')}</small></div>
                <div className="tot">{t('{price} total', { price: fmt(totalOf(o)) })}<br />{t('{days}, taxes incl.', { days: dayWord(days) })}</div>
              </div>
            </button>
          ))}
        </div>
      )}
      {result?.canMore && state.status === 'ok' && (
        <div className="more"><button type="button" className="btn ghost" onClick={showMore} disabled={more}>{more ? t('Loading…') : t('Show more cars')}</button></div>
      )}
      {/* On phones the button above scrolls away, so the chosen car and its price stay at the bottom. */}
      {canChoose && (
        <div className="bar cars-bar">
          <div className="bar-in">
            <div><div className="meta">{pickedOffer.title}</div><div className="big">{fmt(totalOf(pickedOffer))}</div></div>
            <button type="button" className="book" onClick={() => onPick(pickedOffer)}>{t('Choose this car')} <span aria-hidden="true">→</span></button>
          </div>
        </div>
      )}
    </section>
  )
}
