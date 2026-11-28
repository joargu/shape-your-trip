import { getOffers, perDay, totalOf } from '../api/sixt.js'

// Live Sixt checks for the "no car fits" case. The local car list (catalog.js) stops at a
// 7-seat van, but Sixt branches often have 8- and 9-seat vans, so before warning we ask Sixt.
// base = { loc, from, to, time } as used by GetOffers. need = { pax, bags } (see offers.js needs()),
// plus seatsShort for liveSplit: true when there are too many people, false when it's the luggage.
// fetchOffers is replaceable for tests.

const pick = (o) => o && ({
  title: o.title, seats: o.passengers_count, bags: o.bags_count, perDay: perDay(o), total: totalOf(o),
})

// Cheapest offer with at least pax seats and bags bags, or null.
export async function cheapestFor(base, { pax, bags }, signal, fetchOffers = getOffers) {
  const filters = { cheapest: true }
  if (pax > 1) filters.pax = pax
  if (bags > 0) filters.bags = bags
  const r = await fetchOffers({ ...base, filters }, signal)
  const offers = (r.offers || []).filter((o) => perDay(o) > 0)
  offers.sort((a, b) => perDay(a) - perDay(b))
  return pick(offers[0])
}

// The biggest car Sixt has here, in the dimension that doesn't fit (seats, or else bags).
async function biggest(base, need, signal, fetchOffers) {
  const { seatsShort } = need
  const from = seatsShort ? need.pax - 1 : need.bags - 1
  for (let n = from; n >= 1; n--) {
    const o = await cheapestFor(base, seatsShort ? { pax: n, bags: 0 } : { pax: need.pax, bags: n }, signal, fetchOffers)
    if (o) return o
  }
  return null
}

// Two separate bookings when no single car fits: the biggest car, and the cheapest car for the rest.
// Returns { main, second } (second null if the rest doesn't fit one more car either), or null.
export async function liveSplit(base, need, signal, fetchOffers = getOffers) {
  const main = await biggest(base, need, signal, fetchOffers)
  if (!main) return null
  const restPax = Math.max(0, need.pax - (main.seats || 0))
  const rest = need.seatsShort
    ? { pax: Math.max(1, restPax), bags: Math.max(0, need.bags - (main.bags || 0)) }
    : { pax: 1, bags: Math.max(1, need.bags - (main.bags || 0)) }
  const second = await cheapestFor(base, rest, signal, fetchOffers)
  return {
    main: { ...main, people: need.pax - restPax },
    second: second && { ...second, people: restPax },
  }
}

// Is there one Sixt car here for the whole group? Returns { fits: offer } or { seatsShort }.
export async function liveCheck(base, need, signal, fetchOffers = getOffers) {
  const car = await cheapestFor(base, need, signal, fetchOffers)
  if (car) return { fits: car }
  const seatsOnly = need.bags > 0 ? await cheapestFor(base, { pax: need.pax, bags: 0 }, signal, fetchOffers) : null
  return { fits: null, seatsShort: !seatsOnly }
}
