import type { Facts } from './types';

// Demo mode only: answers common questions from the same facts the real AI would get
export function demoAnswer(q: string, f: Facts) {
  const t = q.toLowerCase();
  const p = /today/.test(t) ? 'today' : /month|30/.test(t) ? '30d' : '7d';
  const L = p === 'today' ? 'today' : p === '7d' ? 'in the last 7 days' : 'in the last 30 days';
  const v = (k: string) => f[k]?.value;
  const say = (text: string, key: string) => `${text}\nFACT: ${key}`;

  // a worker named in the question
  const ids = Object.keys(f).filter((k) => /^hours_w\d+_7d$/.test(k)).map((k) => k.split('_')[1]);
  const named = ids.find((id) => {
    const name = String(f[`hours_${id}_7d`].label.split(' · ')[1] ?? '').toLowerCase();
    return name && name.split(' ').some((part) => part.length > 2 && t.includes(part));
  });
  const nameOf = (id: string) => f[`hours_${id}_7d`].label.split(' · ')[1];
  const topBy = (prefix: string) => ids.map((id) => ({ id, n: Number(v(`${prefix}_${id}_${p}`) ?? 0) })).sort((a, b) => b.n - a.n)[0];

  if (named) {
    if (/hour|work/.test(t)) return say(`${nameOf(named)} worked ${v(`hours_${named}_${p}`)} ${L}.`, `hours_${named}_${p}`);
    if (/now|reading|heart|oxygen|ok\b|okay|status/.test(t) && f[`now_${named}`])
      return say(`${nameOf(named)} right now: ${v(`now_${named}`)}.`, `now_${named}`);
    return say(`${nameOf(named)} had ${v(`alerts_${named}_${p}`)} alerts ${L}, including ${v(`falls_${named}_${p}`)} falls and ${v(`heat_${named}_${p}`)} heat stress alerts.`, `alerts_${named}_${p}`);
  }
  if (/offline|not connected|disconnected/.test(t))
    return say(v('offline_now') === 'Nobody' ? 'Everyone is online right now.' : `${v('offline_now')} ${String(v('offline_now')).includes(',') ? 'are' : 'is'} offline right now. Their vest has not sent a reading in the last minute.`, 'offline_now');
  if (/online|on site|working now/.test(t)) return say(`${v('online_now')} workers are online right now.`, 'online_now');
  if (/zone/.test(t)) return say(v('zone_now') === 'Nobody' ? 'Nobody is inside a danger zone right now.' : `In a danger zone right now: ${v('zone_now')}.`, 'zone_now');
  if (/open|right now|active|waiting|unresolved/.test(t)) {
    const n = Number(v('open_now'));
    if (!n) return say('There are no open alerts right now.', 'open_now');
    return say(`There ${n === 1 ? 'is 1 open alert' : `are ${n} open alerts`}. The most urgent: ${v('open_1')}.`, 'open_now');
  }
  if (/heat|hot/.test(t)) {
    const w = topBy('heat');
    return w?.n
      ? say(`${nameOf(w.id)} had the most heat stress alerts ${L} (${w.n}). Consider moving their heavy work to the morning and adding shaded breaks.`, `heat_${w.id}_${p}`)
      : say(`There were no heat stress alerts ${L}.`, `type_heat_${p}`);
  }
  if (/fall/.test(t))
    return say(`There ${v(`falls_${p}`) === 1 ? 'was 1 fall' : `were ${v(`falls_${p}`)} falls`} ${L}, and ${v(`critical_${p}`)} critical cases where the worker did not move afterwards.`, `falls_${p}`);
  if (/false/.test(t)) return say(`${v(`false_${p}`)} alerts were cancelled as false alarms ${L}.`, `false_${p}`);
  if (/respon|acknowledg|how fast|quick/.test(t)) return say(`Alerts were acknowledged in ${v(`response_${p}`)} on average ${L}.`, `response_${p}`);
  if (/when|time of day|busiest|hour of/.test(t) && f[`peak_${p}`]) return say(`The busiest hour for alerts ${L} was ${v(`peak_${p}`)}. Plan water and rest breaks around then.`, `peak_${p}`);
  if (/hour|worked|shift/.test(t)) return say(`All workers together worked ${v(`hours_${p}`)} ${L}, estimated from when their vests were sending readings.`, `hours_${p}`);
  if (/most|who|worst/.test(t)) {
    const w = topBy('alerts');
    return say(`${nameOf(w.id)} had the most alerts ${L} (${w.n}).`, `alerts_${w.id}_${p}`);
  }
  if (/common|type|kind/.test(t) && f[`toptype_${p}`]) return say(`The most common alert ${L} was ${v(`toptype_${p}`)}.`, `toptype_${p}`);
  if (/how many|alerts|summary|overview|report/.test(t))
    return say(`There were ${v(`alerts_${p}`)} alerts ${L}: ${v(`falls_${p}`)} falls, ${v(`false_${p}`)} false alarms, and ${v(`toptype_${p}`) ?? 'no main type'} was the most common.`, `alerts_${p}`);
  return say("I don't have that information. I can answer questions about alerts, falls, heat stress, hours worked, who is online and who is in a danger zone.", 'none');
}
