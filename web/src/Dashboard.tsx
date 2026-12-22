import { useEffect, useMemo, useRef, useState } from 'react';
import { useReveal, useSmoothScroll } from './motion';
import { LIMITS } from './config';
import { ago, STATUS_META, workerStatus } from './status';
import { ALERT_LABEL, CRITICAL_ACTION, isOpen, SUPERVISOR_ACTION, type AlertDoc, type HistoryPoint, type Source, type WorkerDoc, type Zone } from './types';
import WorkerDetail from './WorkerDetail';
import Reports from './Reports';
import ChatWidget, { Sparkle } from './ChatWidget';
import SiteFooter from './SiteFooter';
import SiteMap from './SiteMap';
import RealMap, { useTilesAvailable } from './RealMap';
import { distanceM, mapsLink, parseCoords } from './geo';
import logoMark from './assets/logo-mark.png';

const ORDER = { critical: 0, alert: 1, caution: 2, ok: 3, offline: 4 };

export default function Dashboard({ source, supervisor, onSignOut }: { source: Source; supervisor: string; onSignOut: () => void }) {
  const [workers, setWorkers] = useState<WorkerDoc[]>([]);
  const [alerts, setAlerts] = useState<AlertDoc[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [openAlert, setOpenAlert] = useState<string | null>(null);
  const [view, setView] = useState<'overview' | 'reports'>('overview');
  const [chatOpen, setChatOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [acct, setAcct] = useState(false);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [now, setNow] = useState(Date.now());
  const [adding, setAdding] = useState(false);
  const [zones, setZones] = useState<Zone[]>([]);
  const [addingZone, setAddingZone] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const tiles = useTilesAvailable();

  useEffect(() => {
    const a = source.workers(setWorkers);
    const b = source.alerts(setAlerts);
    const c = source.zones(setZones);
    const t = setInterval(() => setNow(Date.now()), 2000);
    return () => { a(); b(); c(); clearInterval(t); };
  }, [source]);

  useEffect(() => {
    if (!selected) return;
    setHistory([]);
    return source.history(selected, setHistory);
  }, [source, selected]);

  const rows = useMemo(
    () =>
      workers
        .map((w) => ({ w, st: workerStatus(w, alerts, now) }))
        .sort((x, y) => ORDER[x.st] - ORDER[y.st] || x.w.id.localeCompare(y.w.id)),
    [workers, alerts, now],
  );


  const active = alerts.filter(isOpen).length;
  const waiting = alerts.filter((a) => a.status === 'active').length;
  const critical = alerts.filter((a) => isOpen(a) && a.escalated).length;
  // Open alerts first (critical, then unacknowledged), then the rest by time
  const rank = (a: AlertDoc) => (!isOpen(a) ? 3 : a.escalated ? 0 : a.status === 'active' ? 1 : 2);
  const feed = [...alerts].sort((x, y) => rank(x) - rank(y) || y.ts - x.ts);
  const online = rows.filter((r) => r.st !== 'offline').length;
  const sel = rows.find((r) => r.w.id === selected);
  const openA = alerts.find((a) => a.id === openAlert);
  const zoneOf = (w: WorkerDoc) => (w.loc ? zones.find((z) => distanceM(w.loc!, z) <= z.radius) : undefined);

  const root = useRef<HTMLDivElement>(null);
  useSmoothScroll();
  useReveal(root, [view]);

  const greet = new Date(now).getHours() < 12 ? 'Good morning' : new Date(now).getHours() < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="dash" ref={root}>
      <nav className="topnav">
        <div className="wrap topnav-in">
          <div className="brand-row">
            <div className="brand"><img className="brand-mark" src={logoMark} alt="" /><span className="brand-word">VITAGUARD</span></div>
            <div className="sup-menu">
              <button className={`sup-trigger${menu ? ' open' : ''}`} onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
                {view === 'overview' ? 'Site overview' : 'Reports'}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
              </button>
              {menu && (
                <>
                  <div className="sup-scrim" onClick={() => setMenu(false)} />
                  <div className="sup-drop" role="menu">
                    <div className="sup-side">
                      <b>Supervisor</b>
                      <p>Everything happening on your site, in one place.</p>
                      <button className="sup-cta" onClick={() => { setMenu(false); setChatOpen(true); }}>Ask VitaGuard <span aria-hidden>→</span></button>
                    </div>
                    <div className="sup-links">
                      {([['overview', 'Site overview', 'Live workers, alerts and the site map'], ['reports', 'Reports', 'Falls, trends and hours worked']] as const).map(([k, t, d]) => (
                        <button key={k} role="menuitem" className={view === k ? 'on' : ''} onClick={() => { setView(k); setMenu(false); scrollTo(0, 0); }}>
                          <b>{t}</b><span>{d}</span>
                        </button>
                      ))}
                      <button role="menuitem" onClick={() => { setMenu(false); setChatOpen(true); }}>
                        <b><Sparkle size={14} /> Ask VitaGuard</b><span>Chat about your site’s data</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="nav-links">
            {source.demo && <span className="badge">Demo data</span>}
            <div className="acct">
              <button className={`avatar acct-btn${acct ? ' open' : ''}`} onClick={() => setAcct((a) => !a)} aria-label="Account" aria-expanded={acct}>{supervisor.charAt(0)}</button>
              {acct && (
                <>
                  <div className="sup-scrim" onClick={() => setAcct(false)} />
                  <div className="acct-drop" role="menu">
                    <div className="acct-who"><span className="avatar">{supervisor.charAt(0)}</span><div><b>{supervisor}</b><span>Supervisor{source.demo ? ' · demo data' : ''}</span></div></div>
                    <button role="menuitem" className="acct-out" onClick={onSignOut}>Sign out</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>

      {view === 'overview' && (
      <section className="hero-band grid-bg dash-hero">
        <div className="wrap hero">
          <div className="hero-text" data-reveal>
            <div className="crumbs"><span>Dashboard</span> / <span className="cur">Site overview</span></div>
            <h1>{greet}, {supervisor}.</h1>
            <p className="lead">
              {online} of {workers.length} workers online · {critical ? `${critical} critical · ` : ''}{active ? `${active} open alert${active > 1 ? 's' : ''}${waiting ? `, ${waiting} waiting for a response` : ''}` : 'no open alerts'}
            </p>
          </div>
          <AlertsCard alerts={alerts} now={now} />
        </div>
      </section>
      )}

      <div className="wrap page">
      {view === 'reports' ? <Reports source={source} workers={workers} supervisor={supervisor} /> : (<>
      <section className="stats" data-reveal>
        <Stat label="Open alerts" value={active} tone={active ? 'alert' : undefined} />
        <Stat label="Workers online" value={`${online} / ${workers.length}`} />
        <Stat label="Avg heat index" value={avg(rows.filter((r) => r.st !== 'offline').map((r) => r.w.latest?.hi))} unit="°C" />
        <Stat label="Solar now (avg per vest)" value={avg(rows.filter((r) => r.st !== 'offline').map((r) => r.w.latest?.sol), 2)} unit="mW" />
      </section>

      <section className="panel map-panel" data-reveal>
        <div className="panel-head">
          <h2>Site map <span className="count">{zones.length} danger zone{zones.length === 1 ? '' : 's'}</span></h2>
          <div className="map-actions">
            {tiles && (
              <button className="ghost small-btn2" onClick={() => setAddingZone(true)} title="Type exact coordinates instead">Enter coordinates</button>
            )}
            <button className="btn-add" onClick={() => (tiles ? setDrawing((d) => !d) : setAddingZone(true))}>
              {drawing ? 'Drawing… (cancel)' : '+ Add danger zone'}
            </button>
          </div>
        </div>
        {tiles === null ? (
          <div className="map-empty muted">Loading map…</div>
        ) : tiles ? (
          <RealMap
            rows={rows} zones={zones} alerts={alerts} now={now} onSelect={setSelected}
            drawing={drawing} onDrawEnd={() => setDrawing(false)}
            onSaveZone={(z) => source.addZone(z, supervisor)}
          />
        ) : (
          <SiteMap rows={rows} zones={zones} alerts={alerts} now={now} onSelect={setSelected} />
        )}
        {zones.length > 0 && (
          <div className="zone-chips">
            {zones.map((z) => (
              <span key={z.id} className="zone-chip">
                ⚠ {z.name} · {z.radius} m
                <button className="chip-x" aria-label={`Delete ${z.name}`} title="Delete zone" onClick={() => { if (confirmDelete(z.name)) source.deleteZone(z.id); }}>×</button>
              </span>
            ))}
          </div>
        )}
      </section>

      <div className="layout">
        <section className="panel" data-reveal>
          <div className="panel-head">
            <h2>Workers <span className="count">{workers.length}</span></h2>
            <button className="btn-add" onClick={() => setAdding(true)}>+ Add worker</button>
          </div>
          <div className="workers">
            {rows.map(({ w, st }) => {
              const m = STATUS_META[st];
              const r = w.latest;
              return (
                <button key={w.id} className={`worker w-${st}`} onClick={() => setSelected(w.id)} title="Show graphs" aria-label={`Show graphs for ${w.name}`}>
                  <div className="worker-top">
                    <span className="winit" aria-hidden>{initials(w.name)}</span>
                    <div className="wname-col">
                      <div className="wname">{w.name}</div>
                      <div className="wid">{w.id} · {w.lastSeen ? ago(w.lastSeen, now) : 'never'}</div>
                    </div>
                    <span className={`wpill p-${st}`}><i />{m.label}</span>
                  </div>
                  {st === 'offline' ? (
                    <p className="woff">No readings in the last minute.</p>
                  ) : (
                    <div className="vitals">
                      <Vital k="Heart rate" v={r?.hr} u="bpm" lv={lvHr(r?.hr)} />
                      <Vital k="Blood oxygen" v={r?.spo2} u="%" lv={lvSpo2(r?.spo2)} />
                      <Vital k="Feels like" v={r?.hi === undefined ? undefined : Math.round(r.hi)} u="°C" lv={lvHeat(r?.hi)} />
                      <Vital k="Battery" v={r?.bat} u="%" lv={lvBat(r?.bat)} />
                    </div>
                  )}
                  {zoneOf(w) && <div className="in-zone">⚠ Inside {zoneOf(w)!.name}</div>}
                </button>
              );
            })}
            {!workers.length && <p className="muted">No workers yet. Open the app on a phone to register one.</p>}
          </div>
        </section>

        <section className="panel feed-panel" data-reveal style={{ '--d': '120ms' } as React.CSSProperties}>
          <h2>Alert feed</h2>
          <ul className="feed">
            {feed.map((a) => (
              <li key={a.id} className={`alert-item a-${a.status} ${a.escalated && isOpen(a) ? 'a-critical' : ''}`}>
                <button className="alert-open" onClick={() => setOpenAlert(a.id)} title="Show details">
                  <span className="atype">{isOpen(a) && <span className="st-alert" aria-hidden>▲ </span>}{alertTitle(a)}</span>
                  <span className="ameta">
                    {a.workerName} · {new Date(a.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {a.escalated && isOpen(a) && <span className="crit-tag">Critical</span>}
                    {a.status === 'acknowledged' && <span className="ack-tag">Seen</span>}
                    {!isOpen(a) && <span className="done-tag">{a.status === 'cancelled' ? 'False alarm' : 'Resolved'}</span>}
                  </span>
                </button>
                {isOpen(a) && <AlertAction a={a} source={source} supervisor={supervisor} />}
              </li>
            ))}
            {!alerts.length && <p className="muted">No alerts.</p>}
          </ul>
        </section>
      </div>
      </>)}

      <ChatWidget
        open={chatOpen} onOpen={() => setChatOpen(true)} onClose={() => setChatOpen(false)}
        source={source} supervisor={supervisor} alerts={alerts}
        live={rows.map(({ w, st }) => ({ w, st, zone: zoneOf(w)?.name }))}
      />
      {openA && (
        <AlertDetail
          a={openA} now={now} source={source} supervisor={supervisor}
          onWorker={() => { setOpenAlert(null); setSelected(openA.workerId); }}
          onClose={() => setOpenAlert(null)}
        />
      )}
      {addingZone && <AddZone source={source} supervisor={supervisor} workers={workers} onClose={() => setAddingZone(false)} />}
      {adding && <AddWorker source={source} existing={workers.map((w) => w.id)} onClose={() => setAdding(false)} />}
      {sel && (
        <WorkerDetail
          worker={sel.w}
          status={sel.st}
          lastSeen={sel.w.lastSeen ? ago(sel.w.lastSeen, now) : 'never'}
          history={history}
          onClose={() => setSelected(null)}
        />
      )}
      </div>
      <SiteFooter
        mode="supervisor" onAsk={() => setChatOpen(true)} onSignOut={onSignOut}
        onOverview={() => { setView('overview'); scrollTo(0, 0); }}
        onReports={() => { setView('reports'); scrollTo(0, 0); }}
      />
    </div>
  );
}

const alertTitle = (a: AlertDoc) =>
  a.escalated ? (a.escalation ?? 'No movement after fall') : a.type === 'ZONE' && a.zoneName ? `Danger zone: ${a.zoneName}` : ALERT_LABEL[a.type] ?? a.type;

// One button: Acknowledge first, then Resolve
function AlertAction({ a, source, supervisor, big }: { a: AlertDoc; source: Source; supervisor: string; big?: boolean }) {
  const ack = a.status === 'active';
  return (
    <button
      className={`abtn ${ack ? 'abtn-ack' : 'abtn-res'}${big ? ' big-btn' : ''}`}
      onClick={() => (ack ? source.acknowledge(a.id, supervisor) : source.resolve(a.id, supervisor))}
    >
      {ack ? 'Acknowledge' : 'Resolve'}
    </button>
  );
}

function AlertDetail({ a, now, source, supervisor, onWorker, onClose }: {
  a: AlertDoc; now: number; source: Source; supervisor: string; onWorker: () => void; onClose: () => void;
}) {
  const time = new Date(a.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`login alert-detail${a.escalated && isOpen(a) ? ' crit' : ''}`}>
        <div className="login-head">
          <h2 style={{ margin: 0 }}>{alertTitle(a)}</h2>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <p className="muted small">
          <button className="link" onClick={onWorker}>{a.workerName}</button> · {time} · from the {a.source === 'vest' ? 'vest' : 'phone'}
        </p>
        {isOpen(a) && <div className="action">{a.escalated ? CRITICAL_ACTION : SUPERVISOR_ACTION[a.type]}</div>}
        {a.location && (
          <a className="maplink" href={mapsLink(a.location)} target="_blank" rel="noreferrer">
            📍 View location <span className="muted">(±{a.location.acc} m)</span>
          </a>
        )}
        <p className="small tag">
          {a.status === 'active' && 'Waiting for a response.'}
          {a.status === 'acknowledged' && `Seen by ${a.ackBy}${a.ackAt ? ` ${ago(a.ackAt, now)}` : ''}. The worker has been told help is coming.`}
          {a.status === 'cancelled' && 'False alarm, cancelled by the worker.'}
          {a.status === 'resolved' && (a.resolvedBy === 'auto' && a.type === 'ZONE' ? '✓ The worker left the zone.' : a.resolvedBy === 'auto' ? '✓ Readings back to normal, worker cleared to return.' : `Resolved by ${a.resolvedBy ?? 'supervisor'}.`)}
        </p>
        {isOpen(a) && <AlertAction a={a} source={source} supervisor={supervisor} big />}
      </div>
    </div>
  );
}

// window.confirm is blocked in some embedded viewers; treat that as "yes"
const confirmDelete = (name: string) => {
  try {
    return window.confirm(`Delete the danger zone "${name}"?`);
  } catch {
    return true;
  }
};

function AddZone({ source, supervisor, workers, onClose }: { source: Source; supervisor: string; workers: WorkerDoc[]; onClose: () => void }) {
  const [name, setName] = useState('');
  const [radius, setRadius] = useState('20');
  const [coords, setCoords] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const located = workers.filter((w) => w.loc);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = parseCoords(coords);
    const r = Number(radius);
    if (!name.trim()) return setErr('Give the zone a name, e.g. "Crane lift area".');
    if (!c) return setErr('Enter coordinates like 29.3759, 47.9774.');
    if (!(r >= 3 && r <= 1000)) return setErr('Radius must be between 3 and 1000 metres.');
    setErr('');
    setBusy(true);
    try {
      await source.addZone({ name: name.trim(), lat: c.lat, lng: c.lng, radius: Math.round(r) }, supervisor);
      onClose();
    } catch {
      setErr('Could not save the zone. Check the connection and try again.');
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="login" onSubmit={submit}>
        <div className="login-head"><h2 style={{ margin: 0 }}>Add danger zone</h2><button type="button" className="x" aria-label="Close" onClick={onClose}>×</button></div>
        <p className="muted">Workers who walk into this circle get an alert, and so do you.</p>
        <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Crane lift area" autoFocus /></label>
        <label className="field"><span>Centre (latitude, longitude)</span><input value={coords} onChange={(e) => setCoords(e.target.value)} placeholder="29.3759, 47.9774" /></label>
        <p className="small muted" style={{ marginTop: -4 }}>In Google Maps, right-click the spot and click the numbers at the top of the menu to copy them, then paste here.</p>
        {located.length > 0 && (
          <label className="field"><span>…or use a worker's current position</span>
            <select defaultValue="" onChange={(e) => { const w = located.find((x) => x.id === e.target.value); if (w) setCoords(`${w.loc!.lat.toFixed(6)}, ${w.loc!.lng.toFixed(6)}`); }}>
              <option value="" disabled>Choose a worker</option>
              {located.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.id})</option>)}
            </select>
          </label>
        )}
        <label className="field"><span>Radius (metres)</span><input value={radius} onChange={(e) => setRadius(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" /></label>
        {err && <p className="err">{err}</p>}
        <button disabled={busy}>{busy ? 'Saving…' : 'Add zone'}</button>
      </form>
    </div>
  );
}

const newPin = () => String(Math.floor(100000 + Math.random() * 900000));

function AddWorker({ source, existing, onClose }: { source: Source; existing: string[]; onClose: () => void }) {
  const next = () => {
    for (let i = 1; i < 1000; i++) {
      const id = `W${String(i).padStart(2, '0')}`;
      if (!existing.includes(id)) return id;
    }
    return '';
  };
  const [id, setId] = useState(next);
  const [name, setName] = useState('');
  const [pin, setPin] = useState(newPin);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; name: string; pin: string } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const wid = id.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,12}$/.test(wid)) return setErr('Worker ID: 2–12 letters or numbers, e.g. W06.');
    if (!name.trim()) return setErr('Enter the worker\'s full name.');
    if (!/^\d{6}$/.test(pin)) return setErr('PIN must be exactly 6 digits.');
    setErr('');
    setBusy(true);
    try {
      await source.addWorker(wid, name.trim(), pin);
      setDone({ id: wid, name: name.trim(), pin });
    } catch (e: any) {
      setErr(e?.message ?? 'Could not add the worker.');
    }
    setBusy(false);
  };

  const copy = async () => {
    if (!done) return;
    try {
      await navigator.clipboard.writeText(`VitaGuard sign-in for ${done.name}\nWorker ID: ${done.id}\nPIN: ${done.pin}`);
      setCopied(true);
    } catch {}
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      {done ? (
        <div className="login">
          <div className="login-head"><h2 style={{ margin: 0 }}>Worker added</h2><button type="button" className="x" aria-label="Close" onClick={onClose}>×</button></div>
          <p className="muted">Give {done.name} these details to sign in on the VitaGuard app. They stay signed in until they sign out.</p>
          <div className="cred">
            <div><span className="muted small">Worker ID</span><strong>{done.id}</strong></div>
            <div><span className="muted small">PIN</span><strong>{done.pin}</strong></div>
          </div>
          <p className="small muted">The PIN isn't shown again, so note it down now.</p>
          <button type="button" className="ghost" onClick={copy}>{copied ? 'Copied ✓' : 'Copy details'}</button>
          <button type="button" onClick={onClose}>Done</button>
        </div>
      ) : (
        <form className="login" onSubmit={submit}>
          <div className="login-head"><h2 style={{ margin: 0 }}>Add worker</h2><button type="button" className="x" aria-label="Close" onClick={onClose}>×</button></div>
          <p className="muted">Creates a sign-in for the phone app.</p>
          <label className="field"><span>Worker ID</span><input value={id} onChange={(e) => setId(e.target.value.toUpperCase())} /></label>
          <label className="field"><span>Full name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Khalid Hassan" autoFocus /></label>
          <label className="field"><span>6-digit PIN</span>
            <div className="pin-row">
              <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" />
              <button type="button" className="ghost" onClick={() => setPin(newPin())}>New PIN</button>
            </div>
          </label>
          {err && <p className="err">{err}</p>}
          <button disabled={busy}>{busy ? 'Adding…' : 'Add worker'}</button>
        </form>
      )}
    </div>
  );
}

function AlertsCard({ alerts, now }: { alerts: AlertDoc[]; now: number }) {
  const HOURS = 6;
  const start = new Date(now);
  start.setMinutes(0, 0, 0);
  const buckets = Array.from({ length: HOURS }, (_, i) => {
    const from = start.getTime() - (HOURS - 1 - i) * 3600_000;
    return {
      label: new Date(from).toLocaleTimeString([], { hour: 'numeric' }),
      n: alerts.filter((a) => a.ts >= from && a.ts < from + 3600_000).length,
    };
  });
  const total = buckets.reduce((s, b) => s + b.n, 0);
  const cur = buckets[HOURS - 1].n;
  const prev = buckets[HOURS - 2].n;
  const diff = cur - prev;
  const max = Math.max(1, ...buckets.map((b) => b.n));
  return (
    <div className="hero-card">
      <span className="plus" aria-hidden />
      <div className="hc-title">Alerts · last {HOURS} hours</div>
      <div className="hc-big">
        <span className="hc-num">{total}</span>
        <span className="hc-sub">alerts</span>
        <span className={`hc-badge ${diff > 0 ? 'up' : ''}`}>{diff > 0 ? `+${diff}` : diff} this hour</span>
      </div>
      <div className="bars">
        {buckets.map((b, i) => (
          <div key={i} className="bar-col" title={`${b.label}: ${b.n} alert${b.n === 1 ? '' : 's'}`}>
            <div className="bar-n">{b.n || ''}</div>
            <div className={`bar ${i === HOURS - 1 ? 'bar-now' : ''}`} style={{ height: `${Math.max(4, (b.n / max) * 130)}px` }} />
            <span>{b.label}</span>
          </div>
        ))}
      </div>
      <div className="hc-legend">
        <span><i className="dot dot-o" /> This hour</span>
        <span><i className="dot dot-w" /> Earlier</span>
      </div>
    </div>
  );
}

export const initials = (n: string) => n.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

function avg(xs: (number | undefined)[], dp = 1) {
  const v = xs.filter((x): x is number => typeof x === 'number');
  return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(dp) : '--';
}

function Stat({ label, value, unit, tone }: { label: string; value: string | number; unit?: string; tone?: 'alert' }) {
  return (
    <div className="stat">
      <div className="muted small">{label}</div>
      <div className={`stat-v ${tone === 'alert' ? 'st-alert' : ''}`}>
        {value}{unit && <span className="unit"> {unit}</span>}
      </div>
    </div>
  );
}

type Lv = 'ok' | 'warn' | 'bad' | 'none';
const lvHr = (v?: number): Lv => (v === undefined || !v ? 'none' : v < LIMITS.hrLow || v > LIMITS.hrHigh ? 'bad' : v > LIMITS.hrRaised ? 'warn' : 'ok');
const lvSpo2 = (v?: number): Lv => (v === undefined || !v ? 'none' : v < LIMITS.spo2Low ? 'bad' : v < LIMITS.spo2Caution ? 'warn' : 'ok');
const lvHeat = (v?: number): Lv => (v === undefined ? 'none' : v >= LIMITS.heatIndexDanger ? 'bad' : v >= LIMITS.heatIndexCaution ? 'warn' : 'ok');
const lvBat = (v?: number): Lv => (v === undefined ? 'none' : v < LIMITS.batteryCritical ? 'bad' : v < LIMITS.batteryLow ? 'warn' : 'ok');

// Same green / yellow / red tiles as the worker app
function Vital({ k, v, u, lv }: { k: string; v?: number; u: string; lv: Lv }) {
  return (
    <div className={`vtile v-${lv}`}>
      <div className="vk"><i />{k}</div>
      <div className="vv">{v ? v : '--'}<span className="unit"> {u}</span></div>
    </div>
  );
}
