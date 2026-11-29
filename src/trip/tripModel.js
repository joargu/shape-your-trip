// The single trip object. The chat, the scene and the summary all read and write this.

function isoInDays(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

export const initialTrip = {
  mode: null, // 'winter' | 'beach' | 'business' | null
  from: null, // city id, see catalog.js
  to: null,
  start: isoInDays(14), // pickup date, YYYY-MM-DD
  days: 4,
  adults: 1,
  children: [], // [{ seat: null | 'none' | 'baby' | 'toddler' | 'booster' }]
  driverAge: null,
  luggage: { large: 1, carry: 1 },
  skis: 0, // pairs of skis or snowboards
  dog: false,
  carOverride: null, // car id the customer picked by hand, otherwise automatic
  kmChoice: null, // null = follow recommendation, true/false = customer's choice
  flex: false,
  extras: {}, // { extraId: true/false } customer overrides
  prefs: {}, // comfort and flexibility wishes from the typed text: { flexible, fast, noRefuel, terminal }
}

// Merge a partial update into the trip. Arrays are replaced, small objects merged.
export function applyPatch(trip, patch) {
  if (!patch) return trip
  const next = { ...trip, ...patch }
  if (patch.luggage) next.luggage = { ...trip.luggage, ...patch.luggage }
  if (patch.extras) next.extras = { ...trip.extras, ...patch.extras }
  return next
}

export function withChildren(trip, count) {
  const children = trip.children.slice(0, count)
  while (children.length < count) children.push({ seat: null })
  return children
}

export function formatDate(iso) {
  const d = new Date(iso + 'T12:00:00')
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
