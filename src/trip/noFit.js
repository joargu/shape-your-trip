import { chooseCar, fitCheck, peopleCount } from './engine.js'

// When no single car fits the trip: who and what is left over, and the smallest extra car
// that would take it. Sixt books one car per reservation, so this is advice for a second,
// separate booking; nothing is added to this one.
export function splitPlan(t, resolved) {
  const { car, roofBox } = resolved
  const fit = fitCheck(car, t, roofBox)
  const extraPeople = Math.max(0, peopleCount(t) - car.seats)
  const extraSlots = Math.max(0, fit.need - fit.cap)
  if (!extraPeople && !extraSlots) return null
  const rest = {
    ...t, adults: Math.max(1, extraPeople), children: [], dog: false, skis: 0, carOverride: null,
    luggage: { large: Math.ceil(extraSlots / 2), carry: 0 },
  }
  const pick = chooseCar(rest)
  return {
    main: { car, roofBox, people: peopleCount(t) - extraPeople, perDay: car.perDay },
    second: pick ? { car: pick.car, roofBox: pick.roofBox, people: extraPeople, perDay: pick.cost } : null,
  }
}
