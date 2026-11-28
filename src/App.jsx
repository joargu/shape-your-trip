import { useEffect, useMemo, useRef, useState } from 'react'
import { initialTrip, applyPatch, withChildren, formatDate } from './trip/tripModel.js'
import { resolveTrip, carStatuses, euro, chooseCar, carNoun, withArticle } from './trip/engine.js'
import { CITIES, PRICES } from './trip/catalog.js'
import { initialCtx, respond, respondToChip, nextQuestion, greeting } from './chat/assistant.js'
import Scene from './components/Scene.jsx'
import Chat from './components/Chat.jsx'
import Summary from './components/Summary.jsx'
import { PackingTray, ModeChips, CarOptions } from './components/Controls.jsx'

export const PROJECT_NAME = 'Tailor Your Trip'

const costOf = (r) => r.car.perDay + (r.roofBox ? PRICES.roofBox : 0)

export default function App() {
  const [trip, setTrip] = useState(initialTrip)
  const [ctx, setCtx] = useState(initialCtx)
  const [messages, setMessages] = useState([greeting])
  const [booked, setBooked] = useState(false)
  const lastSource = useRef('init')
  const prevResolved = useRef(null)

  const resolved = useMemo(() => resolveTrip(trip), [trip])
  const statuses = useMemo(() => carStatuses(trip, resolved.car.id), [trip, resolved.car.id])
  const autoId = useMemo(() => chooseCar(trip)?.car.id, [trip])

  const say = (msg) => setMessages((m) => [...m, msg])

  // When the customer edits the picture or the panel, the assistant explains car changes.
  useEffect(() => {
    const prev = prevResolved.current
    prevResolved.current = resolved
    if (!prev || lastSource.current === 'chat' || lastSource.current === 'init') return
    if (prev.car.id === resolved.car.id && prev.roofBox === resolved.roofBox) return
    const diff = costOf(resolved) - costOf(prev)
    const car = withArticle(carNoun(resolved.car))
    const box = resolved.roofBox ? ' with a roof box' : ''
    const text = diff < 0
      ? `${car.replace(/^./, (c) => c.toUpperCase())}${box} fits everything now, so I switched. That saves ${euro(-diff)} per day.`
      : diff > 0
        ? `That no longer fit, so I switched to ${car}${box}. It costs ${euro(diff)} more per day.`
        : `Switched to ${car}${box}. Same price.`
    say({ role: 'assistant', text })
  }, [resolved])

  // After a picture edit, ask about car seats for a newly added child.
  const maybeAskSeat = (nextTrip, nextCtx) => {
    const q = nextQuestion(nextTrip, nextCtx)
    if (q && q.id.startsWith('seat:') && q.id !== nextCtx.pending) {
      setCtx({ ...nextCtx, pending: q.id })
      say({ role: 'assistant', text: q.text, chips: q.chips })
    } else {
      setCtx(nextCtx)
    }
  }

  const editFromPicture = (patch, known = {}) => {
    lastSource.current = 'scene'
    setBooked(false)
    const nextTrip = applyPatch(trip, patch)
    setTrip(nextTrip)
    maybeAskSeat(nextTrip, { ...ctx, known: { ...ctx.known, ...known } })
  }

  const onAdd = (kind) => {
    if (kind === 'adult') editFromPicture({ adults: Math.min(8, trip.adults + 1) }, { people: true })
    if (kind === 'child') editFromPicture({ children: withChildren(trip, trip.children.length + 1) }, { people: true })
    if (kind === 'large') editFromPicture({ luggage: { large: trip.luggage.large + 1 } }, { luggage: true })
    if (kind === 'carry') editFromPicture({ luggage: { carry: trip.luggage.carry + 1 } }, { luggage: true })
    if (kind === 'skis') editFromPicture({ skis: Math.min(6, trip.skis + 1) }, { skis: true })
    if (kind === 'dog') editFromPicture({ dog: true })
  }

  const onRemove = (kind, idx) => {
    if (kind === 'adult') editFromPicture({ adults: Math.max(1, trip.adults - 1) }, { people: true })
    if (kind === 'child') {
      const children = trip.children.filter((_, i) => i !== (idx ?? trip.children.length - 1))
      editFromPicture({ children, extras: {} }, { people: true })
    }
    if (kind === 'large') editFromPicture({ luggage: { large: Math.max(0, trip.luggage.large - 1) } }, { luggage: true })
    if (kind === 'carry') editFromPicture({ luggage: { carry: Math.max(0, trip.luggage.carry - 1) } }, { luggage: true })
    if (kind === 'skis') editFromPicture({ skis: Math.max(0, trip.skis - 1) }, { skis: true })
    if (kind === 'dog') editFromPicture({ dog: false })
  }

  const onPatch = (patch) => {
    lastSource.current = 'panel'
    setBooked(false)
    setTrip((t) => applyPatch(t, patch))
  }

  const run = (result) => {
    lastSource.current = 'chat'
    setBooked(false)
    setTrip(result.trip)
    setCtx(result.ctx)
    say(result.message)
  }

  const book = () => {
    setBooked(true)
    const where = trip.from ? ` in ${CITIES[trip.from].name}` : ''
    say({
      role: 'assistant',
      text: `Booked (demo). Your ${carNoun(resolved.car)} will be ready${where} on ${formatDate(trip.start)}, with everything already in it. In the app, your digital key would arrive the day before.`,
    })
  }

  const onSend = (text) => {
    setMessages((m) => [...m, { role: 'user', text }])
    run(respond(text, trip, ctx))
  }

  const onChip = (chip) => {
    if (chip.action === 'book') { setMessages((m) => [...m, { role: 'user', text: chip.label }]); book(); return }
    if (chip.text) { onSend(chip.text); return }
    setMessages((m) => [...m, { role: 'user', text: chip.label }])
    run(respondToChip(chip, trip, ctx))
  }

  const onMode = (mode) => {
    run(respondToChip({ patch: { mode } }, trip, ctx))
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="eyebrow">Concept prototype</span>
          <h1>{PROJECT_NAME}</h1>
        </div>
        <ModeChips mode={trip.mode} onChange={onMode} />
      </header>

      <main className="layout">
        <section className="stage" aria-label="Your car">
          <div className="stage-head">
            <div>
              <div className="eyebrow">Your car</div>
              <div className="stage-title">{resolved.car.name}{resolved.roofBox ? ' + roof box' : ''}</div>
              <div className="stage-sub">{resolved.car.example}</div>
            </div>
            <div className={`fit-pill ${resolved.fit.ok ? 'ok' : 'bad'}`}>
              {resolved.fit.ok ? 'Everything fits' : resolved.fit.problems[0]}
            </div>
          </div>
          <Scene trip={trip} resolved={resolved} onAdd={onAdd} onRemove={onRemove} />
          <PackingTray trip={trip} onAdd={onAdd} onRemove={onRemove} />
          <p className="hint">Drag items into the car or use + and −. Click anything in the car to take it out.</p>
          <CarOptions statuses={statuses} autoId={autoId} override={trip.carOverride} onPick={(id) => onPatch({ carOverride: id })} />
        </section>

        <Chat messages={messages} onSend={onSend} onChip={onChip} />

        <Summary trip={trip} resolved={resolved} onPatch={onPatch} onBook={book} booked={booked} />
      </main>
    </div>
  )
}
