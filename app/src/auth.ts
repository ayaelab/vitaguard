import { onAuthStateChanged, signInWithEmailAndPassword, signOut as fbSignOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, cloudEnabled, db } from './cloud';
import { Worker } from './types';

// Each worker's Firebase login is "<worker id>@workers.vitaguard.app" with their PIN as the password
export const WORKER_DOMAIN = 'workers.vitaguard.app';
export const emailFor = (id: string) => `${id.trim().toLowerCase()}@${WORKER_DOMAIN}`;
const idFromEmail = (email?: string | null) => (email ?? '').split('@')[0].toUpperCase();

// Demo mode (no Firebase config): these accounts work with PIN 123456
export const DEMO_PIN = '123456';
export const DEMO_WORKERS: Worker[] = [
  { id: 'W01', name: 'Ahmed Al-Rashid' },
  { id: 'W02', name: 'Sara Haddad' },
  { id: 'W03', name: 'Omar Farouk' },
  { id: 'W04', name: 'Lina Mansour' },
  { id: 'W05', name: 'Yousef Karim' },
];

const KEY = 'session';
const listeners = new Set<(w: Worker | null) => void>();
const emit = (w: Worker | null) => listeners.forEach((l) => l(w));

function friendly(code?: string) {
  if (!code) return 'Could not sign in. Try again.';
  if (code.includes('network')) return 'No internet connection. Check your signal and try again.';
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a few minutes and try again.';
  if (code.includes('disabled')) return 'This account has been turned off. Ask your supervisor.';
  return 'Wrong worker ID or PIN.';
}

export async function signIn(id: string, pin: string): Promise<Worker> {
  const wid = id.trim().toUpperCase();
  if (!wid || !pin) throw new Error('Enter your worker ID and PIN.');

  if (!cloudEnabled || !auth || !db) {
    const w = DEMO_WORKERS.find((d) => d.id === wid);
    if (!w || pin !== DEMO_PIN) throw new Error('Wrong worker ID or PIN.');
    await AsyncStorage.setItem(KEY, JSON.stringify(w)).catch(() => {});
    emit(w);
    return w;
  }

  try {
    await signInWithEmailAndPassword(auth, emailFor(wid), pin);
  } catch (e: any) {
    throw new Error(friendly(e?.code));
  }
  return { id: wid, name: wid }; // onSession fills in the name
}

export async function signOut() {
  if (cloudEnabled && auth) await fbSignOut(auth);
  else {
    await AsyncStorage.removeItem(KEY).catch(() => {});
    emit(null);
  }
}

// Calls back with the signed-in worker (or null) now and whenever it changes
export function onSession(cb: (w: Worker | null) => void) {
  if (cloudEnabled && auth && db) {
    const database = db;
    return onAuthStateChanged(auth, async (u) => {
      if (!u) return cb(null);
      const id = idFromEmail(u.email);
      let name = id;
      try {
        const snap = await getDoc(doc(database, 'workers', id));
        if (snap.exists() && snap.data().name) name = snap.data().name;
      } catch {}
      cb({ id, name });
    });
  }
  listeners.add(cb);
  AsyncStorage.getItem(KEY)
    .then((v) => cb(v ? JSON.parse(v) : null))
    .catch(() => cb(null));
  return () => {
    listeners.delete(cb);
  };
}
