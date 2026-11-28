// Typed-ish wrappers around the Sixt MCP tools, in the order the booking flow uses them.
import { callTool } from './mcp.js'
import { getLang } from '../i18n.js'

const CAR = 1

export const money = (s) => {
  const n = parseFloat(String(s ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

// "15.73 EUR / day" or "20.13 EUR / one-time" -> { amount, per }
export function parsePriceLabel(label = '') {
  const m = /([\d.,]+)\s*EUR\s*(?:\/\s*)?(day|tag|one-time|einmalig)?/i.exec(label)
  if (!m) return { amount: 0, per: 'once' }
  return { amount: money(m[1]), per: /day|tag/i.test(m[2] || label) ? 'day' : 'once' }
}

/* ---------- locations ---------- */
const locCache = new Map()

// Free text -> best Sixt branch, selected for pickup and return.
// German place words to what the Sixt search knows.
const DE_PLACES = [[/\bhauptbahnhof\b/g, 'central station'], [/\bmünchen\b/g, 'munich'], [/\bköln\b/g, 'cologne'], [/\bwien\b/g, 'vienna'], [/\bzürich\b/g, 'zurich']]
function toSearchQuery(q) {
  let s = q.trim().toLowerCase()
  const m = /^flughafen\s+(.+)$/.exec(s)
  if (m) s = `${m[1]} airport`
  for (const [re, to] of DE_PLACES) s = s.replace(re, to)
  return s.replace(/(^|[\s-])([a-z])/g, (_, a, c) => a + c.toUpperCase())
}

export async function resolveLocation(query) {
  query = toSearchQuery(query)
  const key = `${getLang()}|${query.trim().toLowerCase()}`
  if (locCache.has(key)) return locCache.get(key)
  const p = (async () => {
    const s = await callTool('SuggestLocations', { query, vehicle_type: CAR, language: getLang(), location_purpose: 1 })
    const first = s.suggestions?.[0]?.location
    if (!first) throw new Error(`No Sixt branch found for “${query}”`)
    const sel = await callTool('SelectLocation', { location_id: first.location_id, location_purpose: 1, vehicle_type: CAR, language: getLang() })
    return {
      query,
      selectionId: sel.location_selection_id,
      title: sel.title || first.title,
      address: sel.formatted_address,
      lat: sel.position?.latitude,
      lng: sel.position?.longitude,
      hours: first.opening_hours,
    }
  })()
  locCache.set(key, p)
  p.catch(() => locCache.delete(key))
  return p
}

/* ---------- offers ---------- */
export const GROUPS = {
  SUV: ['SUV', 'SPECIAL_SUV', 'MIDSIZE_SUV', 'LUXURY_SUV', 'FULL_SIZE_SUV', 'SMALL_SUV', 'PREMIUM_SUV', 'LARGE_FULL_SIZE_SUV'],
  VAN: ['VAN', 'MINI_VAN'],
  ESTATE: ['STATION_WAGON', 'MIDSIZE_ESTATE', 'FULL_SIZE_ESTATE', 'SMALL_ESTATE', 'PREMIUM_ESTATE', 'LUXURY_ESTATE'],
}

export function offerArgs({ loc, from, to, time, filters = {}, page, offerMatrixId }) {
  const a = {
    pickup_location_selection_id: loc.selectionId,
    return_location_selection_id: loc.selectionId,
    pickup_date: from,
    return_date: to,
    pickup_time: time,
    return_time: time,
    language: getLang(),
  }
  if (filters.pax) a.min_passengers_count = filters.pax
  if (filters.bags) a.min_bags_count = filters.bags
  if (filters.groups?.length) a.car_group_types = filters.groups
  if (filters.electric) a.show_electric_only = true
  if (filters.trans) a.transmission_type = filters.trans
  if (filters.cheapest) a.show_cheapest_only = true
  if (page > 1) { a.page = page; a.offer_matrix_id = offerMatrixId }
  return a
}

export const getOffers = (query, signal) => callTool('GetOffers', offerArgs(query), signal)

export const imageOf = (o, size = 'large_url') => o.vehicle_images_v2?.[0]?.images?.[0]?.[size] || ''
export const perDay = (o) => o.price_per_day?.display_amount?.value ?? 0
export const totalOf = (o) => o.price_total?.display_amount?.value ?? 0

/* ---------- booking ---------- */
export const createBooking = (offer) =>
  callTool('CreateBooking', { offer_matrix_id: offer.offer_matrix_id, offer_id: offer.offer_id, language: getLang() })

// Everything the Review screen lets people change, in one round trip.
export async function loadOptions(bookingId) {
  const a = { booking_id: bookingId, language: getLang() }
  const [mile, prot, add] = await Promise.all([
    callTool('GetMileagePlans', a),
    callTool('GetProtectionPackages', a),
    callTool('GetAddOns', a),
  ])
  return { mileage: mile.mileage_plans || [], packages: prot.packages || [], addons: add.addons || [] }
}

export const getSummary = (bookingId) => callTool('GetBookingSummary', { booking_id: bookingId, language: getLang() })

export const setMileage = (bookingId, plan) =>
  callTool('ConfigureMileagePlan', { booking_id: bookingId, plan_number: String(plan), language: getLang() })

export const setProtection = (bookingId, packageId) =>
  callTool('ConfigureAddOns', { booking_id: bookingId, packages: [packageId], language: getLang() })

export const setAddon = (bookingId, chargeCode, quantity) =>
  callTool('ConfigureAddOns', { booking_id: bookingId, product_options: [{ charge_code: chargeCode, quantity }], language: getLang() })

// Several extras in one round trip: [{ code, qty }].
export const setAddons = (bookingId, list) =>
  callTool('ConfigureAddOns', { booking_id: bookingId, product_options: list.map((x) => ({ charge_code: x.code, quantity: x.qty })), language: getLang() })

export const setDriver = (bookingId, d) =>
  callTool('ConfigureDriver', {
    booking_id: bookingId,
    first_name: d.first, last_name: d.last, email: d.email,
    phone_number: d.phone, date_of_birth: d.birth, language: getLang(),
  })

export const confirmBooking = (bookingId, agreedTotal, consentIds) =>
  callTool('ConfirmBooking', {
    booking_id: bookingId, confirmed: true, agreed_total_price: agreedTotal, consent_ids: consentIds, language: getLang(),
  })

// The server reports expired drafts and offers as tool errors.
export const isExpiry = (e) => !!e?.isToolError && /expir|unknown booking|call CreateBooking|call GetOffers|not found/i.test(e.message)
