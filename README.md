# Run
`npm run dev`

# Improvements

- cleaner view of cars
- regex automatic search
- group together booking extras

# Shape Your Trip (concept prototype)

A trip-first car rental booking page: describe the trip in the chat, and the car,
extras and price set themselves up in a live picture you can adjust by hand.

![Demo: describe the trip, choose the car, add the suggested extras](docs/demo.gif)

## Run it

```bash
npm install
npm run dev          # local dev server
npm run build        # production build in dist/
npm run build:single # one self-contained HTML file in dist-single/ (easy to share)
```

## How it's built

Everything revolves around one **trip object** (`src/trip/tripModel.js`).
The chat, the picture and the price panel all read and write it.

```
src/
  trip/
    tripModel.js   the trip object and how updates (patches) are applied
    catalog.js     cars, demo prices, cities
    engine.js      pure logic: which car fits, extras with reasons, km, total
  chat/
    assistant.js   turns messages into trip patches and picks the next question
  components/
    Scene.jsx      top-down car with people, child seats, bags, roof box
    Controls.jsx   packing tray (drag or + / −), trip-type chips, car options
    Chat.jsx       assistant panel with tap-able answers
    Summary.jsx    route, dates, km, flexible booking, extras, total
  App.jsx          wires it together; edits in the picture are explained in the chat
```

## Plugging in a real AI model

`assistant.js` is scripted (keyword matching) so the demo is reliable offline.
To use a language model, replace `parse()` with a call to your backend that sends
`{ text, trip }` and asks the model to return a JSON patch in the trip object's
shape, e.g. `{ "mode": "winter", "to": "innsbruck", "adults": 2, "skis": 2 }`.
Keep the API key on the server, never in the browser.

## Notes

- Prices are made-up demo values in `catalog.js`.
- Route distance is estimated from straight-line distance between known cities.
- Project name lives in `PROJECT_NAME` in `App.jsx` and the `<title>` in `index.html`.
