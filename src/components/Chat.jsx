import { useEffect, useRef, useState } from 'react'

export default function Chat({ messages, onSend, onChip }) {
  const [text, setText] = useState('')
  const listRef = useRef(null)
  const lastAssistant = messages.findLastIndex((m) => m.role === 'assistant')

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  const submit = (e) => {
    e.preventDefault()
    const v = text.trim()
    if (!v) return
    onSend(v)
    setText('')
  }

  return (
    <section className="chat" aria-label="Trip assistant">
      <header className="chat-head">
        <span className="dot" aria-hidden="true" />
        <div>
          <div className="chat-title">Trip assistant</div>
          <div className="chat-sub">Describe your trip. I'll set up the car.</div>
        </div>
      </header>
      <div className="chat-list" ref={listRef} aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <p>{m.text}</p>
            {m.chips && i === lastAssistant && (
              <div className="chips">
                {m.chips.map((c) => (
                  <button key={c.label} type="button" className={`chip ${c.action === 'book' ? 'primary' : ''}`} onClick={() => onChip(c)}>
                    {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <form className="chat-input" onSubmit={submit}>
        <label htmlFor="chat-text" className="sr-only">Message</label>
        <input
          id="chat-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. ski trip to Innsbruck with my family"
          autoComplete="off"
        />
        <button type="submit" disabled={!text.trim()}>Send</button>
      </form>
    </section>
  )
}
