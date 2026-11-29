import { childrenBySeat, seatKindOf } from './childSeats.js'

// Which of Sixt's extras this trip points to, and why. Used on Review & book to put the few that
// matter at the top, so nobody has to read through all ~20 extras. Nothing is pre-selected.
// Codes are Sixt's (see EXTRA_GROUPS in Review.jsx).

const KIDS = ['CS', 'BS', 'BO']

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
  return ''
}
