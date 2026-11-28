import { useEffect, useMemo, useRef } from 'react'
import IsoScene from './IsoScene.jsx'
import NoFitHelp from './NoFitHelp.jsx'
import { ISO_CARS } from '../trip/isoCars.js'
import { t } from '../i18n.js'

// The "Your trip" panel: the animated drawing of the trip, in one self-contained block.
// To move it to another screen, move the <TripView ... /> line.
// onEdit(patch) changes the trip (used to undo); days is the rental length, for rough prices.
export default function TripView({ trip, resolved, days, onEdit }) {
  const view = useMemo(() => ({
    // Skis mean a winter landscape when no mode was chosen.
    trip: { ...trip, mode: trip.mode || (trip.skis > 0 ? 'winter' : null) },
    resolved: {
      ...resolved,
      car: { ...resolved.car, ...ISO_CARS[resolved.car.id] },
      noCarFits: resolved.noCarFits ?? !resolved.auto,
    },
  }), [trip, resolved])

  // The last trip that fit in one car, so "Undo" can put it back.
  const lastFit = useRef(trip)
  const noCarFits = view.resolved.noCarFits
  useEffect(() => { if (!noCarFits) lastFit.current = trip }, [noCarFits, trip])

  return (
    <div className="panel-box trip-view">
      <h3>{t('Your trip')}</h3>
      <IsoScene trip={view.trip} resolved={view.resolved}>
        {onEdit && <NoFitHelp trip={trip} resolved={resolved} days={days} onUndo={() => onEdit(lastFit.current)} />}
      </IsoScene>
    </div>
  )
}
