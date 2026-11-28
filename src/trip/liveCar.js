import { useEffect, useMemo, useState } from 'react'
import { fitCheck } from './engine.js'
import { findOffers } from '../search/offers.js'
import { perDay, imageOf } from '../api/sixt.js'

// The Search screen's car comes from the live Sixt offers (the same list as the "Choose car"
// step), not from the built-in catalog. These helpers turn an offer into the car shape the
// top view and the trip drawing use, and pick which one is selected.

// Which car is selected when several fit. For now: the cheapest, like the "Choose car" step's
// top pick. Change this one function to pick by best fit instead.
export const rankOffers = (offers) => [...offers].sort((a, b) => perDay(a) - perDay(b))

// A live offer as a car: seats and trunk slots (one suitcase = 2 slots) come from Sixt;
// the length only sets how long the car is drawn.
export function toCar(o) {
  const seats = o.passengers_count || 5
  return {
    id: `live:${o.offer_id}`,
    offer: o,
    name: o.title,
    example: o.subtitle || '',
    seats,
    trunk: Math.max(1, (o.bags_count || 0) * 2),
    length: seats >= 8 ? 1 : seats >= 6 ? 0.96 : seats <= 2 ? 0.76 : 0.86,
    perDay: perDay(o),
    minAge: 18,
    throughLoad: seats >= 7,
    image: imageOf(o),
  }
}

// Same shape as engine.js resolveTrip(), for one given car.
export function resolveFor(car, trip) {
  const plain = fitCheck(car, trip, false)
  const boxed = fitCheck(car, trip, true)
  const roofBox = !plain.ok && (boxed.ok || trip.skis > 0)
  const fit = roofBox ? boxed : plain
  return { car, roofBox, fit, auto: fit.ok ? { car, roofBox } : null, extras: [], noCarFits: !fit.ok }
}

const cache = new Map()

// Live car for the Search screen. Returns:
//   state: 'local' (no branch yet), 'loading', 'live' or 'offline' (Sixt unreachable)
//   resolved: the selected car (falls back to the built-in result while loading or offline)
//   option / options / next(): stepping through the cars that fit
//   seatsShort: when nothing fits, whether it's the seats (true) or the luggage (false)
export function useLiveCar(loc, search, trip, want, localResolved) {
  const base = useMemo(() => (loc ? { loc, from: search.from, to: search.to, time: search.time } : null),
    [loc, search.from, search.to, search.time])
  const pax = trip.adults + trip.children.length
  const bags = trip.luggage.large + Math.ceil(trip.luggage.carry / 2)
  const key = base ? JSON.stringify([loc.selectionId, search.from, search.to, search.time, pax, bags, want]) : ''

  const [answer, setAnswer] = useState({ key: '', state: 'loading' })
  const [pick, setPick] = useState({ key: '', i: 0 })

  useEffect(() => {
    if (!key) return undefined
    if (cache.has(key)) { setAnswer({ key, state: 'live', ...cache.get(key) }); return undefined }
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      findOffers(base, trip, want, ctrl.signal)
        .then((r) => {
          const a = { offers: r.offers, seatsShort: r.dropped.some((c) => c.key === 'pax'), dropped: r.dropped.map((c) => c.key) }
          cache.set(key, a)
          setAnswer({ key, state: 'live', ...a })
        })
        .catch(() => { if (!ctrl.signal.aborted) setAnswer({ key, state: 'offline' }) })
    }, 400)
    return () => { clearTimeout(timer); ctrl.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return useMemo(() => {
    if (!key) return { state: 'local', resolved: localResolved, option: 0, options: 1, next: null, base }
    const a = answer.key === key ? answer : null
    if (!a || a.state !== 'live' || !a.offers.length) {
      const state = a?.state === 'offline' ? 'offline' : a ? 'live' : 'loading'
      return { state, resolved: localResolved, option: 0, options: 1, next: null, base, seatsShort: a?.seatsShort ?? true, empty: !!a }
    }
    // Cars that take everyone and everything (seats and bags from Sixt, plus skis, dog and roof box here).
    const all = rankOffers(a.offers).map((o) => resolveFor(toCar(o), trip))
    const lostSeatsOrBags = a.dropped.includes('pax') || a.dropped.includes('bags')
    const fitting = lostSeatsOrBags ? [] : all.filter((r) => r.fit.ok)
    if (!fitting.length) {
      // Nothing fits: show the biggest car (the cheapest one with the most seats, or with the
      // biggest trunk when it's the luggage) with the rest waiting beside it.
      const size = (r) => (a.seatsShort ? r.car.seats : r.car.trunk) // offers are sorted by price, so ties keep the cheapest
      const biggest = all.reduce((m, r) => (size(r) > size(m) ? r : m), all[0])
      return { state: 'live', resolved: { ...biggest, noCarFits: true }, option: 0, options: 1, next: null, base, seatsShort: a.seatsShort || pax > biggest.car.seats }
    }
    const i = pick.key === key ? pick.i % fitting.length : 0
    return {
      state: 'live', resolved: fitting[i], option: i, options: fitting.length, base,
      next: () => setPick({ key, i: (i + 1) % fitting.length }),
    }
  }, [key, answer, pick, trip, localResolved, base, pax])
}
