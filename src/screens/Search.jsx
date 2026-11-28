import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import Scene from '../components/Scene.jsx'
import { PackingTray } from '../components/Controls.jsx'
import TripView from '../components/TripView.jsx'
import { useLiveCar } from '../trip/liveCar.js'
import { Spark, Info } from '../components/Icons.jsx'
import { getOffers, offerArgs, perDay } from '../api/sixt.js'
import { constraints, toFilters, needs, GROUP_LABEL } from '../search/offers.js'
import { iso, addDays, parseIso, dayCount } from '../search/parse.js'
import { t, plural, useLang, niceDate, locale } from '../i18n.js'
import { CITIES } from '../trip/catalog.js'
import { cityName, destinationId } from '../trip/destination.js'

const EXAMPLES = [
  ['Cheapest electric, next weekend', 'Cheapest electric car at Munich Airport next weekend'],
  ['SUV for 4 people', 'SUV at Munich Airport tomorrow for 4 people'],
  ['Family ski trip', '2 adults 2 kids with 2 pairs of skis at Munich Airport next weekend'],
  ['Automatic, 2 days', 'Automatic car at Munich Airport tomorrow 9am for 2 days'],
  ['Not electric, lots of luggage', 'Not electric, lots of luggage, Munich Airport next weekend'],
  ['Hybrid SUV (no place or date)', 'Hybrid SUV for 5 people'],
]
const PLACES = ['Munich Airport', 'Munich Central Station', 'Berlin Airport', 'Frankfurt Airport', 'Hamburg Airport', 'Stuttgart Airport', 'Cologne Airport', 'Vienna Airport', 'Zurich Airport']

const fmtDay = (s) => niceDate(parseIso(s))

function hoursNote(loc) {
  const h = loc?.hours
  if (!h) return ''
  if (h.is_24_h_branch) return t('Open 24 hours')
  const seg = h.summaries?.[0]?.opening_hours_segments?.[0]
  if (!seg) return ''
  const end = seg.end.startsWith('00:00') ? '24:00' : seg.end.slice(0, 5)
  return t('Open daily {from}–{to}', { from: seg.start.slice(0, 5), to: end })
}

/* Cheapest price per pickup day, fetched live and cached. */
const dayCache = new Map()
function useDayPrices(loc, pax, len, time, days) {
  const [prices, setPrices] = useState({})
  const key = loc ? `${loc.selectionId}|${pax}|${len}|${time}` : ''
  useEffect(() => {
    if (!loc) return undefined
    const ctrl = new AbortController()
    const cache = dayCache.get(key) || {}
    dayCache.set(key, cache)
    setPrices({ ...cache })
    const todo = days.filter((d) => cache[d] == null)
    let i = 0
    const worker = async () => {
      while (i < todo.length && !ctrl.signal.aborted) {
        const d = todo[i++]
        try {
          const r = await getOffers({ loc, from: d, to: iso(addDays(parseIso(d), len)), time, filters: { pax: pax > 1 ? pax : 0, cheapest: true } }, ctrl.signal)
          const best = Math.min(...(r.offers || []).map(perDay))
          cache[d] = Number.isFinite(best) ? best : 0
          setPrices({ ...cache })
        } catch { /* leave the day blank */ }
      }
    }
    const t = setTimeout(() => { Promise.all([worker(), worker(), worker()]) }, 400)
    return () => { clearTimeout(t); ctrl.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, days.join()])
  return prices
}

function Calendar({ search, setSearch, loc, pax }) {
  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }, [])
  const start = useMemo(() => addDays(today, -((today.getDay() + 6) % 7)), [today])
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => iso(addDays(start, i))).filter((d) => parseIso(d) >= today), [start, today])
  const len = dayCount(search.from, search.to)
  const prices = useDayPrices(loc, pax, len, search.time, days)
  const known = Object.values(prices).filter((v) => v > 0)
  const low = known.length ? Math.min(...known) : null
  const [pickTo, setPickTo] = useState(false)

  const click = (k) => {
    if (!pickTo || k <= search.from) { setSearch((s) => ({ ...s, from: k, to: iso(addDays(parseIso(k), 1)), assumed: without(s.assumed, 'dates') })); setPickTo(true) }
    else { setSearch((s) => ({ ...s, to: k, assumed: without(s.assumed, 'dates') })); setPickTo(false) }
  }
  const first = (parseIso(days[0]).getDay() + 6) % 7
  return (
    <div className="dates">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="dow">{t(d)}</div>)}
      {days.map((k, idx) => {
        const dt = parseIso(k)
        const newMonth = idx === 0 || dt.getMonth() !== parseIso(days[idx - 1]).getMonth()
        const offset = idx === 0 ? first : (dt.getDay() + 6) % 7
        const price = prices[k]
        const cls = ['day', k === search.from || k === search.to ? 'sel' : (k > search.from && k < search.to ? 'in' : ''), price && price === low ? 'low' : ''].join(' ')
        return (
          <Fragment key={k}>
          {newMonth && <>
            <div className="month" style={{ gridColumn: '1 / -1' }}>{dt.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</div>
            {Array.from({ length: offset }, (_, i) => <span key={`b${i}`} />)}
          </>}
          <button type="button" className={cls} data-d={k} onClick={() => click(k)} aria-label={`${fmtDay(k)}${price ? t(', from €{price} a day', { price }) : ''}`}>
            {parseIso(k).getDate()}<small>{price ? `€${Math.round(price)}` : '·'}</small>
          </button>
          </Fragment>
        )
      })}
    </div>
  )
}

const without = (set, k) => { const n = new Set(set); n.delete(k); return n }

function Chip({ cls = '', k, children, onRemove, assumed }) {
  return (
    <span className={`pchip ${assumed ? 'assumed' : ''} ${cls}`}>
      {assumed && <span className="as">{t('assumed')}</span>}
      {k && <span className="k">{t(k)}</span>}
      {children}
      {onRemove && <button type="button" onClick={onRemove} aria-label={t('Remove')}>×</button>}
    </span>
  )
}

// Where the trip goes (optional): one of the known cities, or nothing. Typing a name that isn't in
// the list leaves it unset. It also fills in from the text box ("… to Innsbruck").
function Destination({ value, onChange }) {
  const [typed, setTyped] = useState(t(cityName(value)))
  useEffect(() => { setTyped(t(cityName(value))) }, [value])
  const pick = (v) => {
    setTyped(v)
    const id = destinationId(v) || Object.keys(CITIES).find((k) => t(CITIES[k].name).toLowerCase() === v.trim().toLowerCase()) || null
    if (id !== value && (id || !v.trim())) onChange(id)
  }
  return (
    <Chip k="Going to" onRemove={value ? () => { setTyped(''); onChange(null) } : undefined}>
      <input list="destinations" value={typed} placeholder={t('optional')} onChange={(e) => pick(e.target.value)} aria-label={t('Destination')} />
      <datalist id="destinations">{Object.values(CITIES).map((c) => <option key={c.name} value={t(c.name)} />)}</datalist>
    </Chip>
  )
}

export default function Search({ text, onText, search, setSearch, want, setWant, trip, resolved, onAdd, onRemove, onFind, loc, locError, edit, docked, onDock, onAsk }) {
  useLang()
  // The search line is the assistant's speech bubble. Once the person chooses things by hand
  // (packing, the car, the calendar, the drawing) it shrinks into the dock in the top right. The
  // area keeps its height while docked, so nothing under the pointer moves.
  const areaRef = useRef(null)
  const [areaH, setAreaH] = useState(null)
  useEffect(() => { if (!docked) setAreaH(null) }, [docked])
  const dock = () => { if (docked) return; setAreaH(areaRef.current?.offsetHeight || null); onDock?.() }
  const dockOnChoice = (e) => { if (e.target.closest('button, input, select, svg')) dock() }
  const n = needs(trip)
  const A = (k) => search.assumed.has(k)
  const setField = (field, assumedKey) => (e) => {
    const v = e.target.value
    setSearch((s) => {
      const next = { ...s, [field]: v, assumed: without(s.assumed, assumedKey) }
      if (field === 'from' && next.to <= v) next.to = iso(addDays(parseIso(v), 1))
      if (field === 'to' && v <= s.from) next.to = s.to
      return next
    })
  }
  const off = (k, v = false) => () => setWant((w) => ({ ...w, [k]: v }))

  // The car shown here is the selected live Sixt offer (see trip/liveCar.js); the built-in list is the fallback.
  const live = useLiveCar(loc, search, trip, want, resolved)
  const shown = live.resolved

  const cs = constraints(trip, want)
  const apiArgs = loc ? offerArgs({ loc, from: search.from, to: search.to, time: search.time, filters: toFilters(cs, want.cheapest) }) : null
  const clientSide = cs.filter((c) => c.client).map((c) => c.label)

  return (
    <section className="s-search">
      <div className="hero">
        <div className="eyebrow">{t('Car rental')}</div>
        <h1>{t('Say where and when. Show us who’s coming.')}</h1>
        <p className="lede">{t('Type it the way you’d text a friend, then pack the car below. We turn both into a live search you can tweak.')}</p>
      </div>

      <div ref={areaRef} className={`ask-area ${docked ? 'docked' : ''}`} style={docked && areaH ? { minHeight: areaH } : undefined}>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); onFind() }} autoComplete="off">
        <div className="ask-bubble" aria-hidden={docked || undefined}>
          <div className="ask-row">
            <span className="ask-icon"><Spark /></span>
            <input value={text} onChange={(e) => onText(e.target.value)} tabIndex={docked ? -1 : undefined} aria-label={t('Describe your trip')} placeholder={t('SUV at Munich Airport next weekend for 4 people')} />
            <button className="btn" type="submit" tabIndex={docked ? -1 : undefined}>{t('Find cars')} <span aria-hidden="true">→</span></button>
          </div>
        </div>
        <div className="parsed" aria-live="polite">
          <Chip k="Where" assumed={A('place')}>
            <input list="places" value={search.place} onChange={setField('place', 'place')} aria-label={t('Pickup and return place')} />
            <datalist id="places">{PLACES.map((p) => <option key={p} value={t(p)} />)}</datalist>
          </Chip>
          <Destination value={trip.to} onChange={(id) => edit({ to: id })} />
          <Chip k="From" assumed={A('dates')}><input type="date" value={search.from} onChange={setField('from', 'dates')} aria-label={t('Pickup date')} /></Chip>
          <Chip k="To" assumed={A('dates')}><input type="date" value={search.to} onChange={setField('to', 'dates')} aria-label={t('Return date')} /></Chip>
          <Chip k="At" assumed={A('time')}><input type="time" step="1800" value={search.time} onChange={setField('time', 'time')} aria-label={t('Time')} /></Chip>
          <Chip cls="fixed"><b>{plural(n.pax, '1 person', '{n} people')}</b><span className="k">· {t('{n}+ bags', { n: n.bags })}</span></Chip>
          {want.group && <Chip onRemove={off('group', '')}><b>{t(GROUP_LABEL[want.group])}</b></Chip>}
          {want.electric && <Chip onRemove={off('electric')}><b>{t('Electric')}</b></Chip>}
          {want.noEv && <Chip onRemove={off('noEv')}><b>{t('Not electric')}</b></Chip>}
          {want.hybrid && <Chip onRemove={off('hybrid')}><b>{t('Hybrid')}</b></Chip>}
          {want.trans && <Chip onRemove={off('trans', '')}><b>{want.trans === 'manual' ? t('Manual') : t('Automatic')}</b></Chip>}
          {want.cheapest && <Chip onRemove={off('cheapest')}><b>{t('Cheapest first')}</b></Chip>}
          {search.assumed.size > 0 && <span className="legend">{t('Dashed chips weren’t in your message, so we filled in a default. Tap to change.')}</span>}
        </div>
        {docked && (
          <div className="docked-hint">
            <button type="button" className="link" onClick={onAsk}><Spark /> {t('Prefer to just describe your trip?')}</button>
            <button className="btn" type="submit">{t('Find cars')} <span aria-hidden="true">→</span></button>
          </div>
        )}
      </form>
      {!docked && (
        <div className="examples"><span>{t('Try:')}</span>
          {EXAMPLES.map(([label, q]) => <button key={label} type="button" className="ex" onClick={() => onText(t(q))}>{t(label)}</button>)}
        </div>
      )}
      </div>

      <div className="search-grid" onClickCapture={dockOnChoice} onDropCapture={dock}>
        <div className="pair">
        <div className="stage">
          <div className="stage-head">
            <div>
              <div className="eyebrow">{t('Your car, seen from above')}</div>
              <div className="stage-title">{shown.roofBox ? t('{car} + roof box', { car: t(shown.car.name) }) : t(shown.car.name)}</div>
            </div>
            <div className={`fit-pill ${shown.fit.ok ? 'ok' : 'bad'}`}>{shown.fit.ok ? t('Everything fits') : shown.fit.problems[0]}</div>
          </div>
          <Scene trip={trip} resolved={shown} onAdd={onAdd} onRemove={onRemove} />
          <p className="hint">{t('Drag items into the car or use + and −. Click anything in the car to take it out.')}</p>
        </div>

        <div className="panel-box party-panel">
          <h3>{t('Who and what is coming')}</h3>
          <PackingTray trip={trip} onAdd={onAdd} onRemove={onRemove} />
          <p className="note">{n.bags ? t('We’ll look for cars with {pax}+ seats and room for {bags}+ bags.', { pax: n.pax, bags: n.bags }) : t('We’ll look for cars with {pax}+ seats.', { pax: n.pax })}</p>
        </div>
        </div>

        <div className="pair stacked">
        <div className="panel-box">
          <h3>{t('Prices by pickup day')} <span className="note">{t('· cheapest car, per day')}</span></h3>
          <Calendar search={search} setSearch={setSearch} loc={loc} pax={n.pax} />
        </div>
        <div className="panel-box">
          <h3>{t('Pickup & return')}</h3>
          {loc?.lat != null ? (
            <iframe
              className="map" title={t('Map of {title}', { title: loc.title })} loading="lazy"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${loc.lng - 0.03}%2C${loc.lat - 0.017}%2C${loc.lng + 0.03}%2C${loc.lat + 0.017}&layer=mapnik&marker=${loc.lat}%2C${loc.lng}`}
            />
          ) : <div className="map map-empty">{locError ? '' : t('Finding the branch…')}</div>}
          <p className="note">
            {locError ? <span className="bad-text">{locError}</span> : loc ? <><b>{loc.title}</b>{loc.address ? ` · ${loc.address}` : ''}<br />{hoursNote(loc)}{hoursNote(loc) ? ' · ' : ''}{t('Same branch for return')}</> : t('Looking up the nearest Sixt branch…')}
          </p>
        </div>
        </div>
      </div>

      <div onClickCapture={dockOnChoice}>
        <TripView trip={trip} live={live} days={dayCount(search.from, search.to)} onEdit={edit} />
      </div>

      <details className="api"><summary>{t('Show the GetOffers call this search makes')}</summary>
        <pre>{apiArgs ? `GetOffers ${JSON.stringify(apiArgs, null, 2)}${clientSide.length ? `\n\n${t('// Done in the app after the call (GetOffers has no option for it):')}\n// ${clientSide.join(', ')}` : ''}` : t('Waiting for the branch to be resolved (SuggestLocations, then SelectLocation).')}</pre>
      </details>
      <p className="foot"><Info /> {t('Cars, prices and availability come live from the Sixt MCP stage server.')}</p>
    </section>
  )
}
