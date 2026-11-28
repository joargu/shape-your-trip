import { useEffect, useRef, useState } from 'react'
import CarImage from '../components/CarImage.jsx'
import { Chevron } from '../components/Icons.jsx'
import {
  money, parsePriceLabel, resolveLocation, createBooking, loadOptions, getSummary,
  setMileage, setProtection, setAddon, setDriver, confirmBooking, isExpiry,
} from '../api/sixt.js'
import { findOffers, loadMore } from '../search/offers.js'
import { parseIso } from '../search/parse.js'

const eur = (v) => '€' + (v ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const nice = (s) => parseIso(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
// Mileage prices are differences to the default plan, so they can be negative: "-1.19 EUR one-time".
function deltaLabel(label) {
  const m = /(-)?\s*([\d.,]+)\s*EUR\s*(one-time|\/\s*day)?/i.exec(label || '')
  if (!m) return label || ''
  return `${m[1] ? '−' : '+'}${eur(parseFloat(m[2].replace(',', '.')))}${/day/i.test(m[3] || '') ? '/day' : ' once'}`
}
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

export default function Review({ offer, search, trip, want, onBack, onDone }) {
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

  const say = (msg) => { setToast(msg); clearTimeout(say.t); say.t = setTimeout(() => setToast(''), 5200) }
  const days = Math.max(1, Math.round((parseIso(search.to) - parseIso(search.from)) / 864e5))

  const apply = (r) => setSt((s) => ({
    ...s,
    mileage: r.mileage_plans ?? s.mileage, packages: r.packages ?? s.packages, addons: r.addons ?? s.addons,
    total: money(r.total_price) ?? s.total,
  }))

  async function start(o, reapply = false) {
    const b = await createBooking(o)
    idRef.current = b.booking_id
    holdEnd.current = Date.now() + 59 * 60e3
    const opts = await loadOptions(b.booking_id)
    let next = { ...opts, total: money(b.total_price) }
    if (reapply) {
      // Put back what the person had chosen, so an expired offer doesn't cost them their work.
      const c = choices.current
      const id = b.booking_id
      // Plan numbers can differ between drafts, so match the plan by its title.
      const want = c.mileage && next.mileage.find((m) => m.title === c.mileage)
      if (want && !want.is_selected) {
        const r = await setMileage(id, want.plan_number); next = { ...next, mileage: r.mileage_plans, total: money(r.total_price) }
      }
      if (c.protection && !next.packages.find((p) => p.id === c.protection)?.is_selected) {
        const r = await setProtection(id, c.protection); next = { ...next, packages: r.packages, total: money(r.total_price) }
      }
      for (const [code, qty] of Object.entries(c.addons)) {
        if (qty > 0) { const r = await setAddon(id, code, qty); next = { ...next, addons: r.addons, total: money(r.total_price) } }
      }
      if (c.driver) { try { await setDriver(id, c.driver) } catch { /* the form still has the details */ } }
    }
    const summary = await getSummary(b.booking_id)
    setSt((s) => ({ ...s, ...next, summary, total: money(summary.total_price) ?? next.total, phase: 'ready', busy: false, error: '' }))
  }

  // Same search again, find the same car, make a new draft.
  async function refreshOffer() {
    const loc = await resolveLocation(search.place)
    const base = { loc, from: search.from, to: search.to, time: search.time }
    let r = await findOffers(base, trip, want)
    const find = (list) => list.find((o) => o.offer_id === curRef.current.offer_id) || list.find((o) => o.title === curRef.current.title)
    for (let i = 0; i < 3 && !find(r.offers) && r.canMore; i++) r = await loadMore(base, r)
    return find(r.offers) || curRef.current
  }

  async function recover() {
    if (recovering.current) return
    recovering.current = true
    setSt((s) => ({ ...s, busy: true }))
    try {
      const fresh = await refreshOffer()
      curRef.current = fresh
      setCur(fresh)
      await start(fresh, true)
      say(`Your offer timed out, so we fetched a fresh one. Same ${fresh.title}, and your choices are kept.`)
    } finally { recovering.current = false }
  }

  useEffect(() => {
    if (started.current === offer.offer_id) return
    started.current = offer.offer_id
    start(offer).catch((e) => setSt((s) => ({ ...s, phase: 'error', error: e.message })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.offer_id])

  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now())
      if (holdEnd.current && Date.now() > holdEnd.current && !recovering.current) recover().catch((e) => say(e.message))
    }, 1000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Runs one change against the draft. If the draft has expired, rebuild it quietly and carry on.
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
        remember?.()
        await recover()
      }
      bumpRef.current?.classList.remove('bump'); void bumpRef.current?.offsetWidth; bumpRef.current?.classList.add('bump')
    } catch (e) { say(`That didn’t work: ${e.message}`) }
    finally { setSt((s) => ({ ...s, busy: false })) }
  }

  const pickMileage = (plan) => act((id) => setMileage(id, plan), () => { choices.current.mileage = st.mileage.find((m) => m.plan_number === plan)?.title ?? null })
  const pickProtection = (pid) => act((id) => setProtection(id, pid), () => { choices.current.protection = pid })
  const toggleAddon = (code, on) => act((id) => setAddon(id, code, on ? 1 : 0), () => { choices.current.addons[code] = on ? 1 : 0 })
  const simulateExpiry = () => { idRef.current = 'expired-draft'; const sel = st.mileage.find((m) => m.is_selected)?.plan_number || '1'; pickMileage(sel) }

  const toggle = (k) => setOpen((o) => ({ ...o, [k]: !o[k] }))
  const field = (k) => ({ value: driver[k], onChange: (e) => setDriverState((d) => ({ ...d, [k]: e.target.value })) })

  async function book() {
    const missing = Object.entries(driver).filter(([, v]) => !v.trim()).map(([k]) => k)
    if (missing.length) { setOpen((o) => ({ ...o, driver: true })); say('Add the driver details first, we need them to book.'); return }
    if (!driver.phone.trim().startsWith('+')) { setOpen((o) => ({ ...o, driver: true })); say('The phone number needs its country code, for example +49 151 12345678.'); return }
    choices.current.driver = driver
    setSt((s) => ({ ...s, busy: true }))
    try {
      try { await setDriver(idRef.current, driver) } catch (e) { if (!isExpiry(e)) throw e; await recover() }
      const sum = await getSummary(idRef.current)
      if (sum.missing_driver_fields?.length) throw new Error(`Still missing: ${sum.missing_driver_fields.join(', ')}`)
      setConfirm({ sum, sms: 'no', accepted: {} })
    } catch (e) { say(`Couldn’t prepare the booking: ${e.message}`) }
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
      say(`The booking wasn’t confirmed: ${e.message}`)
    } finally { setSt((s) => ({ ...s, busy: false })) }
  }

  if (st.phase === 'error') {
    return <section className="s-review"><div className="empty">Couldn’t start the booking: {st.error}<br /><button type="button" className="btn ghost" onClick={onBack} style={{ marginTop: 10 }}>Back to cars</button></div></section>
  }

  const left = Math.max(0, holdEnd.current - now)
  const hold = holdEnd.current ? `Price held for ${Math.floor(left / 60e3)}:${String(Math.floor((left % 60e3) / 1e3)).padStart(2, '0')}` : ''
  const mile = st.mileage.find((m) => m.is_selected)
  const protId = st.packages.find((p) => p.is_selected)?.id ?? NO_PROTECTION
  const prot = st.packages.find((p) => p.id === protId)
  const extras = st.addons.filter((a) => a.is_selected)
  const breakdown = (st.summary?.price_breakdown || []).filter((g) => g.type !== 'TOTAL')
  const totalLabel = st.summary?.total_price || (st.total != null ? `${st.total.toFixed(2)} EUR` : '')
  const total = money(totalLabel)
  const loading = st.phase === 'loading'

  return (
    <section className="s-review">
      <div className="eyebrow">Step 3 of 3</div>
      <h1>Review and book</h1>
      <p className="lede">We picked sensible defaults. Open any section to change it, and the total updates as you go.</p>

      <div className="review">
        <div>
          <div className="panel sum-card">
            <CarImage offer={cur} />
            <div className="sum-info">
              <h2>{cur.title}</h2>
              <div className="sub">{cur.subtitle}</div>
              <div className="note">{search.place} · {nice(search.from)} {search.time} → {nice(search.to)} {search.time}</div>
              <button type="button" className="link" onClick={onBack}>Change car</button>
            </div>
          </div>

          {loading ? <div className="sec skeleton" style={{ height: 180 }} /> : (
            <>
              <Section title="Mileage" open={open.mileage} onToggle={() => toggle('mileage')}
                cur={mile ? `${mile.title}${mile.price_label ? ` · ${deltaLabel(mile.price_label)}` : ' · included'}` : '…'}>
                {st.mileage.map((m) => (
                  <Opt key={m.plan_number} type="radio" name="mileage" checked={!!m.is_selected} disabled={st.busy}
                    onChange={() => pickMileage(m.plan_number)} title={m.title} desc={m.description} price={m.price_label ? deltaLabel(m.price_label) : 'Included'} />
                ))}
              </Section>

              <Section title="Protection" open={open.protect} onToggle={() => toggle('protect')}
                cur={prot ? `${prot.name}${prot.price ? ` · +${eur(prot.price)}/day` : ' · none'}` : '…'}>
                {st.packages.map((p) => (
                  <Opt key={p.id} type="radio" name="protection" checked={p.id === protId} disabled={st.busy}
                    onChange={() => pickProtection(p.id)} title={p.name}
                    desc={[...(p.features || []), p.deductible_text].filter(Boolean).join(' · ')}
                    price={p.price ? `+${eur(p.price)}/day` : 'Included'} />
                ))}
              </Section>

              <Section title="Extras" open={open.extras} onToggle={() => toggle('extras')}
                cur={extras.length ? extras.map((a) => a.title || a.name).join(', ') : 'None added'}>
                {st.addons.map((a) => {
                  const pr = parsePriceLabel(a.price_label)
                  const suggested = trip.children.length > 0 && /seat|booster|child/i.test(a.title || '')
                  return (
                    <Opt key={a.charge_code} type="checkbox" checked={!!a.is_selected} disabled={st.busy}
                      onChange={(e) => toggleAddon(a.charge_code, e.target.checked)} title={a.title}
                      tag={suggested ? `For your ${trip.children.length} child${trip.children.length > 1 ? 'ren' : ''}` : ''}
                      desc={a.description} price={`+${eur(pr.amount)}${pr.per === 'day' ? '/day' : ' once'}`} />
                  )
                })}
              </Section>

              <Section title="Driver" open={open.driver} onToggle={() => toggle('driver')} cur={driver.first ? `${driver.first} ${driver.last}` : 'Needed to book'}>
                <div className="form">
                  <label>First name<input autoComplete="given-name" {...field('first')} /></label>
                  <label>Last name<input autoComplete="family-name" {...field('last')} /></label>
                  <label>Email<input type="email" autoComplete="email" {...field('email')} /></label>
                  <label>Phone<input type="tel" autoComplete="tel" placeholder="+49 151 12345678" {...field('phone')} /></label>
                  <label>Date of birth<input type="date" {...field('birth')} /></label>
                </div>
                <p className="note">The phone number needs its country code. The driver must meet the branch’s age and licence rules.</p>
              </Section>
            </>
          )}
          <p className="note" style={{ marginTop: 14 }}>Testing the expiry handling? <button type="button" className="link" onClick={simulateExpiry} disabled={loading || st.busy}>Simulate an expired offer</button></p>
        </div>

        <aside className="panel aside">
          <h3>Price breakdown</h3>
          <div className={`lines ${st.busy ? 'stale' : ''}`}>
            {loading && <div className="muted"><span>Creating your booking…</span></div>}
            {breakdown.flatMap((g) => g.lines.map((l, i) => (
              <div key={`${g.type}${i}`} className={l.amount < 0 ? 'neg' : ''}><span>{l.description}</span><span>{l.amount < 0 ? '−' : ''}{eur(Math.abs(l.amount))}</span></div>
            )))}
            {!loading && <div className="total"><span>Total</span><span>{eur(total)}</span></div>}
          </div>
          <p className="note">Nothing is charged now. You pay at pickup.</p>
        </aside>
      </div>

      <div className="bar">
        <div className="bar-in">
          <div>
            <div className="meta">Total for {days} day{days > 1 ? 's' : ''} · {cur.title}</div>
            <div className={`big ${st.busy ? 'stale' : ''}`} ref={bumpRef}>{loading ? '…' : eur(total)}</div>
            <div className="hold">{hold}</div>
          </div>
          <button type="button" className="book" onClick={book} disabled={loading || st.busy}>Book now · pay at pickup</button>
        </div>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}

      {confirm && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Confirm booking">
          <div className="modal">
            <h2>Confirm your booking</h2>
            <p className="note">{confirm.sum.vehicle?.title} · {confirm.sum.pickup_location} · {confirm.sum.pickup_at?.slice(0, 16)} → {confirm.sum.return_at?.slice(0, 16)}</p>
            <div className="lines">
              {(confirm.sum.price_breakdown || []).filter((g) => g.type !== 'TOTAL').flatMap((g) => g.lines.map((l, i) => (
                <div key={`${g.type}${i}`}><span>{l.description}</span><span>{l.amount < 0 ? '−' : ''}{eur(Math.abs(l.amount))}</span></div>
              )))}
              <div className="total"><span>Total, pay at pickup</span><span>{confirm.sum.total_price}</span></div>
            </div>
            <div className="terms">
              {confirm.sum.terms.filter((t) => t.confirmation === 'none').map((t) => <p key={t.consent_id} className="note"><Md text={t.text} /></p>)}
              {confirm.sum.terms.filter((t) => t.required).map((t) => (
                <label key={t.consent_id} className="check"><input type="checkbox" checked={!!confirm.accepted[t.consent_id]} onChange={(e) => setConfirm((c) => ({ ...c, accepted: { ...c.accepted, [t.consent_id]: e.target.checked } }))} /><span><Md text={t.text} /></span></label>
              ))}
              {confirm.sum.terms.some((t) => t.type === 'text_message_v2') && (
                <fieldset className="sms"><legend>Rental updates by message</legend>
                  {[['yes', 'text_message_v2'], ['no', 'no_text_message']].map(([v, type]) => (
                    <label key={v} className="check"><input type="radio" name="sms" checked={confirm.sms === v} onChange={() => setConfirm((c) => ({ ...c, sms: v }))} /><span>{confirm.sum.terms.find((t) => t.type === type)?.text}</span></label>
                  ))}
                </fieldset>
              )}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setConfirm(null)} disabled={st.busy}>Go back</button>
              <button type="button" className="book" onClick={finish}
                disabled={st.busy || confirm.sum.terms.some((t) => t.required && !confirm.accepted[t.consent_id])}>
                {st.busy ? 'Booking…' : 'Yes, book it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
