import { useEffect, useState } from 'react'
import { splitPlan } from '../trip/noFit.js'
import { liveSplit } from '../trip/liveFit.js'
import { t, plural, eur } from '../i18n.js'

// Shown under the "no car fits" warning in the trip drawing. Asks whether that was a mistake:
// "Undo" puts back the last trip that fit, "Help me plan" suggests separate reservations.
// live = { base, need } when Sixt was reached: the plan then uses live offers and prices.
// Without it (Sixt unreachable), the plan uses the local car list and is marked as an estimate.
const baseKey = (b) => (b ? `${b.loc.selectionId}|${b.from}|${b.to}|${b.time}` : '')

export default function NoFitHelp({ trip, resolved, days, onUndo, live }) {
  const [help, setHelp] = useState(false)
  const [livePlan, setLivePlan] = useState(null) // { state: 'loading' | 'done' | 'failed', plan }

  useEffect(() => {
    if (!help || !live) return undefined
    const ctrl = new AbortController()
    setLivePlan({ state: 'loading' })
    liveSplit(live.base, live.need, ctrl.signal)
      .then((plan) => setLivePlan({ state: 'done', plan }))
      .catch(() => { if (!ctrl.signal.aborted) setLivePlan({ state: 'failed' }) })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [help, baseKey(live?.base), live?.need.pax, live?.need.bags, live?.need.seatsShort])

  const useLive = live && livePlan?.state === 'done'
  const estimate = !useLive && (!live || livePlan?.state === 'failed')
  const plan = !help ? null : useLive ? (livePlan.plan || { main: null, second: null }) : estimate ? splitPlan(trip, resolved) : null

  const who = (b) => (b.people > 0 ? plural(b.people, '1 person', '{n} people') : t('the rest of the luggage'))
  const liveLine = (n, b) => (
    <li>
      <b>{t('Booking {n}', { n })}: {b.title}</b>
      <span>
        {who(b)} · {plural(b.seats, '1 seat', '{n} seats')}
        {' · '}
        {b.total > 0 ? t('{price} a day, {total} in total', { price: eur(b.perDay), total: eur(b.total) }) : t('{price} a day', { price: eur(b.perDay) })}
      </span>
    </li>
  )
  const estimateLine = (n, b) => (
    <li>
      <b>{t('Booking {n}', { n })}: {b.roofBox ? t('{car} + roof box', { car: t(b.car.name) }) : t(b.car.name)}</b>
      <span>
        {who(b)}
        {' · '}
        {days > 0
          ? t(days === 1 ? 'about {price} for 1 day' : 'about {price} for {days} days', { price: eur(b.perDay * days, 0), days })
          : t('about {price} a day', { price: eur(b.perDay, 0) })}
      </span>
    </li>
  )
  const line = useLive ? liveLine : estimateLine

  return (
    <div className="nofit-help">
      <p>{t('Was that a mistake, or would you like help?')}</p>
      <div className="nofit-actions">
        <button type="button" className="btn ghost" onClick={onUndo}>{t('Undo')}</button>
        <button type="button" className="btn ghost" aria-expanded={help} onClick={() => setHelp((h) => !h)}>{t('Help me plan')}</button>
      </div>
      {help && !plan && <p className="nofit-plan note">{t('Checking Sixt prices…')}</p>}
      {plan && (
        plan.second ? (
          <div className="nofit-plan">
            <p>{t('Sixt books one car per reservation, so you could make two bookings:')}</p>
            <ul>{line(1, plan.main)}{line(2, plan.second)}</ul>
            <p className="note">
              {t('Each booking needs its own main driver with a valid licence. Start the second booking after this one.')}
              {estimate && ` ${t('Prices are rough estimates, because Sixt couldn’t be reached.')}`}
            </p>
          </div>
        ) : (
          <p className="nofit-plan note">{t('This group is too big for two of our cars. Each car is a separate reservation with its own main driver, so you could split the group across several bookings. A Sixt branch can help you plan a larger group.')}</p>
        )
      )}
    </div>
  )
}
