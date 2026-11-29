import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Spark } from './Icons.jsx'
import { t, useLang } from '../i18n.js'
import { changeNotes } from '../search/notes.js'
import { tripExtras } from '../trip/suggestExtras.js'

// How long a new message shows beside the symbol: longer for longer messages.
const peekMs = (items) => Math.min(10000, 3500 + items.reduce((n, m) => n + m.text.length, 0) * 45)
const SETTLE_MS = 600 // changes closer together than this become one message batch

// The search bar, shrunk into its ✦ symbol in the top right corner. It shows whenever the full
// bar on the Search screen is out of sight (scrolled away, or on another step).
// Collapsed, only the symbol shows; a new message pops up beside it as one small speech bubble
// for a few seconds (taps go through it). Only tapping the symbol opens the whole chat: the bar to type in,
// every message so far, and at the end the extras worth adding (which are added on Review & book).
export default function AskDock({ text, onText, screen, trip, search, want, onRestore }) {
  useLang()
  const [open, setOpen] = useState(false)
  const [barVisible, setBarVisible] = useState(true)
  const [pos, setPos] = useState({ top: 16, right: 16 })
  const [log, setLog] = useState([]) // [{ id, text, kind, batch }]
  const [undo, setUndo] = useState(null) // { batch, before }: the latest change, which can be undone
  const [peek, setPeek] = useState(null) // the latest batch, shown beside the symbol
  const boxRef = useRef(null)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const snap = useRef({ trip, search, want, text })
  const nextId = useRef(1)

  // On the Search screen, only dock once the big bar has scrolled out of view.
  useEffect(() => {
    if (screen !== 'search') { setBarVisible(false); return undefined }
    const bar = document.querySelector('.s-search .ask')
    if (!bar) return undefined
    const io = new IntersectionObserver(([e]) => setBarVisible(e.isIntersecting), { threshold: 0 })
    io.observe(bar)
    return () => io.disconnect()
  }, [screen])

  // Just under the header at the top of the page, then stuck to the top right while scrolling,
  // lined up with the right edge of the page content.
  useLayoutEffect(() => {
    const place = () => {
      const header = document.querySelector('.app > .top')
      const app = document.querySelector('.app')
      const below = header ? header.getBoundingClientRect().bottom + 10 : 16
      const right = app ? Math.max(16, window.innerWidth - app.getBoundingClientRect().right) : 16
      setPos({ top: Math.max(16, below), right })
    }
    place()
    window.addEventListener('scroll', place, { passive: true })
    window.addEventListener('resize', place)
    return () => { window.removeEventListener('scroll', place); window.removeEventListener('resize', place) }
  }, [screen])

  // New messages: once a burst of changes has settled, compare with the last snapshot.
  useEffect(() => {
    const timer = setTimeout(() => {
      const before = snap.current
      const batch = changeNotes(before, { trip, search, want }, t)
      snap.current = { trip, search, want, text }
      if (!batch.length) return
      const id = nextId.current++
      const items = batch.map((m) => ({ ...m, id: nextId.current++, batch: id }))
      setLog((l) => [...l, ...items].slice(-40))
      setPeek(items)
      setUndo({ batch: id, before })
    }, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [trip, search, want]) // eslint-disable-line react-hooks/exhaustive-deps

  // Undo the latest change: put back the trip, search, filters and text from before it.
  const undoLast = () => {
    if (!undo) return
    snap.current = undo.before // so putting it back doesn't count as a new change
    onRestore(undo.before)
    setLog((l) => [...l.filter((m) => m.batch !== undo.batch), { id: nextId.current++, text: t('Undone'), kind: 'note' }])
    setUndo(null)
    setPeek(null)
  }

  // The bubble lets taps through to the page, so it can stay until it has been read.
  useEffect(() => {
    if (!peek) return undefined
    const timer = setTimeout(() => setPeek(null), peekMs(peek))
    return () => clearTimeout(timer)
  }, [peek])

  // Close on Escape or a click outside; keep the newest message in view.
  useEffect(() => {
    if (!open) return undefined
    setPeek(null)
    inputRef.current?.focus()
    const down = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open])
  useEffect(() => { if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight }, [open, log])

  if (screen === 'done' || (barVisible && !open)) return null
  const extras = tripExtras(trip, search, t)
  return (
    <div ref={boxRef} className={`ask-dock ${open ? 'open' : ''}`} style={{ top: pos.top, right: pos.right }}>
      {open ? (
        <form className="ask-dock-bar" onSubmit={(e) => { e.preventDefault(); setOpen(false) }} autoComplete="off">
          <span className="ask-icon"><Spark /></span>
          <input ref={inputRef} value={text} onChange={(e) => onText(e.target.value)} aria-label={t('Describe your trip')} placeholder={t('Hybrid SUV at Munich Airport next weekend for 4 people')} />
          <button type="button" className="ask-dock-x" onClick={() => setOpen(false)} aria-label={t('Close')}>×</button>
          <ul className="bubbles" ref={listRef} aria-live="polite">
            {!log.length && <li className="bubble">{t('Tell me about your trip, or use + and − in the packing list. I’ll note what changes here.')}</li>}
            {log.map((m, i) => (
              <li key={m.id} className={`bubble ${m.kind === 'extras' ? 'tip' : ''}`}>
                {m.text}
                {undo && m.batch === undo.batch && !log.slice(i + 1).some((x) => x.batch === undo.batch) && (
                  <button type="button" className="link undo" onClick={undoLast}>{t('Undo')}</button>
                )}
              </li>
            ))}
            {extras.length > 0 && (
              <li className="bubble extras">
                <b>{t('Extras you might want')}</b>
                <ul>{extras.map((x) => <li key={x.name}><span>{x.name}</span><small>{x.reason}</small></li>)}</ul>
                <small className="later">{t('You can add them on Review & book.')}</small>
              </li>
            )}
          </ul>
        </form>
      ) : (
        <>
          {peek && (() => {
            // Every change in this batch (up to three, the rest are in the chat), then the extras tip.
            const notes = peek.filter((m) => m.kind !== 'extras')
            const tip = peek.find((m) => m.kind === 'extras')
            const shown = notes.slice(-3)
            return (
              <div className="peek" role="status">
                {shown.length > 0 && (
                  <span>
                    {shown.map((m) => m.text).join(' · ')}
                    {notes.length > shown.length && <small> {t('+{n} more in the chat', { n: notes.length - shown.length })}</small>}
                  </span>
                )}
                {tip && <span className="tip">{tip.text}</span>}
              </div>
            )
          })()}
          <button type="button" className={`ask-dock-btn ${peek ? 'has-new' : ''}`} onClick={() => setOpen(true)} aria-label={t('Open the assistant')} title={t('Open the assistant')}>
            <Spark />
          </button>
        </>
      )}
    </div>
  )
}
