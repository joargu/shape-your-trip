import compactPhoto from '../assets/cars/compact.webp'
import { ISO_PHOTOS } from './isoPhotos.js'

// Photos for the "Your trip" drawing, per car id from catalog.js. Kept apart from the
// catalog so the catalog stays as it is on main.
// isoImage: Sixt's isometric car photo with a transparent background.
// isoAspect: photo height divided by width. isoGround: where the rear tyre touches the
// ground, as a fraction of the photo's width and height.
// isoTop: top outline of the photo, height (fraction of photo) at 21 evenly spaced points
// left to right, null = no car. Cars without a photo show a dashed outline.
export const ISO_CARS = {
  compact: {
    isoImage: compactPhoto, isoAspect: 0.519, isoGround: [0.114, 0.78],
    isoTop: [null, 0.71, 0.29, 0.21, 0.14, 0.12, 0.11, 0.1, 0.1, 0.1, 0.11, 0.11, 0.13, 0.17, 0.23, 0.3, 0.33, 0.35, 0.37, 0.43, null],
  },
}

// Angled photos of live Sixt cars, bundled in assets/cars/sixt/ and named after the photo
// file Sixt sends with each offer (its side view, e.g. …/vw-golf-5d-grey-2024.png). The
// browser only downloads the ones it shows.
const PHOTO_URLS = import.meta.glob('../assets/cars/sixt/*.webp', { eager: true, query: '?url', import: 'default' })
function bundled(name) {
  const meta = ISO_PHOTOS[name]
  const url = PHOTO_URLS[`../assets/cars/sixt/${name}.webp`]
  // isoScale 1: these are cropped to the car (also when replacing an uncropped sixt.com photo)
  return meta && url ? { isoImage: url, ...meta, isoScale: 1 } : null
}
const livePhoto = (image) => bundled((image || '').split('/').pop().replace(/\.png$/i, ''))

// Any other live car: Sixt's angled photo straight from sixt.com (the side-view address without
// /sideview/, 1050×600). These photos aren't cropped to the car, so they use typical values
// measured on the bundled ones: the car fills about 73% of the width, the rear tyre touches the
// ground at 18% / 81%. isoScale enlarges the photo so the car comes out the usual size.
// No isoTop, so snow doesn't settle on these cars. If sixt.com doesn't load, IsoScene shows
// the look-alike photo in isoFallback instead.
const SIXT_ANGLED = { isoAspect: 0.571, isoGround: [0.177, 0.81], isoScale: 1.366 }
function sixtPhoto(image) {
  if (!/\/sideview\/.*\.png$/i.test(image || '')) return null
  const url = image.replace('/sideview/', '/').replace(/\/png\/\d+x\d+\//, '/png/1050x600/')
  return { isoImage: url, ...SIXT_ANGLED }
}

// A bundled photo of a similar car, so the drawing never shows an empty spot: by seats first,
// then by body type from the car's name, Sixt group and photo name.
const LOOKALIKE = {
  bus: 'mb-v-class-long-van-blue-2020', // 8–9 seats
  mpv: 'vw-touran-van-grey-2021', // 6–7 seats
  suv: 'bmw-x3-m50-suv-black-2025',
  estate: 'bmw-3-stw-black-2023',
  sedan: 'bmw-3-sedan-4d-white-2023-JV',
  small: 'vw-golf-5d-grey-2024',
}
// Built-in cars (catalog.js), used while Sixt is loading or offline.
const BUILT_IN = { sedan: 'sedan', estate: 'estate', suv: 'suv', van: 'bus' }
function lookalike(car) {
  const o = car.offer || {}
  const text = `${car.name || ''} ${o.group_type || ''} ${o.body_style || ''} ${car.image || ''}`.toLowerCase()
  const kind = BUILT_IN[car.id]
    || (car.seats >= 8 ? 'bus' : car.seats >= 6 ? 'mpv'
      : /suv|crossover/.test(text) ? 'suv'
        : /estate|wagon|touring|stw|combi|kombi|variant|avant/.test(text) ? 'estate'
          : /sedan|saloon|limousine|4d/.test(text) ? 'sedan' : 'small')
  return bundled(LOOKALIKE[kind])
}

// Photo settings for a car, always with a photo: the built-in compact by id; live Sixt cars by
// their bundled photo, then by model name, then the photo from sixt.com (with a look-alike to
// fall back on); anything else gets the look-alike.
const BY_MODEL = [[/\b(e-)?208\b/i, 'compact']]
export function isoFor(car) {
  if (ISO_CARS[car.id]) return ISO_CARS[car.id]
  const photo = livePhoto(car.image)
  if (photo) return photo
  const m = BY_MODEL.find(([re]) => re.test(car.name || ''))
  if (m) return ISO_CARS[m[1]]
  const direct = sixtPhoto(car.image)
  return direct ? { ...direct, isoFallback: lookalike(car) } : lookalike(car)
}
