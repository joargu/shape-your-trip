import { useEffect, useMemo, useRef } from 'react'
import IsoScene from './IsoScene.jsx'
import NoFitHelp from './NoFitHelp.jsx'
import { isoFor } from '../trip/isoCars.js'
import { needs } from '../search/offers.js'
import { t } from '../i18n.js'

// The "Your trip" panel: the animated drawing of the trip, in one self-contained block.
// To move it to another screen, move the <TripView ... /> line.
// live comes from useLiveCar (trip/liveCar.js): the selected Sixt car and the others that fit.
// onEdit(patch) changes the trip (used to undo); days is the rental length, for rough prices.
// A branch in a city centre (a main station, downtown) gets the city skyline instead of hills.
const CITY_BRANCH = /central station|main station|hauptbahnhof|\bhbf\b|downtown|city cent|innenstadt|zentrum|city\b/i

// place: the pickup branch's name, which picks the summer scenery together with the typed text.
export default function TripView({ trip, live, days, onEdit, season, place = '', onChoose, bare = false }) {
  const { resolved, state } = live
  // Warn only once Sixt has answered (or can't be reached), not while it's still looking.
  const noCarFits = !!resolved.noCarFits && state !== 'loading'

  const view = useMemo(() => ({
    // Scenery: snow in winter (from the dates, see App.jsx). Otherwise the beach or a city skyline
    // when the typed text mentions one (trip.mode), a skyline for a city-centre branch, else hills.
    trip: { ...trip, mode: season === 'winter' ? 'winter' : trip.mode === 'beach' ? 'beach' : (trip.mode === 'business' || CITY_BRANCH.test(place)) ? 'business' : null },
    resolved: { ...resolved, car: { ...resolved.car, ...isoFor(resolved.car) }, noCarFits },
  }), [trip, resolved, noCarFits, season, place])

  // The last trip that fit in one car, so "Undo" can put it back.
  const lastFit = useRef(trip)
  useEffect(() => { if (!noCarFits && state !== 'loading') lastFit.current = trip }, [noCarFits, state, trip])

  const need = needs(trip)
  const warning = state === 'live' && noCarFits
    ? (live.seatsShort
        ? t('Sixt has no car for {people} people at this branch on these dates.', { people: need.pax })
        : t('Sixt has no car for all of this luggage at this branch on these dates.'))
    : null

  return (
    <div className={bare ? 'trip-view bare' : 'panel-box trip-view'}>
      {!bare && <h3>{t('Your trip')}</h3>}
      <IsoScene
        trip={view.trip} resolved={view.resolved} allAboard={state === 'loading'} warning={warning}
        option={live.option} options={live.options} onNext={live.next} onPrev={live.prev} onChoose={onChoose}
      >
        {onEdit && (
          <NoFitHelp
            trip={trip} resolved={resolved} days={days} onUndo={() => onEdit(lastFit.current)}
            live={state === 'live' && live.base ? { base: live.base, need: { ...need, seatsShort: !!live.seatsShort } } : null}
          />
        )}
      </IsoScene>
      {state === 'loading' && <p className="note">{t('Checking Sixt for the right car…')}</p>}
    </div>
  )
}
