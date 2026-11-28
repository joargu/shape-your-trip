// Pure functions: everything the UI shows is derived from the trip object here.
import { t as tr } from '../i18n.js'
import { CARS, PRICES, CITIES, KM_PER_DAY, LOCAL_KM_PER_DAY, SEAT_TYPES } from './catalog.js'

export const peopleCount = (t) => t.adults + t.children.length

export function luggageSlots(t) {
  return t.luggage.large * 2 + t.luggage.carry + (t.dog ? 2 : 0)
}

// Default luggage when Sixt only knows who is travelling.
export function estimateLuggage(adults, children) {
  return { large: Math.max(1, adults + Math.ceil(children / 2)), carry: children }
}

// A roof box carries the skis plus a little luggage, or more luggage without skis.
export const roofSlots = (t) => (t.skis > 0 ? 2 : PRICES.roofBoxSlots)

export function fitCheck(car, t, roofBox) {
  const problems = []
  const people = peopleCount(t)
  if (people > car.seats) problems.push(tr('{seats} seats, you are {people}', { seats: car.seats, people }))
  if (t.driverAge != null && t.driverAge < car.minAge) problems.push(tr('Driver must be {age} or older', { age: car.minAge }))
  const cap = car.trunk + (roofBox ? roofSlots(t) : 0)
  let need = luggageSlots(t)
  let skisInside = false
  if (t.skis > 0) {
    if (roofBox) {
      if (t.skis > 4) problems.push(tr('Roof box holds 4 pairs of skis'))
    } else if (car.throughLoad && t.skis <= 3) {
      need += t.skis
      skisInside = true
    } else {
      problems.push(tr('Skis need a roof box'))
    }
  }
  if (need > cap) problems.push(tr('Bags need {need} slots, trunk has {cap}', { need, cap }))
  return { ok: problems.length === 0, problems, need, cap, skisInside }
}

// Cheapest car (with or without roof box) that fits everything.
export function chooseCar(t) {
  let best = null
  for (const car of CARS) {
    for (const roofBox of [false, true]) {
      if (!fitCheck(car, t, roofBox).ok) continue
      const cost = car.perDay + (roofBox ? PRICES.roofBox : 0)
      if (!best || cost < best.cost) best = { car, roofBox, cost }
    }
  }
  return best
}

function haversineKm(a, b) {
  const R = 6371
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// Round trip plus local driving. Straight-line distance x 1.35 approximates roads.
export function routeKm(t) {
  if (!t.from || !t.to) return null
  const oneWay = haversineKm(CITIES[t.from], CITIES[t.to]) * 1.35
  return Math.round((oneWay * 2 + LOCAL_KM_PER_DAY * t.days) / 10) * 10
}

export function carStatuses(t, chosenId) {
  return CARS.map((car) => {
    const plain = fitCheck(car, t, false)
    const boxed = fitCheck(car, t, true)
    const fits = plain.ok || boxed.ok
    return {
      car,
      fits,
      needsBox: !plain.ok && boxed.ok,
      problem: fits ? null : (boxed.problems[0] || plain.problems[0]),
      chosen: car.id === chosenId,
    }
  })
}

export function resolveTrip(t) {
  const auto = chooseCar(t)
  let car
  let roofBox
  if (t.carOverride) {
    car = CARS.find((c) => c.id === t.carOverride)
    roofBox = !fitCheck(car, t, false).ok && fitCheck(car, t, true).ok
  } else if (auto) {
    car = auto.car
    roofBox = auto.roofBox
  } else {
    car = CARS[CARS.length - 1]
    roofBox = t.skis > 0
  }
  const fit = fitCheck(car, t, roofBox)

  const extras = []
  if (roofBox) {
    extras.push({
      id: 'roofBox', name: 'Roof box', perDay: PRICES.roofBox, required: true, locked: true,
      reason: t.skis > 0 && !fit.skisInside
        ? `Your ${t.skis} pair${t.skis > 1 ? 's' : ''} of skis don't fit inside ${withArticle(carNoun(car))}.`
        : 'Your bags don\'t all fit in the trunk.',
    })
  }
  t.children.forEach((c, i) => {
    if (c.seat && c.seat !== 'none') {
      extras.push({
        id: `seat${i}`, name: `${SEAT_TYPES[c.seat]} (child ${i + 1})`, perDay: PRICES.childSeat, required: true,
        reason: 'Children under 12 and shorter than 150 cm need a suitable seat in Germany and Austria. Turn off if you bring your own.',
      })
    }
  })
  if (t.mode === 'winter') {
    extras.push({ id: 'winterTyres', name: 'Winter tyres', perDay: PRICES.winterTyres, required: true, reason: 'Required in wintry conditions in Germany and Austria.' })
  }
  if (t.driverAge != null && t.driverAge < 25) {
    extras.push({ id: 'youngDriver', name: 'Young driver fee', perDay: PRICES.youngDriver, required: true, locked: true, reason: 'Applies when the main driver is under 25.' })
  }
  if (t.dog) {
    extras.push({ id: 'petCover', name: 'Pet cover', perDay: PRICES.petCover, required: true, reason: 'Protects the trunk and avoids a cleaning fee.' })
  }
  if (t.adults >= 2 && t.days >= 3) {
    extras.push({ id: 'extraDriver', name: 'Additional driver', perDay: PRICES.extraDriver, required: false, reason: `${t.days} days with ${t.adults} adults. Share the driving.` })
  }
  for (const e of extras) e.on = e.locked ? true : (t.extras[e.id] ?? e.required)

  const included = KM_PER_DAY * t.days
  const route = routeKm(t)
  const extraKm = route != null ? Math.max(0, route - included) : 0
  const extraKmCost = extraKm * PRICES.extraKm
  const unlimitedCost = PRICES.unlimitedKm * t.days
  const kmRecommended = route != null && extraKmCost > unlimitedCost
  const unlimited = t.kmChoice ?? kmRecommended

  const lines = [{ label: `${car.name}, ${t.days} days`, amount: car.perDay * t.days }]
  for (const e of extras) if (e.on) lines.push({ label: e.name, amount: e.perDay * t.days })
  if (unlimited) lines.push({ label: 'Unlimited km', amount: unlimitedCost })
  if (t.flex) lines.push({ label: 'Flexible booking', amount: PRICES.flex * t.days })
  const total = lines.reduce((s, l) => s + l.amount, 0)

  return {
    car, roofBox, fit, auto, extras,
    km: { included, route, extraKm, extraKmCost, unlimitedCost, recommended: kmRecommended, unlimited },
    lines, total,
    estExtraKmCost: unlimited ? 0 : extraKmCost,
  }
}

// "SUV" stays upper case, other names read naturally in a sentence.
export const carNoun = (car) => (car.name === car.name.toUpperCase() ? car.name : car.name.toLowerCase())
export const withArticle = (word) => `${/^(suv|[aeiou])/i.test(word) ? 'an' : 'a'} ${word}`

export const euro = (n) => '€' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
export const euro2 = (n) => '€' + n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
