import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  arrayUnion,
  deleteDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import { makeInviteCode, uid } from './helpers';

const DEMO_TRIPS_KEY = 'jalan_sync_demo_trips_v1';
const DEMO_PRIV_KEY = 'jalan_sync_demo_priv_v1';
const demoListeners = new Set();

function notifyDemo() {
  demoListeners.forEach((fn) => fn());
}

function readDemoTrips() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_TRIPS_KEY) || '[]');
  } catch {
    return [];
  }
}

function writeDemoTrips(list) {
  localStorage.setItem(DEMO_TRIPS_KEY, JSON.stringify(list));
  notifyDemo();
}

function readDemoPriv(tripId, userId) {
  try {
    const all = JSON.parse(localStorage.getItem(DEMO_PRIV_KEY) || '{}');
    return all[`${tripId}_${userId}`] || { budgetCapMYR: 1000, expenses: [], packing: [] };
  } catch {
    return { budgetCapMYR: 1000, expenses: [], packing: [] };
  }
}

function writeDemoPriv(tripId, userId, data) {
  const all = JSON.parse(localStorage.getItem(DEMO_PRIV_KEY) || '{}');
  all[`${tripId}_${userId}`] = data;
  localStorage.setItem(DEMO_PRIV_KEY, JSON.stringify(all));
  notifyDemo();
}

export function subscribeUserTrips(userId, cb) {
  if (!isFirebaseConfigured) {
    const push = () => {
      const list = readDemoTrips().filter((t) => t.memberIds.includes(userId));
      cb(list);
    };
    demoListeners.add(push);
    push();
    return () => demoListeners.delete(push);
  }
  const q = query(collection(db, 'trips'), where('memberIds', 'array-contains', userId));
  return onSnapshot(q, (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    cb(list);
  });
}

export function subscribeTrip(tripId, cb) {
  if (!isFirebaseConfigured) {
    const push = () => cb(readDemoTrips().find((t) => t.id === tripId) || null);
    demoListeners.add(push);
    push();
    return () => demoListeners.delete(push);
  }
  return onSnapshot(doc(db, 'trips', tripId), (snap) => {
    cb(snap.exists() ? { id: snap.id, ...snap.data() } : null);
  });
}

export function subscribePrivateTrip(tripId, userId, cb) {
  if (!isFirebaseConfigured) {
    const push = () => cb(readDemoPriv(tripId, userId));
    demoListeners.add(push);
    push();
    return () => demoListeners.delete(push);
  }
  const ref = doc(db, 'trips', tripId, 'private', userId);
  return onSnapshot(ref, (snap) => {
    if (snap.exists()) cb(snap.data());
    else cb({ budgetCapMYR: 1000, expenses: [], packing: [] });
  });
}

export async function createTrip(user, { title, destination, start, end, localCurrency }) {
  const tripId = uid();
  const inviteCode = makeInviteCode(destination || title);
  const member = {
    uid: user.uid,
    name: user.displayName || user.email?.split('@')[0] || 'Traveller',
    photoURL: user.photoURL || '',
  };
  const tripDoc = {
    id: tripId,
    title: title.trim(),
    destination: destination.trim(),
    start,
    end,
    localCurrency: localCurrency || 'MYR',
    inviteCode,
    inviteOpen: true,
    hostId: user.uid,
    memberIds: [user.uid],
    members: [member],
    plans: [],
    groupExpenses: [],
    packingShared: [
      { id: uid(), text: 'Universal Extension Plug', ownerName: member.name, done: false },
      { id: uid(), text: 'First Aid & Basic Medicine', ownerName: member.name, done: false },
    ],
    docs: [],
    createdAt: Date.now(),
  };

  const initPriv = {
    budgetCapMYR: 1000,
    expenses: [],
    packing: [
      { id: uid(), text: 'Passport / IC', done: false },
      { id: uid(), text: 'Phone Charger & Powerbank', done: false },
    ],
  };

  if (!isFirebaseConfigured) {
    const list = readDemoTrips();
    list.unshift(tripDoc);
    writeDemoTrips(list);
    writeDemoPriv(tripId, user.uid, initPriv);
    return tripId;
  }

  await setDoc(doc(db, 'trips', tripId), tripDoc);
  await setDoc(doc(db, 'trips', tripId, 'private', user.uid), initPriv);
  return tripId;
}

export async function joinTripByCode(user, rawCode) {
  const code = rawCode.trim().toUpperCase();
  if (!code) throw new Error('Sila masukkan kod trip.');

  const member = {
    uid: user.uid,
    name: user.displayName || user.email?.split('@')[0] || 'Traveller',
    photoURL: user.photoURL || '',
  };

  if (!isFirebaseConfigured) {
    const list = readDemoTrips();
    const trip = list.find((t) => t.inviteCode === code && t.inviteOpen);
    if (!trip) throw new Error('Kod trip tidak dijumpai atau jemputan telah ditutup.');
    if (!trip.memberIds.includes(user.uid)) {
      trip.memberIds.push(user.uid);
      trip.members.push(member);
      writeDemoTrips(list);
    }
    return trip.id;
  }

  const q = query(
    collection(db, 'trips'),
    where('inviteCode', '==', code),
    where('inviteOpen', '==', true)
  );
  const snap = await getDocs(q);
  if (snap.empty) {
    throw new Error('Kod trip tidak dijumpai atau jemputan telah ditutup oleh host.');
  }

  const found = snap.docs[0];
  const data = found.data();
  if (!data.memberIds.includes(user.uid)) {
    await updateDoc(doc(db, 'trips', found.id), {
      memberIds: arrayUnion(user.uid),
      members: arrayUnion(member),
    });
    await setDoc(
      doc(db, 'trips', found.id, 'private', user.uid),
      {
        budgetCapMYR: 1000,
        expenses: [],
        packing: [{ id: uid(), text: 'Passport / IC', done: false }],
      },
      { merge: true }
    );
  }
  return found.id;
}

export async function updateTrip(tripId, patch) {
  if (!isFirebaseConfigured) {
    const list = readDemoTrips();
    const idx = list.findIndex((t) => t.id === tripId);
    if (idx !== -1) {
      list[idx] = { ...list[idx], ...patch };
      writeDemoTrips(list);
    }
    return;
  }
  await updateDoc(doc(db, 'trips', tripId), patch);
}

export async function updatePrivateTrip(tripId, userId, patch) {
  if (!isFirebaseConfigured) {
    const cur = readDemoPriv(tripId, userId);
    writeDemoPriv(tripId, userId, { ...cur, ...patch });
    return;
  }
  await setDoc(doc(db, 'trips', tripId, 'private', userId), patch, { merge: true });
}

export async function deleteTrip(tripId) {
  if (!isFirebaseConfigured) {
    writeDemoTrips(readDemoTrips().filter((t) => t.id !== tripId));
    return;
  }
  await deleteDoc(doc(db, 'trips', tripId));
}
