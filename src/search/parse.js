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

const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const DOW_RE = '(sun|mon|tue|wed|thu|fri|sat)[a-z]*'
const SEP = '\\s*(?:-|–|—|to|until|till|through|thru)\\s*'
const ORD = '(?:st|nd|rd|th)?'

function nextWeekday(dow, today, { next = false, strict = false } = {}) {
  let diff = (dow - today.getDay() + 7) % 7
  if (diff === 0 && strict) diff = 7
  if (next && diff < 7) diff += diff === 0 ? 7 : 0
  return addDays(today, diff)
}

// Returns the dates found (in order of appearance) and the text with the date words blanked out,
// so the place parser doesn't mistake "dec" or "friday" for a place.
function findDates(text, today) {
  let s = text
  const hits = [] // { i, d }
  const take = (re, fn) => {
    s = s.replace(re, (...m) => {
      const idx = m[m.length - 2]
      const r = fn(m)
      if (r) { r.forEach((d, k) => hits.push({ i: idx + k * 0.01, d, wd: r.wd })); return ' '.repeat(m[0].length) }
      return m[0]
    })
  }
  const valid = (y, mo, d) => { const x = new Date(y, mo, d); return x.getMonth() === mo && x.getDate() === d ? x : null }
  const yr = (v) => (v < 100 ? 2000 + v : v)

  take(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => { const d = valid(+m[1], +m[2] - 1, +m[3]); return d && [d] })
  // 4.12. / 4.12.2026 / 4/12 (day first, European)
  take(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\.?(?!\d)/g, (m) => {
    const mo = +m[2] - 1
    if (mo > 11) return null
    const d = m[3] ? valid(yr(+m[3]), mo, +m[1]) : nextOccurrence(mo, +m[1], today)
    return d && [d]
  })
  // 4-7 dec, 4th to 7th of december
  take(new RegExp(`(\\d{1,2})${ORD}\\.?${SEP}(\\d{1,2})${ORD}\\.?\\s*(?:of\\s+)?${MON_RE}`, 'g'), (m) => {
    const mo = MONTHS.indexOf(m[3]); const a = nextOccurrence(mo, +m[1], today)
    return [a, valid(a.getFullYear(), mo, +m[2])].filter(Boolean)
  })
  // dec 4-7, december 4th to 7th
  take(new RegExp(`${MON_RE}\\s*(\\d{1,2})${ORD}${SEP}(\\d{1,2})${ORD}(?!\\d)`, 'g'), (m) => {
    const mo = MONTHS.indexOf(m[1]); const a = nextOccurrence(mo, +m[2], today)
    return [a, valid(a.getFullYear(), mo, +m[3])].filter(Boolean)
  })
  // dec 4, 4 dec, 4th of december
  take(new RegExp(`${MON_RE}\\s*(\\d{1,2})${ORD}(?!\\d)`, 'g'), (m) => [nextOccurrence(MONTHS.indexOf(m[1]), +m[2], today)])
  take(new RegExp(`(\\d{1,2})${ORD}\\.?\\s*(?:of\\s+)?${MON_RE}`, 'g'), (m) => [nextOccurrence(MONTHS.indexOf(m[2]), +m[1], today)])
  // day after tomorrow, in 3 days / 2 weeks
  take(/day after tomorrow/g, () => [addDays(today, 2)])
  take(/\bin (\d+|a|one|two|three) (day|week)s?\b/g, (m) => {
    const n = { a: 1, one: 1, two: 2, three: 3 }[m[1]] ?? +m[1]
    return [addDays(today, n * (m[2] === 'week' ? 7 : 1))]
  })
  // a month on its own: "in january", "mid january", "end of january", "first week of january"
  let monthLen = 0
  take(new RegExp(`\\b(in\\s+|early\\s+|mid\\s+|late\\s+|end of\\s+|(?:the\\s+)?(?:first|second|last)\\s+week of\\s+)?${MON_RE}(?=\\s|[,.;]|$)`, 'g'), (m) => {
    const pre = (m[1] || '').trim()
    if (m[2] === 'may' && !pre) return null
    const mo = MONTHS.indexOf(m[2])
    let day = 1, len = 0
    if (/^early/.test(pre)) day = 3
    else if (/^mid/.test(pre)) day = 15
    else if (/^(late|end)/.test(pre)) day = 25
    else if (/first week/.test(pre)) { day = 1; len = 7 }
    else if (/second week/.test(pre)) { day = 8; len = 7 }
    else if (/last week/.test(pre)) { day = 22; len = 7 }
    let d = nextOccurrence(mo, day, today)
    // "in december" while it is already december: start tomorrow, not in the past
    if (mo === today.getMonth() && d.getFullYear() === today.getFullYear() && d <= today) d = addDays(today, 1)
    monthLen = len
    return [d]
  })
  // (next|this) friday, friday
  take(new RegExp(`\\b(?:(next|this|coming)\\s+)?${DOW_RE}\\b`, 'g'), (m) => {
    const dow = DOWS.indexOf(m[2])
    // "mon" alone is fine, but skip words that merely start like a weekday
    if (!new RegExp(`^(${DOWS.join('|')})(day|sday|nesday|rsday|urday|\\.)?$`).test(m[0].replace(/^(next|this|coming)\s+/, ''))) return null
    const r = [nextWeekday(dow, today, { strict: m[1] === 'next' })]
    r.wd = true
    return r
  })
  hits.sort((x, y) => x.i - y.i)
  return { dates: hits.map((h) => h.d), wd: hits.map((h) => !!h.wd), masked: s, monthLen }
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

  const { dates, wd, masked, monthLen } = findDates(s, today)

  // Where: "at/in/near <place>" up to the next keyword or punctuation
  const place = /\b(?:at|in|near|from)\s+(?!(?:to|until|till|and|for|on|the|with)\b)([a-zäöüß][a-zäöüß.\- ]{2,40}?)(?=\s+(?:tomorrow|today|next|this|for|on|from|until|to|with|at|and|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b|[,.;]|\s*\d|\s*$)/.exec(masked)
  if (place) out.place = place[1].trim().replace(/\b\w/g, (c) => c.toUpperCase())
  else assumed.add('place')

  // When
  let len = 1
  let explicit = false
  const WORDS = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 }
  const forDays = /\b(?:for\s+)?(\d+|a|one|two|three|four|five|six|seven)[ -](day|night|week)s?\b(?!\s*(?:from|ago))/.exec(masked)
  if (forDays && !/\bin\s*$/.test(masked.slice(0, forDays.index))) {
    len = (WORDS[forDays[1]] ?? +forDays[1]) * (forDays[2] === 'week' ? 7 : 1); explicit = true
  }
  if (dates.length) {
    out.from = iso(dates[0]); explicit = true
    if (monthLen && dates.length === 1 && len === 1) len = monthLen
    // "friday to monday": the second weekday is the next one after the first
    if (dates[1] && wd[1]) while (dates[1] <= dates[0]) dates[1] = addDays(dates[1], 7)
    if (dates[1] && dates[1] > dates[0]) out.to = iso(dates[1])
  } else if (/\bweekend\b/.test(s) && !/(next|this) weekend/.test(s)) {
    out.from = iso(nextWeekday(6, today)); len = 2; explicit = true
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

  const t24 = /\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*(?:am|pm))/.exec(masked)
  const t = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/.exec(s)
  if (t24 && !t) out.time = `${t24[1].padStart(2, '0')}:${t24[2]}`
  else if (t) { const h = (+t[1] % 12) + (t[3] === 'pm' ? 12 : 0); out.time = `${String(h).padStart(2, '0')}:${t[2] || '00'}` }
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
