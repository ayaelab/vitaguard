import { analyse, dayStart, fmtH, hourLabel, type Period } from './reportStats';
import { ALERT_LABEL, isOpen, type AlertDoc, type Facts, type ReportData, type Status, type WorkerDoc } from './types';

export type LiveWorker = { w: WorkerDoc; st: Status; zone?: string };

const P: { k: Period; key: string; label: string }[] = [
  { k: 'today', key: 'today', label: 'today' },
  { k: '7d', key: '7d', label: 'last 7 days' },
  { k: '30d', key: '30d', label: 'last 30 days' },
];

// Every number the assistant may talk about. The AI picks a key; the value shown is always ours.
export function buildFacts(data: ReportData, live: LiveWorker[], liveAlerts: AlertDoc[], now: number): Facts {
  const f: Facts = {};
  const workers = live.map((l) => l.w);
  for (const p of P) {
    const from = p.k === 'today' ? dayStart(now) : dayStart(now) - (p.k === '7d' ? 6 : 29) * 86_400_000;
    const d: ReportData = {
      alerts: data.alerts.filter((a) => a.ts >= from),
      online: Object.fromEntries(Object.entries(data.online).map(([id, ts]) => [id, ts.filter((t) => t >= from)])),
    };
    const s = analyse(d, workers, p.k, from, now);
    const L = p.label;
    f[`alerts_${p.key}`] = { label: `Alerts · ${L}`, value: s.total };
    f[`falls_${p.key}`] = { label: `Falls · ${L}`, value: s.falls };
    f[`critical_${p.key}`] = { label: `Critical (no movement after a fall) · ${L}`, value: s.critical };
    f[`false_${p.key}`] = { label: `False alarms · ${L}`, value: s.falseAlarms };
    f[`response_${p.key}`] = { label: `Average time to acknowledge · ${L}`, value: s.avgAck !== undefined ? `${(s.avgAck / 60_000).toFixed(1)} min` : 'no data' };
    f[`hours_${p.key}`] = { label: `Hours worked, all workers · ${L}`, value: fmtH(s.hoursMs) };
    if (s.byType[0]) f[`toptype_${p.key}`] = { label: `Most common alert · ${L}`, value: `${s.byType[0].label} (${s.byType[0].n})` };
    s.byType.forEach((t) => (f[`type_${t.t.toLowerCase()}_${p.key}`] = { label: `${t.label} alerts · ${L}`, value: t.n }));
    const peak = [...s.hours].sort((a, b) => b.n - a.n)[0];
    if (peak?.n) f[`peak_${p.key}`] = { label: `Busiest hour for alerts · ${L}`, value: `${hourLabel(peak.h)} (${peak.n})` };
    s.people.forEach((x) => {
      const id = x.w.id.toLowerCase();
      const n = x.w.name;
      f[`alerts_${id}_${p.key}`] = { label: `Alerts · ${n} · ${L}`, value: x.alerts };
      f[`falls_${id}_${p.key}`] = { label: `Falls · ${n} · ${L}`, value: x.falls };
      f[`heat_${id}_${p.key}`] = { label: `Heat stress alerts · ${n} · ${L}`, value: x.heat };
      f[`hours_${id}_${p.key}`] = { label: `Hours worked · ${n} · ${L}`, value: x.ms ? fmtH(x.ms) : '0h 00m' };
      f[`false_${id}_${p.key}`] = { label: `False alarms · ${n} · ${L}`, value: x.falseAlarms };
    });
  }
  const on = live.filter((l) => l.st !== 'offline');
  const off = live.filter((l) => l.st === 'offline');
  const open = liveAlerts.filter(isOpen);
  const zone = live.filter((l) => l.zone);
  f.online_now = { label: 'Workers online now', value: `${on.length} of ${live.length}` };
  f.offline_now = { label: 'Offline now', value: off.length ? off.map((l) => l.w.name).join(', ') : 'Nobody' };
  f.open_now = { label: 'Open alerts now', value: open.length };
  f.waiting_now = { label: 'Alerts waiting for a response', value: open.filter((a) => a.status === 'active').length };
  f.zone_now = { label: 'In a danger zone now', value: zone.length ? zone.map((l) => `${l.w.name} (${l.zone})`).join(', ') : 'Nobody' };
  open.forEach((a, i) => {
    const mins = Math.max(0, Math.round((now - a.ts) / 60_000));
    f[`open_${i + 1}`] = {
      label: 'Open alert',
      value: `${a.escalated ? 'CRITICAL: ' : ''}${ALERT_LABEL[a.type] ?? a.type} · ${a.workerName} · ${mins} min ago · ${a.status === 'acknowledged' ? `seen by ${a.ackBy}` : 'not acknowledged yet'}`,
    };
  });
  live.forEach((l) => {
    const r = l.w.latest;
    if (!r || l.st === 'offline') return;
    f[`now_${l.w.id.toLowerCase()}`] = {
      label: `Latest readings · ${l.w.name}`,
      value: `status ${l.st}, heart rate ${r.hr} bpm, blood oxygen ${r.spo2}%, feels like ${Math.round(r.hi)}°C, battery ${r.bat}%`,
    };
  });
  return f;
}

export function chatPrompt(facts: Facts, history: { role: 'user' | 'assistant'; text: string }[], question: string, site: string) {
  const table = Object.entries(facts).map(([k, v]) => `${k} | ${v.label} | ${v.value}`).join('\n');
  const convo = history.slice(-8).map((m) => `${m.role === 'user' ? 'Supervisor' : 'Assistant'}: ${m.text}`).join('\n');
  return `You are "Ask VitaGuard", the assistant on a construction site safety dashboard (${site}).
Workers wear VitaGuard smart vests that detect falls, heat stress, abnormal heart rate, low blood oxygen, poor air,
danger zones, SOS and low battery. Answer the supervisor's question in 1 to 3 short sentences of plain English.
Use ONLY the facts below (key | meaning | value). If the answer is not in the facts, say you don't have that information
and suggest what you can answer. Never invent numbers. Do not use em dashes or markdown.
On the very last line write "FACT: " followed by the single key that best supports your answer, or "FACT: none".

FACTS
${table}

CONVERSATION SO FAR
${convo || '(none)'}

Supervisor: ${question}`;
}

// Split the model's reply into the text and the fact it chose
export function parseReply(text: string, facts: Facts) {
  const m = text.match(/FACT:\s*([a-z0-9_]+)/i);
  const clean = text.replace(/\n?\s*FACT:.*$/is, '').replace(/\u2014/g, ',').replace(/\*\*/g, '').trim();
  const key = m?.[1]?.toLowerCase();
  return { text: clean, fact: key && facts[key] ? facts[key] : undefined };
}
