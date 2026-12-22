import { initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection, doc, getDocs, getFirestore, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
import { firebaseConfig, HISTORY_UPLOAD_MS, LATEST_UPLOAD_MS, LOCATION_UPLOAD_MS } from './config';
import { AlertType, Fix, Reading, Worker, Zone } from './types';

export const cloudEnabled = !!firebaseConfig.apiKey;

export const app = cloudEnabled ? initializeApp(firebaseConfig) : null;
export const db = app ? getFirestore(app) : null;

// On phones the login is saved in AsyncStorage so workers stay signed in after closing the app
function makeAuth(): Auth | null {
  if (!app) return null;
  if (Platform.OS === 'web') return getAuth(app);
  try {
    const { initializeAuth, getReactNativePersistence } = require('firebase/auth');
    return initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    return getAuth(app);
  }
}
export const auth = makeAuth();
const ready = Promise.resolve();

let lastLatest = 0;
let lastHistory = 0;
const vestAlertDocs = new Map<number, string>();

export async function uploadReading(w: Worker, r: Reading, force = false) {
  if (!db) return;
  const now = Date.now();
  await ready;
  if (force || now - lastLatest >= LATEST_UPLOAD_MS) {
    lastLatest = now;
    setDoc(doc(db, 'workers', w.id), { latest: r, lastSeen: now }, { merge: true });
  }
  if (now - lastHistory >= HISTORY_UPLOAD_MS) {
    lastHistory = now;
    setDoc(doc(collection(db, 'workers', w.id, 'readings')), { ...r, ts: now });
  }
}

// Returns a doc id immediately (works offline; Firestore syncs when back online)
let lastLoc = 0;
export async function uploadLocation(w: Worker, f: Fix, force = false) {
  if (!db) return;
  const now = Date.now();
  if (!force && now - lastLoc < LOCATION_UPLOAD_MS) return;
  lastLoc = now;
  setDoc(doc(db, 'workers', w.id), { loc: f }, { merge: true });
}

// Danger zones drawn by the supervisor on the dashboard
export function watchZones(cb: (z: Zone[]) => void) {
  if (!db) return () => {};
  return onSnapshot(collection(db, 'zones'), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Zone)), () => {});
}

export function uploadAlert(w: Worker, type: AlertType, source: 'vest' | 'phone', vestId?: number, extra: Record<string, unknown> = {}) {
  const ts = Date.now();
  if (!db) return `local-${ts}`;
  const ref = doc(collection(db, 'alerts'));
  if (vestId !== undefined) vestAlertDocs.set(vestId, ref.id);
  ready.then(() =>
    setDoc(ref, {
      workerId: w.id, workerName: w.name, type, source, vestAlertId: vestId ?? null,
      ts, createdAt: serverTimestamp(), status: 'active', ...extra,
    }),
  );
  return ref.id;
}

export async function patchAlert(docId: string, data: Record<string, unknown>) {
  if (!db || docId.startsWith('local-')) return;
  await ready;
  updateDoc(doc(db, 'alerts', docId), data);
}

export const cancelAlert = (docId: string) => patchAlert(docId, { status: 'cancelled', cancelledAt: Date.now() });

// Live updates for one alert (e.g. supervisor acknowledged it)
export function watchAlert(docId: string, cb: (d: Record<string, any>) => void) {
  if (!db || docId.startsWith('local-')) return () => {};
  return onSnapshot(doc(db, 'alerts', docId), (s) => s.exists() && cb(s.data()));
}

export async function cancelVestAlert(w: Worker, vestId: number) {
  let id = vestAlertDocs.get(vestId);
  if (!id && db) {
    await ready;
    try {
      const snap = await getDocs(
        query(collection(db, 'alerts'), where('workerId', '==', w.id), where('vestAlertId', '==', vestId)),
      );
      id = snap.docs.sort((a, b) => b.data().ts - a.data().ts)[0]?.id;
    } catch {}
  }
  if (id) await cancelAlert(id);
  return id;
}
