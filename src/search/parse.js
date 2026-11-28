// Natural-language search without a language model: regexes and a small date parser.
// It only sets what the person said. Missing place, dates and time get defaults marked "assumed".

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MON_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const dayCount = (from, to) => Math.max(1, Math.round((parseIso(to) - parseIso(from)) / 864e5))

function nextOccurrence(month, day, today) {
  let d = new Date(today.getFullYear(), month, day)
  if (d < addDays(today, -1)) d = new Date(today.getFullYear() + 1, month, day)
  return d
}

function findDates(s, today) {
  const out = []
  const a = new RegExp(`${MON_RE}\\s*(\\d{1,2})(?!\\d)`, 'g') // dec 4
  const b = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\.?\\s*(?:of\\s+)?${MON_RE}`, 'g') // 4 dec, 4th of december
  let m
  while ((m = a.exec(s))) out.push({ i: m.index, d: nextOccurrence(MONTHS.indexOf(m[1]), +m[2], today) })
  while ((m = b.exec(s))) out.push({ i: m.index, d: nextOccurrence(MONTHS.indexOf(m[2]), +m[1], today) })
  return out.sort((x, y) => x.i - y.i).map((x) => x.d)
}

export const DEFAULT_PLACE = 'Munich Airport'

export function parse(text, today = new Date()) {
  const s = ` ${text.toLowerCase()} `
  const assumed = new Set()
  const out = {
    place: DEFAULT_PLACE, from: iso(addDays(today, 1)), to: '', time: '10:00',
    party: {}, // only the fields that were mentioned
    want: { group: '', electric: false, noEv: false, hybrid: false, trans: '', cheapest: false, bags4: false },
    bagsWhy: '',
    assumed,
  }

  // Where: "at/in/near <place>" up to the next keyword or punctuation
  const place = /\b(?:at|in|near|from)\s+([a-zäöüß][a-zäöüß.\- ]{2,40}?)(?=\s+(?:tomorrow|today|next|this|for|on|from|until|to|with|at|and|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b|[,.;]|\s*\d|\s*$)/.exec(s)
  if (place) out.place = place[1].trim().replace(/\b\w/g, (c) => c.toUpperCase())
  else assumed.add('place')

  // When
  let len = 1
  let explicit = false
  const forDays = /for (\d+) days?/.exec(s)
  if (forDays) { len = +forDays[1]; explicit = true }
  const dates = findDates(s, today)
  if (dates.length) {
    out.from = iso(dates[0]); explicit = true
    if (dates[1] && dates[1] > dates[0]) out.to = iso(dates[1])
  } else if (/next weekend/.test(s)) {
    const sat = addDays(today, ((6 - today.getDay() + 7) % 7) + 7 || 7)
    out.from = iso(sat); len = 2; explicit = true
  } else if (/this weekend/.test(s)) {
    out.from = iso(addDays(today, (6 - today.getDay() + 7) % 7)); len = 2; explicit = true
  } else if (/\btoday\b/.test(s)) { out.from = iso(today); explicit = true }
  else if (/\btomorrow\b/.test(s)) explicit = true
  else if (/next week\b/.test(s)) { out.from = iso(addDays(today, 7 - ((today.getDay() + 6) % 7))); len = 3; explicit = true }
  if (!out.to) out.to = iso(addDays(parseIso(out.from), len))
  if (!explicit) assumed.add('dates')

  const t = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/.exec(s)
  if (t) { const h = (+t[1] % 12) + (t[3] === 'pm' ? 12 : 0); out.time = `${String(h).padStart(2, '0')}:${t[2] || '00'}` }
  else assumed.add('time')

  // Who and what
  const kids = /(\d+)\s*(kids|children|child|toddlers?|babies|baby)/.exec(s)
  const pax = /(\d+)\s*(people|persons?|passengers|adults|of us|travell?ers)/.exec(s)
  const kidCount = kids ? +kids[1] : 0
  if (pax || kids) {
    const total = pax ? +pax[1] : 0
    out.party.adults = Math.max(1, pax ? (/adults/.test(pax[2]) ? total : total - kidCount) : 2)
    out.party.childCount = kidCount
  }
  const bags = /(\d+)\s*(bags|suitcases|luggage|cases)/.exec(s)
  if (bags) out.party.large = +bags[1]
  else {
    const vague = /(lots of|plenty of|a lot of|loads of|big|large|heavy|much) (luggage|bags|suitcases)|ski (trip|gear|holiday)/.exec(s)
    if (vague) { out.party.large = 4; out.bagsWhy = vague[0] }
  }
  const skis = /(\d+)?\s*(?:pairs? of )?(skis|snowboards?)/.exec(s)
  if (skis) out.party.skis = skis[1] ? +skis[1] : 1
  if (/\bdog\b/.test(s)) out.party.dog = true

  // Filters
  if (/\bsuv\b/.test(s)) out.want.group = 'SUV'
  if (/\bvan\b/.test(s)) out.want.group = 'VAN'
  if (/estate|wagon|kombi/.test(s)) out.want.group = 'ESTATE'
  if (/(not|no|non|without)[ -](an? )?(electric|ev)\b|petrol|diesel/.test(s)) out.want.noEv = true
  else if (/electric|\bev\b/.test(s)) out.want.electric = true
  if (/hybrid/.test(s)) out.want.hybrid = true
  if (/automatic/.test(s)) out.want.trans = 'automatic'
  if (/manual/.test(s)) out.want.trans = 'manual'
  if (/cheap/.test(s)) out.want.cheapest = true
  return out
}
