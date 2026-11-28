// Demo catalog. All prices are illustrative placeholders, not real Sixt prices.

// Trunk capacity is measured in "slots": a big suitcase takes 2, a carry-on 1.
export const CARS = [
  { id: 'compact', name: 'Compact', example: 'VW Golf or similar', seats: 5, trunk: 4, length: 0.82, perDay: 52, minAge: 18, throughLoad: false },
  { id: 'sedan', name: 'Midsize sedan', example: 'BMW 3 Series or similar', seats: 5, trunk: 6, length: 0.92, perDay: 86, minAge: 21, throughLoad: false },
  { id: 'estate', name: 'Estate', example: 'BMW 3 Series Touring or similar', seats: 5, trunk: 9, length: 0.95, perDay: 94, minAge: 21, throughLoad: true },
  { id: 'suv', name: 'SUV', example: 'BMW X3 or similar', seats: 5, trunk: 10, length: 0.96, perDay: 109, minAge: 21, throughLoad: false },
  { id: 'van', name: 'Van', example: 'Mercedes V-Class or similar', seats: 7, trunk: 14, length: 1, perDay: 139, minAge: 23, throughLoad: true },
]

export const PRICES = {
  roofBox: 12, // per day
  roofBoxSlots: 4, // extra slots a roof box adds for bags
  childSeat: 8,
  winterTyres: 6,
  youngDriver: 15,
  petCover: 5,
  extraDriver: 9,
  flex: 4.5,
  unlimitedKm: 4.25,
  extraKm: 0.42, // per km above the included distance
}

export const KM_PER_DAY = 300 // included distance per rental day
export const LOCAL_KM_PER_DAY = 25 // assumed driving around at the destination

export const SEAT_TYPES = {
  baby: 'Baby seat',
  toddler: 'Toddler seat',
  booster: 'Booster seat',
}

export const MODES = [
  { id: 'winter', label: 'Winter', icon: '❄' },
  { id: 'beach', label: 'Beach', icon: '☀' },
  { id: 'business', label: 'Business', icon: '▣' },
]

// lat, lng. Road distance is estimated from straight-line distance.
export const CITIES = {
  munich: { name: 'Munich', lat: 48.137, lng: 11.575, aliases: ['münchen', 'muenchen'] },
  innsbruck: { name: 'Innsbruck', lat: 47.269, lng: 11.404 },
  berlin: { name: 'Berlin', lat: 52.52, lng: 13.405 },
  hamburg: { name: 'Hamburg', lat: 53.551, lng: 9.993 },
  frankfurt: { name: 'Frankfurt', lat: 50.11, lng: 8.682 },
  cologne: { name: 'Cologne', lat: 50.937, lng: 6.96, aliases: ['köln', 'koeln'] },
  stuttgart: { name: 'Stuttgart', lat: 48.775, lng: 9.182 },
  dresden: { name: 'Dresden', lat: 51.05, lng: 13.737 },
  vienna: { name: 'Vienna', lat: 48.208, lng: 16.373, aliases: ['wien'] },
  salzburg: { name: 'Salzburg', lat: 47.809, lng: 13.055 },
  kitzbuehel: { name: 'Kitzbühel', lat: 47.446, lng: 12.392, aliases: ['kitzbühel', 'kitzbuhel'] },
  garmisch: { name: 'Garmisch', lat: 47.492, lng: 11.095, aliases: ['garmisch-partenkirchen'] },
  zurich: { name: 'Zurich', lat: 47.376, lng: 8.541, aliases: ['zürich'] },
  zermatt: { name: 'Zermatt', lat: 46.02, lng: 7.75 },
  chamonix: { name: 'Chamonix', lat: 45.924, lng: 6.869 },
  cortina: { name: 'Cortina', lat: 46.54, lng: 12.136, aliases: ["cortina d'ampezzo", 'dolomites'] },
  milan: { name: 'Milan', lat: 45.464, lng: 9.19, aliases: ['milano'] },
  como: { name: 'Lake Como', lat: 45.808, lng: 9.085, aliases: ['lake como'] },
  venice: { name: 'Venice', lat: 45.44, lng: 12.316 },
  prague: { name: 'Prague', lat: 50.075, lng: 14.437 },
  paris: { name: 'Paris', lat: 48.856, lng: 2.352 },
  lyon: { name: 'Lyon', lat: 45.764, lng: 4.835 },
  barcelona: { name: 'Barcelona', lat: 41.385, lng: 2.173 },
  amsterdam: { name: 'Amsterdam', lat: 52.367, lng: 4.904 },
}

export function findCity(text) {
  const t = text.toLowerCase().trim()
  for (const [id, c] of Object.entries(CITIES)) {
    if (t === c.name.toLowerCase() || t === id || (c.aliases || []).includes(t)) return id
  }
  return null
}

// Returns city ids in the order they appear in the text.
export function findCitiesInText(text) {
  const t = text.toLowerCase()
  const hits = []
  for (const [id, c] of Object.entries(CITIES)) {
    for (const name of [c.name.toLowerCase(), id, ...(c.aliases || [])]) {
      const m = new RegExp(`(^|[^a-zäöüß])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-zäöüß])`).exec(t)
      if (m) { hits.push({ id, i: m.index }); break }
    }
  }
  return hits.sort((a, b) => a.i - b.i).map((h) => h.id)
}
