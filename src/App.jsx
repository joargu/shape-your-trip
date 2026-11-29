import { useEffect, useMemo, useState } from 'react'
import { initialTrip, applyPatch, withChildren } from './trip/tripModel.js'
import { resolveTrip } from './trip/engine.js'
import { DEFAULT_SEAT } from './trip/childSeats.js'
import { resolveLocation } from './api/sixt.js'
import { parse, defaultPlace, parseIso } from './search/parse.js'
import { t, useLang, setLang, getLang } from './i18n.js'
import Search from './screens/Search.jsx'
import Cars from './screens/Cars.jsx'
import Review from './screens/Review.jsx'
import AskDock from './components/AskDock.jsx'
import './flow.css'

export const PROJECT_NAME = 'Tailor Your Trip'

const initial = parse('', new Date(), getLang())
const STEPS = [['search', 'Search'], ['cars', 'Choose car'], ['review', 'Review & book']]

// Winter or summer for a place and a date: Nov–Mar in the northern hemisphere, May–Sep in the southern.
function seasonFor(from, lat) {
  const m = parseIso(from).getMonth()
  const south = lat != null && lat < 0
  const winter = south ? m >= 4 && m <= 8 : m >= 10 || m <= 2
  return winter ? 'winter' : 'summer'
}

const Sun = () => <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
const Flake = () => <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" /></svg>

function SeasonToggle({ season, onChange }) {
  return (
    <div className="lang season" data-lang={season === 'winter' ? 'de' : 'en'} role="group" aria-label={t('Season')}>
      <button type="button" aria-pressed={season === 'summer'} aria-label={t('Summer')} title={t('Summer')} onClick={() => onChange('summer')}><Sun /></button>
      <button type="button" aria-pressed={season === 'winter'} aria-label={t('Winter')} title={t('Winter')} onClick={() => onChange('winter')}><Flake /></button>
    </div>
  )
}

// The Sixt logo. Drop the official file at public/sixt-logo.svg; until then a plain wordmark is shown.
function Logo() {
  const [bad, setBad] = useState(false)
  if (bad) return <span className="wordmark" aria-label="Sixt">SIXT</span>
  return <img src={`${import.meta.env.BASE_URL}sixt-logo.svg`} alt="Sixt" height="42" onError={() => setBad(true)} />
}

function LangToggle({ lang }) {
  return (
    <div className="lang" data-lang={lang} role="group" aria-label={t('Language')}>
      {[['en', 'EN'], ['de', 'DE']].map(([id, label]) => (
        <button key={id} type="button" aria-pressed={lang === id} onClick={() => setLang(id)}>{label}</button>
      ))}
    </div>
  )
}

function Done({ data, onRestart }) {
  const { result, sum, offer } = data
  const ref = Object.entries(result || {}).find(([k, v]) => /reserv|confirmation|booking_ref/i.test(k) && ['string', 'number'].includes(typeof v))?.[1]
  return (
    <section className="done-card">
      <div className="tick" aria-hidden="true">✓</div>
      <h2>{t('You’re booked')}</h2>
      {ref && <div className="resno">{ref}</div>}
      <p className="note">
        {t('{title} at {place}, {when}.', { title: offer.title, place: sum.pickup_location, when: sum.pickup_at?.slice(0, 16) })}<br />
        {t('Total {total}, paid at pickup.', { total: sum.total_price })}
      </p>
      <button type="button" className="btn ghost" onClick={onRestart}>{t('Start a new search')}</button>
    </section>
  )
}

export default function App() {
  const lang = useLang()
  const [screen, setScreen] = useState('search')
  const [trip, setTrip] = useState(initialTrip)
  const [text, setText] = useState('')
  const [search, setSearch] = useState({ place: initial.place, from: initial.from, to: initial.to, time: initial.time, assumed: initial.assumed })
  const [want, setWant] = useState(initial.want)
  const [offer, setOffer] = useState(null)
  const [done, setDone] = useState(null)
  const [loc, setLoc] = useState(null)
  const [locError, setLocError] = useState('')
  const [notice, setNotice] = useState('')
  const [season, setSeason] = useState('summer')

  const resolved = useMemo(() => resolveTrip(trip), [trip, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  // Typing in the box fills in the search, the filters and the party. Only what was said is changed.
  useEffect(() => {
    if (!text.trim()) return undefined
    const t = setTimeout(() => {
      const p = parse(text)
      setSearch({ place: p.place, from: p.from, to: p.to, time: p.time, assumed: p.assumed })
      setWant(p.want)
      const { adults, childCount, large, skis, dog } = p.party
      setTrip((tr) => {
        const patch = {}
        if (adults != null) { patch.adults = Math.min(8, adults); patch.children = withChildren(tr, childCount || 0) }
        if (large != null) patch.luggage = { large, carry: 0 }
        if (skis != null) patch.skis = skis
        if (dog) patch.dog = true
        patch.prefs = p.prefs
        return applyPatch(tr, patch)
      })
    }, 350)
    return () => clearTimeout(t)
  }, [text])

  // The season follows the place and the dates once they are known (not while they are only defaults).
  // Clicking the toggle overrides it until the place or the dates change again.
  const datesAssumed = search.assumed.has('dates')
  useEffect(() => {
    if (datesAssumed && trip.skis === 0) { setSeason('summer'); return }
    setSeason(trip.skis > 0 && datesAssumed ? 'winter' : seasonFor(search.from, loc?.lat))
  }, [search.from, datesAssumed, loc?.lat, trip.skis > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  // Switching language: the default place follows (only if the person didn't name one) and the typed text is re-read.
  useEffect(() => {
    setSearch((s) => (s.assumed.has('place') ? { ...s, place: defaultPlace(lang) } : s))
  }, [lang])

  // Find the Sixt branch for the place in the chips (drives the map, the calendar and the search).
  useEffect(() => {
    let alive = true
    setLocError('')
    const t = setTimeout(() => {
      resolveLocation(search.place)
        .then((l) => { if (alive) setLoc(l) })
        .catch((e) => { if (alive) { setLoc(null); setLocError(e.message) } })
    }, 450)
    return () => { alive = false; clearTimeout(t) }
  }, [search.place])

  const edit = (patch) => setTrip((t) => applyPatch(t, patch))
  // seat: for a child, its age group (see trip/childSeats.js); without one it's 15 months – 7 years.
  const onAdd = (kind, seat) => setTrip((t) => {
    if (kind === 'adult') return applyPatch(t, { adults: Math.min(8, t.adults + 1) })
    if (kind === 'child') return applyPatch(t, { children: [...t.children, { seat: typeof seat === 'string' ? seat : DEFAULT_SEAT }] })
    if (kind === 'large') return applyPatch(t, { luggage: { large: t.luggage.large + 1 } })
    if (kind === 'carry') return applyPatch(t, { luggage: { carry: t.luggage.carry + 1 } })
    if (kind === 'skis') return applyPatch(t, { skis: Math.min(6, t.skis + 1) })
    if (kind === 'dog') return applyPatch(t, { dog: true })
    return t
  })
  const onRemove = (kind, idx) => setTrip((t) => {
    if (kind === 'adult') return applyPatch(t, { adults: Math.max(1, t.adults - 1) })
    if (kind === 'child') return applyPatch(t, { children: t.children.filter((_, i) => i !== (idx ?? t.children.length - 1)) })
    if (kind === 'large') return applyPatch(t, { luggage: { large: Math.max(0, t.luggage.large - 1) } })
    if (kind === 'carry') return applyPatch(t, { luggage: { carry: Math.max(0, t.luggage.carry - 1) } })
    if (kind === 'skis') return applyPatch(t, { skis: Math.max(0, t.skis - 1) })
    if (kind === 'dog') return applyPatch(t, { dog: false })
    return t
  })

  const go = (s) => { if (s === 'review' && !offer) s = 'cars'; setScreen(s); window.scrollTo(0, 0) }
  const restart = () => { setOffer(null); setDone(null); go('search') }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <h1 className="logo"><Logo /></h1>
          <span className="tagline">{t('Rent your car')}</span>
        </div>
        <div className="toggles">
          <SeasonToggle season={season} onChange={setSeason} />
          <LangToggle lang={lang} />
        </div>
        {screen !== 'done' && (
          <ol className="steps">
            {STEPS.map(([id, label], i) => (
              <li key={id}>
                <button type="button" aria-current={screen === id ? 'step' : undefined} disabled={id === 'review' && !offer} onClick={() => go(id)}>
                  <span className="n">{i + 1}</span><span className="lbl">{t(label)}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </header>

      {screen === 'search' && (
        <Search
          text={text} onText={setText} search={search} setSearch={setSearch} want={want} setWant={setWant}
          trip={trip} resolved={resolved} onAdd={onAdd} onRemove={onRemove} onFind={() => go('cars')}
          loc={loc} locError={locError} edit={edit}
        />
      )}
      {screen === 'cars' && (
        <Cars onAdd={onAdd} onRemove={onRemove} season={season} loc={loc} resolved={resolved} onEditTrip={edit} notice={notice} onDismiss={() => setNotice('')} search={search} trip={trip} want={want} setWant={setWant} onEdit={() => go('search')} onPick={(o) => { setNotice(''); setOffer(o); setScreen('review'); window.scrollTo(0, 0) }} />
      )}
      {screen === 'review' && offer && (
        <Review key={offer.offer_id} offer={offer} search={search} trip={trip} want={want} onBack={() => go('cars')} onExpired={() => { setOffer(null); setNotice(t('Your booking session expired, so the price is no longer held. Please choose your car again.')); setScreen('cars'); window.scrollTo(0, 0) }} onDone={(d) => { setDone(d); setScreen('done'); window.scrollTo(0, 0) }} />
      )}
      {screen === 'done' && done && <Done data={done} onRestart={restart} />}
      <AskDock text={text} onText={setText} screen={screen} trip={trip} search={search} want={want} />
    </div>
  )
}
