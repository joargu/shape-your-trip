import { parse, parseIso, dayCount } from './parse.js'
import { GROUP_LABEL } from './offers.js'
import { plural, niceDate } from '../i18n.js'

// What the assistant understood from the typed text, as short notes for its speech bubbles:
// "Added child seats for 2 children", "Added 2 pairs of skis", "Only SUVs", …
// Only what was actually said is listed (defaults that were filled in are left out).
export function notesFor(text, t) {
  if (!text.trim()) return []
  const p = parse(text)
  const notes = []
  if (!p.assumed.has('place')) notes.push(t('Pickup and return at {place}', { place: p.place }))
  if (!p.assumed.has('dates')) {
    const days = dayCount(p.from, p.to)
    notes.push(`${niceDate(parseIso(p.from))} → ${niceDate(parseIso(p.to))} · ${plural(days, '1 day', '{n} days')}`)
  }
  if (!p.assumed.has('time')) notes.push(t('Pickup at {time}', { time: p.time }))

  const { adults, childCount, large, skis, dog } = p.party
  if (adults != null) notes.push(plural(adults, 'Added 1 adult', 'Added {n} adults'))
  if (childCount) notes.push(childCount > 1 ? t('Added seats for {n} children', { n: childCount }) : t('Added a seat for 1 child'))
  if (large) notes.push(plural(large, 'Added 1 suitcase', 'Added {n} suitcases'))
  if (skis) notes.push(plural(skis, 'Added 1 pair of skis', 'Added {n} pairs of skis'))
  if (dog) notes.push(t('Added your dog'))

  const w = p.want
  if (w.group) notes.push(t('Car type: {group}', { group: t(GROUP_LABEL[w.group]) }))
  if (w.electric) notes.push(t('Electric cars only'))
  if (w.noEv) notes.push(t('No electric cars'))
  if (w.hybrid) notes.push(t('Hybrids only'))
  if (w.trans) notes.push(w.trans === 'manual' ? t('Manual gearbox') : t('Automatic gearbox'))
  if (w.cheapest) notes.push(t('Cheapest first'))
  return notes
}
