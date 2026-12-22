import { ALERT_LABEL, type AlertDoc, type AlertType, type ReportData, type WorkerDoc } from './types';

export type Period = 'today' | '7d' | '30d';
export const PERIODS: { k: Period; label: string }[] = [
  { k: 'today', label: 'Today' },
  { k: '7d', label: 'Last 7 days' },
  { k: '30d', label: 'Last 30 days' },
];
export const GAP_MS = 5 * 60_000; // no readings for longer than this = vest off / break
export const GROUPS: { k: string; label: string; types: AlertType[]; color: string }[] = [
  { k: 'safety', label: 'Falls & SOS', types: ['FALL', 'SOS'], color: '#d03b3b' },
  { k: 'health', label: 'Health & heat', types: ['HEAT', 'HR', 'SPO2'], color: '#e09a00' },
  { k: 'env', label: 'Air & danger zones', types: ['AIR', 'ZONE'], color: '#0B38A9' },
  { k: 'bat', label: 'Battery', types: ['LOW_BAT'], color: '#a8a6a0' },
];

export const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const dateKey = (t: number) => new Date(t).toLocaleDateString('en-CA');
export const fmtH = (ms: number) => { const m = Math.round(ms / 60_000); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
export const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

export function sessions(ts: number[]) {
  let total = 0, start = ts[0], prev = ts[0];
  const days = new Set<string>();
  for (const t of ts) {
    days.add(dateKey(t));
    if (t - prev > GAP_MS) { total += prev - start + 60_000; start = t; }
    prev = t;
  }
  if (ts.length) total += prev - start + 60_000;
  return { ms: total, days: days.size, last: ts.length ? ts[ts.length - 1] : undefined };
}

export function analyse(data: ReportData, workers: WorkerDoc[], period: Period, from: number, now: number) {
  const al = data.alerts;
  const count = (f: (a: AlertDoc) => boolean) => al.filter(f).length;
  const acks = al.filter((a) => a.ackAt).map((a) => a.ackAt! - a.ts).filter((d) => d >= 0);
  const byType = (Object.keys(ALERT_LABEL) as AlertType[])
    .map((t) => ({ t, label: ALERT_LABEL[t], n: count((a) => a.type === t) }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n);

  // alerts per day (per hour for today), grouped like the colours in the app
  const buckets: { label: string; [k: string]: number | string }[] = [];
  if (period === 'today') {
    for (let h = 5; h <= 20; h++) buckets.push({ label: hourLabel(h) });
  } else {
    for (let t = from; t <= now; t += 86_400_000)
      buckets.push({ label: new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' }) });
  }
  buckets.forEach((b) => GROUPS.forEach((g) => (b[g.k] = 0)));
  al.forEach((a) => {
    const i = period === 'today' ? new Date(a.ts).getHours() - 5 : Math.floor((dayStart(a.ts) - from) / 86_400_000);
    const g = GROUPS.find((x) => x.types.includes(a.type));
    if (g && buckets[i]) (buckets[i][g.k] as number)++;
  });

  const hours = Array.from({ length: 24 }, (_, h) => ({ h, label: hourLabel(h), n: 0 }));
  al.forEach((a) => hours[new Date(a.ts).getHours()].n++);

  const people = workers.map((w) => {
    const s = sessions(data.online[w.id] ?? []);
    const mine = al.filter((a) => a.workerId === w.id);
    return {
      w, ...s,
      alerts: mine.length,
      falls: mine.filter((a) => a.type === 'FALL').length,
      critical: mine.filter((a) => a.escalated).length,
      falseAlarms: mine.filter((a) => a.status === 'cancelled').length,
      heat: mine.filter((a) => a.type === 'HEAT').length,
    };
  }).sort((a, b) => b.ms - a.ms);

  return {
    total: al.length,
    falls: count((a) => a.type === 'FALL'),
    critical: count((a) => !!a.escalated),
    falseAlarms: count((a) => a.status === 'cancelled'),
    avgAck: acks.length ? acks.reduce((x, y) => x + y, 0) / acks.length : undefined,
    hoursMs: people.reduce((x, p) => x + p.ms, 0),
    byType, buckets, hours, people,
  };
}
export type Stats = ReturnType<typeof analyse>;

