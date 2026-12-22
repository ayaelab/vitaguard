import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { type ReportData, type SavedSummary, type Source, type WorkerDoc } from './types';
import { analyse, dateKey, dayStart, fmtH, GROUPS, hourLabel, PERIODS, type Period, type Stats } from './reportStats';

// Plain-language highlights, worked out directly from the numbers (no AI)
function keyPoints(s: Stats) {
  const out: string[] = [];
  if (!s.total) return ['No alerts in this period.'];
  const top = s.byType[0];
  out.push(`${top.label} was the most common alert (${top.n} of ${s.total}).`);
  let best = 0, start = 0;
  for (let h = 0; h < 22; h++) {
    const n = s.hours[h].n + s.hours[h + 1].n + s.hours[h + 2].n;
    if (n > best) { best = n; start = h; }
  }
  if (best > 1) out.push(`Most alerts happened between ${hourLabel(start)} and ${hourLabel(start + 3)} (${best} alerts).`);
  const w = [...s.people].sort((a, b) => b.alerts - a.alerts)[0];
  if (w?.alerts) out.push(`${w.w.name} had the most alerts (${w.alerts}).`);
  out.push(`${Math.round((s.falseAlarms / s.total) * 100)}% of alerts were cancelled by the worker as false alarms.`);
  if (s.avgAck !== undefined) out.push(`Alerts were acknowledged in ${Math.round(s.avgAck / 1000 / 60 * 10) / 10} minutes on average.`);
  return out;
}

function aiPrompt(s: Stats, periodLabel: string) {
  const data = {
    period: periodLabel,
    totalAlerts: s.total, falls: s.falls, criticalAlerts: s.critical, falseAlarms: s.falseAlarms,
    averageResponseMinutes: s.avgAck !== undefined ? +(s.avgAck / 60_000).toFixed(1) : null,
    alertsByType: Object.fromEntries(s.byType.map((x) => [x.label, x.n])),
    alertsByHourOfDay: Object.fromEntries(s.hours.filter((h) => h.n).map((h) => [h.label, h.n])),
    workers: s.people.map((p) => ({
      name: p.w.name, hoursWorked: +(p.ms / 3_600_000).toFixed(1), daysOnShift: p.days,
      alerts: p.alerts, falls: p.falls, critical: p.critical, falseAlarms: p.falseAlarms, heatAlerts: p.heat,
    })),
  };
  return `You write short safety reports for a construction site supervisor using VitaGuard, a smart safety vest.
Using ONLY the numbers below, write 4 to 6 bullet points in plain English. Point out patterns (times of day, workers, alert types),
anything that needs attention, and one or two practical suggestions. Do not invent numbers. Do not use em dashes.
Start each bullet with "- ".

${JSON.stringify(data, null, 1)}`;
}

export default function Reports({ source, workers, supervisor }: { source: Source; workers: WorkerDoc[]; supervisor: string }) {
  const [period, setPeriod] = useState<Period>('7d');
  const [data, setData] = useState<ReportData | null>(null);
  const [err, setErr] = useState('');
  const [summary, setSummary] = useState<SavedSummary | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState('');
  const now = useMemo(() => Date.now(), [period]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = period === 'today' ? dayStart(now) : dayStart(now) - (period === '7d' ? 6 : 29) * 86_400_000;
  const key = `${period}-${dateKey(now)}`;
  const ids = workers.map((w) => w.id).join(',');

  useEffect(() => {
    let live = true;
    setData(null);
    setErr('');
    source.reportData(from, workers.map((w) => w.id))
      .then((d) => live && setData(d))
      .catch((e) => live && setErr(e?.message ?? 'Could not load the report.'));
    return () => { live = false; };
  }, [period, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSummary(null);
    setAiErr('');
    source.getSummary(key).then(setSummary).catch(() => {});
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = useMemo(() => (data ? analyse(data, workers, period, from, now) : null), [data, workers]); // eslint-disable-line react-hooks/exhaustive-deps
  const periodLabel = PERIODS.find((p) => p.k === period)!.label;

  const generate = async () => {
    if (!s) return;
    setAiBusy(true);
    setAiErr('');
    try {
      const text = (await source.aiSummary(aiPrompt(s, periodLabel))).replace(/\u2014/g, ',');
      const saved = { text, at: Date.now(), by: supervisor };
      await source.saveSummary(key, saved).catch(() => {});
      setSummary(saved);
    } catch (e: any) {
      setAiErr(e?.message?.includes('quota') || e?.message?.includes('429')
        ? 'The free AI limit has been reached for now. Try again later.'
        : `The AI summary is not available. Details: ${String(e?.message ?? e).slice(0, 300)}`);
      console.error('AI summary error:', e);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="reports">
      <div className="rep-head" data-reveal>
        <div>
          <span className="eyebrow">Reports</span>
          <h1>Site report</h1>
          <p className="muted">Falls, critical alerts and hours worked, from the data saved by each worker’s app.</p>
        </div>
        <div className="seg" role="tablist">
          {PERIODS.map((p) => (
            <button key={p.k} role="tab" aria-selected={period === p.k} className={period === p.k ? 'on' : ''} onClick={() => setPeriod(p.k)}>{p.label}</button>
          ))}
        </div>
      </div>

      {err && <div className="panel"><p className="err">{err}</p></div>}
      {!s && !err && <div className="panel rep-loading muted">Loading report…</div>}

      {s && (
        <>
          <section className="rep-stats">
            <RStat label="Alerts" v={s.total} />
            <RStat label="Falls" v={s.falls} tone={s.falls ? 'bad' : undefined} />
            <RStat label="Critical" v={s.critical} tone={s.critical ? 'bad' : undefined} sub="no movement after a fall" />
            <RStat label="False alarms" v={s.falseAlarms} sub={s.total ? `${Math.round((s.falseAlarms / s.total) * 100)}% of alerts` : undefined} />
            <RStat label="Avg response" v={s.avgAck !== undefined ? `${(s.avgAck / 60_000).toFixed(1)}` : '--'} unit="min" sub="time to acknowledge" />
            <RStat label="Hours worked" v={fmtH(s.hoursMs)} sub="all workers" />
          </section>

          <div className="rep-grid">
            <section className="panel">
              <h2>Summary</h2>
              <ul className="rep-points">{keyPoints(s).map((p) => <li key={p}>{p}</li>)}</ul>
            </section>

            <section className="panel ai-panel">
              <div className="panel-head">
                <h2>AI summary <span className="ai-tag">Beta</span></h2>
                {!summary && <button className="btn-add" disabled={aiBusy || !s.total} onClick={generate}>{aiBusy ? 'Writing…' : 'Generate'}</button>}
              </div>
              {summary ? (
                <>
                  <ul className="rep-points">
                    {summary.text.split('\n').map((l) => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean).map((l) => <li key={l}>{l}</li>)}
                  </ul>
                  <p className="small muted">Written by AI at {new Date(summary.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} for {summary.by}. One summary per report per day. Check it against the numbers.</p>
                </>
              ) : (
                <p className="muted small">{aiBusy ? 'Reading the report…' : `Turns this ${periodLabel.toLowerCase()} report into a short written summary with suggestions. Made only when you press Generate, once a day.`}</p>
              )}
              {aiErr && <p className="err">{aiErr}</p>}
            </section>
          </div>

          <section className="panel">
            <h2>Alerts over time</h2>
            <div className="rep-chart">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={s.buckets} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#eeede9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#87857f' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#87857f' }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                  {GROUPS.map((g, i) => (
                    <Bar key={g.k} dataKey={g.k} name={g.label} stackId="a" fill={g.color} radius={i === GROUPS.length - 1 ? [4, 4, 0, 0] : 0} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="rep-grid">
            <section className="panel">
              <h2>By type</h2>
              {s.byType.length ? (
                <ul className="tbars">
                  {s.byType.map((x) => (
                    <li key={x.t}>
                      <span>{x.label}</span>
                      <div className="tbar"><i style={{ width: `${(x.n / s.byType[0].n) * 100}%`, background: GROUPS.find((g) => g.types.includes(x.t))?.color }} /></div>
                      <b>{x.n}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted">No alerts.</p>}
            </section>
            <section className="panel">
              <h2>Time of day</h2>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={s.hours.slice(5, 21)} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="#eeede9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#87857f' }} tickLine={false} axisLine={false} interval={1} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#87857f' }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} formatter={(v) => [v, 'Alerts']} />
                  <Bar dataKey="n" fill="#C3D11A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </section>
          </div>

          <section className="panel">
            <div className="panel-head">
              <h2>Hours worked</h2>
              <span className="small muted">Estimated from when each vest was sending readings. A gap of more than 5 minutes counts as a break.</span>
            </div>
            <div className="table-wrap">
              <table className="rep-table">
                <thead>
                  <tr><th>Worker</th><th>Hours worked</th><th>Days on shift</th><th>Avg per day</th><th>Alerts</th><th>Falls</th><th>Critical</th><th>False alarms</th></tr>
                </thead>
                <tbody>
                  {s.people.map((p) => (
                    <tr key={p.w.id}>
                      <td><b>{p.w.name}</b><span className="muted small"> {p.w.id}</span></td>
                      <td>{p.ms ? fmtH(p.ms) : '--'}</td>
                      <td>{p.days || '--'}</td>
                      <td>{p.days ? fmtH(p.ms / p.days) : '--'}</td>
                      <td>{p.alerts}</td>
                      <td className={p.falls ? 'bad' : ''}>{p.falls}</td>
                      <td className={p.critical ? 'bad' : ''}>{p.critical}</td>
                      <td>{p.falseAlarms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

        </>
      )}
    </div>
  );
}

function RStat({ label, v, unit, sub, tone }: { label: string; v: number | string; unit?: string; sub?: string; tone?: 'bad' }) {
  return (
    <div className={`rstat${tone ? ` r-${tone}` : ''}`}>
      <span>{label}</span>
      <b>{v}{unit && <small> {unit}</small>}</b>
      {sub && <em>{sub}</em>}
    </div>
  );
}
