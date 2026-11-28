import { useMemo } from 'react'
import IsoScene from './IsoScene.jsx'
import { ISO_CARS } from '../trip/isoCars.js'
import { t } from '../i18n.js'

// The "Your trip" panel: the animated drawing of the trip, in one self-contained block.
// To move it to another screen, move the <TripView trip={trip} resolved={resolved} /> line.
export default function TripView({ trip, resolved }) {
  const view = useMemo(() => ({
    // Skis mean a winter landscape when no mode was chosen.
    trip: { ...trip, mode: trip.mode || (trip.skis > 0 ? 'winter' : null) },
    resolved: {
      ...resolved,
      car: { ...resolved.car, ...ISO_CARS[resolved.car.id] },
      noCarFits: resolved.noCarFits ?? !resolved.auto,
    },
  }), [trip, resolved])
  return (
    <div className="panel-box trip-view">
      <h3>{t('Your trip')}</h3>
      <IsoScene trip={view.trip} resolved={view.resolved} />
    </div>
  )
}
