// Scripted trip assistant.
//
// It turns what the customer says into a PATCH for the trip object, then asks the
// next question that would change the outcome. To swap in a real AI model, replace
// `parse()` with a call that sends { text, trip } to your model and asks it to return
// the same patch shape as JSON (see tripModel.js). Everything else stays the same.

import { CITIES, findCitiesInText, SEAT_TYPES } from '../trip/catalog.js'
import { estimateLuggage, routeKm, resolveTrip, euro, carNoun } from '../trip/engine.js'
import { applyPatch, withChildren, formatDate } from '../trip/tripModel.js'

const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14 }
const NUM = '(\\d+|an|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen)'
const toNum = (s) => (/^\d+$/.test(s) ? Number(s) : WORDS[s] ?? null)
const re = (src) => new RegExp(src)
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

export const initialCtx = {
  family: false,
  known: { people: false, skis: false, age: false, luggage: false },
  pending: null, // id of the question currently on screen
  done: false, // trip summary already sent
}

function isoThisSeason(month, day) {
  const now = new Date()
  let year = now.getFullYear()
  const candidate = new Date(year, month - 1, day)
  if (candidate < now) year += 1
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// ---- Understanding free text --------------------------------------------------

export function parse(text, trip, ctx) {
  const t = text.toLowerCase().replace(/[’`]/g, "'")
  const patch = {}
  const known = {}
  let family = ctx.family
  let m

  // Trip type
  if (/\b(winter|ski|skiing|snow|snowboard\w*)\b/.test(t)) patch.mode = 'winter'
  else if (/\b(beach|summer|seaside|coast)\b/.test(t)) patch.mode = 'beach'
  else if (/\b(business|meeting|conference|client)\b/.test(t)) patch.mode = 'business'
  if (/\b(dog|puppy)\b/.test(t)) patch.dog = !/\bno dog\b/.test(t)

  // Route
  const cities = findCitiesInText(t)
  if (cities.length >= 2) {
    patch.from = cities[0]
    patch.to = cities[1]
  } else if (cities.length === 1) {
    const saysFrom = re(`\\b(from|in|pick ?up (in|at)?)\\s+${CITIES[cities[0]].name.toLowerCase()}`).test(t)
    if (saysFrom || ctx.pending === 'from') patch.from = cities[0]
    else patch.to = cities[0]
  }

  // Duration and dates
  if ((m = re(`\\b${NUM}[ -](days?|nights?)\\b`).exec(t))) patch.days = toNum(m[1])
  else if (/\b(a|one) week\b/.test(t)) patch.days = 7
  else if (/\btwo weeks\b/.test(t)) patch.days = 14
  else if (/\bweekend\b/.test(t)) patch.days = 3
  if (patch.days) patch.days = Math.min(30, Math.max(1, patch.days))
  if (/after christmas|between the years/.test(t)) patch.start = isoThisSeason(12, 27)
  else if (/new year/.test(t)) patch.start = isoThisSeason(12, 30)

  // People
  if (/\b(family|kids|children|son|daughter)\b/.test(t)) family = true
  if ((m = re(`\\b${NUM} adults?\\b`).exec(t))) patch.adults = toNum(m[1])
  else if (/\b(wife|husband|partner|girlfriend|boyfriend|spouse)\b/.test(t)) patch.adults = Math.max(2, trip.adults)
  else if (family && trip.adults < 2) patch.adults = 2
  if (/\b(alone|just me|solo|by myself)\b/.test(t)) { patch.adults = 1; patch.children = [] }
  if ((m = re(`\\b${NUM} (kids?|children|child)\\b`).exec(t))) patch.children = withChildren(trip, toNum(m[1]))
  else if (/\bmy (son|daughter)\b/.test(t) && trip.children.length === 0) patch.children = withChildren(trip, 1)
  if (patch.adults != null && (patch.children || /\badults?\b/.test(t))) known.people = true
  if (patch.children) known.people = true
  if (/\b(alone|just me|solo|by myself)\b/.test(t)) known.people = true

  // Driver
  if ((m = /\b(?:i'?m|i am|driver is|aged?)\s*(\d{2})\b/.exec(t)) || (m = /\b(\d{2}) ?(?:years? old|yo)\b/.exec(t))) {
    patch.driverAge = Number(m[1])
    known.age = true
  }

  // Gear and luggage
  if ((m = re(`\\b${NUM} (pairs? of )?(skis|snowboards?|boards)\\b`).exec(t))) { patch.skis = toNum(m[1]); known.skis = true }
  else if (/\bno (skis|snowboards?)\b/.test(t)) { patch.skis = 0; known.skis = true }
  if ((m = re(`\\b${NUM} (big |large )?(suitcases?|bags?)\\b`).exec(t))) { patch.luggage = { ...(patch.luggage || {}), large: toNum(m[1]) }; known.luggage = true }
  if ((m = re(`\\b${NUM} (carry-?ons?|backpacks?|small bags?)\\b`).exec(t))) { patch.luggage = { ...(patch.luggage || {}), carry: toNum(m[1]) }; known.luggage = true }

  // Answers to the question on screen
  const p = ctx.pending || ''
  if (p === 'people' && !known.people && (m = /^\s*(\d+)\s*(?:\+|and|&|,)\s*(\d+)\s*$/.exec(t))) {
    patch.adults = Number(m[1]); patch.children = withChildren(trip, Number(m[2])); known.people = true
  }
  if (p.startsWith('seat:')) {
    const i = Number(p.split(':')[1])
    const seat = /\b(no|none|own|not)\b/.test(t) ? 'none' : /baby|infant/.test(t) ? 'baby' : /toddler/.test(t) ? 'toddler' : /booster/.test(t) ? 'booster' : null
    if (seat) {
      const children = (patch.children || trip.children).map((c, j) => (j === i ? { seat } : c))
      patch.children = children
    }
  }
  if (p === 'skis' && !known.skis) {
    if (/\b(no|none|nope)\b/.test(t)) { patch.skis = 0; known.skis = true }
    else if ((m = re(`\\b${NUM}\\b`).exec(t))) { patch.skis = toNum(m[1]); known.skis = true }
  }
  if (p === 'age' && !known.age && (m = /\b(\d{2})\b/.exec(t))) { patch.driverAge = Number(m[1]); known.age = true }
  if (p === 'luggage' && !known.luggage) {
    if (/\b(less|fewer|lighter)\b/.test(t)) { patch.luggage = { large: Math.max(0, trip.luggage.large - 1) }; known.luggage = true }
    else if (/\bmore\b/.test(t)) { patch.luggage = { large: trip.luggage.large + 1 }; known.luggage = true }
    else if (/\b(yes|yep|right|fine|ok|okay|good|perfect|correct|looks)\b/.test(t)) known.luggage = true
  }

  return { patch, known, family }
}

// ---- Applying a patch and keeping derived defaults in step --------------------

function commit(trip, ctx, patch, known = {}, family = ctx.family) {
  let next = applyPatch(trip, patch)
  const nextCtx = { ...ctx, family, known: { ...ctx.known, ...known } }
  const peopleChanged = next.adults !== trip.adults || next.children.length !== trip.children.length
  if (peopleChanged && !nextCtx.known.luggage && !patch.luggage) {
    next = { ...next, luggage: estimateLuggage(next.adults, next.children.length) }
  }
  if (next.mode !== 'winter' && trip.mode === 'winter' && !known.skis) next = { ...next, skis: 0 }
  return { trip: next, ctx: nextCtx }
}

function describeChanges(prev, next) {
  const out = []
  if (next.mode !== prev.mode && next.mode) out.push(`${next.mode} trip`)
  if ((next.from !== prev.from || next.to !== prev.to || next.days !== prev.days) && next.to) {
    const km = routeKm(next)
    out.push(next.from
      ? `${CITIES[next.from].name} → ${CITIES[next.to].name}${km ? ` (about ${km.toLocaleString('en-GB')} km with local driving)` : ''}`
      : `heading to ${CITIES[next.to].name}`)
  }
  if (next.days !== prev.days || next.start !== prev.start) out.push(`${plural(next.days, 'day', 'days')} from ${formatDate(next.start)}`)
  if (next.adults !== prev.adults || next.children.length !== prev.children.length) {
    out.push(plural(next.adults, 'adult', 'adults') + (next.children.length ? ` with ${plural(next.children.length, 'child', 'children')}` : ''))
  }
  next.children.forEach((c, i) => {
    const before = prev.children[i]?.seat
    if (c.seat && c.seat !== before) out.push(c.seat === 'none' ? `no seat for child ${i + 1}` : `${SEAT_TYPES[c.seat].toLowerCase()} for child ${i + 1}`)
  })
  if (next.skis !== prev.skis) out.push(next.skis ? `${next.skis} pair${next.skis > 1 ? 's' : ''} of skis` : 'no skis')
  if (next.driverAge !== prev.driverAge && next.driverAge != null) out.push(next.driverAge < 25 ? `driver aged ${next.driverAge}` : 'driver 25 or older')
  if (next.dog !== prev.dog) out.push(next.dog ? 'your dog' : 'no dog')
  if (next.luggage.large !== prev.luggage.large || next.luggage.carry !== prev.luggage.carry) {
    out.push(`${plural(next.luggage.large, 'big suitcase', 'big suitcases')}${next.luggage.carry ? ` plus ${plural(next.luggage.carry, 'small bag', 'small bags')}` : ''}`)
  }
  if (next.extras.extraDriver !== prev.extras.extraDriver && next.extras.extraDriver != null) out.push(next.extras.extraDriver ? 'a second driver' : 'no second driver')
  if (!out.length) return ''
  const last = out.pop()
  const list = out.length ? `${out.join(', ')} and ${last}` : last
  return `Got it: ${list}.`
}

// ---- What to ask next -----------------------------------------------------------

const ROUTE_CHIPS = [
  { label: 'Munich → Innsbruck', patch: { from: 'munich', to: 'innsbruck' } },
  { label: 'Frankfurt → Paris', patch: { from: 'frankfurt', to: 'paris' } },
  { label: 'Berlin → Hamburg', patch: { from: 'berlin', to: 'hamburg' } },
]

export function nextQuestion(trip, ctx) {
  if (!trip.to) return { id: 'route', text: 'Where are you heading?', chips: ROUTE_CHIPS }
  if (!trip.from) {
    return {
      id: 'from', text: 'Where do you want to pick up the car?',
      chips: ['munich', 'frankfurt', 'berlin', 'zurich'].map((id) => ({ label: CITIES[id].name, patch: { from: id } })),
    }
  }
  if (ctx.family && !ctx.known.people) {
    const opt = (a, c) => ({ label: `${plural(a, 'adult', 'adults')}${c ? `, ${plural(c, 'child', 'children')}` : ''}`, patch: { adults: a, children: withChildren(trip, c) }, known: { people: true } })
    return { id: 'people', text: 'Who is coming along?', chips: [opt(2, 1), opt(2, 2), opt(2, 3), opt(1, 1)] }
  }
  const i = trip.children.findIndex((c) => c.seat == null)
  if (i >= 0) {
    const chips = [['No seat', 'none'], ['Baby seat', 'baby'], ['Toddler seat', 'toddler'], ['Booster', 'booster']].map(([label, seat]) => ({
      label, patch: { children: trip.children.map((c, j) => (j === i ? { seat } : c)) },
    }))
    const text = trip.children.length === 1
      ? 'Does your child need a car seat?'
      : i === 0 ? `Do the kids need car seats? Let's start with child 1.` : `And child ${i + 1}?`
    return { id: `seat:${i}`, text, chips }
  }
  if (trip.mode === 'winter' && !ctx.known.skis) {
    return {
      id: 'skis', text: 'Are you bringing skis or snowboards?',
      chips: [0, 1, 2, 3, 4].map((n) => ({ label: n ? `${n} pair${n > 1 ? 's' : ''}` : 'None', patch: { skis: n }, known: { skis: true } })),
    }
  }
  if (trip.driverAge == null && !ctx.known.age) {
    return {
      id: 'age', text: 'How old is the main driver? It decides which cars you can rent.',
      chips: [['18–20', 19], ['21–24', 23], ['25 or older', 30]].map(([label, age]) => ({ label, patch: { driverAge: age }, known: { age: true } })),
    }
  }
  if (!ctx.known.luggage) {
    const { large, carry } = trip.luggage
    return {
      id: 'luggage',
      text: `I've packed ${plural(large, 'big suitcase', 'big suitcases')}${carry ? ` and ${plural(carry, 'small bag', 'small bags')}` : ''}. Does that look right?`,
      chips: [
        { label: 'Looks right', patch: {}, known: { luggage: true } },
        { label: 'One suitcase less', patch: { luggage: { large: Math.max(0, large - 1) } }, known: { luggage: true } },
        { label: 'One suitcase more', patch: { luggage: { large: large + 1 } }, known: { luggage: true } },
      ],
    }
  }
  return null
}

function closing(trip) {
  const r = resolveTrip(trip)
  const parts = []
  if (r.roofBox) parts.push('a roof box')
  const seats = trip.children.filter((c) => c.seat && c.seat !== 'none').length
  if (seats) parts.push(plural(seats, 'child seat', 'child seats'))
  if (trip.mode === 'winter') parts.push('winter tyres')
  const withText = parts.length ? ` with ${parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1) : parts[0]}` : ''
  let km = ''
  if (r.km.route != null) {
    km = r.km.recommended
      ? ` Your route is about ${r.km.route.toLocaleString('en-GB')} km, more than the ${r.km.included.toLocaleString('en-GB')} km included, so I chose unlimited km. That saves you about ${euro(Math.round(r.km.extraKmCost - r.km.unlimitedCost))}.`
      : ` The ${r.km.included.toLocaleString('en-GB')} km included easily covers your route of about ${r.km.route.toLocaleString('en-GB')} km.`
  }
  const chips = []
  const driver = r.extras.find((e) => e.id === 'extraDriver')
  if (driver && !driver.on) chips.push({ label: 'Add a second driver', patch: { extras: { extraDriver: true } } })
  chips.push({ label: 'Book this trip', action: 'book' })
  return {
    role: 'assistant',
    text: `Here's your trip: ${carNoun(r.car)} (${r.car.example})${withText}.${km} Total ${euro(r.total)}. Change anything in the picture and I'll keep up.`,
    chips,
  }
}

function followUp(prevTrip, trip, ctx) {
  const summary = describeChanges(prevTrip, trip)
  const q = nextQuestion(trip, ctx)
  if (q) {
    return { ctx: { ...ctx, pending: q.id }, message: { role: 'assistant', text: [summary, q.text].filter(Boolean).join(' '), chips: q.chips } }
  }
  if (!ctx.done) {
    const msg = closing(trip)
    return { ctx: { ...ctx, pending: null, done: true }, message: { ...msg, text: [summary, msg.text].filter(Boolean).join(' ') } }
  }
  const total = euro(resolveTrip(trip).total)
  return { ctx: { ...ctx, pending: null }, message: { role: 'assistant', text: summary ? `${summary} Your total is now ${total}.` : `Your total is ${total}. Tell me what to change, or adjust the picture.` } }
}

// Customer typed something.
export function respond(text, trip, ctx) {
  const { patch, known, family } = parse(text, trip, ctx)
  const res = commit(trip, ctx, patch, known, family)
  const changed = JSON.stringify(res.trip) !== JSON.stringify(trip) || JSON.stringify(res.ctx.known) !== JSON.stringify(ctx.known)
  if (!changed) {
    const q = ctx.pending ? nextQuestion(trip, ctx) : null
    return {
      trip, ctx,
      message: { role: 'assistant', text: `I didn't catch that. Try something like "ski trip from Munich to Innsbruck with my family", or change things in the picture.${q ? ' ' + q.text : ''}`, chips: q?.chips },
    }
  }
  const f = followUp(trip, res.trip, res.ctx)
  return { trip: res.trip, ctx: f.ctx, message: f.message }
}

// Customer tapped a suggestion chip.
export function respondToChip(chip, trip, ctx) {
  const res = commit(trip, ctx, chip.patch || {}, chip.known || {}, ctx.family)
  const f = followUp(trip, res.trip, res.ctx)
  return { trip: res.trip, ctx: f.ctx, message: f.message }
}

export const greeting = {
  role: 'assistant',
  text: 'Hi! Tell me about your trip: where you are going, who is coming and what you are bringing. I will put together the right car, and you can adjust everything in the picture.',
  chips: [
    { label: 'Ski trip with my family', text: 'Winter trip from Munich to Innsbruck with my family for 5 days after Christmas' },
    { label: 'Business trip', text: 'Business trip from Frankfurt to Paris for 3 days, just me' },
    { label: 'Weekend with my dog', text: 'Weekend from Berlin to Hamburg with my partner and our dog' },
  ],
}
