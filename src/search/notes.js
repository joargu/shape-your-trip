import { parseIso, dayCount } from './parse.js'
import { GROUP_LABEL } from './offers.js'
import { plural, niceDate } from '../i18n.js'
import { childrenBySeat } from '../trip/childSeats.js'
import { tripExtras } from '../trip/suggestExtras.js'

// The assistant's messages: what changed between two snapshots of { trip, search, want },
// whether from typing or from the + / − buttons. Each message is { text, kind }.

// Wishes that don't filter cars but steer the suggested extras.
const wishes = (p = {}, t) => [
  p.flexible && t('Flexible booking'),
  p.fast && t('Quick pickup'),
  p.terminal && t('Drop-off at the terminal'),
  p.noRefuel && t('No refuelling before you return it'),
].filter(Boolean)

const filters = (w, t) => [
  w.group && t('Car type: {group}', { group: t(GROUP_LABEL[w.group]) }),
  w.electric && t('Electric cars only'),
  w.noEv && t('No electric cars'),
  w.hybrid && t('Hybrids only'),
  w.trans && (w.trans === 'manual' ? t('Manual gearbox') : t('Automatic gearbox')),
  w.cheapest && t('Cheapest first'),
].filter(Boolean)

export function changeNotes(a, b, t) {
  const out = []
  const say = (text) => out.push({ text, kind: 'note' })
  if (a.search.place !== b.search.place) say(t('Pickup and return at {place}', { place: b.search.place }))
  if (a.search.from !== b.search.from || a.search.to !== b.search.to) {
    say(`${niceDate(parseIso(b.search.from))} → ${niceDate(parseIso(b.search.to))} · ${plural(dayCount(b.search.from, b.search.to), '1 day', '{n} days')}`)
  }
  if (a.search.time !== b.search.time) say(t('Pickup at {time}', { time: b.search.time }))

  const ta = a.trip
  const tb = b.trip
  if (ta.adults !== tb.adults) say(plural(tb.adults, '1 adult travelling', '{n} adults travelling'))
  const ka = childrenBySeat(ta.children)
  const kb = childrenBySeat(tb.children)
  if (ka.baby !== kb.baby || ka.toddler !== kb.toddler || ka.booster !== kb.booster) {
    const n = tb.children.length
    say(n ? plural(n, 'A child seat for 1 child', 'Child seats for {n} children') : t('No children'))
  }
  if (ta.luggage.large !== tb.luggage.large) say(tb.luggage.large ? plural(tb.luggage.large, '1 suitcase', '{n} suitcases') : t('No suitcases'))
  if (ta.luggage.carry !== tb.luggage.carry) say(tb.luggage.carry ? plural(tb.luggage.carry, '1 small bag', '{n} small bags') : t('No small bags'))
  if (ta.skis !== tb.skis) say(tb.skis ? plural(tb.skis, '1 pair of skis', '{n} pairs of skis') : t('No skis'))
  if (ta.dog !== tb.dog) say(tb.dog ? t('Your dog is coming along') : t('No dog'))

  const fa = [...filters(a.want, t), ...wishes(a.trip.prefs, t)]
  const fb = [...filters(b.want, t), ...wishes(b.trip.prefs, t)]
  fb.filter((f) => !fa.includes(f)).forEach(say)
  fa.filter((f) => !fb.includes(f)).forEach((f) => say(t('No longer: {filter}', { filter: f })))
  // Flexible: what's true for every booking here.
  if (b.trip.prefs?.flexible && !a.trip.prefs?.flexible) say(t('Nothing is charged now. You pay at pickup.'))

  // Extras that have just become worth adding.
  const ea = tripExtras(ta, a.search, t).map((x) => x.name)
  const fresh = tripExtras(tb, b.search, t).filter((x) => !ea.includes(x.name))
  if (fresh.length) out.push({ text: t('Worth adding when you book: {list}', { list: fresh.map((x) => x.name).join(', ') }), kind: 'extras' })
  return out
}
