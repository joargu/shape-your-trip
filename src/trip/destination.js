import { CITIES, findCity } from './catalog.js'

// Where the trip goes (trip.to, a CITIES id). The pickup place is separate (search.place).
// The destination decides which extras are worth suggesting: cross-border driving and snow chains.

const NAME = (c) => [c.name, ...(c.aliases || [])].map((n) => n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

// A destination named in the typed text, e.g. "… to Innsbruck", "nach Wien", "heading to Lake Como".
// Only a city right after one of these words counts, so the pickup place ("at Munich Airport") isn't taken.
export function destinationInText(text) {
  const t = ` ${text.toLowerCase()} `
  for (const [id, c] of Object.entries(CITIES)) {
    const re = new RegExp(`\\b(to|towards|nach|richtung|bis)\\s+(${NAME(c).join('|')})(?![a-zäöüß])`)
    if (re.test(t)) return id
  }
  return null
}

export const cityName = (id) => (id && CITIES[id] ? CITIES[id].name : '')
export const destinationId = (typed) => findCity(typed || '')

// Country of the pickup branch, from Sixt's address ("…, München, 85356, DE"); Germany if unknown.
export const pickupCountry = (loc) => (/,\s*([A-Z]{2})\s*$/.exec(loc?.address || '') || [])[1] || 'DE'

// Winter on mountain roads: November to April.
const wintry = (isoDate) => { const m = Number((isoDate || '').slice(5, 7)); return m >= 11 || (m >= 1 && m <= 4) }

// Why an extra suits this trip, or '' when the trip says nothing about it. Codes are Sixt's.
// t: the translate function. Child seats are handled separately (they need counts per age group).
export function tripReason(code, { trip, search, loc }, t) {
  const dest = trip.to && CITIES[trip.to]
  if (code === 'VB' && trip.dog) return t('For your dog')
  if (code === 'SR' && trip.skis > 0) return t('For your skis')
  if (code === 'UF' && dest && dest.country !== pickupCountry(loc)) return t('For your trip to {place}', { place: t(dest.name) })
  if (code === 'SC' && wintry(search?.from) && (dest?.alps || trip.skis > 0)) return t('For mountain roads in winter')
  if (code === 'AD' && trip.adults >= 2) return t('If someone else drives too')
  return ''
}
