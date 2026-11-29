import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Spark } from './Icons.jsx'
import { t, useLang } from '../i18n.js'
import { notesFor } from '../search/notes.js'
import { tripExtras } from '../trip/suggestExtras.js'

// The search bar, shrunk into its ✦ symbol in the top right corner. It shows whenever the full
// bar on the Search screen is out of sight (scrolled away, or on another step). Tapping it opens a
// small bar with the same text; typing there changes the search just like the big one.
// Below it, the assistant answers in speech bubbles: what it added from the text, and at the end
// the extras worth adding for this trip.
export default function AskDock({ text, onText, screen, trip, search }) {
  const lang = useLang()
  const [open, setOpen] = useState(false)
  const [barVisible, setBarVisible] = useState(true)
  const [pos, setPos] = useState({ top: 16, right: 16 })
  const boxRef = useRef(null)
  const inputRef = useRef(null)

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

  // Close on Escape or a click outside.
  useEffect(() => {
    if (!open) return undefined
    inputRef.current?.focus()
    const down = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open])

  const notes = useMemo(() => notesFor(text, t), [text, lang]) // eslint-disable-line react-hooks/exhaustive-deps
  const extras = tripExtras(trip, search, t)

  if (screen === 'done' || (barVisible && !open)) return null
  return (
    <div ref={boxRef} className={`ask-dock ${open ? 'open' : ''}`} style={{ top: pos.top, right: pos.right }}>
      {open ? (
        <form className="ask-dock-bar" onSubmit={(e) => { e.preventDefault(); setOpen(false) }} autoComplete="off">
          <span className="ask-icon"><Spark /></span>
          <input ref={inputRef} value={text} onChange={(e) => onText(e.target.value)} aria-label={t('Describe your trip')} placeholder={t('Hybrid SUV at Munich Airport next weekend for 4 people')} />
          <button type="button" className="ask-dock-x" onClick={() => setOpen(false)} aria-label={t('Close')}>×</button>
          {!text.trim() && <p className="ask-dock-note">{t('Changes your search: place, dates, people, bags and filters.')}</p>}
          {(notes.length > 0 || extras.length > 0) && (
            <ul className="bubbles" aria-live="polite">
              {notes.map((n) => <li key={n} className="bubble">{n}</li>)}
              {extras.length > 0 && (
                <li className="bubble extras">
                  <b>{t('Extras you might want')}</b>
                  <ul>{extras.map((x) => <li key={x.name}><span>{x.name}</span><small>{x.reason}</small></li>)}</ul>
                  <small className="later">{t('You can add them when you book.')}</small>
                </li>
              )}
            </ul>
          )}
        </form>
      ) : (
        <button type="button" className="ask-dock-btn" onClick={() => setOpen(true)} aria-label={t('Describe your trip')} title={t('Describe your trip')}>
          <Spark />
        </button>
      )}
    </div>
  )
}
