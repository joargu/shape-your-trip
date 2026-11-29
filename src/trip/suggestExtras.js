import { AGE_GROUPS, childrenBySeat, seatKindOf } from './childSeats.js'
import { dayCount } from '../search/parse.js'

// Which of Sixt's extras this trip points to, and why. Used on Review & book to put the few that
// matter at the top, so nobody has to read through all ~20 extras. Nothing is pre-selected.
// Codes are Sixt's (see EXTRA_GROUPS in Review.jsx).

const KIDS = ['CS', 'BS', 'BO']

// Sixt's cancellation extras are notice periods for long rentals ("Monthly cancellation" lets you end a
// rental of several months month by month). They only make sense from about a month on; for a normal
// trip they don't help if plans change (and nothing is charged before pickup anyway).
const LONG_RENTAL_DAYS = 28
const longRental = (search) => !!search?.from && !!search?.to && dayCount(search.from, search.to) >= LONG_RENTAL_DAYS
const isMonthlyCancel = (a) => /monthly|monatlich/i.test(`${a.title || a.name || ''}`)

// Snowy roads are likely from November to April.
const wintry = (isoDate) => { const m = Number((isoDate || '').slice(5, 7)); return m >= 11 || (m >= 1 && m <= 4) }

// Why an extra suits this trip, or '' when the trip says nothing about it.
// t: the translate function.
export function reasonFor(addon, { trip, search }, t) {
  const code = addon.charge_code
  if (KIDS.includes(code)) {
    // Only the seat that matches the children's age groups.
    const n = childrenBySeat(trip.children)[seatKindOf(addon)] || 0
    return n > 1 ? t('For your {n} children', { n }) : n === 1 ? t('For your {n} child', { n }) : ''
  }
  if (code === 'VB' && trip.dog) return t('For your dog')
  if (code === 'SR' && trip.skis > 0) return t('For your skis')
  if (code === 'SC' && wintry(search?.from) && trip.skis > 0) return t('For snowy roads in winter')
  if (code === 'AD' && trip.adults >= 2) return t('If someone else drives too')
  const prefs = trip.prefs || {}
  if (isMonthlyCancel(addon) && prefs.flexible && longRental(search)) return t('If you need to end it early')
  if (code === 'M1' && prefs.fast) return t('Skip the queue at pickup')
  if (code === 'C2' && prefs.terminal) return t('Drop off right at the terminal')
  if (code === 'FF' && prefs.noRefuel) return t('Return it without refuelling')
  return ''
}

// How many of a suggested extra to add: one child seat per child in its age group, else one.
export function suggestedQty(addon, trip) {
  const n = KIDS.includes(addon.charge_code) ? childrenBySeat(trip.children)[seatKindOf(addon)] || 0 : 1
  return Math.max(1, Math.min(n, addon.max_quantity || 1))
}

// The same suggestions as a short list for the assistant, before Sixt's extras are loaded:
// [{ name, reason }]. Names match what Sixt calls them on Review & book.
export function tripExtras(trip, search, t) {
  const out = []
  const kids = childrenBySeat(trip.children)
  for (const g of AGE_GROUPS) {
    const n = kids[g.seat]
    if (n) out.push({ name: n > 1 ? `${n}× ${t(g.seatName)}` : t(g.seatName), reason: n > 1 ? t('For your {n} children', { n }) : t('For your {n} child', { n }) })
  }
  if (trip.dog) out.push({ name: t('Pet Travel Pass'), reason: t('For your dog') })
  if (trip.skis > 0) out.push({ name: t('Ski rack'), reason: t('For your skis') })
  if (trip.skis > 0 && wintry(search?.from)) out.push({ name: t('Snow chains'), reason: t('For snowy roads in winter') })
  if (trip.adults >= 2) out.push({ name: t('Additional driver'), reason: t('If someone else drives too') })
  const prefs = trip.prefs || {}
  if (prefs.flexible && longRental(search)) out.push({ name: t('Monthly cancellation'), reason: t('If you need to end it early') })
  if (prefs.fast) out.push({ name: t('Priority service'), reason: t('Skip the queue at pickup') })
  if (prefs.terminal) out.push({ name: t('Terminal drop-off'), reason: t('Drop off right at the terminal') })
  if (prefs.noRefuel) out.push({ name: t('Refuelling service'), reason: t('Return it without refuelling') })
  return out
}
