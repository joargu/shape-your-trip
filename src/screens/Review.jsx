import { useEffect, useRef, useState } from 'react'
import CarImage from '../components/CarImage.jsx'
import { Chevron, Spark } from '../components/Icons.jsx'
import {
  money, parsePriceLabel, createBooking, loadOptions, getSummary,
  setMileage, setProtection, setAddon, setAddons, setDriver, confirmBooking, isExpiry,
} from '../api/sixt.js'
import { parseIso } from '../search/parse.js'
import { t, plural, useLang, eur, niceDate } from '../i18n.js'
import { childrenBySeat, seatKindOf, seatPlan, groupOf } from '../trip/childSeats.js'
import { tripReason } from '../trip/destination.js'

const nice = (s) => niceDate(parseIso(s))
// Mileage prices are differences to the default plan, so they can be negative: "-1.19 EUR one-time".
function deltaLabel(label) {
  const m = /(-)?\s*([\d.,]+)\s*EUR\s*(one-time|einmalig|\/\s*day|\/\s*tag)?/i.exec(label || '')
  if (!m) return label || ''
  return `${m[1] ? '−' : '+'}${eur(parseFloat(m[2].replace(',', '.')))}${/day|tag/i.test(m[3] || '') ? t('/day') : t(' once')}`
}
// Extras grouped by what they are for, in this order; inside a group, in the order listed here.
// Codes are Sixt's (checked at Munich Airport): BS baby seat, CS child seat, BO booster,
// VB pet pass, NG GPS/CarPlay, CM comfort features (parking aid, Bluetooth), TR trailer coupling,
// AD additional driver, M1 priority service, C2 terminal drop-off, FF refuelling, SR ski rack,
// SC snow chains, S5 / S4 cancellation options, UF cross-border driving. Protection items are
// recognised by is_protection. Anything unknown lands in "More".
const EXTRA_GROUPS = [
  { id: 'family', title: 'Children & pets', codes: ['BS', 'CS', 'BO', 'VB'] },
  { id: 'car', title: 'Car features', codes: ['NG', 'CM', 'TR'] },
  { id: 'comfort', title: 'Comfort', codes: ['AD', 'M1', 'C2', 'FF'] },
  { id: 'winter', title: 'Winter', codes: ['SR', 'SC'] },
  { id: 'cover', title: 'Individual protection', codes: ['LD', 'TG', 'BQ', 'BC', 'BE', 'BF'], test: (a) => a.is_protection },
  { id: 'flex', title: 'Flexibility', codes: ['S5', 'S4', 'UF'] },
]
const KIDS = ['CS', 'BS', 'BO']
function groupExtras(addons) {
  const left = new Set(addons.map((a) => a.charge_code))
  const out = EXTRA_GROUPS.map((g) => {
    const items = addons.filter((a) => (g.codes.includes(a.charge_code) || (g.test && g.test(a))) && left.has(a.charge_code))
    items.forEach((a) => left.delete(a.charge_code))
    // fixed order: as listed in the group, else the order Sixt first sent them in (never the order of the latest response)
    const rank = (a) => (g.codes.includes(a.charge_code) ? g.codes.indexOf(a.charge_code) : 100 + (a.ord ?? 0))
    items.sort((x, y) => rank(x) - rank(y))
    return { ...g, items }
  })
  const more = addons.filter((a) => left.has(a.charge_code)).sort((x, y) => (x.ord ?? 0) - (y.ord ?? 0))
  if (more.length) out.push({ id: 'more', title: 'More', items: more })
  return out.filter((g) => g.items.length)
}
const qtyOf = (a) => a.quantity ?? (a.is_selected ? 1 : 0)
const NO_PROTECTION = '999999'
const EMPTY_DRIVER = { first: '', last: '', email: '', phone: '', birth: '' }

// Terms come as markdown links; render them as plain links.
function Md({ text }) {
  const parts = []
  let last = 0
  for (const m of text.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)) {
    parts.push(text.slice(last, m.index))
    parts.push(<a key={m.index} href={m[2].startsWith('/') ? `https://www.sixt.com${m[2]}` : m[2]} target="_blank" rel="noreferrer">{m[1]}</a>)
    last = m.index + m[0].length
  }
  parts.push(text.slice(last))
  return <>{parts}</>
}

function Section({ title, cur, open, onToggle, children }) {
  return (
    <div className="sec" data-open={open}>
      <button type="button" onClick={onToggle} aria-expanded={open}>
        <div><h3>{title}</h3><div className="cur">{cur}</div></div>
        <span className="chev"><Chevron /></span>
      </button>
      {open && <div className="body">{children}</div>}
    </div>
  )
}

function Opt({ type, name, checked, onChange, title, desc, price, tag, disabled }) {
  return (
    <label className={`opt ${checked ? 'on' : ''}`}>
      <input type={type} name={name} checked={checked} onChange={onChange} disabled={disabled} />
      <div><div className="t">{title}{tag && <span className="tag">{tag}</span>}</div>{desc && <div className="d">{desc}</div>}</div>
      <div className="p">{price}</div>
    </label>
  )
}

// "Your booking overview": what is always included, then what was chosen, by category with prices.
function Overview({ mile, prot, protId, addons, info, days, why }) {
  const std = [t('Liability insurance'), t('24/7 roadside assistance'), t('Winter-ready tyres')]
  const extra = mile?.extra_mileage_cost ? parsePriceLabel(mile.extra_mileage_cost).amount : null
  const km = !mile ? null : extra != null
    ? t('{km} included, then {price} for each additional km', { km: mile.title, price: eur(extra) })
    : [mile.title, mile.description].filter(Boolean).join(' · ')
  const picked = addons.filter((a) => qtyOf(a) > 0).map((a) => ({ ...a, ord: info[a.charge_code]?.ord, is_protection: a.is_protection || info[a.charge_code]?.is_protection }))
  const signed = (v) => `${v < 0 ? '−' : '+'}${eur(Math.abs(v))}`
  const nameOf = (a) => info[a.charge_code]?.title || a.title || a.name
  const flex = picked.find((a) => /flex|cancel|kündig|storn/i.test(nameOf(a)))

  // price of one chosen thing for the whole rental
  const priced = (text, unit, per, qty = 1, sub = '') => {
    const total = unit * qty * (per === 'day' ? days : 1)
    return { text: `${qty > 1 ? `${qty}× ` : ''}${text}`, sub, unit, total, per }
  }
  const cats = []
  // A mileage plan that costs extra (e.g. unlimited km) is a paid choice, not a standard line.
  const milePrice = mile?.price_label ? parsePriceLabel(mile.price_label) : null
  const milePaid = !!milePrice && /\d/.test(mile.price_label) && milePrice.amount !== 0
  if (milePaid) {
    const neg = /^\s*-/.test(mile.price_label)
    cats.push({ id: 'mile', title: 'Mileage', items: [priced(mile.title, (neg ? -1 : 1) * milePrice.amount, milePrice.per, 1, mile.description || '')] })
  }
  if (prot && protId !== NO_PROTECTION) {
    const it = priced(prot.name, prot.price || 0, 'day', 1, '')
    it.sub = [...(prot.features || []), prot.deductible_text].filter(Boolean).join(' · ')
    cats.push({ id: 'prot', title: 'Protection', items: [it] })
  }
  // all chosen extras in one block, in the same fixed order as the Extras section
  const chosen = groupExtras(picked).flatMap((g) => g.items)
  if (chosen.length) {
    cats.push({
      id: 'extras', title: 'Extras',
      items: chosen.map((a) => {
        // the live label of a selected extra is the price actually charged; fall back to the first-seen one
        const pr = parsePriceLabel(a.price_label || info[a.charge_code]?.price_label)
        return priced(nameOf(a), pr.amount, pr.per, qtyOf(a), why?.(a) || '')
      }),
    })
  }
  const sum = (items) => items.reduce((x, i) => x + i.total, 0)

  return (
    <div className="overview">
      <h3>{t('Your booking overview')}</h3>
      <section className="ocat">
        <div className="ohead"><span>{t('Included')}</span><span className="sum">{eur(0)}</span></div>
        <ul>
          {std.map((x) => <li key={x} className="std"><span className="mk">✓</span><span>{x}</span></li>)}
          {km && !milePaid && <li className="std"><span className="mk">✓</span><span>{km}</span></li>}
          {!flex && <li className="std"><span className="mk">✓</span><span>{t('Booking option: Our best price – free cancellation and rebooking within 24 hours.')}</span></li>}
        </ul>
      </section>
      {cats.map((c) => (
        <section key={c.id} className="ocat">
          <div className="ohead"><span>{t(c.title)}</span><span className="sum">{signed(sum(c.items))}</span></div>
          <ul>
            {c.items.map((i, k) => (
              <li key={k} className="pick">
                <span className="mk">+</span>
                <span className="otx">{i.text}<small>{i.sub}</small></span>
                <span className="op">{i.total ? signed(i.total) : t('Included')}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Extra({ a, info, qty, busy, suggested, onQty }) {
  const max = info.max_quantity || 1
  const pr = parsePriceLabel(info.price_label)
  const price = `+${eur(pr.amount)}${pr.per === 'day' ? t('/day') : t(' once')}`
  const on = qty > 0
  const body = (
    <>
      <div>
        <div className="t">{info.title}{suggested && <span className="tag">{suggested}</span>}</div>
        {info.description && <div className="d">{info.description}</div>}
      </div>
      <div className="p">
        {price}
        {max > 1 && on && <small className="each">{t('{n}× selected', { n: qty })}</small>}
      </div>
    </>
  )
  if (max === 1) {
    return (
      <label className={`opt ${on ? 'on' : ''}`}>
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => onQty(e.target.checked ? 1 : 0)} />
        {body}
      </label>
    )
  }
  // More than one allowed: clicking the card adds one, the stepper sets the number.
  return (
    <div className={`opt multi ${on ? 'on' : ''}`} onClick={() => { if (!busy && !on) onQty(1) }} role="group" aria-label={info.title}>
      {body}
      <div className="qty" onClick={(e) => e.stopPropagation()}>
        <button type="button" disabled={busy || qty <= 0} onClick={() => onQty(qty - 1)} aria-label={t('Remove {item}', { item: info.title })}>−</button>
        <span>{qty}</span>
        <button type="button" disabled={busy || qty >= max} onClick={() => onQty(qty + 1)} aria-label={t('Add {item}', { item: info.title })}>+</button>
      </div>
    </div>
  )
}

// onTrip: saves answers that should outlast this booking (e.g. bringing your own child seats).
export default function Review({ offer, search, trip, want, loc, onTrip, onBack, onDone, onExpired }) {
  const lang = useLang()
  const langRef = useRef(lang)
  const [cur, setCur] = useState(offer)
  const [st, setSt] = useState({ phase: 'loading', mileage: [], packages: [], addons: [], summary: null, total: null, busy: false, error: '' })
  const [open, setOpen] = useState({ mileage: false, protect: false, extras: false, driver: true })
  const [driver, setDriverState] = useState(EMPTY_DRIVER)
  const [toast, setToast] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [now, setNow] = useState(Date.now())
  const idRef = useRef(null)
  const holdEnd = useRef(0)
  const started = useRef(null)
  const recovering = useRef(false)
  const choices = useRef({ mileage: null, protection: null, addons: {}, driver: null })
  const curRef = useRef(offer)
  const bumpRef = useRef(null)
  const info = useRef({}) // first-seen texts per extra: a selected extra comes back without its description
  // Child seats added for the children ([{ code, qty, kind }]) and whether the question about them was answered.
  const [seats, setSeats] = useState([])
  const [seatsKept, setSeatsKept] = useState(false)

  const say = (msg) => { setToast(msg); clearTimeout(say.t); say.t = setTimeout(() => setToast(''), 5200) }
  const days = Math.max(1, Math.round((parseIso(search.to) - parseIso(search.from)) / 864e5))

  const remember = (list) => { for (const a of list || []) { const i = info.current[a.charge_code] ||= { ord: Object.keys(info.current).length }; i.title ||= a.title || a.name; i.description ||= a.description; i.price_label ||= a.price_label; i.max_quantity ||= a.max_quantity; i.is_protection ||= a.is_protection } }
  const apply = (r) => { remember(r.addons); setSt((s) => ({
    ...s,
    mileage: r.mileage_plans ?? s.mileage, packages: r.packages ?? s.packages, addons: r.addons ?? s.addons,
    total: money(r.total_price) ?? s.total,
  })) }

  async function start(o) {
    const b = await createBooking(o)
    idRef.current = b.booking_id
    holdEnd.current = Date.now() + 59 * 60e3
    let opts = await loadOptions(b.booking_id)
    remember(opts.addons)
    // Children on board: add their seats right away (unless they bring their own). Asked about below.
    const plan = trip.ownSeats ? [] : seatPlan(opts.addons, trip.children)
    if (plan.length) {
      try {
        const r = await setAddons(b.booking_id, plan)
        remember(r.addons)
        opts = { ...opts, addons: r.addons ?? opts.addons }
        for (const x of plan) choices.current.addons[x.code] = x.qty
        setSeats(plan)
      } catch (e) { if (isExpiry(e)) throw e /* otherwise leave them out; they can still be added in Extras */ }
    }
    const summary = await getSummary(b.booking_id)
    setSt((s) => ({ ...s, ...opts, summary, total: money(summary.total_price) ?? money(b.total_price), phase: 'ready', busy: false, error: '' }))
  }

  // The draft or the held price ran out: back to choosing a car, with a note on why.
  function expire() {
    if (recovering.current) return
    recovering.current = true
    onExpired()
  }

  useEffect(() => {
    if (started.current === offer.offer_id) return
    started.current = offer.offer_id
    start(offer).catch((e) => setSt((s) => ({ ...s, phase: 'error', error: e.message })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.offer_id])

  // Language switched while reviewing: fetch the option texts again in the new language.
  useEffect(() => {
    if (langRef.current === lang) return
    langRef.current = lang
    if (!idRef.current) return
    info.current = {}
    ;(async () => {
      try {
        const opts = await loadOptions(idRef.current)
        remember(opts.addons)
        const summary = await getSummary(idRef.current)
        setSt((s) => ({ ...s, ...opts, summary }))
      } catch { /* keep the old texts */ }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang])

  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now())
      if (holdEnd.current && Date.now() > holdEnd.current && !recovering.current) expire()
    }, 1000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Runs one change against the draft. If the draft has expired, go back to choosing a car.
  async function act(op, remember) {
    setSt((s) => ({ ...s, busy: true }))
    try {
      try {
        const r = await op(idRef.current)
        remember?.()
        apply(r)
        const summary = await getSummary(idRef.current)
        setSt((s) => ({ ...s, summary, total: money(summary.total_price) ?? s.total }))
      } catch (e) {
        if (!isExpiry(e)) throw e
        expire()
        return
      }
      bumpRef.current?.classList.remove('bump'); void bumpRef.current?.offsetWidth; bumpRef.current?.classList.add('bump')
    } catch (e) { say(t('That didn’t work: {error}', { error: e.message })) }
    finally { setSt((s) => ({ ...s, busy: false })) }
  }

  const pickMileage = (plan) => act((id) => setMileage(id, plan), () => { choices.current.mileage = st.mileage.find((m) => m.plan_number === plan)?.title ?? null })
  const pickProtection = (pid) => act((id) => setProtection(id, pid), () => { choices.current.protection = pid })
  const setExtra = (code, qty) => act((id) => setAddon(id, code, qty), () => { choices.current.addons[code] = qty })
  // "Will you be bringing your own seats?" Yes: take the added seats out. Changing your mind adds them again.
  const ownSeats = () => {
    const off = seats.map((x) => ({ ...x, qty: 0 }))
    act((id) => setAddons(id, off), () => { for (const x of off) choices.current.addons[x.code] = 0 })
    onTrip?.({ ownSeats: true }); setSeats([])
  }
  const rentSeats = () => {
    const plan = seatPlan(st.addons.map((a) => ({ ...a, ...info.current[a.charge_code] })), trip.children)
    if (!plan.length) return
    act((id) => setAddons(id, plan), () => { for (const x of plan) choices.current.addons[x.code] = x.qty })
    onTrip?.({ ownSeats: false }); setSeats(plan); setSeatsKept(true)
  }
  const seatTitle = (code) => info.current[code]?.title || code
  // Why an extra is in the booking, for the overview: added for the children, or what the trip points to.
  const whyExtra = (a) => {
    const kind = KIDS.includes(a.charge_code) ? seatKindOf({ ...a, ...info.current[a.charge_code] }) : null
    const n = kind ? childrenBySeat(trip.children)[kind] : 0
    if (n) return `${n > 1 ? t('Added for your {n} children', { n }) : t('Added for your child')} (${t(groupOf(kind).label)})`
    return tripReason(a.charge_code, { trip, search, loc }, t)
  }
  const simulateExpiry = () => { idRef.current = 'expired-draft'; const sel = st.mileage.find((m) => m.is_selected)?.plan_number || '1'; pickMileage(sel) }

  const toggle = (k) => setOpen((o) => ({ ...o, [k]: !o[k] }))
  const field = (k) => ({ value: driver[k], onChange: (e) => setDriverState((d) => ({ ...d, [k]: e.target.value })) })

  async function book() {
    const missing = Object.entries(driver).filter(([, v]) => !v.trim()).map(([k]) => k)
    if (missing.length) { setOpen((o) => ({ ...o, driver: true })); say(t('Add the driver details first, we need them to book.')); return }
    if (!driver.phone.trim().startsWith('+')) { setOpen((o) => ({ ...o, driver: true })); say(t('The phone number needs its country code, for example +49 151 12345678.')); return }
    choices.current.driver = driver
    setSt((s) => ({ ...s, busy: true }))
    try {
      try { await setDriver(idRef.current, driver) } catch (e) { if (isExpiry(e)) { expire(); return } throw e }
      const sum = await getSummary(idRef.current)
      if (sum.missing_driver_fields?.length) throw new Error(t('Still missing: {fields}', { fields: sum.missing_driver_fields.join(', ') }))
      setConfirm({ sum, sms: 'no', accepted: {} })
    } catch (e) { if (isExpiry(e)) expire(); else say(t('Couldn’t prepare the booking: {error}', { error: e.message })) }
    finally { setSt((s) => ({ ...s, busy: false })) }
  }

  async function finish() {
    const { sum, sms, accepted } = confirm
    const smsTerm = sum.terms.find((t) => t.type === (sms === 'yes' ? 'text_message_v2' : 'no_text_message'))
    const ids = [...sum.terms.filter((t) => t.required && accepted[t.consent_id]).map((t) => t.consent_id), ...(smsTerm ? [smsTerm.consent_id] : [])]
    setSt((s) => ({ ...s, busy: true }))
    try {
      const result = await confirmBooking(idRef.current, sum.total_price, ids)
      onDone({ result, sum, offer: curRef.current })
    } catch (e) {
      setConfirm(null)
      if (isExpiry(e)) expire(); else say(t('The booking wasn’t confirmed: {error}', { error: e.message }))
    } finally { setSt((s) => ({ ...s, busy: false })) }
  }

  if (st.phase === 'error') {
    return <section className="s-review"><div className="empty">{t('Couldn’t start the booking: {error}', { error: st.error })}<br /><button type="button" className="btn ghost" onClick={onBack} style={{ marginTop: 10 }}>{t('Back to cars')}</button></div></section>
  }

  const left = Math.max(0, holdEnd.current - now)
  const hold = holdEnd.current ? t('Price held for {time}', { time: `${Math.floor(left / 60e3)}:${String(Math.floor((left % 60e3) / 1e3)).padStart(2, '0')}` }) : ''
  const mile = st.mileage.find((m) => m.is_selected)
  const protId = st.packages.find((p) => p.is_selected)?.id ?? NO_PROTECTION
  const prot = st.packages.find((p) => p.id === protId)
  const extras = st.addons.filter((a) => qtyOf(a) > 0)
  const groups = groupExtras(st.addons.map((a) => ({ ...a, ...Object.fromEntries(Object.entries(info.current[a.charge_code] || {}).filter(([, v]) => v != null)), quantity: qtyOf(a), is_selected: qtyOf(a) > 0 })))
  const breakdown = (st.summary?.price_breakdown || []).filter((g) => g.type !== 'TOTAL')
  const totalLabel = st.summary?.total_price || (st.total != null ? `${st.total.toFixed(2)} EUR` : '')
  const total = money(totalLabel)
  const loading = st.phase === 'loading'

  return (
    <section className="s-review">
      <div className="eyebrow">{t('Step 3 of 3')}</div>
      <h1>{t('Review and book')}</h1>
      <p className="lede">{t('We picked sensible defaults. Open any section to change it, and the total updates as you go.')}</p>

      <div className="review">
        <div>
          <div className="panel sum-card">
            <CarImage offer={cur} />
            <div className="sum-info">
              <h2>{cur.title}</h2>
              <div className="sub">{cur.subtitle}</div>
              <div className="note">{search.place} · {nice(search.from)} {search.time} → {nice(search.to)} {search.time}</div>
              <button type="button" className="link" onClick={onBack}>{t('Change car')}</button>
            </div>
          </div>

          {loading ? <div className="sec skeleton" style={{ height: 180 }} /> : (
            <>
              {/* The assistant says it added seats for the children; answering is optional. Ignored = kept. */}
              {trip.children.length > 0 && (trip.ownSeats || (seats.length > 0 && !seatsKept)) && (
                <div className="agent-msg" role="status" aria-label={t('Child seats')}>
                  <span className="agent-avatar" aria-hidden="true"><Spark /></span>
                  <div className="agent-body">
                    <p className="agent-bubble">
                      {trip.ownSeats
                        ? t('Done: no child seats in the booking, since you’re bringing your own.')
                        : t('I’ve added seats for the children: {seats}. If you’ll be bringing your own and want them removed, let me know.', { seats: seats.map((x) => `${x.qty}× ${seatTitle(x.code)}`).join(', ') })}
                    </p>
                    <div className="chips">
                      {trip.ownSeats
                        ? <button type="button" className="chip" disabled={st.busy} onClick={rentSeats}>{t('Add Sixt seats after all')}</button>
                        : (
                          <>
                            <button type="button" className="chip" disabled={st.busy} onClick={ownSeats}>{t('Remove them, we’re bringing our own')}</button>
                            <button type="button" className="chip" disabled={st.busy} onClick={() => setSeatsKept(true)}>{t('Keep them')}</button>
                          </>
                        )}
                    </div>
                  </div>
                </div>
              )}

              <Section title={t('Mileage')} open={open.mileage} onToggle={() => toggle('mileage')}
                cur={mile ? `${mile.title}${mile.price_label ? ` · ${deltaLabel(mile.price_label)}` : t(' · included')}` : '…'}>
                {st.mileage.map((m) => (
                  <Opt key={m.plan_number} type="radio" name="mileage" checked={!!m.is_selected} disabled={st.busy}
                    onChange={() => pickMileage(m.plan_number)} title={m.title} desc={m.description} price={m.price_label ? deltaLabel(m.price_label) : t('Included')} />
                ))}
              </Section>

              <Section title={t('Protection')} open={open.protect} onToggle={() => toggle('protect')}
                cur={prot ? `${prot.name}${prot.price ? ` · +${eur(prot.price)}${t('/day')}` : ` · ${t('None').toLowerCase()}`}` : '…'}>
                {st.packages.map((p) => (
                  <Opt key={p.id} type="radio" name="protection" checked={p.id === protId} disabled={st.busy}
                    onChange={() => pickProtection(p.id)} title={p.name}
                    desc={[...(p.features || []), p.deductible_text].filter(Boolean).join(' · ')}
                    price={p.price ? `+${eur(p.price)}${t('/day')}` : t('Included')} />
                ))}
              </Section>

              <Section title={t('Extras')} open={open.extras} onToggle={() => toggle('extras')}
                cur={extras.length ? extras.map((a) => `${qtyOf(a) > 1 ? `${qtyOf(a)}× ` : ''}${info.current[a.charge_code]?.title || a.title || a.name}`).join(', ') : t('None added')}>
                {groups.map((g) => {
                  const picked = g.items.filter((a) => a.quantity > 0).length
                  return (
                    <div key={g.id} className="xgroup">
                      <div className="xhead"><span>{t(g.title)}</span>{picked > 0 && <span className="count">{t('{n} selected', { n: picked })}</span>}</div>
                      {g.items.map((a) => {
                        // Child seats: only the seat that matches the children's age groups gets the hint.
                        const kind = KIDS.includes(a.charge_code) ? seatKindOf(a) : null
                        const kids = kind ? childrenBySeat(trip.children)[kind] : 0
                        const suggested = kids > 0 ? (kids > 1 ? t('For your {n} children', { n: kids }) : t('For your {n} child', { n: 1 }))
                          : tripReason(a.charge_code, { trip, search, loc }, t) // dog, skis, destination, winter, 2+ adults
                        return <Extra key={a.charge_code} a={a} info={a} qty={a.quantity} busy={st.busy} suggested={suggested} onQty={(q) => setExtra(a.charge_code, q)} />
                      })}
                    </div>
                  )
                })}
              </Section>

              <Section title={t('Driver')} open={open.driver} onToggle={() => toggle('driver')} cur={driver.first ? `${driver.first} ${driver.last}` : t('Needed to book')}>
                <div className="form">
                  <label>{t('First name')}<input autoComplete="given-name" {...field('first')} /></label>
                  <label>{t('Last name')}<input autoComplete="family-name" {...field('last')} /></label>
                  <label>{t('Email')}<input type="email" autoComplete="email" {...field('email')} /></label>
                  <label>{t('Phone')}<input type="tel" autoComplete="tel" placeholder="+49 151 12345678" {...field('phone')} /></label>
                  <label>{t('Date of birth')}<input type="date" {...field('birth')} /></label>
                </div>
                <p className="note">{t('The phone number needs its country code. The driver must meet the branch’s age and licence rules.')}</p>
              </Section>
            </>
          )}
          <p className="note" style={{ marginTop: 14 }}>{t('Testing the expiry handling?')} <button type="button" className="link" onClick={simulateExpiry} disabled={loading || st.busy}>{t('Simulate an expired offer')}</button></p>
        </div>

        <aside className="panel aside">
          {!loading && <Overview mile={mile} prot={prot} protId={protId} addons={st.addons} info={info.current} days={days} why={whyExtra} />}
          <h3>{t('Price breakdown')}</h3>
          <div className={`lines ${st.busy ? 'stale' : ''}`}>
            {loading && <div className="muted"><span>{t('Creating your booking…')}</span></div>}
            {breakdown.flatMap((g) => g.lines.map((l, i) => (
              <div key={`${g.type}${i}`} className={l.amount < 0 ? 'neg' : ''}><span>{l.description}</span><span>{l.amount < 0 ? '−' : ''}{eur(Math.abs(l.amount))}</span></div>
            )))}
            {!loading && <div className="total"><span>{t('Total')}</span><span>{eur(total)}</span></div>}
          </div>
          <p className="note">{t('Nothing is charged now. You pay at pickup.')}</p>
        </aside>
      </div>

      <div className="bar">
        <div className="bar-in">
          <div>
            <div className="meta">{t('Total for {days} · {car}', { days: plural(days, '1 day', '{n} days'), car: cur.title })}</div>
            <div className={`big ${st.busy ? 'stale' : ''}`} ref={bumpRef}>{loading ? '…' : eur(total)}</div>
            <div className="hold">{hold}</div>
          </div>
          <button type="button" className="book" onClick={book} disabled={loading || st.busy}>{t('Book now · pay at pickup')}</button>
        </div>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}

      {confirm && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label={t('Confirm booking')}>
          <div className="modal">
            <h2>{t('Confirm your booking')}</h2>
            <p className="note">{confirm.sum.vehicle?.title} · {confirm.sum.pickup_location} · {confirm.sum.pickup_at?.slice(0, 16)} → {confirm.sum.return_at?.slice(0, 16)}</p>
            <div className="lines">
              {(confirm.sum.price_breakdown || []).filter((g) => g.type !== 'TOTAL').flatMap((g) => g.lines.map((l, i) => (
                <div key={`${g.type}${i}`}><span>{l.description}</span><span>{l.amount < 0 ? '−' : ''}{eur(Math.abs(l.amount))}</span></div>
              )))}
              <div className="total"><span>{t('Total, pay at pickup')}</span><span>{confirm.sum.total_price}</span></div>
            </div>
            <div className="terms">
              {confirm.sum.terms.filter((t) => t.confirmation === 'none').map((t) => <p key={t.consent_id} className="note"><Md text={t.text} /></p>)}
              {confirm.sum.terms.filter((t) => t.required).map((t) => (
                <label key={t.consent_id} className="check"><input type="checkbox" checked={!!confirm.accepted[t.consent_id]} onChange={(e) => setConfirm((c) => ({ ...c, accepted: { ...c.accepted, [t.consent_id]: e.target.checked } }))} /><span><Md text={t.text} /></span></label>
              ))}
              {confirm.sum.terms.some((t) => t.type === 'text_message_v2') && (
                <fieldset className="sms"><legend>{t('Rental updates by message')}</legend>
                  {[['yes', 'text_message_v2'], ['no', 'no_text_message']].map(([v, type]) => (
                    <label key={v} className="check"><input type="radio" name="sms" checked={confirm.sms === v} onChange={() => setConfirm((c) => ({ ...c, sms: v }))} /><span>{confirm.sum.terms.find((t) => t.type === type)?.text}</span></label>
                  ))}
                </fieldset>
              )}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setConfirm(null)} disabled={st.busy}>{t('Go back')}</button>
              <button type="button" className="book" onClick={finish}
                disabled={st.busy || confirm.sum.terms.some((t) => t.required && !confirm.accepted[t.consent_id])}>
                {st.busy ? t('Booking…') : t('Yes, book it')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
