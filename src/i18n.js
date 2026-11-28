// Tiny i18n: the English text is the key. Missing German entries fall back to English.
// t('{n} days', { n: 3 }) fills {placeholders}. The language lives outside React so plain
// modules (offers.js, engine.js) can call t() too; useLang() re-renders the app when it changes.
import { useSyncExternalStore } from 'react'

const KEY = 'sixt-lang'
let lang = 'en'
try {
  const saved = localStorage.getItem(KEY)
  lang = saved === 'de' || saved === 'en' ? saved : (navigator.language || '').toLowerCase().startsWith('de') ? 'de' : 'en'
} catch { /* no storage, keep English */ }
const subs = new Set()

export const getLang = () => lang
export function setLang(l) {
  if (l === lang) return
  lang = l
  try { localStorage.setItem(KEY, l) } catch { /* ignore */ }
  document.documentElement.lang = l
  subs.forEach((f) => f())
}
export const useLang = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, getLang, getLang)
if (typeof document !== 'undefined') document.documentElement.lang = lang

export const locale = () => (lang === 'de' ? 'de-DE' : 'en-GB')

const DE = {
  // App
  'Concept prototype': 'Konzept-Prototyp',
  'Search': 'Suche',
  'Choose car': 'Auto wählen',
  'Review & book': 'Prüfen & buchen',
  'You’re booked': 'Gebucht!',
  '{title} at {place}, {when}.': '{title} bei {place}, {when}.',
  'Total {total}, paid at pickup.': 'Gesamt {total}, Zahlung bei Abholung.',
  'Start a new search': 'Neue Suche starten',
  'Language': 'Sprache',
  // Search
  'Cheapest electric, next weekend': 'Günstig elektrisch, nächstes Wochenende',
  'Cheapest electric car at Munich Airport next weekend': 'Günstigstes Elektroauto am Flughafen München nächstes Wochenende',
  'SUV for 4 people': 'SUV für 4 Personen',
  'SUV at Munich Airport tomorrow for 4 people': 'SUV am Flughafen München morgen für 4 Personen',
  'Family ski trip': 'Familien-Skiurlaub',
  '2 adults 2 kids with 2 pairs of skis at Munich Airport next weekend': '2 Erwachsene 2 Kinder mit 2 Paar Ski am Flughafen München nächstes Wochenende',
  'Automatic, 2 days': 'Automatik, 2 Tage',
  'Automatic car at Munich Airport tomorrow 9am for 2 days': 'Automatik am Flughafen München morgen 9 Uhr für 2 Tage',
  'Not electric, lots of luggage': 'Nicht elektrisch, viel Gepäck',
  'Not electric, lots of luggage, Munich Airport next weekend': 'Nicht elektrisch, viel Gepäck, Flughafen München nächstes Wochenende',
  'Hybrid SUV (no place or date)': 'Hybrid-SUV (ohne Ort und Datum)',
  'Hybrid SUV for 5 people': 'Hybrid-SUV für 5 Personen',
  'Munich Airport': 'Flughafen München',
  'Munich Central Station': 'München Hauptbahnhof',
  'Berlin Airport': 'Flughafen Berlin',
  'Frankfurt Airport': 'Flughafen Frankfurt',
  'Hamburg Airport': 'Flughafen Hamburg',
  'Stuttgart Airport': 'Flughafen Stuttgart',
  'Cologne Airport': 'Flughafen Köln',
  'Vienna Airport': 'Flughafen Wien',
  'Zurich Airport': 'Flughafen Zürich',
  'Open 24 hours': 'Rund um die Uhr geöffnet',
  'Open daily {from}–{to}': 'Täglich geöffnet {from}–{to} Uhr',
  'Car rental': 'Autovermietung',
  'Say where and when. Show us who’s coming.': 'Sag uns wo und wann. Zeig uns, wer mitkommt.',
  'Type it the way you’d text a friend, then pack the car below. We turn both into a live search you can tweak.': 'Schreib es, wie du es einem Freund schreiben würdest, und pack dann unten das Auto. Daraus machen wir eine Live-Suche, die du anpassen kannst.',
  'Describe your trip': 'Beschreibe deine Reise',
  'SUV at Munich Airport next weekend for 4 people': 'SUV am Flughafen München nächstes Wochenende für 4 Personen',
  'Find cars': 'Autos finden',
  'Where': 'Wo',
  'From': 'Von',
  'To': 'Bis',
  'At': 'Um',
  'Pickup and return place': 'Abhol- und Rückgabeort',
  'Pickup date': 'Abholdatum',
  'Return date': 'Rückgabedatum',
  'Time': 'Uhrzeit',
  'assumed': 'angenommen',
  'Remove': 'Entfernen',
  '1 person': '1 Person',
  '{n} people': '{n} Personen',
  '{n}+ bags': '{n}+ Gepäckstücke',
  '{n} seats': '{n} Sitze',
  'Electric': 'Elektrisch',
  'Not electric': 'Nicht elektrisch',
  'Hybrid': 'Hybrid',
  'Manual': 'Schaltung',
  'Automatic': 'Automatik',
  'Cheapest first': 'Günstigste zuerst',
  'Cheapest': 'Günstigste',
  'Estate': 'Kombi',
  'Van': 'Van',
  'Compact': 'Kompaktklasse',
  'Midsize sedan': 'Mittelklasse-Limousine',
  'Dashed chips weren’t in your message, so we filled in a default. Tap to change.': 'Gestrichelte Felder standen nicht in deiner Nachricht, dort haben wir einen Standard eingesetzt. Zum Ändern antippen.',
  'Try:': 'Probier:',
  'Your car, seen from above': 'Dein Auto von oben',
  '{car} + roof box': '{car} + Dachbox',
  'Everything fits': 'Alles passt',
  'Drag items into the car or use + and −. Click anything in the car to take it out.': 'Zieh Dinge ins Auto oder nutze + und −. Klick auf etwas im Auto, um es wieder herauszunehmen.',
  'Who and what is coming': 'Wer und was kommt mit',
  'We’ll look for cars with {pax}+ seats': 'Wir suchen Autos mit {pax}+ Sitzen',
  'We’ll look for cars with {pax}+ seats and room for {bags}+ bags.': 'Wir suchen Autos mit {pax}+ Sitzen und Platz für {bags}+ Gepäckstücke.',
  'We’ll look for cars with {pax}+ seats.': 'Wir suchen Autos mit {pax}+ Sitzen.',
  'Pickup & return': 'Abholung & Rückgabe',
  'Map of {title}': 'Karte von {title}',
  'Finding the branch…': 'Station wird gesucht…',
  'Same branch for return': 'Rückgabe an derselben Station',
  'Looking up the nearest Sixt branch…': 'Nächste Sixt-Station wird gesucht…',
  'Prices by pickup day': 'Preise nach Abholtag',
  '· cheapest car, per day': '· günstigstes Auto, pro Tag',
  'Show the GetOffers call this search makes': 'Den GetOffers-Aufruf dieser Suche anzeigen',
  '// Done in the app after the call (GetOffers has no option for it):': '// In der App nach dem Aufruf erledigt (GetOffers bietet dafür keine Option):',
  'Waiting for the branch to be resolved (SuggestLocations, then SelectLocation).': 'Warte auf die Station (SuggestLocations, dann SelectLocation).',
  'Cars, prices and availability come live from the Sixt MCP stage server.': 'Autos, Preise und Verfügbarkeit kommen live vom Sixt-MCP-Stage-Server.',
  'Mon': 'Mo', 'Tue': 'Di', 'Wed': 'Mi', 'Thu': 'Do', 'Fri': 'Fr', 'Sat': 'Sa', 'Sun': 'So',
  ', from €{price} a day': ', ab {price} € pro Tag',
  // Packing tray + scene
  'Add people and luggage': 'Personen und Gepäck hinzufügen',
  'Drag into the car or use + and −': 'Ins Auto ziehen oder + und − nutzen',
  'Adult': 'Erwachsener', 'Child': 'Kind', 'Suitcase': 'Koffer', 'Small bag': 'Kleine Tasche', 'Skis': 'Ski', 'Dog': 'Hund',
  'Bag': 'Tasche', 'Driver': 'Fahrer',
  'Remove {item}': '{item} entfernen',
  'Add {item}': '{item} hinzufügen',
  '{item} (click to remove)': '{item} (zum Entfernen klicken)',
  '{car} seen from above, front at the bottom, with your passengers and luggage': '{car} von oben, Front unten, mit deinen Mitreisenden und dem Gepäck',
  'TRUNK': 'KOFFERRAUM',
  'slots': 'Plätze',
  'ROOF BOX': 'DACHBOX',
  'DOESN\'T FIT': 'PASST NICHT',
  'Drop to pack it': 'Zum Einpacken loslassen',
  'Baby seat': 'Babyschale', 'Toddler seat': 'Kindersitz', 'Booster seat': 'Sitzerhöhung',
  // Engine problems
  '{seats} seats, you are {people}': '{seats} Sitze, ihr seid {people}',
  'Driver must be {age} or older': 'Fahrer muss mindestens {age} sein',
  'Roof box holds 4 pairs of skis': 'Die Dachbox fasst 4 Paar Ski',
  'Skis need a roof box': 'Ski brauchen eine Dachbox',
  'Bags need {need} slots, trunk has {cap}': 'Gepäck braucht {need} Plätze, der Kofferraum hat {cap}',
  // Cars
  'Quick filters': 'Schnellfilter',
  'Fits 4 bags': 'Platz für 4 Gepäckstücke',
  'Cheapest car that fits your search, and it’s electric.': 'Das günstigste Auto für deine Suche, und es ist elektrisch.',
  'Cheapest car with room for {n} {who}{bags}.': 'Günstigstes Auto mit Platz für {n} {who}{bags}.',
  'person': 'Person', 'people': 'Personen',
  ' and {n} bags': ' und {n} Gepäckstücke',
  'Best value for space: {bags} bags for {price} a day.': 'Beste Platz-Preis-Bilanz: {bags} Gepäckstücke für {price} pro Tag.',
  'Step 2 of 3': 'Schritt 2 von 3',
  'Choose your car': 'Wähle dein Auto',
  '1 day': '1 Tag', '{n} days': '{n} Tage',
  'Edit search': 'Suche ändern',
  '{n} of {total} offers shown': '{n} von {total} Angeboten angezeigt',
  'No car matches all of <b>{all}</b>. These are the closest matches without <b>{dropped}</b>.': 'Kein Auto erfüllt alles: <b>{all}</b>. Das sind die nächstbesten Treffer ohne <b>{dropped}</b>.',
  'No car matches all of': 'Kein Auto erfüllt alles:',
  'These are the closest matches without': 'Das sind die nächstbesten Treffer ohne',
  ' and ': ' und ',
  'Couldn’t reach Sixt: {error}': 'Sixt ist nicht erreichbar: {error}',
  'Try again': 'Nochmal versuchen',
  'No cars available for this search. Try other dates or a different branch.': 'Für diese Suche sind keine Autos verfügbar. Probier andere Daten oder eine andere Station.',
  'Choose {title}': '{title} wählen',
  'Best match': 'Beste Wahl',
  'Why this car?': 'Warum dieses Auto?',
  '/day': '/Tag',
  '{price} total': '{price} gesamt',
  '{days}, taxes incl.': '{days}, inkl. Steuern',
  'Loading…': 'Lädt…',
  'Show more cars': 'Mehr Autos anzeigen',
  // Review
  'Step 3 of 3': 'Schritt 3 von 3',
  'Review and book': 'Prüfen und buchen',
  'We picked sensible defaults. Open any section to change it, and the total updates as you go.': 'Wir haben sinnvolle Voreinstellungen gewählt. Öffne einen Bereich zum Ändern, die Summe aktualisiert sich sofort.',
  'Change car': 'Auto ändern',
  'Mileage': 'Kilometer',
  'Protection': 'Schutzpaket',
  'Extras': 'Extras',
  'Included': 'Inklusive',
  ' · included': ' · inklusive',
  ' once': ' einmalig',
  'None': 'Keines',
  'None added': 'Keine hinzugefügt',
  'Needed to book': 'Für die Buchung nötig',
  'For your {n} child': 'Für dein {n} Kind',
  'For your {n} children': 'Für deine {n} Kinder',
  'First name': 'Vorname',
  'Last name': 'Nachname',
  'Email': 'E-Mail',
  'Phone': 'Telefon',
  'Date of birth': 'Geburtsdatum',
  'The phone number needs its country code. The driver must meet the branch’s age and licence rules.': 'Die Telefonnummer braucht die Landesvorwahl. Der Fahrer muss die Alters- und Führerscheinregeln der Station erfüllen.',
  'Testing the expiry handling?': 'Ablauf-Behandlung testen?',
  'Simulate an expired offer': 'Abgelaufenes Angebot simulieren',
  'Price breakdown': 'Preisübersicht',
  'Creating your booking…': 'Buchung wird erstellt…',
  'Total': 'Gesamt',
  'Nothing is charged now. You pay at pickup.': 'Jetzt wird nichts abgebucht. Du zahlst bei der Abholung.',
  'Total for {days} · {car}': 'Gesamt für {days} · {car}',
  'Book now · pay at pickup': 'Jetzt buchen · Zahlung bei Abholung',
  'Confirm booking': 'Buchung bestätigen',
  'Confirm your booking': 'Buchung bestätigen',
  'Total, pay at pickup': 'Gesamt, Zahlung bei Abholung',
  'Rental updates by message': 'Mietinfos per Nachricht',
  'Go back': 'Zurück',
  'Booking…': 'Wird gebucht…',
  'Yes, book it': 'Ja, verbindlich buchen',
  'Couldn’t start the booking: {error}': 'Die Buchung konnte nicht gestartet werden: {error}',
  'Back to cars': 'Zurück zu den Autos',
  'Price held for {time}': 'Preis reserviert für {time}',
  'Your offer timed out, so we fetched a fresh one. Same {title}, and your choices are kept.': 'Dein Angebot ist abgelaufen, wir haben ein neues geholt. Derselbe {title}, deine Auswahl bleibt erhalten.',
  'That didn’t work: {error}': 'Das hat nicht geklappt: {error}',
  'Add the driver details first, we need them to book.': 'Bitte zuerst die Fahrerdaten eintragen, wir brauchen sie für die Buchung.',
  'The phone number needs its country code, for example +49 151 12345678.': 'Die Telefonnummer braucht die Landesvorwahl, zum Beispiel +49 151 12345678.',
  'Still missing: {fields}': 'Es fehlt noch: {fields}',
  'Couldn’t prepare the booking: {error}': 'Die Buchung konnte nicht vorbereitet werden: {error}',
  'The booking wasn’t confirmed: {error}': 'Die Buchung wurde nicht bestätigt: {error}',
  // Extras + overview
  'Kids & family': 'Kinder & Familie',
  'Winter & mountains': 'Winter & Berge',
  'On the road': 'Unterwegs',
  'Service & convenience': 'Service & Komfort',
  'Flexibility': 'Flexibilität',
  'Extra protection': 'Zusätzlicher Schutz',
  'More': 'Weitere',
  '{n} selected': '{n} gewählt',
  '{n}× selected': '{n}× gewählt',
  'Your booking overview': 'Ihre Buchungsübersicht',
  'Liability insurance': 'Haftpflichtversicherung',
  '24/7 roadside assistance': '24/7 Pannenhilfe',
  'Winter-ready tyres': 'Wintertaugliche Bereifung',
  '{km} included, then {price} for each additional km': '{km} sind inklusive, danach kostet jeder zusätzliche Kilometer {price}',
  'Booking option: Our best price – free cancellation and rebooking within 24 hours.': 'Buchungsoption: Unser bester Preis – Kostenlose Stornierung und Umbuchung innerhalb von 24 Stunden.',
  'Your booking session expired, so the price is no longer held. Please choose your car again.': 'Deine Buchungssitzung ist abgelaufen, der Preis wird nicht mehr gehalten. Bitte wähle dein Auto erneut.',
  'Dismiss': 'Schließen',
  // Parse defaults
  'Search results come from Sixt in English.': 'Die Ergebnisse von Sixt sind auf Englisch.',
  // Your trip drawing (TripView, IsoScene)
  'Your trip': 'Deine Reise',
  'Your trip to {place}': 'Deine Reise nach {place}',
  'the car with 1 traveller': 'das Auto mit 1 Person',
  'the car with {n} travellers': 'das Auto mit {n} Personen',
  ', {n} without a seat': ', {n} ohne Sitzplatz',
  'car photo': 'Autofoto',
  'No car fits {people} people. Our largest car seats {seats}.': 'Kein Auto hat Platz für {people} Personen. Unser größtes hat {seats} Sitze.',
  'No car fits all of this luggage, even our largest one with a roof box.': 'Kein Auto fasst all dieses Gepäck, auch nicht unser größtes mit Dachbox.',
  'The luggage doesn’t all fit either.': 'Auch das Gepäck passt nicht ganz hinein.',
  'Option {n} of {total}': 'Option {n} von {total}',
  'Swipe for another car': 'Wischen für ein anderes Auto',
  'Next car': 'Nächstes Auto',
}

export function t(key, vars) {
  let s = (lang === 'de' && DE[key]) || key
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m))
  return s
}

export const plural = (n, one, many) => t(n === 1 ? one : many, { n })

export function eur(v, digits = 2) {
  const n = (v ?? 0).toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return lang === 'de' ? `${n} €` : `€${n}`
}

export const niceDate = (d) => d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })
