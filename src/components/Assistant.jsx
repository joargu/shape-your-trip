import { Spark } from './Icons.jsx'
import { t } from '../i18n.js'

// The trip assistant, docked as a small speech bubble in the top right corner.
// On the Search screen it is the search line itself (a long speech bubble) until the person starts
// choosing things by hand; then the search line shrinks into this dock. Messages from any screen
// (e.g. "I've added seats for the children…") pop out of the dock as a speech bubble.
//
// note: { text, replies: [{ label, onClick, disabled }], open } or null. Closing a note keeps it:
// the dock shows a dot, and tapping the dock opens it again.
export default function AssistantDock({ show, note, onOpen, onClose }) {
  if (!show && !note) return null
  return (
    <div className="dock">
      <button
        type="button"
        className={`dock-btn ${note && !note.open ? 'news' : ''}`}
        onClick={onOpen}
        aria-label={note && !note.open ? t('Trip assistant: new message') : t('Trip assistant')}
        aria-expanded={!!note?.open}
      >
        <Spark />
      </button>
      {note?.open && (
        <div className="dock-pop" role="status">
          <button type="button" className="dock-x" onClick={onClose} aria-label={t('Close')}>×</button>
          <p>{note.text}</p>
          {note.replies?.length > 0 && (
            <div className="chips">
              {note.replies.map((r) => (
                <button key={r.label} type="button" className="chip" disabled={r.disabled} onClick={r.onClick}>{r.label}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
