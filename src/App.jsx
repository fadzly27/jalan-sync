import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured, signOutUser } from './firebase';
import { joinTripByCode } from './lib/tripsApi';
import SignIn from './screens/SignIn';
import TripsHome from './screens/TripsHome';
import TripView from './screens/TripView';

export default function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [activeTripId, setActiveTripId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [dark, setDark] = useState(() => localStorage.getItem('jalan_sync_dark') === '1');

  const [pendingCode, setPendingCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('join') || '').trim().toUpperCase();
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('jalan_sync_dark', dark ? '1' : '0');
  }, [dark]);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(window.__jToast);
    window.__jToast = setTimeout(() => setToastMsg(''), 2600);
  };

  // Auto-join trip jika datang dari link ?join=CODE selepas login Google
  useEffect(() => {
    if (!user || !pendingCode) return;
    let cancelled = false;
    (async () => {
      try {
        const id = await joinTripByCode(user, pendingCode);
        if (cancelled) return;
        setActiveTripId(id);
        showToast(`Berjaya sertai trip ${pendingCode}!`);
      } catch (err) {
        if (!cancelled) showToast(err?.message || 'Kod jemputan tidak sah.');
      } finally {
        if (!cancelled) {
          setPendingCode('');
          const cleanUrl = window.location.origin + window.location.pathname;
          window.history.replaceState({}, '', cleanUrl);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, pendingCode]);

  const handleDemoSignIn = () => {
    setUser({
      uid: 'demo_fadzly',
      displayName: 'Fadzly',
      email: 'demo@jalan-sync.local',
      photoURL: '',
    });
  };

  const handleSignOut = async () => {
    if (isFirebaseConfigured) await signOutUser();
    setUser(null);
    setActiveTripId(null);
  };

  return (
    <div className="min-h-full bg-bg text-label">
      {toastMsg && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#1C1C1E] text-white text-xs font-semibold shadow-lg">
          {toastMsg}
        </div>
      )}

      {!authReady ? (
        <div className="min-h-full flex items-center justify-center text-sm text-tertiary">
          Loading Jalan Sync…
        </div>
      ) : !user ? (
        <SignIn pendingCode={pendingCode} onDemoSignIn={handleDemoSignIn} />
      ) : activeTripId ? (
        <TripView
          tripId={activeTripId}
          user={user}
          onBack={() => setActiveTripId(null)}
          onToast={showToast}
        />
      ) : (
        <TripsHome
          user={user}
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          onSignOut={handleSignOut}
          onOpenTrip={(id) => setActiveTripId(id)}
          onToast={showToast}
        />
      )}
    </div>
  );
}
