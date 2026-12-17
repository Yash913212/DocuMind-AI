import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { StudioDialog } from './StudioDialog';
import { API_BASE } from '../config';
import { chatStream } from '../utils/chatStream';
import { AnswerChecks } from './AnswerChecks';
import toast from 'react-hot-toast';

export function TemporaryChat({ mode, documentName, technicalMode, onClose }) {
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);
  const end = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onClose();
      toast('Temporary conversation cleared after 15 minutes of inactivity.');
    }, 900000);
    return () => window.clearTimeout(timer);
  }, [draft, turns, onClose]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [turns, error]);

  async function send(event) {
    event.preventDefault();
    const query = draft.trim();
    if (!query || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setDraft('');
    setError('');
    const previous = turns;
    let turn = { query, answer: '', sources: [] };
    try {
      const response = await fetch(API_BASE + '/chat', {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temporary: true, include_suggestions: false, privacy_mode: mode, technical_mode: technicalMode,
          allow_web: false, query, document: documentName === 'ALL' ? null : documentName,
          history: previous.slice(-8).flatMap(t => [{ role: 'user', content: t.query }, { role: 'assistant', content: t.answer }]),
        }),
      });
      for await (const data of chatStream(response)) {
        if (data.type === 'sources') turn = { ...turn, sources: data.sources || [] };
        if (data.type === 'content') turn = { ...turn, answer: turn.answer + data.token };
        if (data.type === 'end') turn = { ...turn, evidence: data.evidence };
        setTurns([...previous, turn]);
      }
    } catch (err) {
      setTurns(previous);
      if (!controller.signal.aborted) setError(err.message);
    } finally { setBusy(false); }
  }

  return <StudioDialog open onClose={onClose} labelledBy="temporary-title" className="desk-tools-dialog temporary-desk">
    <header><h2 id="temporary-title">Temporary chat</h2><button onClick={onClose} aria-label="Close and clear temporary chat"><X size={18} /></button></header>
    <p>{mode === 'private' ? 'Private · Local processing' : 'Normal · Configured AI providers'} · {documentName === 'ALL' ? 'All documents' : documentName}</p>
    <p>Web search is off. No chat history is saved by DocuMind. Closing this window or leaving it idle for 15 minutes clears these messages. Indexed files stay in your library.</p>
    <div className="temporary-thread">
      {turns.map((t, i) => <article key={i}><strong>{t.query}</strong><p>{t.answer}</p>
        <AnswerChecks evidence={t.evidence} />
        {t.sources.map((s, j) => <details key={j}><summary>[{s.id || j + 1}] {s.document} · {s.source_anchor || s.page}</summary>{s.text}</details>)}
      </article>)}
      {error && <p role="alert">{error}</p>}<div ref={end} />
    </div>
    <form onSubmit={send}>
      <textarea aria-label="Temporary question" rows={2} disabled={busy} placeholder="Ask without saving a conversation" value={draft} onChange={e => setDraft(e.target.value)} />
      <button className="studio-button" disabled={busy || !draft.trim()}>{busy ? 'Reading…' : 'Send question'}</button>
    </form>
  </StudioDialog>;
}
