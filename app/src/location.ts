import * as Location from 'expo-location';
import { Fix, Zone } from './types';

let last: Fix | null = null;
let override: { fix: Fix; until: number } | null = null;

const toFix = (p: Location.LocationObject): Fix => ({
  lat: p.coords.latitude,
  lng: p.coords.longitude,
  acc: Math.round(p.coords.accuracy ?? 0),
  ts: p.timestamp || Date.now(),
});

// The most recent position (a demo override wins while it is active)
export function lastFix(): Fix | null {
  if (override && Date.now() < override.until) return { ...override.fix, ts: Date.now() };
  return last;
}

export function setLast(f: Fix) {
  last = f;
}

// Demo only: pretend to be somewhere for a while
export function setOverride(fix: Fix, ms: number) {
  override = { fix, until: Date.now() + ms };
}

export async function startTracking(onFix: (f: Fix) => void, onStatus: (s: 'on' | 'denied' | 'off') => void) {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      onStatus('denied');
      return () => {};
    }
    onStatus('on');
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 3 },
      (p) => {
        last = toFix(p);
        onFix(lastFix()!);
      },
    );
    return () => sub.remove();
  } catch {
    onStatus('off');
    return () => {};
  }
}

// A fresh position for an alert: the last one if recent, otherwise ask the GPS (max 8 s)
export async function currentFix(): Promise<Fix | null> {
  const f = lastFix();
  if (f && Date.now() - f.ts < 30_000) return f;
  try {
    const p = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((r) => setTimeout(() => r(null), 8000)),
    ]);
    if (p) last = toFix(p);
  } catch {}
  return lastFix();
}

// Distance in metres between two points
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function nearestZone(f: Fix, zones: Zone[]) {
  let best: { zone: Zone; d: number } | null = null;
  for (const z of zones) {
    const d = distanceM(f, z) - z.radius;
    if (!best || d < best.d) best = { zone: z, d };
  }
  return best;
}

export const mapsLink = (f: { lat: number; lng: number }) => `https://www.google.com/maps?q=${f.lat.toFixed(6)},${f.lng.toFixed(6)}`;
