import { useEffect, useMemo, useRef, useState } from 'react'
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
  // The last answer from Sixt. While a new one is on its way (people or bags changed) we keep
  // working from it instead of flashing back to "loading", so the same car just stays put.
  const lastAnswer = useRef(null)
  const lastResolved = useRef(null)

  useEffect(() => {
    if (!key) return undefined
    if (cache.has(key)) { lastAnswer.current = cache.get(key); setAnswer({ key, state: 'live', ...cache.get(key) }); return undefined }
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      findOffers(base, trip, want, ctrl.signal)
        .then((r) => {
          const a = { offers: r.offers, seatsShort: r.dropped.some((c) => c.key === 'pax'), dropped: r.dropped.map((c) => c.key) }
          cache.set(key, a)
          lastAnswer.current = a
          setAnswer({ key, state: 'live', ...a })
        })
        .catch(() => { if (!ctrl.signal.aborted) setAnswer({ key, state: 'offline' }) })
    }, 400)
    return () => { clearTimeout(timer); ctrl.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return useMemo(() => {
    if (!key) return { state: 'local', resolved: localResolved, option: 0, options: 1, next: null, base }
    const fresh = answer.key === key
    const a = fresh ? answer : (lastAnswer.current ? { state: 'live', ...lastAnswer.current } : null)
    if (!a || a.state !== 'live' || !a.offers.length) {
      const state = a?.state === 'offline' ? 'offline' : a ? 'live' : 'loading'
      return { state, resolved: localResolved, option: 0, options: 1, next: null, base, seatsShort: a?.seatsShort ?? true, empty: !!a }
    }
    // Cars that take everyone and everything (seats and bags from Sixt, plus skis, dog and roof box here).
    const all = rankOffers(a.offers).map((o) => resolveFor(toCar(o), trip))
    const lostSeatsOrBags = a.dropped.includes('pax') || a.dropped.includes('bags')
    const fitting = lostSeatsOrBags ? [] : all.filter((r) => r.fit.ok)
    const idOf = (r) => r.car.offer?.offer_id
    const select = (offer) => setPick({ key, i: 0, offer })
    const go = (i) => setPick({ key, i: ((i % fitting.length) + fitting.length) % fitting.length })

    // A car picked from the list on the right: show that one, even if it isn't one that fits.
    if (pick.key === key && pick.offer) {
      const r = all.find((x) => idOf(x) === pick.offer.offer_id) || resolveFor(toCar(pick.offer), trip)
      const idx = fitting.findIndex((x) => idOf(x) === idOf(r))
      return {
        state: 'live', resolved: r.fit.ok ? r : { ...r, noCarFits: true },
        option: Math.max(0, idx), options: Math.max(1, fitting.length), base, select,
        seatsShort: a.seatsShort || pax > r.car.seats,
        next: fitting.length ? () => go(idx + 1) : null, prev: fitting.length ? () => go(idx < 0 ? 0 : idx - 1) : null,
      }
    }
    // Still waiting for the new answer and the old cars don't fit any more: don't claim "no car fits"
    // yet, keep the car on screen until Sixt has answered.
    if (!fresh && !fitting.length && !(pick.key === key && pick.offer)) {
      return { state: 'loading', resolved: lastResolved.current || localResolved, option: 0, options: 1, next: null, base, select }
    }
    if (!fitting.length) {
      // Nothing fits: show the biggest car (the cheapest one with the most seats, or with the
      // biggest trunk when it's the luggage) with the rest waiting beside it.
      const size = (r) => (a.seatsShort ? r.car.seats : r.car.trunk) // offers are sorted by price, so ties keep the cheapest
      const biggest = all.reduce((m, r) => (size(r) > size(m) ? r : m), all[0])
      return { state: 'live', resolved: { ...biggest, noCarFits: true }, option: 0, options: 1, next: null, base, select, seatsShort: a.seatsShort || pax > biggest.car.seats }
    }
    const i = pick.key === key ? pick.i % fitting.length : 0
    if (fresh) lastResolved.current = fitting[i]
    return {
      state: 'live', resolved: fitting[i], option: i, options: fitting.length, base, select,
      next: () => go(i + 1),
      prev: () => go(i - 1),
    }
  }, [key, answer, pick, trip, localResolved, base, pax])
}
