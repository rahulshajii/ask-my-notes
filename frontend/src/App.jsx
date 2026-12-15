import { useEffect, useRef, useState } from 'react';
import './App.css';

const API = 'http://localhost:8000';
const STORAGE = 'notes-chats';

function createChat() {
  return { id: crypto.randomUUID(), title: 'New conversation', messages: [] };
}

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE) || '[]');
    if (Array.isArray(saved) && saved.length && saved.every(
      (c) => c && typeof c.id === 'string' && typeof c.title === 'string' && Array.isArray(c.messages)
    )) return saved;
  } catch { /* Start fresh if storage is invalid. */ }
  return [createChat()];
}

function App() {
  const [chats, setChats] = useState(loadChats);
  const [activeId, setActiveId] = useState(chats[0].id);
  const [question, setQuestion] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [sidebar, setSidebar] = useState(() => window.innerWidth > 768);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(null);
  const bottom = useRef(null);
  const fileInput = useRef(null);
  const pending = useRef(false);
  const active = chats.find((c) => c.id === activeId) || chats[0];
  const messages = active.messages;
  const empty = messages.length === 0;
  const busy = busyId !== null;

  useEffect(() => {
    try { localStorage.setItem(STORAGE, JSON.stringify(chats)); }
    catch (error) { console.warn('Could not save chats:', error); }
  }, [chats]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busyId]);

  function openChat(id) {
    setActiveId(id);
    setQuestion('');
    setCopied(null);
    if (window.innerWidth <= 768) setSidebar(false);
  }

  function newChat() {
    const chat = createChat();
    setChats((old) => [chat, ...old]);
    setSearch('');
    openChat(chat.id);
  }

  function deleteChat() {
    if (pending.current) return;
    if (!window.confirm('Delete this conversation permanently?')) return;
    const fresh = createChat();
    setChats((old) => [fresh, ...old.filter((c) => c.id !== active.id)]);
    setSearch('');
    openChat(fresh.id);
  }

  function addMessage(id, message) {
    setChats((old) => old.map((c) => {
      if (c.id !== id) return c;
      const title = c.messages.length === 0 && message.role === 'user'
        ? message.text.slice(0, 45) : c.title;
      return { ...c, title, messages: [...c.messages, message] };
    }));
  }

  async function askQuestion(event) {
    event?.preventDefault();
    const text = question.trim();
    if (!text || pending.current) return;
    const id = active.id;
    pending.current = true;
    setBusyId(id);
    addMessage(id, { role: 'user', text });
    setQuestion('');
    try {
      const res = await fetch(`${API}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (typeof data.answer !== 'string') throw new Error('Invalid answer');
      addMessage(id, { role: 'bot', text: data.answer, sources: data.sources });
    } catch (error) {
      console.error(error);
      addMessage(id, { role: 'bot', text: 'Unable to get an answer. Check that your backend is running on port 8000.' });
    } finally {
      pending.current = false;
      setBusyId(null);
    }
  }

  // Upload and index a PDF using the FastAPI backend.
  async function uploadPdf(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // Allow selecting the same file again.

    if (!file || pending.current) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      window.alert('Please choose a PDF file.');
      return;
    }

    const id = active.id;
    const form = new FormData();
    form.append('file', file);

    pending.current = true;
    setBusyId(id);
    setUploading(true);
    addMessage(id, { role: 'user', text: `Upload PDF: ${file.name}` });

    try {
      const res = await fetch(`${API}/upload`, {
        method: 'POST',
        body: form,
      });

      if (!res.ok) throw new Error(`Upload error: HTTP ${res.status}`);
      const data = await res.json();
      addMessage(id, {
        role: 'bot',
        text: typeof data.message === 'string'
          ? data.message
          : 'PDF upload completed successfully.',
      });
    } catch (error) {
      console.error(error);
      addMessage(id, {
        role: 'bot',
        text: 'Upload failed. Check that the backend is running and the /upload endpoint is available, then try again.',
      });
    } finally {
      pending.current = false;
      setBusyId(null);
      setUploading(false);
    }
  }

  async function copyAnswer(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch { window.alert('Unable to copy. Please select the answer manually.'); }
  }

  function formatSources(sources) {
    if (!Array.isArray(sources)) return '';
    return [...new Set(sources.map((s) => `${s.source} · Page ${s.page}`))].join(' | ');
  }

  const suggestions = ['Summarize my notes', 'Explain a concept', 'Generate exam questions'];
  const visibleChats = chats.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="app">
      {sidebar && <button className="overlay" aria-label="Close sidebar" onClick={() => setSidebar(false)} />}
      {sidebar && (
        <aside className="sidebar">
          <div className="brand-row">
            <span className="brand">Ask My Notes</span>
            <button className="icon-button" title="Close sidebar" aria-label="Close sidebar" onClick={() => setSidebar(false)}>‹</button>
          </div>
          <button className="new-chat" onClick={newChat}><span>+</span> New chat</button>
          <input className="search" placeholder="Search chats" aria-label="Search chats" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="history">
            <p className="history-label">Recents</p>
            {visibleChats.map((chat) => (
              <button key={chat.id} className={chat.id === active.id ? 'history-item selected' : 'history-item'} onClick={() => openChat(chat.id)} title={chat.title}>
                {chat.title}
              </button>
            ))}
          </div>
          <div className="profile">
            <span className="avatar">R</span>
            <div><strong>Rahul</strong><small>Personal workspace</small></div>
          </div>
        </aside>
      )}

      <main className="workspace">
        <header className="topbar">
          {!sidebar && <button className="icon-button" title="Open sidebar" aria-label="Open sidebar" onClick={() => setSidebar(true)}>☰</button>}
          <span className="chat-title">{active.title}</span>
          <button className="icon-button" title="New chat" aria-label="New chat" onClick={newChat}>+</button>
          <button className="delete-button" onClick={deleteChat} disabled={busy} title="Delete current chat">Delete chat</button>
        </header>

        {!empty && (
          <div className="chat-scroll">
            <div className="messages">
              {messages.map((m, i) => (
                <article key={i} className={`message ${m.role}`}>
                  {m.role === 'bot' && <div className="assistant"><span className="spark">✳</span> Notes Assistant</div>}
                  <div className="message-text">{m.text}</div>
                  {m.role === 'bot' && formatSources(m.sources) && <div className="sources">Sources: {formatSources(m.sources)}</div>}
                  {m.role === 'bot' && <button className="copy-button" onClick={() => copyAnswer(m.text, `${active.id}-${i}`)}>{copied === `${active.id}-${i}` ? 'Copied!' : 'Copy'}</button>}
                </article>
              ))}
              {busyId === active.id && <div className="thinking" role="status"><span className="spark">✳</span> {uploading ? 'Uploading PDF…' : 'Thinking…'}</div>}
              <div ref={bottom} />
            </div>
          </div>
        )}

        <section className={empty ? 'composer-area welcome' : 'composer-area'}>
          {empty && <h1><span className="spark">✳</span> How can I help you?</h1>}
          <form className="composer" onSubmit={askQuestion}>
            <textarea rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask anything about your notes..." aria-label="Your question" onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) askQuestion(e);
            }} />
            <div className="toolbar">
              <div className="toolbar-left">
                <input
                  ref={fileInput}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={uploadPdf}
                  disabled={busy}
                  hidden
                />
                <button
                  className="upload-button"
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  disabled={busy}
                  aria-label="Upload a PDF file"
                  title="Upload a PDF file"
                >
                  <span aria-hidden="true">+</span>
                  {uploading ? 'Uploading…' : 'Upload PDF'}
                </button>
                <span className="notes-label">My notes</span>
              </div>
              <div className="toolbar-right"><span>Notes Assistant</span><button className="send" type="submit" disabled={busy || !question.trim()} aria-label="Send question">↑</button></div>
            </div>
          </form>
          {empty && <div className="suggestions">{suggestions.map((s) => <button key={s} onClick={() => setQuestion(s)}>{s}</button>)}</div>}
        </section>
        <footer>AI can make mistakes. Always verify important information.</footer>
      </main>
    </div>
  );
}

export default App;
