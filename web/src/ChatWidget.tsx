import { useEffect, useRef, useState } from 'react';
import { buildFacts, chatPrompt, parseReply, type LiveWorker } from './chatFacts';
import { dateKey, dayStart } from './reportStats';
import { aboutPrompt } from './aboutBot';
import type { AlertDoc, Fact, ReportData, Source } from './types';
import logoMark from './assets/logo-mark.png';

type Msg = { role: 'user' | 'assistant'; text: string; fact?: Fact; error?: boolean };

const SITE_LIMIT = 20;
const PUBLIC_LIMIT = 10;
const PUBLIC_SUGGESTIONS = [
  'How does fall detection work?',
  'How is the vest powered?',
  'What sensors are in the vest?',
  'What happens when a worker falls?',
  'What stage is the project at?',
];
const SUGGESTIONS = [
  'Are there any open alerts?',
  'Who is offline right now?',
  'How many falls this week?',
  'Who had the most heat alerts?',
  'When do most alerts happen?',
];

const limitKey = (pub: boolean) => `vg-ask${pub ? '-public' : ''}-${dateKey(Date.now())}`;
const usedToday = (pub: boolean) => { try { return Number(localStorage.getItem(limitKey(pub)) ?? 0); } catch { return 0; } };
const addUse = (pub: boolean) => { try { localStorage.setItem(limitKey(pub), String(usedToday(pub) + 1)); } catch { /* storage unavailable */ } };

export const Sparkle = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
    <path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8L10 3z" fill="currentColor" />
    <path d="M18.5 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6z" fill="currentColor" />
  </svg>
);

// mode 'site': signed-in supervisor, answers from the site's data. mode 'public': homepage, answers about the project.
export default function ChatWidget({ open, onOpen, onClose, source, live = [], alerts = [], supervisor, mode = 'site', onSignIn }: {
  open: boolean; onOpen: () => void; onClose: () => void; source: Source;
  live?: LiveWorker[]; alerts?: AlertDoc[]; supervisor?: string; mode?: 'site' | 'public'; onSignIn?: () => void;
}) {
  const pub = mode === 'public';
  const DAILY_LIMIT = pub ? PUBLIC_LIMIT : SITE_LIMIT;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<ReportData | null>(null);
  const [used, setUsed] = useState(() => usedToday(pub));
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const ids = live.map((l) => l.w.id).join(',');

  // 30 days of alerts and vest-online times, loaded once when the chat is first opened
  useEffect(() => {
    if (!open || data) return;
    if (pub) { setData({ alerts: [], online: {} }); return; }
    source.reportData(dayStart(Date.now()) - 29 * 86_400_000, live.map((l) => l.w.id)).then(setData).catch(() => setData({ alerts: [], online: {} }));
    setTimeout(() => field.current?.focus(), 50);
  }, [open, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [open, onClose]);

  const left = DAILY_LIMIT - used;

  const send = async (q: string) => {
    q = q.trim();
    if (!q || busy || !data) return;
    if (left <= 0) {
      setMsgs((m) => [...m, { role: 'user', text: q }, { role: 'assistant', text: `You've used today's ${DAILY_LIMIT} questions. Ask again tomorrow${pub ? '.' : ', or open Reports for the full numbers.'}`, error: true }]);
      setInput('');
      return;
    }
    const history = msgs.filter((m) => !m.error).map(({ role, text }) => ({ role, text }));
    setMsgs((m) => [...m, { role: 'user', text: q }]);
    setInput('');
    setBusy(true);
    try {
      let text: string, fact: Fact | undefined;
      if (pub) {
        text = (await source.aiAbout(aboutPrompt(history, q), q)).replace(/\u2014/g, ',').replace(/\*\*/g, '').trim();
      } else {
        const facts = buildFacts(data, live, alerts, Date.now());
        ({ text, fact } = parseReply(await source.aiChat(chatPrompt(facts, history, q, source.demo ? 'Demo site' : 'your site'), facts, q), facts));
      }
      addUse(pub);
      setUsed(usedToday(pub));
      setMsgs((m) => [...m, { role: 'assistant', text, fact }]);
    } catch (e: any) {
      const msg = String(e?.message ?? e ?? 'unknown error');
      const quota = /quota|429|exhausted/i.test(msg);
      console.error('Ask VitaGuard error:', e);
      setMsgs((m) => [...m, {
        role: 'assistant', error: true,
        text: quota ? 'The free AI limit has been reached for now. Please try again later.' : `Ask VitaGuard is not available right now.\n\nDetails: ${msg.slice(0, 300)}`,
      }]);
    } finally {
      setBusy(false);
      field.current?.focus();
    }
  };

  if (!open)
    return (
      <button className="chat-fab" onClick={onOpen} aria-label="Open Ask VitaGuard">
        <Sparkle size={22} /><span>Ask VitaGuard</span>
      </button>
    );

  return (
    <div className="chat-panel" role="dialog" aria-label="Ask VitaGuard">
      <div className="chat-head">
        <img src={logoMark} alt="" />
        <div>
          <b>Ask VitaGuard</b>
          {pub ? <span>About the project</span> : <span><i className="chat-live" />{source.demo ? 'Demo site' : 'Your site'} · live</span>}
        </div>
        {msgs.length > 0 && <button className="chat-clear" onClick={() => setMsgs([])} title="Start a new chat">New chat</button>}
        <button className="chat-x" onClick={onClose} aria-label="Close">×</button>
      </div>

      <div className="chat-list" ref={list}>
        {!msgs.length && (
          <div className="chat-hello">
            <div className="chat-hello-icon"><Sparkle size={26} /></div>
            <b>{pub ? 'Hi, ask me anything about VitaGuard.' : `Hi ${supervisor}, ask me about your site.`}</b>
            <p>{pub
              ? 'How the vest works, what it detects, how it is powered and where the project is now.'
              : 'Alerts, falls, heat stress, hours worked, who is online and who is in a danger zone. I answer from the last 30 days and what is happening now.'}</p>
            <div className="chat-sugs">
              {(pub ? PUBLIC_SUGGESTIONS : SUGGESTIONS).map((s) => <button key={s} disabled={!data} onClick={() => send(s)}>{s}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`msg msg-${m.role}${m.error ? ' msg-err' : ''}`}>
            {m.role === 'assistant' && <span className="msg-av"><Sparkle size={14} /></span>}
            <div className="msg-body">
              <p>{m.text}</p>
              {m.fact && (
                <div className="msg-fact" title="Taken directly from your site data">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 13l2 2 4-4" /></svg>
                  <span>{m.fact.label}</span><b>{m.fact.value}</b>
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <div className="msg msg-assistant"><span className="msg-av"><Sparkle size={14} /></span><div className="msg-body typing"><i /><i /><i /></div></div>}
      </div>

      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <textarea
          ref={field} rows={1} value={input} placeholder={data ? (pub ? 'Ask about VitaGuard…' : 'Ask a question…') : 'Loading site data…'}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
        />
        <button disabled={!input.trim() || busy || !data} aria-label="Send">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
      </form>
      <div className="chat-foot">
        {Math.max(0, left)} of {DAILY_LIMIT} questions left today · {pub
          ? <>Supervisor? <button className="link" onClick={() => { onClose(); onSignIn?.(); }}>Log in</button> to ask about your site</>
          : 'AI answers can be wrong, the numbers come from your data'}
      </div>
    </div>
  );
}
