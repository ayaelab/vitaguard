import { useMemo } from 'react';
import { mapsLink } from './geo';
import { ago } from './status';
import { ALERT_LABEL, type AlertDoc, type Fix, type Status, type WorkerDoc, type Zone } from './types';

type Row = { w: WorkerDoc; st: Status };

const W = 900;
const H = 440;
const PAD = 36;
const STEPS = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
const DOT: Record<Status, string> = { critical: '#d03b3b', alert: '#d03b3b', caution: '#c98500', ok: '#0ca30c', offline: '#87857f' };
const initials = (n: string) => n.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

// A simple site plan in metres: no map tiles, so it works offline and in the demo page
export default function SiteMap({ rows, zones, alerts, now, onSelect }: {
  rows: Row[]; zones: Zone[]; alerts: AlertDoc[]; now: number; onSelect: (id: string) => void;
}) {
  const located = rows.filter((r) => r.w.loc);
  const pins = alerts.filter((a) => a.location && (a.status === 'active' || a.status === 'acknowledged'));

  const proj = useMemo(() => {
    const pts: { lat: number; lng: number; r: number }[] = [
      ...zones.map((z) => ({ lat: z.lat, lng: z.lng, r: z.radius })),
      ...located.map((r) => ({ ...r.w.loc!, r: 0 })),
      ...pins.map((a) => ({ ...a.location!, r: 0 })),
    ];
    if (!pts.length) return null;
    const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
    const lng0 = pts.reduce((s, p) => s + p.lng, 0) / pts.length;
    const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
    const ky = 110540;
    const m = (p: { lat: number; lng: number }) => ({ x: (p.lng - lng0) * kx, y: (lat0 - p.lat) * ky });
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) {
      const q = m(p);
      x0 = Math.min(x0, q.x - p.r); x1 = Math.max(x1, q.x + p.r);
      y0 = Math.min(y0, q.y - p.r); y1 = Math.max(y1, q.y + p.r);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // Fit everything with a margin; never zoom in closer than ~60 m across
    const scale = Math.min((W - 2 * PAD) / Math.max(x1 - x0, 60), (H - 2 * PAD) / Math.max(y1 - y0, 40)) * 0.85;
    const to = (p: { lat: number; lng: number }) => {
      const q = m(p);
      return { x: W / 2 + (q.x - cx) * scale, y: H / 2 + (q.y - cy) * scale };
    };
    const step = STEPS.find((s) => (W / scale) / s <= 14) ?? 1000;
    return { to, scale, step };
  }, [zones, located.map((r) => `${r.w.id}${r.w.loc!.lat}${r.w.loc!.lng}`).join(), pins.map((a) => a.id).join()]);

  if (!proj)
    return (
      <div className="map-empty">
        <p><strong>No locations yet.</strong></p>
        <p className="muted">Workers appear here once they sign in on the app with location on. Danger zones you add are drawn here too.</p>
      </div>
    );

  const { to, scale, step } = proj;
  const grid = step * scale;
  const bar = step * scale;

  return (
    <div className="map-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="site-map" role="img" aria-label="Site map with worker positions and danger zones">
        <defs>
          <pattern id="grid" width={grid} height={grid} patternUnits="userSpaceOnUse" x={W / 2} y={H / 2}>
            <path d={`M ${grid} 0 L 0 0 0 ${grid}`} fill="none" stroke="#e6e4de" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="#fcfcfb" />
        <rect width={W} height={H} fill="url(#grid)" />

        {zones.map((z) => {
          const c = to(z);
          return (
            <g key={z.id}>
              <title>{`${z.name} · ${z.radius} m radius`}</title>
              <circle cx={c.x} cy={c.y} r={z.radius * scale} fill="rgba(208,59,59,0.09)" stroke="#d03b3b" strokeWidth="2" strokeDasharray="6 5" />
              <text x={c.x} y={c.y - z.radius * scale - 8} textAnchor="middle" className="zone-label">⚠ {z.name}</text>
            </g>
          );
        })}

        {pins.map((a) => {
          const c = to(a.location!);
          return (
            <g key={a.id}>
              <title>{`${a.escalated ? a.escalation : ALERT_LABEL[a.type]} · ${a.workerName} · ${ago(a.ts, now)} · ±${a.location!.acc} m`}</title>
              <circle cx={c.x} cy={c.y} r="22" className="pin-pulse" />
              <circle cx={c.x} cy={c.y} r="5" fill="#d03b3b" />
            </g>
          );
        })}

        {located.map(({ w, st }) => {
          const c = to(w.loc as Fix);
          return (
            <g key={w.id} className="map-worker" onClick={() => onSelect(w.id)}>
              <title>{`${w.name} (${w.id}) · ${st} · ±${w.loc!.acc} m · ${ago(w.loc!.ts, now)}`}</title>
              {w.loc!.acc * scale > 16 && <circle cx={c.x} cy={c.y} r={w.loc!.acc * scale} fill={DOT[st]} opacity="0.08" />}
              <circle cx={c.x} cy={c.y} r="15" fill={DOT[st]} stroke="#fff" strokeWidth="2.5" />
              <text x={c.x} y={c.y + 4} textAnchor="middle" className="map-init">{initials(w.name)}</text>
            </g>
          );
        })}

        <g transform={`translate(${PAD - 12}, ${H - 22})`}>
          <rect x="-8" y="-18" width={bar + 60} height="30" rx="4" fill="rgba(255,255,255,0.85)" />
          <line x1="0" y1="0" x2={bar} y2="0" stroke="#111" strokeWidth="2" />
          <line x1="0" y1="-5" x2="0" y2="5" stroke="#111" strokeWidth="2" />
          <line x1={bar} y1="-5" x2={bar} y2="5" stroke="#111" strokeWidth="2" />
          <text x={bar + 8} y="4" className="map-scale">{step} m</text>
        </g>
        <text x={W - 24} y="30" textAnchor="middle" className="map-north">N ↑</text>
      </svg>
      <div className="map-legend">
        <span><i className="lg-dot" style={{ background: DOT.ok }} /> OK</span>
        <span><i className="lg-dot" style={{ background: DOT.caution }} /> Caution</span>
        <span><i className="lg-dot" style={{ background: DOT.alert }} /> Alert</span>
        <span><i className="lg-dot" style={{ background: DOT.offline }} /> Offline</span>
        <span><i className="lg-zone" /> Danger zone</span>
        <span><i className="lg-pin" /> Open alert location</span>
        <span className="muted">Grid squares are {step} m. Click a worker for details.</span>
      </div>
    </div>
  );
}

export const mapLinkFor = (p: { lat: number; lng: number }) => mapsLink(p);
