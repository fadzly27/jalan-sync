import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db as fsDb, isFirebaseConfigured, signOutUser } from './firebase.js';
import { db, uid } from './lib/db.js';
import { makeSampleTrip } from './lib/sample.js';
import { makeSamplePenang } from './lib/samplePenang.js';
import { nextColor, normalizeTrip, syncFundMembers } from './lib/model.js';
import { dataURLToBlob, readAsDataURL, downloadBlob } from './lib/files.js';

const DEFAULT_SETTINGS = {
  homeCurrency: 'MYR',
  appearance: 'system',
  pinHash: null,
  lastBackup: null,
  recentCurrencies: [],
  dismissed: {},
  templates: [],
  live: null,
  sampleCleared: false,
  homeCountry: null,
  organiser: { name: '', logo: null, phone: '', email: '' },
};

function makeInviteCode(name = 'JLN') {
  const clean = String(name).replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'JLN';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let r = '';
  for (let i = 0; i < 4; i++) r += chars[Math.floor(Math.random() * chars.length)];
  return clean + r;
}

function cleanForFirestore(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function splitTripForCloud(trip) {
  const { expenses, budget, categoryBudgets, ...shared } = trip;
  const priv = {
    expenses: expenses || [],
    budget: budget ?? 0,
    categoryBudgets: categoryBudgets || {},
  };
  return { shared: cleanForFirestore(shared), priv: cleanForFirestore(priv) };
}

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [sharedTrips, setSharedTrips] = useState([]);
  const [privateMap, setPrivateMap] = useState({});
  const [settings, setSettingsState] = useState(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const userRef = useRef(user);
  userRef.current = user;

  // Listen to Firebase Auth state
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  // Load local settings (appearance, rates, homeCurrency, organiser)
  useEffect(() => {
    (async () => {
      const saved = (await db.get('settings')) || {};
      const s = {
        ...DEFAULT_SETTINGS,
        ...saved,
        organiser: { ...DEFAULT_SETTINGS.organiser, ...(saved.organiser || {}) },
      };
      setSettingsState(s);
      setReady(true);
    })();
  }, []);

  // Subscribe to Firestore trips for signed-in Google user
  useEffect(() => {
    if (!isFirebaseConfigured || !fsDb || !user) {
      setSharedTrips([]);
      setPrivateMap({});
      return;
    }
    const q = query(collection(fsDb, 'trips'), where('memberIds', 'array-contains', user.uid));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      setSharedTrips(list);
    });
  }, [user]);

  // Subscribe to each trip's private sub-document (/trips/{id}/private/{uid})
  const tripIdsKey = sharedTrips.map((t) => t.id).sort().join(',');
  useEffect(() => {
    if (!isFirebaseConfigured || !fsDb || !user || !tripIdsKey) return;
    const ids = tripIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((tid) =>
      onSnapshot(doc(fsDb, 'trips', tid, 'private', user.uid), (snap) => {
        setPrivateMap((prev) => ({
          ...prev,
          [tid]: snap.exists() ? snap.data() : { expenses: [], budget: 0, categoryBudgets: {} },
        }));
      })
    );
    return () => unsubs.forEach((u) => u());
  }, [user, tripIdsKey]);

  // Merge shared trip + current user's private spending/budget
  const trips = useMemo(() => {
    return sharedTrips.map((st) => {
      const p = privateMap[st.id] || {};
      return normalizeTrip(
        {
          ...st,
          expenses: p.expenses ?? st.expenses ?? [],
          budget: p.budget ?? st.budget ?? 0,
          categoryBudgets: p.categoryBudgets ?? st.categoryBudgets ?? {},
        },
        settings
      );
    });
  }, [sharedTrips, privateMap, settings]);

  const tripsRef = useRef(trips);
  tripsRef.current = trips;

  const setSettings = useCallback((fn) => {
    setSettingsState((prev) => {
      const next = typeof fn === 'function' ? fn(prev) : { ...prev, ...fn };
      db.set('settings', next);
      return next;
    });
  }, []);

  const addTrip = useCallback(async (raw) => {
    const u = userRef.current;
    const base = normalizeTrip(raw, settingsRef.current);
    const trip = {
      ...base,
      hostId: u?.uid || 'local',
      memberIds: u ? [u.uid] : ['local'],
      inviteCode: base.inviteCode || makeInviteCode(base.name),
      inviteOpen: true,
    };
    if (u && isFirebaseConfigured && fsDb) {
      const { shared, priv } = splitTripForCloud(trip);
      await setDoc(doc(fsDb, 'trips', trip.id), shared);
      await setDoc(doc(fsDb, 'trips', trip.id, 'private', u.uid), priv);
    } else {
      setSharedTrips((prev) => [...prev, trip]);
    }
    return trip.id;
  }, []);

  const updateTrip = useCallback((id, updater) => {
    const cur = tripsRef.current.find((t) => t.id === id);
    if (!cur) return;
    const draft = structuredClone(cur);
    const res = updater(draft);
    const next = res || draft;

    // Optimistic local state update
    const { shared, priv } = splitTripForCloud(next);
    setSharedTrips((prev) => prev.map((t) => (t.id === id ? { ...t, ...shared } : t)));
    setPrivateMap((prev) => ({ ...prev, [id]: priv }));

    const u = userRef.current;
    if (u && isFirebaseConfigured && fsDb) {
      setDoc(doc(fsDb, 'trips', id), shared, { merge: true }).catch(console.error);
      setDoc(doc(fsDb, 'trips', id, 'private', u.uid), priv, { merge: true }).catch(console.error);
    }
  }, []);

  const updateTrips = useCallback((ids, updater) => {
    for (const id of ids) updateTrip(id, updater);
  }, [updateTrip]);

  const deleteTrip = useCallback(async (id) => {
    const trip = tripsRef.current.find((t) => t.id === id);
    if (trip) {
      const fileIds = [...trip.docs.map((d) => d.fileId), ...trip.expenses.map((e) => e.receiptId)].filter(Boolean);
      for (const f of fileIds) await db.deleteFile(f);
    }
    if (isFirebaseConfigured && fsDb) {
      await deleteDoc(doc(fsDb, 'trips', id));
    } else {
      setSharedTrips((t) => t.filter((x) => x.id !== id));
    }
  }, []);

  const joinTripByCode = useCallback(async (rawCode) => {
    const u = userRef.current;
    if (!u) throw new Error('Please sign in first.');
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) throw new Error('Please enter a trip code.');
    if (!isFirebaseConfigured || !fsDb) throw new Error('Cloud sync is not configured.');

    const q = query(
      collection(fsDb, 'trips'),
      where('inviteCode', '==', code),
      where('inviteOpen', '==', true)
    );
    const snap = await getDocs(q);
    if (snap.empty) throw new Error('Trip code not found or invites are closed.');

    const found = snap.docs[0];
    const data = found.data();
    const myName = u.displayName || u.email?.split('@')[0] || 'Traveller';

    if (!data.memberIds?.includes(u.uid)) {
      const travellers = [...(data.travellers || [])];
      if (!travellers.some((t) => t.id === u.uid)) {
        travellers.push({ id: u.uid, name: myName, color: nextColor(travellers) });
      }
      const nextTrip = normalizeTrip({ ...data, id: found.id, travellers }, settingsRef.current);
      syncFundMembers(nextTrip);
      const { shared } = splitTripForCloud(nextTrip);
      await updateDoc(doc(fsDb, 'trips', found.id), {
        memberIds: arrayUnion(u.uid),
        travellers: shared.travellers,
        fund: shared.fund,
      });
      await setDoc(
        doc(fsDb, 'trips', found.id, 'private', u.uid),
        { expenses: [], budget: 0, categoryBudgets: {} },
        { merge: true }
      );
    }
    return found.id;
  }, []);

  const signOut = useCallback(async () => {
    if (isFirebaseConfigured) await signOutUser();
    setUser(null);
  }, []);

  const saveFile = useCallback(async (blob) => {
    const id = uid();
    await db.putFile(id, blob);
    return id;
  }, []);
  const deleteFile = useCallback((id) => id && db.deleteFile(id), []);
  const getFile = useCallback((id) => db.getFile(id), []);

  const dismiss = useCallback((rid) => setSettings((s) => ({ ...s, dismissed: { ...s.dismissed, [rid]: Date.now() } })), [setSettings]);

  const pushRecentCurrency = useCallback((code) => {
    setSettings((s) => ({ ...s, recentCurrencies: [code, ...s.recentCurrencies.filter((c) => c !== code)].slice(0, 6) }));
  }, [setSettings]);

  // ----- live rates (cached for offline use) -----
  const refreshRates = useCallback(async (force = false) => {
    const s = settingsRef.current;
    const home = s.homeCurrency;
    if (!force && s.live && s.live.base === home && Date.now() - s.live.time < 6 * 3600000) return true;
    if (!navigator.onLine) return false;
    try {
      let rates, time;
      try {
        const r = await fetch(`https://open.er-api.com/v6/latest/${home}`);
        const j = await r.json();
        if (j.result !== 'success') throw new Error('bad');
        rates = j.rates;
        time = Date.now();
      } catch {
        const r = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${home.toLowerCase()}.json`);
        const j = await r.json();
        const raw = j[home.toLowerCase()];
        rates = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.toUpperCase(), v]));
        time = Date.now();
      }
      setSettings((p) => ({ ...p, live: { base: home, rates, time } }));
      return true;
    } catch {
      return false;
    }
  }, [setSettings]);

  useEffect(() => {
    if (!ready) return;
    refreshRates();
    const on = () => refreshRates();
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, [ready, settings.homeCurrency, refreshRates]);

  // ----- sample data -----
  const clearSample = useCallback(async () => {
    for (const t of tripsRef.current.filter((x) => x.sample)) await deleteTrip(t.id);
    setSettings((s) => ({ ...s, sampleCleared: true }));
  }, [deleteTrip, setSettings]);

  const loadSample = useCallback(async () => {
    const have = new Set(tripsRef.current.filter((x) => x.sample).map((x) => x.sampleId || 'seoul'));
    if (!have.has('seoul')) await addTrip(makeSampleTrip(settingsRef.current.homeCurrency));
    if (!have.has('penang')) await addTrip(makeSamplePenang(settingsRef.current.homeCurrency));
    setSettings((s) => ({ ...s, sampleCleared: false }));
  }, [addTrip, setSettings]);

  // ----- backup -----
  const exportAll = useCallback(async () => {
    const files = {};
    const keys = await db.allFileKeys();
    for (const k of keys) {
      const b = await db.getFile(k);
      if (b) files[k] = await readAsDataURL(b);
    }
    const s = { ...settingsRef.current, lastBackup: Date.now() };
    const data = { app: 'jalan', version: 2, exportedAt: new Date().toISOString(), settings: s, trips: tripsRef.current, files };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const name = `jalan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([blob], name, { type: 'application/json' });
    let shared = false;
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
      try { await navigator.share({ files: [file], title: 'Jalan backup' }); shared = true; } catch (e) { if (e.name === 'AbortError') return false; }
    }
    if (!shared) downloadBlob(blob, name);
    setSettings((p) => ({ ...p, lastBackup: Date.now() }));
    return true;
  }, [setSettings]);

  const importAll = useCallback(async (file) => {
    const text = await file.text();
    const data = JSON.parse(text);
    if (data.app !== 'jalan' || !Array.isArray(data.trips)) throw new Error('This file is not a Jalan backup.');
    for (const [k, url] of Object.entries(data.files || {})) await db.putFile(k, await dataURLToBlob(url));
    const s = { ...DEFAULT_SETTINGS, ...data.settings, organiser: { ...DEFAULT_SETTINGS.organiser, ...(data.settings?.organiser || {}) } };
    for (const t of data.trips) await addTrip(t);
    await db.set('settings', s);
    setSettingsState(s);
    setUnlocked(false);
  }, [addTrip]);

  const value = useMemo(
    () => ({
      user, authReady, signOut, joinTripByCode,
      ready, trips, settings, setSettings, addTrip, updateTrip, updateTrips, deleteTrip,
      saveFile, deleteFile, getFile, dismiss, pushRecentCurrency, refreshRates,
      clearSample, loadSample, exportAll, importAll, unlocked, setUnlocked,
    }),
    [user, authReady, signOut, joinTripByCode, ready, trips, settings, setSettings, addTrip, updateTrip, updateTrips, deleteTrip, saveFile, deleteFile, getFile, dismiss, pushRecentCurrency, refreshRates, clearSample, loadSample, exportAll, importAll, unlocked]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
