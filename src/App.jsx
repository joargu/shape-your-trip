import { useEffect, useMemo, useState } from 'react'
import { initialTrip, applyPatch, withChildren } from './trip/tripModel.js'
import { resolveTrip } from './trip/engine.js'
import { DEFAULT_SEAT } from './trip/childSeats.js'
import { destinationInText } from './trip/destination.js'
import AssistantDock from './components/Assistant.jsx'
import { resolveLocation } from './api/sixt.js'
import { parse, defaultPlace } from './search/parse.js'
import { t, useLang, setLang, getLang } from './i18n.js'
import Search from './screens/Search.jsx'
import Cars from './screens/Cars.jsx'
import Review from './screens/Review.jsx'
import './flow.css'

export const PROJECT_NAME = 'Tailor Your Trip'

const initial = parse('', new Date(), getLang())
const STEPS = [['search', 'Search'], ['cars', 'Choose car'], ['review', 'Review & book']]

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
  // Trip assistant: docked once the person starts choosing by hand; note = a message popping out of the dock.
  const [docked, setDocked] = useState(false)
  const [note, setNote] = useState(null)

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
        const dest = destinationInText(text) // "… to Innsbruck"; left as it is when none is named
        if (dest) patch.to = dest
        return applyPatch(tr, patch)
      })
    }, 350)
    return () => clearTimeout(t)
  }, [text])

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
  // Tapping the dock: reopen a closed message, else back to the search line as a speech bubble.
  const openAssistant = () => {
    if (note && !note.open) { setNote((n) => ({ ...n, open: true })); return }
    if (screen !== 'search') go('search')
    setDocked(false)
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      document.querySelector('.ask-row input')?.focus({ preventScroll: true })
    })
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="eyebrow">{t('Concept prototype')}</span>
          <h1>{PROJECT_NAME}</h1>
        </div>
        <LangToggle lang={lang} />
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

      <AssistantDock show={screen !== 'done' && (screen !== 'search' || docked)} note={note} onOpen={openAssistant} onClose={() => setNote((n) => n && { ...n, open: false })} />

      {screen === 'search' && (
        <Search
          text={text} onText={setText} search={search} setSearch={setSearch} want={want} setWant={setWant}
          trip={trip} resolved={resolved} onAdd={onAdd} onRemove={onRemove} onFind={() => go('cars')}
          loc={loc} locError={locError} edit={edit} docked={docked} onDock={() => setDocked(true)} onAsk={openAssistant}
        />
      )}
      {screen === 'cars' && (
        <Cars notice={notice} onDismiss={() => setNotice('')} search={search} trip={trip} want={want} setWant={setWant} onEdit={() => go('search')} onPick={(o) => { setNotice(''); setOffer(o); setScreen('review'); window.scrollTo(0, 0) }} />
      )}
      {screen === 'review' && offer && (
        <Review key={offer.offer_id} offer={offer} search={search} trip={trip} want={want} loc={loc} onTrip={edit} onNote={setNote} onBack={() => go('cars')} onExpired={() => { setOffer(null); setNotice(t('Your booking session expired, so the price is no longer held. Please choose your car again.')); setScreen('cars'); window.scrollTo(0, 0) }} onDone={(d) => { setDone(d); setScreen('done'); window.scrollTo(0, 0) }} />
      )}
      {screen === 'done' && done && <Done data={done} onRestart={restart} />}
    </div>
  )
}
