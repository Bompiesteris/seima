// Duomenų sluoksnis: Firebase (tikras, bendras visiems) arba Demo (tik šiame įrenginyje).
import { firebaseConfig } from './firebase-config.js';

const COLS = ['members', 'tasks', 'shopping', 'events'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeCode() {
  let s = '';
  const rnd = crypto.getRandomValues(new Uint32Array(8));
  for (let i = 0; i < 8; i++) s += CODE_CHARS[rnd[i] % CODE_CHARS.length];
  return s.slice(0, 4) + '-' + s.slice(4);
}

export function normalizeCode(c) {
  const s = (c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 8 ? s.slice(0, 4) + '-' + s.slice(4) : s;
}

export const isDemo = !firebaseConfig.apiKey;

export async function createDb() {
  return isDemo ? createDemoDb() : createFirebaseDb();
}

// ---------------- Firebase ----------------
async function createFirebaseDb() {
  const { initializeApp } = await import('firebase/app');
  const { getAuth, signInAnonymously, onAuthStateChanged } = await import('firebase/auth');
  const fs = await import('firebase/firestore');
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = fs.initializeFirestore(app, {
    localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
  });

  const uid = await new Promise((resolve, reject) => {
    const off = onAuthStateChanged(auth, (u) => {
      if (u) { off(); resolve(u.uid); }
    });
    signInAnonymously(auth).catch(reject);
  });

  const fam = (code) => fs.doc(db, 'families', code);

  return {
    uid,
    async createFamily(name, member) {
      let code;
      for (let i = 0; i < 5; i++) {
        code = makeCode();
        const snap = await fs.getDoc(fam(code));
        if (!snap.exists()) break;
      }
      await fs.setDoc(fam(code), { name, createdAt: fs.serverTimestamp(), createdBy: uid });
      await fs.setDoc(fs.doc(db, 'families', code, 'members', uid), { ...member, joinedAt: fs.serverTimestamp() });
      return code;
    },
    async joinFamily(code, member) {
      const snap = await fs.getDoc(fam(code));
      if (!snap.exists()) return false;
      await fs.setDoc(fs.doc(db, 'families', code, 'members', uid), { ...member, joinedAt: fs.serverTimestamp() }, { merge: true });
      return true;
    },
    subscribe(code, onData, onError) {
      const offs = [];
      offs.push(fs.onSnapshot(fam(code), (s) => onData('family', s.exists() ? s.data() : null), onError));
      for (const c of COLS) {
        offs.push(fs.onSnapshot(fs.collection(db, 'families', code, c), (qs) => {
          onData(c, qs.docs.map((d) => ({ id: d.id, ...d.data() })));
        }, onError));
      }
      offs.push(fs.onSnapshot(fs.doc(db, 'families', code, 'meta', 'frequent'), (s) => onData('frequent', s.exists() ? s.data() : {}), onError));
      return () => offs.forEach((f) => f());
    },
    add(code, col, data) {
      return fs.addDoc(fs.collection(db, 'families', code, col), { ...data, createdBy: uid, createdAt: Date.now() });
    },
    update(code, col, id, data) {
      return fs.updateDoc(fs.doc(db, 'families', code, col, id), data);
    },
    remove(code, col, id) {
      return fs.deleteDoc(fs.doc(db, 'families', code, col, id));
    },
    setMember(code, member) {
      return fs.setDoc(fs.doc(db, 'families', code, 'members', uid), member, { merge: true });
    },
    leave(code) {
      return fs.deleteDoc(fs.doc(db, 'families', code, 'members', uid));
    },
    bumpFrequent(code, name) {
      const key = name.toLowerCase().trim().replace(/[.~*/[\]`]/g, '');
      if (!key) return;
      return fs.setDoc(fs.doc(db, 'families', code, 'meta', 'frequent'), { [key]: fs.increment(1) }, { merge: true });
    }
  };
}

// ---------------- Demo (localStorage) ----------------
function createDemoDb() {
  let uid = localStorage.getItem('demo-uid');
  if (!uid) { uid = 'u' + Math.random().toString(36).slice(2, 10); localStorage.setItem('demo-uid', uid); }
  const key = (code) => 'demo-family-' + code;
  const load = (code) => JSON.parse(localStorage.getItem(key(code)) || 'null');
  const listeners = new Set();
  const bc = 'BroadcastChannel' in self ? new BroadcastChannel('seima-demo') : null;
  const save = (code, data) => {
    localStorage.setItem(key(code), JSON.stringify(data));
    listeners.forEach((l) => l(code));
    bc && bc.postMessage(code);
  };
  bc && (bc.onmessage = (e) => listeners.forEach((l) => l(e.data)));
  const id = () => Math.random().toString(36).slice(2, 12);
  const mutate = (code, fn) => { const d = load(code); fn(d); save(code, d); return Promise.resolve(); };

  return {
    uid,
    async createFamily(name, member) {
      const code = makeCode();
      save(code, { family: { name }, members: [{ id: uid, ...member }], tasks: [], shopping: [], events: [], frequent: {} });
      return code;
    },
    async joinFamily(code, member) {
      const d = load(code);
      if (!d) return false;
      await mutate(code, (d) => { d.members = d.members.filter((m) => m.id !== uid).concat({ id: uid, ...member }); });
      return true;
    },
    subscribe(code, onData) {
      const emit = (c) => {
        if (c !== code) return;
        const d = load(code);
        if (!d) { onData('family', null); return; }
        onData('family', d.family);
        COLS.forEach((k) => onData(k, d[k]));
        onData('frequent', d.frequent || {});
      };
      listeners.add(emit);
      setTimeout(() => emit(code));
      return () => listeners.delete(emit);
    },
    add(code, col, data) { return mutate(code, (d) => d[col].push({ id: id(), ...data, createdBy: uid, createdAt: Date.now() })); },
    update(code, col, iid, data) { return mutate(code, (d) => { const x = d[col].find((r) => r.id === iid); x && Object.assign(x, data); }); },
    remove(code, col, iid) { return mutate(code, (d) => { d[col] = d[col].filter((r) => r.id !== iid); }); },
    setMember(code, member) { return mutate(code, (d) => { const m = d.members.find((r) => r.id === uid); m && Object.assign(m, member); }); },
    leave(code) { return mutate(code, (d) => { d.members = d.members.filter((r) => r.id !== uid); }); },
    bumpFrequent(code, name) { return mutate(code, (d) => { const k = name.toLowerCase().trim(); d.frequent = d.frequent || {}; d.frequent[k] = (d.frequent[k] || 0) + 1; }); }
  };
}
