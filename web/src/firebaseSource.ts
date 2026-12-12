import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import {
  addDoc, collection, deleteDoc, doc, getDoc, getFirestore, limit, onSnapshot, orderBy, query, setDoc, updateDoc,
} from 'firebase/firestore';
import { firebaseConfig } from './config';
import type { AlertDoc, HistoryPoint, Source, WorkerDoc, Zone } from './types';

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
