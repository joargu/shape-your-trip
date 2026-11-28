// Turns "what the person wants" into GetOffers calls, and relaxes filters when nothing matches.
import { getOffers, GROUPS, perDay } from '../api/sixt.js'
import { t } from '../i18n.js'

export const GROUP_LABEL = { SUV: 'SUV', VAN: 'Van', ESTATE: 'Estate' }

// Seats and bags needed, derived from the party the person packed.
export function needs(trip) {
  return {
    pax: trip.adults + trip.children.length,
    bags: trip.luggage.large + Math.ceil(trip.luggage.carry / 2),
  }
}

// Most important first. When nothing matches we drop from the end.
export function constraints(trip, want) {
  const n = needs(trip)
  const c = []
  if (n.pax > 1) c.push({ key: 'pax', label: t('{n} seats', { n: n.pax }), filter: { pax: n.pax } })
  if (want.group) c.push({ key: 'group', label: t(GROUP_LABEL[want.group]), filter: { groups: GROUPS[want.group] } })
  if (want.electric) c.push({ key: 'electric', label: t('Electric'), filter: { electric: true } })
  if (want.noEv) c.push({ key: 'noEv', label: t('Not electric'), client: (o) => !o.is_electric })
  if (want.hybrid) c.push({ key: 'hybrid', label: t('Hybrid'), client: (o) => o.is_hybrid })
  const bags = want.bags4 ? Math.max(4, n.bags) : n.bags
  if (bags > 0) c.push({ key: 'bags', label: t('{n}+ bags', { n: bags }), filter: { bags } })
  if (want.trans) c.push({ key: 'trans', label: want.trans === 'manual' ? t('Manual') : t('Automatic'), filter: { trans: want.trans } })
  return c
}

export const toFilters = (cs, cheapest) => Object.assign({ cheapest }, ...cs.map((c) => c.filter || {}))
const MAX_CLIENT_PAGES = 4

async function runQuery(base, cs, cheapest, signal) {
  const filters = toFilters(cs, cheapest)
  const first = await getOffers({ ...base, filters }, signal)
  let offers = first.offers || []
  const tests = cs.filter((c) => c.client)
  if (tests.length) {
    // Some filters (hybrid, not electric) don't exist in GetOffers, so we check a few pages ourselves.
    const pages = []
    for (let p = 2; p <= Math.min(first.total_pages || 1, MAX_CLIENT_PAGES); p++) {
      pages.push(getOffers({ ...base, filters, page: p, offerMatrixId: first.offer_matrix_id }, signal))
    }
    offers = [...offers, ...(await Promise.all(pages)).flatMap((r) => r.offers || [])]
    offers = offers.filter((o) => tests.every((c) => c.client(o)))
  }
  return { offers, meta: first, filters, canMore: !tests.length && !!first.has_more }
}

const byPrice = (a, b) => perDay(a) - perDay(b)

// base = { loc, from, to, time }
export async function findOffers(base, trip, want, signal) {
  const cs = constraints(trip, want)
  let r = await runQuery(base, cs, want.cheapest, signal)
  let dropped = []
  let used = cs
  if (!r.offers.length && cs.length) {
    // First try dropping just one filter, least important first (all in parallel).
    const tries = await Promise.all(cs.map((_, i) => runQuery(base, cs.filter((__, j) => j !== i), want.cheapest, signal).catch(() => null)))
    for (let i = cs.length - 1; i >= 0; i--) {
      if (tries[i]?.offers.length) { r = tries[i]; dropped = [cs[i]]; used = cs.filter((_, j) => j !== i); break }
    }
    // Otherwise drop from the end until something fits.
    const rest = cs.slice()
    while (!r.offers.length && rest.length) {
      dropped.push(rest.pop())
      used = rest.slice()
      r = await runQuery(base, rest, want.cheapest, signal)
    }
  }
  return {
    offers: [...r.offers].sort(byPrice).slice(0, want.cheapest ? 8 : undefined),
    total: r.meta.total_offers, matrixId: r.meta.offer_matrix_id, filters: r.filters,
    canMore: r.canMore && !want.cheapest, page: 1, dropped, kept: used,
  }
}

export async function loadMore(base, result, signal) {
  const next = result.page + 1
  const r = await getOffers({ ...base, filters: result.filters, page: next, offerMatrixId: result.matrixId }, signal)
  const seen = new Set(result.offers.map((o) => o.offer_id))
  const more = (r.offers || []).filter((o) => !seen.has(o.offer_id))
  return { ...result, offers: [...result.offers, ...more].sort(byPrice), page: next, canMore: !!r.has_more }
}
