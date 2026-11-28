import React, { useEffect, useState } from 'react';
import { ChevronRight, KeyRound, LogOut, Moon, Plus, Share2, Sun } from 'lucide-react';
import { Avatar, AvatarStack, BottomSheet } from '../components/UI';
import { CURRENCIES, daysUntil, fmtRange } from '../lib/helpers';
import { createTrip, joinTripByCode, subscribeUserTrips } from '../lib/tripsApi';

export default function TripsHome({ user, dark, onToggleDark, onSignOut, onOpenTrip, onToast }) {
  const [trips, setTrips] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [start, setStart] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [end, setEnd] = useState(() => new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10));
  const [localCurrency, setLocalCurrency] = useState('THB');

  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return subscribeUserTrips(user.uid, setTrips);
  }, [user.uid]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const id = await createTrip(user, {
        title,
        destination: destination || title,
        start,
        end: end < start ? start : end,
        localCurrency,
      });
      setCreateOpen(false);
      setTitle('');
      setDestination('');
      onToast('Trip dicipta!');
      onOpenTrip(id);
    } catch (err) {
      onToast(err?.message || 'Gagal cipta trip');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setBusy(true);
    try {
      const id = await joinTripByCode(user, joinCode);
      setJoinOpen(false);
      setJoinCode('');
      onToast('Berjaya sertai trip!');
      onOpenTrip(id);
    } catch (err) {
      onToast(err?.message || 'Kod trip tidak sah');
    } finally {
      setBusy(false);
    }
  };

  const shareAppOnly = async () => {
    const cleanUrl = window.location.origin + window.location.pathname;
    try {
      await navigator.clipboard.writeText(cleanUrl);
      onToast('Link app disalin (tanpa trip anda)!');
    } catch {
      onToast(cleanUrl);
    }
  };

  return (
    <div className="max-w-[560px] mx-auto px-4 pt-safe pb-12 space-y-5">
      {/* Header */}
      <div className="pt-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[32px] font-bold tracking-tight leading-tight">Trips</h1>
          <p className="text-[13px] text-tertiary">Hi, {user.displayName || user.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={shareAppOnly}
            className="press h-10 px-3 rounded-full bg-card flex items-center gap-1.5 text-xs font-semibold text-accent"
            title="Kongsi link app sahaja (tanpa trip anda)"
          >
            <Share2 size={15} /> Share App
          </button>
          <button
            type="button"
            onClick={onToggleDark}
            className="press h-10 w-10 rounded-full bg-card flex items-center justify-center text-tertiary"
            aria-label="Toggle theme"
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="press h-10 w-10 rounded-full bg-card flex items-center justify-center text-tertiary"
            title="Log keluar"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>

      {/* Primary Action Buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="press py-3.5 px-4 rounded-card bg-accent text-white font-semibold text-[15px] flex items-center justify-center gap-2 shadow-sm"
        >
          <Plus size={18} strokeWidth={2.5} /> New Trip
        </button>
        <button
          type="button"
          onClick={() => setJoinOpen(true)}
          className="press py-3.5 px-4 rounded-card bg-card text-accent font-semibold text-[15px] flex items-center justify-center gap-2"
        >
          <KeyRound size={17} /> Join Code
        </button>
      </div>

      {/* Trips List */}
      {trips.length === 0 ? (
        <div className="bg-card rounded-card p-8 text-center space-y-2">
          <div className="text-[17px] font-semibold">Tiada trip lagi</div>
          <p className="text-[14px] text-tertiary">
            Tekan <strong>New Trip</strong> untuk mula merancang, atau tekan <strong>Join Code</strong> untuk sertai trip kawan anda.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {trips.map((t) => {
            const r = fmtRange(t.start, t.end);
            const st = daysUntil(t.start, t.end);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onOpenTrip(t.id)}
                className="press w-full text-left bg-card rounded-card p-4 space-y-3 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold uppercase tracking-wide text-accent truncate">
                      {t.destination}
                    </div>
                    <div className="text-[20px] font-bold leading-snug truncate">{t.title}</div>
                    <div className="text-[13px] text-tertiary mt-0.5">
                      {r.text} · {r.nights} nights
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full bg-accent-soft text-accent-ink">
                      {st.phase === 'upcoming'
                        ? `${st.days}d to go`
                        : st.phase === 'ongoing'
                        ? `Day ${st.day}/${st.total}`
                        : 'Done'}
                    </span>
                  </div>
                </div>
                <div className="pt-2.5 border-t hairline flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AvatarStack members={t.members} size={26} />
                    <span className="text-xs text-tertiary">
                      {t.members?.length || 1} traveller{(t.members?.length || 1) > 1 ? 's' : ''} · Code{' '}
                      <strong className="font-mono text-label">{t.inviteCode}</strong>
                    </span>
                  </div>
                  <ChevronRight size={18} className="text-tertiary" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* User Account Footer */}
      <div className="bg-card rounded-card p-3.5 flex items-center gap-3">
        <Avatar
          member={{ uid: user.uid, name: user.displayName || user.email, photoURL: user.photoURL }}
          size={36}
        />
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold truncate">{user.displayName || 'Demo User'}</div>
          <div className="text-xs text-tertiary truncate">{user.email || 'Local Demo Mode'}</div>
        </div>
      </div>

      {/* Create Trip Sheet */}
      <BottomSheet open={createOpen} onClose={() => setCreateOpen(false)} title="New Trip">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold uppercase text-tertiary mb-1">Trip Name</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Bangkok 4D3N"
              className="w-full px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-tertiary mb-1">Destination</label>
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Bangkok, Thailand"
              className="w-full px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold uppercase text-tertiary mb-1">Start</label>
              <input
                type="date"
                required
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-card border hairline outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-tertiary mb-1">End</label>
              <input
                type="date"
                required
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-card border hairline outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-tertiary mb-1">Trip Currency</label>
            <select
              value={localCurrency}
              onChange={(e) => setLocalCurrency(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-card border hairline outline-none"
            >
              {Object.entries(CURRENCIES).map(([code, info]) => (
                <option key={code} value={code}>
                  {code} ({info.symbol} {info.name})
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="press w-full py-3.5 rounded-2xl bg-accent text-white font-semibold text-[16px]"
          >
            {busy ? 'Creating…' : 'Create Trip'}
          </button>
        </form>
      </BottomSheet>

      {/* Join Trip Sheet */}
      <BottomSheet open={joinOpen} onClose={() => setJoinOpen(false)} title="Join a Trip">
        <form onSubmit={handleJoin} className="space-y-3">
          <p className="text-[14px] text-tertiary">
            Masukkan kod trip (contoh <span className="font-mono font-semibold text-label">BKK4829</span>) yang dikongsi oleh host trip.
          </p>
          <input
            required
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="TRIP CODE"
            className="w-full px-4 py-3 rounded-xl bg-card border hairline outline-none font-mono text-center text-[20px] tracking-widest uppercase"
          />
          <button
            type="submit"
            disabled={busy}
            className="press w-full py-3.5 rounded-2xl bg-accent text-white font-semibold text-[16px]"
          >
            {busy ? 'Joining…' : 'Join Trip'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
