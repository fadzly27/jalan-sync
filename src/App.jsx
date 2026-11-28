import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useStore } from './store.jsx';
import { Toaster, toast } from './ui.jsx';
import SignIn from './screens/SignIn.jsx';
import Home from './screens/Home.jsx';
import Settings from './screens/Settings.jsx';
import Trip from './screens/Trip.jsx';

const NavCtx = createContext(null);
export const useNav = () => useContext(NavCtx);

function useTheme(appearance) {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = appearance === 'dark' || (appearance === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#000000' : '#C81E63'));
    };
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, [appearance]);
}

export default function App() {
  const { user, authReady, ready, settings, joinTripByCode } = useStore();
  const [stack, setStack] = useState([{ name: 'home' }]);
  const [dir, setDir] = useState('none');
  const [pendingCode, setPendingCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('join') || '').trim().toUpperCase();
  });

  useTheme(settings.appearance);

  const push = useCallback((screen) => {
    setDir('push');
    setStack((s) => [...s, screen]);
    history.pushState({ depth: Date.now() }, '');
  }, []);
  const pop = useCallback(() => {
    if (history.state?.depth) history.back();
    else { setDir('pop'); setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)); }
  }, []);
  const replaceTop = useCallback((patch) => setStack((s) => [...s.slice(0, -1), { ...s[s.length - 1], ...patch }]), []);

  useEffect(() => {
    const onPop = () => { setDir('pop'); setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Auto-join trip from ?join=CODE link after Google Sign-In
  useEffect(() => {
    if (!user || !pendingCode) return;
    let cancelled = false;
    (async () => {
      try {
        const id = await joinTripByCode(pendingCode);
        if (cancelled) return;
        toast(`Joined trip ${pendingCode}`);
        push({ name: 'trip', id, tab: 'overview' });
      } catch (e) {
        if (!cancelled) toast(e?.message || 'Invalid trip code');
      } finally {
        if (!cancelled) {
          setPendingCode('');
          const clean = window.location.origin + window.location.pathname;
          window.history.replaceState({}, '', clean);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [user, pendingCode, joinTripByCode, push]);

  useEffect(() => { window.scrollTo(0, 0); }, [stack.length]);

  if (!ready || !authReady) return <div className="min-h-full bg-bg" />;
  if (!user) return <SignIn pendingCode={pendingCode} />;

  const top = stack[stack.length - 1];
  const key = `${stack.length}-${top.name}-${top.id || ''}`;
  const anim = dir === 'push' ? 'anim-push' : dir === 'pop' ? 'anim-pop' : '';

  return (
    <NavCtx.Provider value={{ push, pop, replaceTop, top }}>
      <div key={key} className={`min-h-full bg-bg ${anim}`}>
        {top.name === 'home' && <Home />}
        {top.name === 'settings' && <Settings />}
        {top.name === 'trip' && <Trip id={top.id} tab={top.tab || 'overview'} />}
      </div>
      <Toaster />
    </NavCtx.Provider>
  );
}
