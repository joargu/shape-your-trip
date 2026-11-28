// Child age groups and the Sixt seat each one needs. Sixt's own descriptions overlap
// (baby seat up to 4 years / 61–105 cm, child seat about 15 months–12 years / 76–150 cm,
// booster 8–12 years / 135–150 cm), so each group gets the seat that fits it best.
// `seat` is the value stored on each child in the trip (see tripModel.js).
export const AGE_GROUPS = [
  { seat: 'baby', label: 'Under 15 months', seatName: 'Baby seat' },
  { seat: 'toddler', label: '15 months – 7 years', seatName: 'Child seat' },
  { seat: 'booster', label: '8 – 12 years', seatName: 'Booster seat' },
]

// Children added without a group (or from older trips) count as 15 months – 7 years.
export const DEFAULT_SEAT = 'toddler'
export const ageGroupOf = (child) => (child?.seat === 'baby' || child?.seat === 'booster' ? child.seat : DEFAULT_SEAT)

export function childrenBySeat(children) {
  const n = { baby: 0, toddler: 0, booster: 0 }
  for (const c of children) n[ageGroupOf(c)]++
  return n
}

// Which of our groups a Sixt child-seat extra is for, from its title and description
// (English or German), else from Sixt's usual charge codes. null: not a child seat.
const CODES = { BS: 'baby', CS: 'toddler', BO: 'booster' }
export function seatKindOf(addon) {
  const text = `${addon.title || addon.name || ''} ${addon.description || ''}`.toLowerCase()
  if (/booster|sitzerhöhung|sitzerhoehung/.test(text)) return 'booster'
  if (/rear-facing|rearward|rückwärts|baby|infant|babyschale/.test(text)) return 'baby'
  if (/child seat|kindersitz|toddler/.test(text)) return 'toddler'
  return CODES[addon.charge_code] || null
}
