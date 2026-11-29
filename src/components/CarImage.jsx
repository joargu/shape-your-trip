import { useState } from 'react'
import { imageOf } from '../api/sixt.js'
import { toCar } from '../trip/liveCar.js'
import { isoFor } from '../trip/isoCars.js'

// Drawn side views, the last resort when no photo can be shown.
const SHAPES = {
  sedan: { b: 'M18 100 L24 80 Q30 70 48 68 L98 64 L128 44 Q140 37 160 37 L206 37 Q226 37 240 48 L264 64 L292 70 Q306 73 306 86 L306 100 Z', w: 'M104 64 L132 46 Q140 42 156 42 L178 42 L178 64 Z M184 42 L204 42 Q220 42 232 50 L252 64 L184 64 Z', x: [78, 250] },
  suv: { b: 'M16 102 L18 72 Q20 60 36 58 L90 55 L114 30 Q121 24 134 24 L238 24 Q252 24 260 34 L284 56 L298 61 Q308 64 308 78 L308 102 Z', w: 'M96 55 L118 32 Q123 28 134 28 L170 28 L170 55 Z M176 28 L234 28 Q246 28 252 36 L270 55 L176 55 Z', x: [78, 252] },
  hatch: { b: 'M36 102 L40 78 Q44 68 60 66 L98 62 L126 38 Q133 33 146 33 L212 33 Q228 33 236 46 L260 70 Q276 74 278 88 L278 102 Z', w: 'M104 62 L130 40 Q135 37 146 37 L176 37 L176 62 Z M182 37 L210 37 Q222 37 230 48 L246 62 L182 62 Z', x: [90, 234] },
  mini: { b: 'M54 102 L56 80 Q58 70 72 68 L104 64 L128 40 Q134 35 146 35 L196 35 Q212 35 220 48 L240 72 Q254 76 256 90 L256 102 Z', w: 'M110 64 L132 42 Q136 39 146 39 L170 39 L170 64 Z M176 39 L194 39 Q206 39 213 50 L226 64 L176 64 Z', x: [98, 220] },
  wagon: { b: 'M16 100 L22 80 Q28 70 46 68 L96 64 L124 42 Q134 36 154 36 L274 38 Q290 38 296 52 L304 70 Q308 76 308 88 L308 100 Z', w: 'M102 64 L128 45 Q136 41 154 41 L184 41 L184 64 Z M190 41 L272 43 Q284 43 288 54 L292 64 L190 64 Z', x: [78, 256] },
  van: { b: 'M14 104 L16 76 Q18 64 32 62 L66 58 L96 22 Q102 16 116 16 L292 16 Q306 16 308 30 L310 104 Z', w: 'M74 58 L100 26 Q104 22 114 22 L150 22 L150 58 Z M156 22 L226 22 L226 58 L156 58 Z M232 22 L300 22 L302 58 L232 58 Z', x: [76, 256] },
}

function shapeFor(offer) {
  const t = `${offer.body_style || ''} ${offer.group_type || ''}`.toLowerCase()
  if (/van/.test(t)) return 'van'
  if (/suv/.test(t)) return 'suv'
  if (/estate|wagon|touring/.test(t)) return 'wagon'
  if (/hatch/.test(t)) return 'hatch'
  if (/mini|small|economy/.test(t)) return 'mini'
  return 'sedan'
}

function DrawnCar({ offer }) {
  const s = SHAPES[shapeFor(offer)]
  const wheel = (x) => <g key={x}><circle cx={x} cy="102" r="20" className="car-tyre" /><circle cx={x} cy="102" r="10" className="car-rim" /><circle cx={x} cy="102" r="3" className="car-tyre" /></g>
  return (
    <svg viewBox="0 0 320 130" role="img" aria-label={`${offer.title}, drawn`}>
      <ellipse cx="162" cy="122" rx="146" ry="5" className="car-shadow" />
      <path d={s.b} className="car-body" />
      <path d={s.w} className="car-glass" />
      {s.x.map(wheel)}
    </svg>
  )
}

// A bundled photo of this car (or a similar one), the same angled photos the "Your trip"
// picture uses. Only bundled files count here, not addresses on sixt.com.
function bundledPhoto(offer) {
  const iso = isoFor(toCar(offer))
  const local = (p) => p?.isoImage && !/^https?:/.test(p.isoImage) ? p.isoImage : null
  return local(iso) || local(iso?.isoFallback)
}

// Sixt's side view from sixt.com first (hotlinking isn't guaranteed), then the bundled angled
// photo, then a drawing.
export default function CarImage({ offer, size = 'large_url' }) {
  const [failed, setFailed] = useState(0) // 0: Sixt photo, 1: bundled photo, 2: drawing
  const sources = [imageOf(offer, size), bundledPhoto(offer)]
  let step = failed
  while (step < sources.length && !sources[step]) step++
  return (
    <div className={`car-img ${step === 1 ? 'angled' : ''}`}>
      {step < sources.length
        ? <img key={step} src={sources[step]} alt={offer.title} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(step + 1)} />
        : <DrawnCar offer={offer} />}
    </div>
  )
}
