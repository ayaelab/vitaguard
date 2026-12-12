import { LIMITS, OFFLINE_AFTER_MS } from './config';
import { isOpen, type AlertDoc, type Status, type WorkerDoc } from './types';

export function workerStatus(w: WorkerDoc, alerts: AlertDoc[], now: number): Status {
  if (alerts.some((a) => a.workerId === w.id && isOpen(a) && a.escalated)) return 'critical';
  if (!w.lastSeen || now - w.lastSeen > OFFLINE_AFTER_MS) return 'offline';
  const open = alerts.filter((a) => a.workerId === w.id && isOpen(a));
  if (open.some((a) => a.escalated)) return 'critical';
  if (open.length) return 'alert';
  const r = w.latest;
  if (
    r &&
    (r.hi >= LIMITS.heatIndexCaution || r.skin >= LIMITS.skinHigh || r.bat < LIMITS.batteryLow ||
      r.hr > LIMITS.hrHigh || r.hr < LIMITS.hrLow || r.spo2 < LIMITS.spo2Low)
  )
    return 'caution';
  return 'ok';
}

export const STATUS_META: Record<Status, { label: string; icon: string; cls: string }> = {
  critical: { label: 'Critical', icon: '▲', cls: 'st-alert' },
  alert: { label: 'Alert', icon: '▲', cls: 'st-alert' },
  caution: { label: 'Caution', icon: '●', cls: 'st-caution' },
  ok: { label: 'OK', icon: '✓', cls: 'st-ok' },
  offline: { label: 'Offline', icon: '○', cls: 'st-offline' },
};

export const ago = (ts: number, now: number) => {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
};
