import { useEffect, useMemo, useRef, useState } from 'react'
import IsoScene from './IsoScene.jsx'
import NoFitHelp from './NoFitHelp.jsx'
import { ISO_CARS } from '../trip/isoCars.js'
import { liveCheck } from '../trip/liveFit.js'
import { needs } from '../search/offers.js'
import { t, eur } from '../i18n.js'

// Answers per search, so going back and forth doesn't ask Sixt again.
const liveCache = new Map()

// When the local car list has no car big enough, ask Sixt whether this branch has one.
// Returns { state: 'local' | 'checking' | 'fits' | 'none' | 'offline', fits?, seatsShort? }.
function useLiveFit(localNoFit, base, need) {
  const key = localNoFit && base ? `${base.loc.selectionId}|${base.from}|${base.to}|${base.time}|${need.pax}|${need.bags}` : ''
  const [answer, setAnswer] = useState({ key: '', state: 'local' })
  useEffect(() => {
    if (!key) return undefined
    if (liveCache.has(key)) { setAnswer({ key, ...liveCache.get(key) }); return undefined }
    const ctrl = new AbortController()
    setAnswer({ key, state: 'checking' })
    liveCheck(base, need, ctrl.signal)
      .then((r) => {
        const a = r.fits ? { state: 'fits', fits: r.fits } : { state: 'none', seatsShort: r.seatsShort }
        liveCache.set(key, a)
        setAnswer({ key, ...a })
      })
      .catch(() => { if (!ctrl.signal.aborted) setAnswer({ key, state: 'offline' }) })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (!localNoFit) return { state: 'local' }
  if (!base) return { state: 'offline' }
  return answer.key === key ? answer : { state: 'checking' }
}

// The "Your trip" panel: the animated drawing of the trip, in one self-contained block.
// To move it to another screen, move the <TripView ... /> line.
// onEdit(patch) changes the trip (used to undo); days is the rental length, for rough prices;
// offerBase = { loc, from, to, time } lets it check live Sixt offers (null while the branch is unknown).
export default function TripView({ trip, resolved, days, onEdit, offerBase }) {
  const localNoFit = resolved.noCarFits ?? !resolved.auto
  const need = useMemo(() => needs(trip), [trip])
  const live = useLiveFit(localNoFit, offerBase, need)
  // Only warn once Sixt has confirmed there is no car big enough (or can't be reached).
  const noCarFits = live.state === 'none' || live.state === 'offline'

  const view = useMemo(() => ({
    // Skis mean a winter landscape when no mode was chosen.
    trip: { ...trip, mode: trip.mode || (trip.skis > 0 ? 'winter' : null) },
    resolved: {
      ...resolved,
      car: { ...resolved.car, ...ISO_CARS[resolved.car.id] },
      noCarFits,
    },
  }), [trip, resolved, noCarFits])

  // The last trip that fit in one car, so "Undo" can put it back.
  const lastFit = useRef(trip)
  useEffect(() => { if (!noCarFits && live.state !== 'checking') lastFit.current = trip }, [noCarFits, live.state, trip])

  const people = need.pax
  const warning = live.state === 'none'
    ? (live.seatsShort
        ? t('Sixt has no car for {people} people at this branch on these dates.', { people })
        : t('Sixt has no car for all of this luggage at this branch on these dates.'))
    : null

  return (
    <div className="panel-box trip-view">
      <h3>{t('Your trip')}</h3>
      <IsoScene trip={view.trip} resolved={view.resolved} allAboard={live.state === 'fits' || live.state === 'checking'} warning={warning}>
        {onEdit && (
          <NoFitHelp
            trip={trip} resolved={resolved} days={days} onUndo={() => onEdit(lastFit.current)}
            live={live.state === 'none' ? { base: offerBase, need: { ...need, seatsShort: live.seatsShort } } : null}
          />
        )}
      </IsoScene>
      {live.state === 'checking' && <p className="note">{t('Checking Sixt for a bigger car…')}</p>}
      {live.state === 'fits' && (
        <p className="live-fit" role="status">
          {t('This branch has a car for all of you: {title} with {seats} seats, from {price} a day.', {
            title: live.fits.title, seats: live.fits.seats, price: eur(live.fits.perDay),
          })}
        </p>
      )}
    </div>
  )
}
