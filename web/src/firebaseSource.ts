import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, getFirestore, limit, onSnapshot, orderBy, query, setDoc, updateDoc, where,
} from 'firebase/firestore';
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { AI_MODEL, firebaseConfig } from './config';
import type { AlertDoc, HistoryPoint, SavedSummary, Source, WorkerDoc, Zone } from './types';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const db = getFirestore(app);

// Same rule as the phone app: worker W03 signs in as w03@workers.vitaguard.app with their PIN
export const emailFor = (id: string) => `${id.trim().toLowerCase()}@workers.vitaguard.app`;

export async function isSupervisor(uid: string) {
  try {
    return (await getDoc(doc(db, 'supervisors', uid))).exists();
  } catch {
    return false;
  }
}

async function askGemini(prompt: string) {
  const model = getGenerativeModel(getAI(app, { backend: new GoogleAIBackend() }), { model: AI_MODEL });
  const r = await model.generateContent(prompt);
  return r.response.text();
}

export const firebaseSource: Source = {
  demo: false,
  workers: (cb) =>
    onSnapshot(collection(db, 'workers'), (s) =>
      cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as WorkerDoc)),
    ),
  alerts: (cb) =>
    onSnapshot(query(collection(db, 'alerts'), orderBy('ts', 'desc'), limit(50)), (s) =>
      cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as AlertDoc)),
    ),
  history: (id, cb) =>
    onSnapshot(
      query(collection(db, 'workers', id, 'readings'), orderBy('ts', 'desc'), limit(120)),
      (s) => cb(s.docs.map((d) => d.data() as HistoryPoint).reverse()),
    ),
  resolve: (id, by) => updateDoc(doc(db, 'alerts', id), { status: 'resolved', resolvedAt: Date.now(), resolvedBy: by }),
  acknowledge: (id, by) => updateDoc(doc(db, 'alerts', id), { status: 'acknowledged', ackAt: Date.now(), ackBy: by }),
  // Creating a login normally signs you in as that user, so it's done in a separate,
  // temporary Firebase instance to keep the supervisor signed in
  zones: (cb) =>
    onSnapshot(collection(db, 'zones'), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Zone))),
  addZone: async (z, by) => {
    await addDoc(collection(db, 'zones'), { ...z, createdBy: by, createdAt: Date.now() });
  },
  deleteZone: (id) => deleteDoc(doc(db, 'zones', id)),
  reportData: async (from, ids) => {
    const a = await getDocs(query(collection(db, 'alerts'), where('ts', '>=', from), orderBy('ts', 'desc')));
    const online: Record<string, number[]> = {};
    await Promise.all(ids.map(async (id) => {
      const r = await getDocs(query(collection(db, 'workers', id, 'readings'), where('ts', '>=', from), orderBy('ts')));
      online[id] = r.docs.map((d) => d.data().ts as number);
    }));
    return { alerts: a.docs.map((d) => ({ id: d.id, ...d.data() }) as AlertDoc), online };
  },
  getSummary: async (key) => {
    const s = await getDoc(doc(db, 'reports', key));
    return s.exists() ? (s.data() as SavedSummary) : null;
  },
  saveSummary: async (key, sum) => {
    await setDoc(doc(db, 'reports', key), sum);
  },
  aiSummary: (prompt) => askGemini(prompt),
  aiChat: (prompt) => askGemini(prompt),
  aiAbout: (prompt) => askGemini(prompt),
  addWorker: async (id, name, pin) => {
    const temp = initializeApp(firebaseConfig, `create-${Date.now()}`);
    try {
      const tempAuth = getAuth(temp);
      const cred = await createUserWithEmailAndPassword(tempAuth, emailFor(id), pin).catch((e) => {
        throw new Error(e?.code?.includes('email-already-in-use') ? `Worker ID ${id} already has an account.` : 'Could not create the account. Check the connection and try again.');
      });
      await setDoc(doc(db, 'workers', id), { name, uid: cred.user.uid, createdAt: Date.now() });
      await signOut(tempAuth);
    } finally {
      deleteApp(temp);
    }
  },
};
