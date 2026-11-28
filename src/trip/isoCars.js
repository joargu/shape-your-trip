import compactPhoto from '../assets/cars/compact.webp'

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

// Photo settings for a car: built-in cars by id, live Sixt cars by model name.
const BY_MODEL = [[/\b(e-)?208\b/i, 'compact']]
export function isoFor(car) {
  if (ISO_CARS[car.id]) return ISO_CARS[car.id]
  const m = BY_MODEL.find(([re]) => re.test(car.name || ''))
  return m ? ISO_CARS[m[1]] : {}
}
