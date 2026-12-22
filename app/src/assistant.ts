import AsyncStorage from '@react-native-async-storage/async-storage';
import { app, cloudEnabled } from './cloud';
import { ADVICE, ALERT_LABEL, AlertType, LoggedAlert, Reading, Worker } from './types';
import { airStatus, batteryStatus, CardStatus, feelsLikeStatus, heartStatus, oxygenStatus, skinStatus } from './status';

// Gemini model for Firebase AI Logic. Check the model list in the Firebase console (AI Logic) and change it here.
export const AI_MODEL = 'gemini-3.5-flash';
export const DAILY_LIMIT = 15;

export type Fact = { label: string; value: string };
export type Facts = Record<string, Fact>;
export type Turn = { role: 'user' | 'assistant'; text: string };

export type Context = {
  worker: Worker; reading?: Reading; connected: boolean; mode: 'vest' | 'demo';
  log: LoggedAlert[]; zoneName?: string; locationOn: boolean;
};

const word = (st: CardStatus) => (st.level === 'ok' ? 'green' : st.level === 'warn' ? 'yellow' : 'red');
const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// Every fact the assistant may use; the answer shows one of them with its real value
export function buildFacts(c: Context): Facts {
  const f: Facts = {};
  const r = c.reading;
  f.vest = { label: 'Vest', value: c.connected ? (c.mode === 'demo' ? 'demo mode, simulated readings' : 'connected') : 'not connected' };
  if (r && c.connected) {
    const add = (k: string, label: string, v: number, unit: string, st: CardStatus) =>
      (f[k] = { label, value: `${v}${unit}, ${word(st)}: ${st.note}` });
    if (r.hr > 0) add('hr_now', 'Heart rate now', r.hr, ' bpm', heartStatus(r.hr)); else f.hr_now = { label: 'Heart rate now', value: 'no reading (arm band not on the skin or still starting)' };
    if (r.spo2 > 0) add('spo2_now', 'Blood oxygen now', r.spo2, '%', oxygenStatus(r.spo2)); else f.spo2_now = { label: 'Blood oxygen now', value: 'no reading yet (measured when the arm is still)' };
    add('feels_now', 'Feels like now (heat index)', Math.round(r.hi), '°C', feelsLikeStatus(r.hi));
    add('skin_now', 'Skin temperature now', r.skin, '°C', skinStatus(r.skin));
    const air = airStatus(r.gas / 1000);
    f.air_now = { label: 'Air quality now', value: `${air.word}, ${word(air)}: ${air.note}` };
    add('battery_now', 'Vest battery now', r.bat, '%', batteryStatus(r.bat));
    f.air_temp_now = { label: 'Air temperature and humidity now', value: `${r.air}°C, ${r.hum}% humidity` };
    if (r.sol !== undefined) f.solar_now = { label: 'Solar power now', value: `${r.sol} mW` };
  }
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const today = c.log.filter((a) => a.at >= day.getTime());
  const open = c.log.filter((a) => a.status === 'active' || a.status === 'acknowledged');
  f.alerts_today = { label: 'Alerts today', value: String(today.length) };
  f.open_alerts = { label: 'Open alerts', value: String(open.length) };
  today.slice(0, 6).forEach((a, i) => {
    const st = a.status === 'cancelled' ? 'cancelled as a false alarm' : a.recovered ? 'cleared, readings back to normal'
      : a.left ? 'cleared, you left the zone' : a.status === 'resolved' ? 'resolved by your supervisor'
      : a.status === 'acknowledged' ? `seen by ${a.ackBy ?? 'your supervisor'}, help is coming` : 'open, waiting for your supervisor';
    f[`alert_${i + 1}`] = { label: `Alert at ${time(a.at)}`, value: `${a.escalated ? 'critical, ' : ''}${a.type === 'ZONE' && a.zoneName ? `Danger zone: ${a.zoneName}` : ALERT_LABEL[a.type]}, ${st}` };
  });
  f.zone_now = { label: 'Danger zone', value: c.zoneName ? `you are inside ${c.zoneName}` : 'not in a danger zone' };
  f.location = { label: 'Location sharing', value: c.locationOn ? 'on, sent with every alert' : 'off' };
  (Object.keys(ADVICE) as AlertType[]).forEach((t) => (f[`advice_${t.toLowerCase()}`] = { label: `What to do: ${ALERT_LABEL[t]}`, value: ADVICE[t]! }));
  f.advice_heat_work = { label: 'Working in the heat', value: 'Drink water every 15 to 20 minutes, take breaks in the shade, and tell your supervisor if you feel dizzy, sick or confused.' };
  f.advice_false_alarm = { label: 'False alarms', value: 'Press the button on your vest briefly, or tap "I\'m OK, false alarm" on the alert screen.' };
  f.sos = { label: 'SOS', value: 'Hold the SOS button in the app for 1 second, or hold the vest button for 1 second.' };
  f.feels_like_meaning = { label: 'What "Feels like" means', value: 'How hot it feels on your body, worked out from the air temperature and humidity (the heat index).' };
  return f;
}

export function prompt(f: Facts, history: Turn[], q: string, name: string) {
  const table = Object.entries(f).map(([k, v]) => `${k} | ${v.label} | ${v.value}`).join('\n');
  const convo = history.slice(-8).map((m) => `${m.role === 'user' ? 'Worker' : 'Assistant'}: ${m.text}`).join('\n');
  return `You are "Ask VitaGuard", the assistant in a construction worker's safety-vest app. The worker's name is ${name}.
Answer in 1 to 3 short, simple sentences that someone tired on a hot site can read quickly.
Use ONLY the facts below (key | meaning | value). Never invent numbers. You are not a doctor: do not diagnose.
If the worker may be hurt, unwell or in danger, tell them to hold the SOS button and stop work.
If the answer is not in the facts, say you don't have that information. No em dashes, no markdown.
On the very last line write "FACT: " and the single key that best supports your answer, or "FACT: none".

FACTS
${table}

CONVERSATION SO FAR
${convo || '(none)'}

Worker: ${q}`;
}

export function parse(text: string, f: Facts) {
  const m = text.match(/FACT:\s*([a-z0-9_]+)/i);
  const key = m?.[1]?.toLowerCase();
  const clean = text.replace(/\n?\s*FACT:.*$/is, '').replace(/\u2014/g, ',').replace(/\*\*/g, '').trim();
  return { text: clean, fact: key && f[key] ? f[key] : undefined };
}

// Questions that sound like an emergency skip the AI and point straight to SOS
export const isEmergency = (q: string) =>
  /\b(help me|i fell|fell down|hurt|injur|bleed|can'?t breathe|chest pain|faint|passing out|emergency|dizzy|collapse)/i.test(q);

let model: { generateContent: (p: string) => Promise<{ response: { text: () => string } }> } | null = null;
export async function ask(f: Facts, history: Turn[], q: string, name: string) {
  if (!cloudEnabled || !app) return demoAnswer(q, f);
  if (!model) {
    const { getAI, getGenerativeModel, GoogleAIBackend } = await import('firebase/ai');
    model = getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), { model: AI_MODEL }) as any;
  }
  const r = await model!.generateContent(prompt(f, history, q, name));
  return parse(r.response.text(), f);
}

// Demo mode (no Firebase): simple answers from the same facts
function demoAnswer(q: string, f: Facts) {
  const t = q.toLowerCase();
  const pick = (key: string, text: string) => ({ text, fact: f[key] });
  if (/heart|pulse|bpm/.test(t) && f.hr_now) return pick('hr_now', `Your heart rate is ${f.hr_now.value}.`);
  if (/oxygen|spo2/.test(t) && f.spo2_now) return pick('spo2_now', `Your blood oxygen is ${f.spo2_now.value}.`);
  if (/feels like|mean/.test(t)) return pick('feels_like_meaning', '"Feels like" is how hot it feels on your body, using the air temperature and humidity together.');
  if (/heat|hot|water|shade/.test(t)) return pick('advice_heat_work', `It feels like ${f.feels_now?.value ?? 'unknown right now'}. Drink water every 15 to 20 minutes and take breaks in the shade.`);
  if (/air|gas|smell/.test(t) && f.air_now) return pick('air_now', `Air quality is ${f.air_now.value}.`);
  if (/battery|charge/.test(t) && f.battery_now) return pick('battery_now', `Your vest battery is ${f.battery_now.value}.`);
  if (/supervisor|seen|saw|coming/.test(t)) return f.alert_1 ? pick('alert_1', `Your latest alert: ${f.alert_1.value}.`) : pick('alerts_today', 'You have no alerts today.');
  if (/alert|today/.test(t)) return pick('alerts_today', `You have had ${f.alerts_today.value} alerts today, and ${f.open_alerts.value} are open.`);
  if (/zone/.test(t)) return pick('zone_now', `Right now you are ${f.zone_now.value}.`);
  if (/false|cancel/.test(t)) return pick('advice_false_alarm', f.advice_false_alarm.value);
  if (/sos/.test(t)) return pick('sos', f.sos.value);
  return { text: "I don't have that information. You can ask me about your readings, the heat, your alerts or what to do in an alert.", fact: undefined };
}

const key = () => `vg-ask-${new Date().toDateString()}`;
export const usedToday = async () => Number((await AsyncStorage.getItem(key())) ?? 0);
export const addUse = async () => AsyncStorage.setItem(key(), String((await usedToday()) + 1));
