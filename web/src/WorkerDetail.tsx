import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useEffect } from 'react';
import { LIMITS } from './config';
import { STATUS_META } from './status';
import { mapsLink } from './geo';
import type { HistoryPoint, Reading, Status, WorkerDoc } from './types';

type Metric = { k: keyof Reading; label: string; unit: string; limits?: number[]; scale?: number; dp?: number };

const METRICS: Metric[] = [
  { k: 'hr', label: 'Heart rate', unit: 'bpm', limits: [LIMITS.hrLow, LIMITS.hrHigh] },
  { k: 'spo2', label: 'SpO₂', unit: '%', limits: [LIMITS.spo2Low] },
  { k: 'skin', label: 'Skin temperature', unit: '°C', limits: [LIMITS.skinHigh] },
  { k: 'hi', label: 'Heat index', unit: '°C', limits: [LIMITS.heatIndexCaution] },
  { k: 'gas', label: 'Air quality (gas resistance)', unit: 'kΩ', scale: 1 / 1000 },
  { k: 'bat', label: 'Battery', unit: '%', limits: [LIMITS.batteryLow] },
  { k: 'teg', label: 'TEG power harvested', unit: 'mW', dp: 2 },
  { k: 'sol', label: 'Solar power harvested', unit: 'mW', dp: 2 },
];

const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function WorkerDetail({ worker, status, lastSeen, history, onClose }: {
  worker: WorkerDoc; status: Status; lastSeen: string; history: HistoryPoint[]; onClose: () => void;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [onClose]);
  const m = STATUS_META[status];
  const r = worker.latest;
  return (
    <div className="sheet-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={`${worker.name} graphs`}>
        <div className="sheet-head">
          <div className="worker-id">
            <span className="winit big" aria-hidden>{worker.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>
            <div>
              <h2 className="sheet-name">{worker.name}</h2>
              <div className="muted">Worker {worker.id} · updated {lastSeen} · last 2 hours</div>
            </div>
          </div>
          <div className="sheet-right">
            <span className={`status pill ${m.cls}`}><span aria-hidden>{m.icon}</span> {m.label}</span>
            <button className="x" aria-label="Close" onClick={onClose}>×</button>
          </div>
        </div>
        {r && (
          <div className="sheet-now">
            {[['Heart rate', r.hr, 'bpm'], ['SpO₂', r.spo2, '%'], ['Skin temp', r.skin, '°C'], ['Heat index', r.hi, '°C'], ['Battery', r.bat, '%']].map(([k, v, u]) => (
              <div key={k as string}><div className="muted small">{k}</div><div className="vv">{v}<span className="unit"> {u}</span></div></div>
            ))}
          </div>
        )}
        {worker.loc && (
          <div className="loc-row">
            📍 Last position {worker.loc.lat.toFixed(5)}, {worker.loc.lng.toFixed(5)} <span className="muted">(±{worker.loc.acc} m, {new Date(worker.loc.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})</span>
            {' · '}<a href={mapsLink(worker.loc)} target="_blank" rel="noreferrer">Open in Google Maps</a>
          </div>
        )}
        {!history.length ? (
          <p className="muted">No history yet — the app uploads a point every minute.</p>
        ) : (
          <div className="charts">
            {METRICS.map((mt) => (
              <MetricChart key={mt.k} m={mt} data={history} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function MetricChart({ m, data }: { m: Metric; data: HistoryPoint[] }) {
  const rows = data.map((d) => ({ ts: d.ts, v: d[m.k] == null ? null : +((d[m.k] as number) * (m.scale ?? 1)).toFixed(m.dp ?? 1) }));
  const last = rows.at(-1)?.v;
  return (
    <div className="chart">
      <div className="chart-head">
        <span>{m.label}</span>
        <span className="chart-last">{last ?? '—'} <span className="unit">{m.unit}</span></span>
      </div>
      <ResponsiveContainer width="100%" height={140}>
        <LineChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="#ecebe7" vertical={false} />
          <XAxis dataKey="ts" tickFormatter={time} tick={{ fill: '#898781', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={40} />
          <YAxis tick={{ fill: '#898781', fontSize: 11 }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
          {m.limits?.map((l) => <ReferenceLine key={l} y={l} stroke="#d03b3b" strokeDasharray="4 4" strokeOpacity={0.6} />)}
          <Tooltip
            labelFormatter={(ts) => time(Number(ts))}
            formatter={(v) => [`${v} ${m.unit}`, m.label]}
            cursor={{ stroke: '#898781', strokeWidth: 1 }}
            contentStyle={{ borderRadius: 8, border: '1px solid #e2e0da', fontSize: 12 }}
          />
          <Line dataKey="v" stroke="#0B38A9" strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: '#fcfcfb', strokeWidth: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
