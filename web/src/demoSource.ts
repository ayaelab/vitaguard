import { demoAnswer } from './demoChat';
import { demoAbout } from './aboutBot';
import type { AlertDoc, AlertType, Fix, HistoryPoint, Reading, SavedSummary, Source, WorkerDoc, Zone } from './types';

// Demo site: Kuwait City, with two danger zones (same as the app's demo)
const SITE = { lat: 29.3759, lng: 47.9774 };
let zoneList: Zone[] = [
  { id: 'demo-crane', name: 'Crane lift area', lat: 29.3763, lng: 47.9779, radius: 25 },
  { id: 'demo-pit', name: 'Excavation pit', lat: 29.3755, lng: 47.9768, radius: 20 },
];
// Where each demo worker tends to be (metres east / north of the site centre)
const HOME: [number, number][] = [[-25, 30], [-90, -15], [10, 20], [50, -20], [90, 70]];
const toFix = (east: number, north: number, acc = 6): Fix => ({
  lat: SITE.lat + north / 110540,
  lng: SITE.lng + east / (111320 * Math.cos((SITE.lat * Math.PI) / 180)),
  acc,
  ts: Date.now(),
});
const pos: [number, number][] = HOME.map(([e, n]) => [e, n]);
function wander(i: number): Fix {
  const [he, hn] = HOME[i] ?? [0, 0];
  const p = pos[i] ?? [he, hn];
  p[0] += (he - p[0]) * 0.15 + (Math.random() - 0.5) * 4;
  p[1] += (hn - p[1]) * 0.15 + (Math.random() - 0.5) * 4;
  pos[i] = p;
  return toFix(p[0], p[1], 5 + Math.round(Math.random() * 6));
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
const noise = (d: number) => (Math.random() - 0.5) * 2 * d;
// slow wave + small noise so demo charts look like real signals
const wave = (base: number, amp: number, ts: number, phase: number, n: number) =>
  base + amp * Math.sin(ts / 600_000 + phase) + amp * 0.4 * Math.sin(ts / 170_000 + phase * 2) + noise(n);

const people = [
  { id: 'W01', name: 'Ahmed Al-Rashid', base: { hr: 88, skin: 35.2, air: 39, bat: 82 } },
  { id: 'W02', name: 'Sara Haddad', base: { hr: 96, skin: 36.1, air: 42, bat: 64 } },
  { id: 'W03', name: 'Omar Farouk', base: { hr: 112, skin: 37.6, air: 44, bat: 51 } },
  { id: 'W04', name: 'Lina Mansour', base: { hr: 84, skin: 35.0, air: 38, bat: 17 } },
  { id: 'W05', name: 'Yousef Karim', base: { hr: 90, skin: 35.4, air: 40, bat: 73 } },
];

function reading(b: (typeof people)[number]['base'], bat: number, ts: number, i: number): Reading {
  const air = r1(wave(b.air, 1.5, ts, i, 0.2));
  const hum = r1(wave(34, 4, ts, i + 1, 0.5));
  return {
    hr: Math.round(wave(b.hr, 6, ts, i + 2, 1.5)),
    spo2: Math.round(wave(97, 1, ts, i + 3, 0.3)),
    skin: r1(wave(b.skin, 0.4, ts, i + 4, 0.05)),
    air,
    hum,
    hi: r1(air + 3 + (hum - 30) * 0.15 + noise(0.2)),
    gas: Math.round(wave(52000, 3500, ts, i + 5, 500)),
    bat: Math.round(bat),
    sol: r2(Math.max(0, wave(2.4, 0.6, ts, i + 7, 0.08))),
  };
}

// Repeatable random numbers so the demo report looks the same each time
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 30 days of shifts (Saturday to Thursday, about 7:00 to 15:30 with a lunch break) and past alerts
function demoPast(now: number) {
  const rand = rng(42);
  const online: Record<string, number[]> = Object.fromEntries(people.map((p) => [p.id, []]));
  const past: AlertDoc[] = [];
  const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
  const TYPES: AlertType[] = ['HEAT', 'HEAT', 'HEAT', 'HEAT', 'HEAT', 'HR', 'HR', 'FALL', 'AIR', 'ZONE', 'SPO2', 'LOW_BAT', 'SOS'];
  for (let d = 30; d >= 0; d--) {
    const base = day0.getTime() - d * 86_400_000;
    if (new Date(base).getDay() === 5) continue; // Friday off
    people.forEach((p, i) => {
      if (rand() < 0.08) return; // day off
      const at = (h: number) => base + h * 3_600_000 + Math.round((rand() - 0.5) * 30) * 60_000;
      const parts = [[at(7), at(11.5)], [at(12), at(15.5)]];
      for (const [a, b] of parts) {
        const end = d === 0 ? Math.min(b, i === 4 ? now - 6 * 60_000 : now) : b;
        for (let t = a; t <= end; t += 60_000) online[p.id].push(t);
      }
      const n = Math.floor(rand() * (i === 2 ? 4.5 : 2.4)); // Omar works in the heat and gets more alerts
      for (let k = 0; k < n; k++) {
        const type = TYPES[Math.floor(rand() * TYPES.length)];
        const hour = type === 'HEAT' ? 12 + rand() * 3.5 : 7 + rand() * 8.5;
        const ts = base + hour * 3_600_000;
        if (ts > now - 30 * 60_000) continue; // only alerts that have already happened
        const fa = type === 'FALL' || type === 'SOS' ? rand() < 0.5 : rand() < 0.12;
        const crit = type === 'FALL' && !fa && rand() < 0.4;
        past.push({
          id: `p${d}-${i}-${k}`, workerId: p.id, workerName: p.name, type, source: type === 'ZONE' ? 'phone' : 'vest', ts,
          status: fa ? 'cancelled' : 'resolved', ...(fa ? { cancelledAt: ts + 20_000 } : { resolvedAt: ts + 600_000, resolvedBy: 'Amro' }),
          ...(fa ? {} : { ackBy: 'Amro', ackAt: ts + (30 + rand() * 240) * 1000 }),
          ...(crit ? { escalated: true, escalation: 'No movement after fall' } : {}),
          ...(type === 'ZONE' ? { zoneName: 'Excavation pit' } : {}),
        });
      }
    });
  }
  return { online, past };
}

// In demo mode the "AI" summary is written from the report numbers, so it always matches the page
function demoSummary(prompt: string) {
  const d = JSON.parse(prompt.slice(prompt.indexOf('{')));
  if (!d.totalAlerts) return '- No alerts in this period.';
  const types = Object.entries(d.alertsByType as Record<string, number>).sort((a, b) => b[1] - a[1]);
  const hours = Object.entries(d.alertsByHourOfDay as Record<string, number>).sort((a, b) => b[1] - a[1]);
  const ws = [...d.workers].sort((a: any, b: any) => b.alerts - a.alerts);
  const top = ws[0];
  const out = [
    `${top.name} had the most alerts (${top.alerts})${top.heatAlerts ? `, including ${top.heatAlerts} for heat stress` : ''}. ${top.heatAlerts ? 'Consider moving their heavy tasks to the morning and adding shaded breaks.' : 'It is worth checking on their tasks and equipment.'}`,
    `${types[0][0]} was the most common alert (${types[0][1]} of ${d.totalAlerts}).`,
  ];
  if (hours.length) out.push(`The single busiest hour was ${hours[0][0]} (${hours[0][1]} alerts). Plan water and rest breaks around this time.`);
  if (d.falls) out.push(`There ${d.falls === 1 ? 'was 1 fall' : `were ${d.falls} falls`}${d.criticalAlerts ? `, and ${d.criticalAlerts} where the worker did not move afterwards` : ''}. ${d.falseAlarms} alerts in total were cancelled as false alarms, so the fall model may need more training data for bending and kneeling.`);
  if (d.averageResponseMinutes !== null) out.push(`Alerts were acknowledged in ${d.averageResponseMinutes} minutes on average.`);
  return out.map((l) => `- ${l}`).join('\n');
}

export function createDemoSource(): Source {
  const now = Date.now();
  const bats = people.map((p) => p.base.bat);
  const hist: Record<string, HistoryPoint[]> = {};
  people.forEach((p, i) => {
    hist[p.id] = Array.from({ length: 120 }, (_, k) => ({
      ...reading(p.base, bats[i] + (120 - k) * 0.08, now - (120 - k) * 60_000, i),
      ts: now - (120 - k) * 60_000,
    }));
  });

  let workers: WorkerDoc[] = people.map((p, i) => ({
    id: p.id, name: p.name, latest: reading(p.base, bats[i], now, i), lastSeen: now, loc: wander(i),
  }));
  // W05 has gone offline
  workers[4] = { ...workers[4], lastSeen: now - 6 * 60_000 };

  let alerts: AlertDoc[] = [
    { id: 'a0', workerId: 'W01', workerName: 'Ahmed Al-Rashid', type: 'FALL', source: 'vest', ts: now - 70_000, status: 'active', escalated: true, escalation: 'No movement after fall', escalatedAt: now - 40_000, location: toFix(-25, 30, 7) },
    { id: 'a1', workerId: 'W03', workerName: 'Omar Farouk', type: 'HEAT', source: 'vest', ts: now - 2 * 60_000, status: 'active', location: toFix(10, 20, 5) },
    { id: 'az', workerId: 'W02', workerName: 'Sara Haddad', type: 'ZONE', zoneName: 'Excavation pit', source: 'phone', ts: now - 4 * 60_000, status: 'resolved', resolvedBy: 'auto', leftZoneAt: now - 3 * 60_000, resolvedAt: now - 3 * 60_000, location: toFix(-58, -44, 6) },
    { id: 'a1b', workerId: 'W02', workerName: 'Sara Haddad', type: 'HR', source: 'vest', ts: now - 9 * 60_000, status: 'resolved', resolvedBy: 'auto', recoveredAt: now - 6 * 60_000, resolvedAt: now - 6 * 60_000 },
    { id: 'a2', workerId: 'W02', workerName: 'Sara Haddad', type: 'FALL', source: 'vest', ts: now - 14 * 60_000, status: 'cancelled', cancelledAt: now - 13.7 * 60_000 },
    { id: 'a3', workerId: 'W04', workerName: 'Lina Mansour', type: 'LOW_BAT', source: 'vest', ts: now - 25 * 60_000, status: 'acknowledged', ackBy: 'Amro', ackAt: now - 22 * 60_000 },
    { id: 'a4', workerId: 'W01', workerName: 'Ahmed Al-Rashid', type: 'AIR', source: 'vest', ts: now - 48 * 60_000, status: 'resolved', resolvedAt: now - 40 * 60_000, resolvedBy: 'Amro' },
    ...([[70, 'W02', 'HEAT'], [95, 'W03', 'HR'], [130, 'W01', 'HEAT'], [150, 'W04', 'FALL'], [165, 'W03', 'HEAT'],
      [200, 'W02', 'HR'], [230, 'W01', 'AIR'], [250, 'W03', 'HEAT'], [280, 'W04', 'HR'], [320, 'W02', 'HEAT']] as const)
      .map(([m, wid, type], i): AlertDoc => ({
        id: `h${i}`, workerId: wid, workerName: people.find((p) => p.id === wid)!.name, type,
        source: 'vest', ts: now - m * 60_000, status: i % 3 === 1 ? 'cancelled' : 'resolved',
      })),
  ];

  const { online: pastOnline, past } = demoPast(now);
  const summaries = new Map<string, SavedSummary>();
  const wSubs = new Set<(w: WorkerDoc[]) => void>();
  const aSubs = new Set<(a: AlertDoc[]) => void>();
  const hSubs = new Map<(h: HistoryPoint[]) => void, string>();
  const emitA = () => aSubs.forEach((cb) => cb([...alerts]));
  const zSubs = new Set<(z: Zone[]) => void>();
  let n = 10;

  setInterval(() => {
    const t = Date.now();
    workers = workers.map((w, i) => {
      if (i === 4 || !people[i]) return w;
      bats[i] = Math.max(0, bats[i] - 0.02);
      return { ...w, latest: reading(people[i].base, bats[i], t, i), lastSeen: t, loc: wander(i) };
    });
    wSubs.forEach((cb) => cb(workers));
  }, 3000);

  setInterval(() => {
    const t = Date.now();
    workers.slice(0, 4).forEach((w) => {
      hist[w.id] = [...hist[w.id].slice(1), { ...w.latest!, ts: t }];
    });
    hSubs.forEach((id, cb) => cb(hist[id]));
  }, 10_000);

  setInterval(() => {
    const w = people[Math.floor(Math.random() * 4)];
    const types: AlertType[] = ['FALL', 'HR', 'SPO2', 'AIR', 'HEAT', 'ZONE'];
    const wi = people.indexOf(w);
    const type = types[Math.floor(Math.random() * types.length)];
    const a: AlertDoc = {
      id: `a${n++}`, workerId: w.id, workerName: w.name,
      type, source: type === 'ZONE' ? 'phone' : 'vest', ts: Date.now(), status: 'active',
      location: type === 'ZONE' && zoneList[0]
        ? { lat: zoneList[0].lat, lng: zoneList[0].lng, acc: 6, ts: Date.now() }
        : workers[wi]?.loc ?? wander(wi),
      ...(type === 'ZONE' ? { zoneName: zoneList[0]?.name ?? 'Danger zone' } : {}),
    };
    alerts = [a, ...alerts].slice(0, 50);
    emitA();
    const patch = (p: Partial<AlertDoc>) => {
      alerts = alerts.map((x) => (x.id === a.id ? { ...x, ...p } : x));
      emitA();
    };
    const still = () => alerts.find((x) => x.id === a.id)?.status === 'active';
    if (a.type === 'FALL') {
      // Half the falls are cancelled by the worker, the rest escalate after no movement
      if (Math.random() < 0.5) setTimeout(() => still() && patch({ status: 'cancelled', cancelledAt: Date.now() }), 6000);
      else setTimeout(() => still() && patch({ escalated: true, escalation: 'No movement after fall', escalatedAt: Date.now() }), 15_000);
    } else {
      // Other alerts clear by themselves once readings recover
      setTimeout(() => {
        const x = alerts.find((y) => y.id === a.id);
        if (x && (x.status === 'active' || x.status === 'acknowledged'))
          patch(a.type === 'ZONE'
            ? { status: 'resolved', resolvedBy: 'auto', leftZoneAt: Date.now(), resolvedAt: Date.now() }
            : { status: 'resolved', resolvedBy: 'auto', recoveredAt: Date.now(), resolvedAt: Date.now() });
      }, 40_000);
    }
  }, 45_000);

  return {
    demo: true,
    workers(cb) { wSubs.add(cb); cb(workers); return () => wSubs.delete(cb); },
    alerts(cb) { aSubs.add(cb); cb([...alerts]); return () => aSubs.delete(cb); },
    history(id, cb) { hSubs.set(cb, id); cb(hist[id] ?? []); return () => hSubs.delete(cb); },
    async resolve(id, by) {
      alerts = alerts.map((a) => (a.id === id ? { ...a, status: 'resolved', resolvedAt: Date.now(), resolvedBy: by } : a));
      emitA();
    },
    zones(cb) {
      zSubs.add(cb);
      cb([...zoneList]);
      return () => zSubs.delete(cb);
    },
    async addZone(z) {
      zoneList = [...zoneList, { ...z, id: `z${Date.now()}` }];
      zSubs.forEach((cb) => cb([...zoneList]));
    },
    async deleteZone(id) {
      zoneList = zoneList.filter((z) => z.id !== id);
      zSubs.forEach((cb) => cb([...zoneList]));
    },
    async addWorker(id, name) {
      if (workers.some((w) => w.id === id)) throw new Error(`Worker ID ${id} already exists.`);
      workers = [...workers, { id, name }];
      wSubs.forEach((cb) => cb(workers));
    },
    async acknowledge(id, by) {
      alerts = alerts.map((a) => (a.id === id ? { ...a, status: 'acknowledged', ackAt: Date.now(), ackBy: by } : a));
      emitA();
    },
    async reportData(from, ids) {
      const online = Object.fromEntries(ids.map((id) => [id, (pastOnline[id] ?? []).filter((t) => t >= from)]));
      const all = past.filter((a) => a.ts >= from);
      return { alerts: all, online };
    },
    async getSummary(key) { return summaries.get(key) ?? null; },
    async saveSummary(key, sum) { summaries.set(key, sum); },
    async aiChat(_prompt, facts, question) {
      await new Promise((r) => setTimeout(r, 900));
      return demoAnswer(question, facts);
    },
    async aiAbout(_prompt, question) {
      await new Promise((r) => setTimeout(r, 800));
      return demoAbout(question);
    },
    async aiSummary(prompt) {
      await new Promise((r) => setTimeout(r, 1200));
      return demoSummary(prompt);
    },
  };
}
