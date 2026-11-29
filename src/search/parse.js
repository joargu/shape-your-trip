import { getLang } from '../i18n.js'

// Natural-language search without a language model: regexes and a small date parser (English and German).
// It only sets what the person said. Missing place, dates and time get defaults marked "assumed".

// English and German month names (prefix match: "januar", "dezember", "sept.")
const MON_KEYS = { jan: 0, feb: 1, mar: 2, 'mär': 2, apr: 3, may: 4, mai: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, okt: 9, nov: 10, dec: 11, dez: 11 }
const monIdx = (k) => MON_KEYS[k]
const MON_RE = '(jan|feb|mär|mar|apr|may|mai(?![a-zäöüß])|jun|jul|aug|sep|okt|oct|nov|dez|dec)[a-zäöüß]*\\.?'

export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const dayCount = (from, to) => Math.max(1, Math.round((parseIso(to) - parseIso(from)) / 864e5))

function nextOccurrence(month, day, today) {
  let d = new Date(today.getFullYear(), month, day)
  if (d < addDays(today, -1)) d = new Date(today.getFullYear() + 1, month, day)
  return d
}

const DOW_NAMES = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  sun: 0, mon: 1, tues: 2, tue: 2, wed: 3, thurs: 4, thur: 4, thu: 4, fri: 5, sat: 6,
  sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonnabend: 6,
}
const DOW_ALT = Object.keys(DOW_NAMES).sort((a, b) => b.length - a.length).join('|')
const SEP = '\\s*(?:-|–|—|to|until|till|through|thru|bis)\\s*'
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
    const mo = monIdx(m[3]); const a = nextOccurrence(mo, +m[1], today)
    return [a, valid(a.getFullYear(), mo, +m[2])].filter(Boolean)
  })
  // dec 4-7, december 4th to 7th
  take(new RegExp(`${MON_RE}\\s*(\\d{1,2})${ORD}${SEP}(\\d{1,2})${ORD}(?!\\d)`, 'g'), (m) => {
    const mo = monIdx(m[1]); const a = nextOccurrence(mo, +m[2], today)
    return [a, valid(a.getFullYear(), mo, +m[3])].filter(Boolean)
  })
  // dec 4, 4 dec, 4th of december
  take(new RegExp(`${MON_RE}\\s*(\\d{1,2})${ORD}(?!\\d)`, 'g'), (m) => [nextOccurrence(monIdx(m[1]), +m[2], today)])
  take(new RegExp(`(\\d{1,2})${ORD}\\.?\\s*(?:of\\s+)?${MON_RE}`, 'g'), (m) => [nextOccurrence(monIdx(m[2]), +m[1], today)])
  // day after tomorrow, in 3 days / 2 weeks
  take(/day after tomorrow|übermorgen/g, () => [addDays(today, 2)])
  take(/\bin (\d+|a|one|two|three|einem|einer|ein|zwei|drei) (day|week|tag|woche)(?:s|e|en|n)?(?![a-zäöüß])/g, (m) => {
    const n = { a: 1, one: 1, two: 2, three: 3, ein: 1, einem: 1, einer: 1, zwei: 2, drei: 3 }[m[1]] ?? +m[1]
    return [addDays(today, n * (/^w/.test(m[2]) ? 7 : 1))]
  })
  // a month on its own: "in january", "mid january", "end of january", "first week of january"
  let monthLen = 0
  take(new RegExp(`\\b(in\\s+|im\\s+|early\\s+|anfang\\s+|mid\\s+|mitte\\s+|late\\s+|end of\\s+|ende\\s+|(?:the\\s+|die\\s+)?(?:first|second|last|erste|zweite|letzte)\\s+(?:week of|woche (?:im|von|des))\\s+)?${MON_RE}(?=\\s|[,.;]|$)`, 'g'), (m) => {
    const pre = (m[1] || '').trim()
    if (m[2] === 'may' && !pre) return null
    const mo = monIdx(m[2])
    let day = 1, len = 0
    if (/^(early|anfang)/.test(pre)) day = 3
    else if (/^(mid|mitte)/.test(pre)) day = 15
    else if (/^(late|end|ende)/.test(pre)) day = 25
    else if (/first week|erste woche/.test(pre)) { day = 1; len = 7 }
    else if (/second week|zweite woche/.test(pre)) { day = 8; len = 7 }
    else if (/last week|letzte woche/.test(pre)) { day = 22; len = 7 }
    let d = nextOccurrence(mo, day, today)
    // "in december" while it is already december: start tomorrow, not in the past
    if (mo === today.getMonth() && d.getFullYear() === today.getFullYear() && d <= today) d = addDays(today, 1)
    monthLen = len
    return [d]
  })
  // (next|this) friday, friday / (nächsten) freitag
  take(new RegExp(`\\b(?:(next|this|coming|nächste[nrms]?|diese[nrms]?|kommende[nrms]?)\\s+)?(${DOW_ALT})\\.?(?![a-zäöüß])`, 'g'), (m) => {
    const r = [nextWeekday(DOW_NAMES[m[2]], today, { strict: /^(next|nächst)/.test(m[1] || '') })]
    r.wd = true
    return r
  })
  hits.sort((x, y) => x.i - y.i)
  return { dates: hits.map((h) => h.d), wd: hits.map((h) => !!h.wd), masked: s, monthLen }
}

export const defaultPlace = (lang) => (lang === 'de' ? 'Flughafen München' : 'Munich Airport')
export const DEFAULT_PLACE = defaultPlace('en')

export function parse(text, today = new Date(), lang = getLang()) {
  let s = ` ${text.toLowerCase()} `
  // "um 14 Uhr", "14.30 Uhr": take the time out first so "14.30" isn't read as a date
  let uhr = null
  const tu = /\b(\d{1,2})(?:[:.]([0-5]\d))?\s*uhr(?![a-zäöüß])/.exec(s)
  if (tu && +tu[1] <= 24) {
    let h = +tu[1] % 24
    if (/abends|nachmittags/.test(s) && h < 12) h += 12
    uhr = `${String(h).padStart(2, '0')}:${tu[2] || '00'}`
    s = s.replace(tu[0], ' '.repeat(tu[0].length))
  }
  const assumed = new Set()
  const out = {
    place: defaultPlace(lang), from: iso(addDays(today, 1)), to: '', time: '10:00',
    party: {}, // only the fields that were mentioned
    want: { group: '', electric: false, noEv: false, hybrid: false, trans: '', cheapest: false, bags4: false },
    prefs: {}, // comfort and flexibility wishes, for suggesting extras (see trip/suggestExtras.js)
    scene: '', // 'beach' | 'business' | '': the scenery of the "Your trip" picture in summer
    bagsWhy: '',
    assumed,
  }

  const { dates, wd, masked, monthLen } = findDates(s, today)

  // Where: "at/in/near <place>" up to the next keyword or punctuation
  const KW = 'tomorrow|today|next|this|for|on|from|until|to|with|at|and|morgen|heute|übermorgen|nächste[a-zäöüß]*|diese[a-zäöüß]*|für|ab|vom|bis|mit|um|und|am|im|nach'
  const place = new RegExp(`\\b(?:at|in|near|from|bei|am|ab|nahe)\\s+(?!(?:${KW}|the|der|die|das|einem|einer|zum|zur)\\b)([a-zäöüß][a-zäöüß.\\- ]{2,40}?)(?=\\s+(?:${KW}|jan|feb|mär|mar|apr|may|mai|jun|jul|aug|sep|okt|oct|nov|dez|dec)(?![a-zäöüß])|[,.;]|\\s*\\d|\\s*$)`).exec(masked)
  if (place) out.place = place[1].trim().replace(/(^|[\s-])([a-zäöü])/g, (_, a, c) => a + c.toUpperCase())
  else {
    // No "at/in": still recognise "Flughafen Köln", "Berlin Airport", "Hauptbahnhof Hamburg"
    const bare = /\b(flughafen\s+[a-zäöüß][a-zäöüß-]+|hauptbahnhof\s+[a-zäöüß][a-zäöüß-]+|[a-zäöüß][a-zäöüß-]+\s+(?:airport|hauptbahnhof|central station))/.exec(masked)
    if (bare) out.place = bare[1].replace(/(^|[\s-])([a-zäöü])/g, (_, x, c) => x + c.toUpperCase())
    else assumed.add('place')
  }

  // When
  let len = 1
  let explicit = false
  const WORDS = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6, sieben: 7 }
  const forDays = /\b(?:for\s+|für\s+)?(\d+|a|one|two|three|four|five|six|seven|ein|eine|einen|zwei|drei|vier|fünf|sechs|sieben)[ -](day|night|week|month|tag|nacht|nächt|woche(?!nend)|monat)[a-zäöüß]*(?!\s*(?:from|ago))/.exec(masked)
  if (forDays && !/\b(?:in|im)\s*$/.test(masked.slice(0, forDays.index))) {
    const unit = /^w/.test(forDays[2]) ? 7 : /^mon/.test(forDays[2]) ? 30 : 1 // a month counts as 30 days
    len = (WORDS[forDays[1]] ?? +forDays[1]) * unit; explicit = true
  }
  if (dates.length) {
    out.from = iso(dates[0]); explicit = true
    if (monthLen && dates.length === 1 && len === 1) len = monthLen
    // "friday to monday": the second weekday is the next one after the first
    if (dates[1] && wd[1]) while (dates[1] <= dates[0]) dates[1] = addDays(dates[1], 7)
    if (dates[1] && dates[1] > dates[0]) out.to = iso(dates[1])
  } else if (/weekend|wochenende/.test(s) && !/(next|this) weekend|(nächste|kommende|dieses)[a-zäöüß]* wochenende/.test(s)) {
    out.from = iso(nextWeekday(6, today)); len = 2; explicit = true
  } else if (/next weekend|(nächste|kommende)[a-zäöüß]* wochenende/.test(s)) {
    const sat = addDays(today, ((6 - today.getDay() + 7) % 7) + 7 || 7)
    out.from = iso(sat); len = 2; explicit = true
  } else if (/this weekend|dieses wochenende/.test(s)) {
    out.from = iso(addDays(today, (6 - today.getDay() + 7) % 7)); len = 2; explicit = true
  } else if (/\b(today|heute)\b/.test(s)) { out.from = iso(today); explicit = true }
  else if (/\b(tomorrow|morgen)\b/.test(s)) explicit = true
  else if (/next week\b|nächste woche/.test(s)) { out.from = iso(addDays(today, 7 - ((today.getDay() + 6) % 7))); len = 3; explicit = true }
  if (!out.to) out.to = iso(addDays(parseIso(out.from), len))
  if (!explicit) assumed.add('dates')

  const t24 = /\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*(?:am|pm))/.exec(masked)
  const t = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/.exec(s)
  if (uhr) out.time = uhr
  else if (t24 && !t) out.time = `${t24[1].padStart(2, '0')}:${t24[2]}`
  else if (t) { const h = (+t[1] % 12) + (t[3] === 'pm' ? 12 : 0); out.time = `${String(h).padStart(2, '0')}:${t[2] || '00'}` }
  else assumed.add('time')

  // Who and what
  // Counts can be digits or words: "2 kids", "a kid", "one child", "zwei Kinder", "ein Kind".
  const COUNT = '(\\d+|an?|one|two|three|four|five|six|eine[mnr]?|ein|zwei|drei|vier|fünf|sechs)'
  const WORD_N = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ein: 1, eine: 1, einem: 1, einen: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 }
  const num = (v) => (/^\d+$/.test(v) ? +v : WORD_N[v] || 0)
  const kids = new RegExp(`(?<![a-zäöüß])${COUNT}\\s+(?:small\\s+|little\\s+|young\\s+|kleine[nr]?\\s+)?(kids?|children|child|toddlers?|babies|baby|kinder(?:n)?|kind(?![a-zäöüß])|kleinkinder|kleinkind|babys?)(?![a-zäöüß])`).exec(s)
    || /(\d+)\s*(kids|children|child|toddlers?|babies|baby|kinder(?:n)?|kind(?![a-zäöüß])|kleinkinder|kleinkind|babys?)/.exec(s)
  const pax = /(\d+)\s*(people|persons?|passengers|adults|of us|travell?ers|personen|erwachsene[nr]?|leute|reisende|mitfahrer)/.exec(s)
  const kidCount = kids ? num(kids[1]) : 0
  if (pax || kids) {
    const total = pax ? +pax[1] : 0
    out.party.adults = Math.max(1, pax ? (/adults|erwachsene/.test(pax[2]) ? total : total - kidCount) : 2)
    out.party.childCount = kidCount
  }
  const bags = /(\d+)\s*(bags|suitcases|luggage|cases|koffer|taschen|gepäckstücke|gepäck)/.exec(s)
  if (bags) out.party.large = +bags[1]
  else {
    const vague = /(lots of|plenty of|a lot of|loads of|big|large|heavy|much|viel(?:e|em)?|jede menge|große?s?|schwere?s?) (luggage|bags|suitcases|gepäck|koffer)|ski (trip|gear|holiday)|ski(?:urlaub|reise|tour)/.exec(s)
    if (vague) { out.party.large = 4; out.bagsWhy = vague[0] }
  }
  const skis = /(\d+)?\s*(?:pairs? of |paar )?(skis|skier|(?<=paar )ski(?![a-zäöüß])|snowboards?)/.exec(s)
  if (skis) out.party.skis = skis[1] ? +skis[1] : 1
  if (/\b(dog|hund)\b/.test(s)) out.party.dog = true

  // Filters
  if (/\bsuv\b/.test(s)) out.want.group = 'SUV'
  if (/\b(van|transporter|bus)\b/.test(s)) out.want.group = 'VAN'
  if (/estate|wagon|kombi/.test(s)) out.want.group = 'ESTATE'
  if (/(not|no|non|without|kein(?:e|en)?|nicht|ohne)[ -](an? |ein(?:en|e)? )?(electric|ev\b|elektr[a-zäöüß]*)|petrol|diesel|benzin/.test(s)) out.want.noEv = true
  else if (/electric|\bev\b|elektr[a-zäöüß]*/.test(s)) out.want.electric = true
  if (/hybrid/.test(s)) out.want.hybrid = true
  if (/automatic|automatik|automatisch/.test(s)) out.want.trans = 'automatic'
  if (/manual|manuell|schalt/.test(s)) out.want.trans = 'manual'
  if (/cheap|günstig|billig|preiswert/.test(s)) out.want.cheapest = true

  // Comfort and flexibility: these don't filter cars, they decide which extras get suggested.
  const prefs = {}
  if (/flexib|cancel|plans? (might|may|could|can) change|not (sure|certain) yet|storn|absag|pläne (können|könnten) sich ändern|falls sich pläne ändern/.test(s)) prefs.flexible = true
  if (/skip the (queue|line)|no (queue|waiting)|without (queue|waiting)|(quick|fast) pick-?up|priority|in a hurry|ohne (warten|schlange|anstehen)|schnelle abholung|priorit/.test(s)) prefs.fast = true
  if (/(no|without|skip|don'?t want to|not) (refuel|refill|fuel stop|filling up)|prepaid fuel|ohne (nach)?tanken|nicht (voll|nach)?tanken/.test(s)) prefs.noRefuel = true
  if (/terminal|catch (a|my|our) flight|before (my|our|the) flight|vor dem (rück)?flug/.test(s)) prefs.terminal = true
  if (/stress-? ?free|relax|comfort|hassle-? ?free|stressfrei|entspannt|bequem|komfort/.test(s)) Object.assign(prefs, { fast: true, noRefuel: true })
  out.prefs = prefs

  // Scenery for the picture (winter dates still show snow).
  if (/beach|seaside|by the sea|coast|strand|\bmeer\b|am meer|küste/.test(s)) out.scene = 'beach'
  else if (/business|meeting|conference|client|geschäftsreise|dienstreise|geschäftlich|\btermine?\b|konferenz|kundentermin/.test(s)) out.scene = 'business'
  return out
}
