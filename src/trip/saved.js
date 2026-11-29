// Keeps the trip in this browser, so a reload doesn't lose it: the typed text, the search,
// the filters and the trip itself. Stored only on this device. Old dates are dropped.

const KEY = 'tailor-your-trip:v1'

export function loadSaved(today = new Date()) {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!s || !s.trip || !s.search) return null
    const day = today.toISOString().slice(0, 10)
    const search = { ...s.search, assumed: new Set(s.search.assumed || []) }
    return { ...s, search, datesExpired: search.from < day }
  } catch {
    return null
  }
}

export function save({ text, search, want, trip }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ text, want, trip, search: { ...search, assumed: [...search.assumed] } }))
  } catch { /* private mode or storage full: just don't remember */ }
}
