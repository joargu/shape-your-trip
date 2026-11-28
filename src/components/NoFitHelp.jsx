import { useState } from 'react'
import { splitPlan } from '../trip/noFit.js'
import { t, plural, eur } from '../i18n.js'

// Shown under the "no car fits" warning in the trip drawing. Asks whether that was a mistake:
// "Undo" puts back the last trip that fit, "Help me plan" suggests separate reservations.
export default function NoFitHelp({ trip, resolved, days, onUndo }) {
  const [help, setHelp] = useState(false)
  const plan = help ? splitPlan(trip, resolved) : null

  const line = (n, b) => (
    <li>
      <b>{t('Booking {n}', { n })}: {b.roofBox ? t('{car} + roof box', { car: t(b.car.name) }) : t(b.car.name)}</b>
      <span>
        {b.people > 0 ? plural(b.people, '1 person', '{n} people') : t('the rest of the luggage')}
        {' · '}
        {days > 0 ? t(days === 1 ? 'about {price} for 1 day' : 'about {price} for {days} days', { price: eur(b.perDay * days, 0), days }) : t('about {price} a day', { price: eur(b.perDay, 0) })}
      </span>
    </li>
  )

  return (
    <div className="nofit-help">
      <p>{t('Was that a mistake, or would you like help?')}</p>
      <div className="nofit-actions">
        <button type="button" className="btn ghost" onClick={onUndo}>{t('Undo')}</button>
        <button type="button" className="btn ghost" aria-expanded={help} onClick={() => setHelp((h) => !h)}>{t('Help me plan')}</button>
      </div>
      {help && (
        plan?.second ? (
          <div className="nofit-plan">
            <p>{t('Sixt books one car per reservation, so you could make two bookings:')}</p>
            <ul>{line(1, plan.main)}{line(2, plan.second)}</ul>
            <p className="note">{t('Each booking needs its own main driver with a valid licence. Start the second booking after this one.')}</p>
          </div>
        ) : (
          <p className="nofit-plan note">{t('This group is too big for two of our cars. Each car is a separate reservation with its own main driver, so you could split the group across several bookings. A Sixt branch can help you plan a larger group.')}</p>
        )
      )}
    </div>
  )
}
