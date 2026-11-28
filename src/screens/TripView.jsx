import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  Circle,
  Copy,
  FileText,
  LayoutGrid,
  Lock,
  Luggage,
  MapPin,
  Plus,
  Share2,
  Trash2,
  Unlock,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { AvatarStack, BottomSheet, ProgressRing, Segmented, cx } from '../components/UI';
import {
  CURRENCIES,
  PLAN_CATS,
  computeSettlements,
  daysUntil,
  fmtMoney,
  fmtRange,
  fmtShortDate,
  getTripDays,
  toMYR,
  uid,
} from '../lib/helpers';
import {
  deleteTrip,
  subscribePrivateTrip,
  subscribeTrip,
  updatePrivateTrip,
  updateTrip,
} from '../lib/tripsApi';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'itinerary', label: 'Itinerary', icon: CalendarDays },
  { id: 'packing', label: 'Packing', icon: Luggage },
  { id: 'docs', label: 'Docs', icon: FileText },
  { id: 'budget', label: 'Budget', icon: Wallet },
];

export default function TripView({ tripId, user, onBack, onToast }) {
  const [trip, setTrip] = useState(null);
  const [priv, setPriv] = useState({ budgetCapMYR: 1000, expenses: [], packing: [] });
  const [tab, setTab] = useState('overview');

  const days = useMemo(() => (trip ? getTripDays(trip.start, trip.end) : []), [trip?.start, trip?.end]);
  const [selectedDay, setSelectedDay] = useState('');

  const [budgetSeg, setBudgetSeg] = useState('mine');
  const [dispCur, setDispCur] = useState('MYR');
  const [packSeg, setPackSeg] = useState('shared');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [expOpen, setExpOpen] = useState(null); // 'mine' | 'group'
  const [docOpen, setDocOpen] = useState(false);
  const [packText, setPackText] = useState('');

  // Form states
  const [pTime, setPTime] = useState('10:00');
  const [pTitle, setPTitle] = useState('');
  const [pPlace, setPPlace] = useState('');
  const [pCat, setPCat] = useState('Sight');

  const [eTitle, setETitle] = useState('');
  const [eAmt, setEAmt] = useState('');
  const [eCur, setECur] = useState('MYR');
  const [eCat, setECat] = useState('Food');

  const [dType, setDType] = useState('Flight');
  const [dTitle, setDTitle] = useState('');
  const [dRef, setDRef] = useState('');
  const [dNotes, setDNotes] = useState('');

  useEffect(() => {
    const unsub1 = subscribeTrip(tripId, setTrip);
    const unsub2 = subscribePrivateTrip(tripId, user.uid, setPriv);
    return () => {
      unsub1();
      unsub2();
    };
  }, [tripId, user.uid]);

  useEffect(() => {
    if (days.length && (!selectedDay || !days.includes(selectedDay))) {
      setSelectedDay(days[0]);
    }
  }, [days, selectedDay]);

  useEffect(() => {
    if (trip?.localCurrency) setECur(trip.localCurrency);
  }, [trip?.localCurrency]);

  if (!trip) {
    return (
      <div className="max-w-[560px] mx-auto px-4 pt-safe py-10 text-center space-y-3">
        <p className="text-tertiary">Loading trip…</p>
        <button type="button" onClick={onBack} className="text-accent font-semibold">
          Back to Trips
        </button>
      </div>
    );
  }

  const userName = user.displayName || user.email?.split('@')[0] || 'You';
  const isHost = trip.hostId === user.uid;
  const st = daysUntil(trip.start, trip.end);
  const range = fmtRange(trip.start, trip.end);
  const curList = trip.localCurrency && trip.localCurrency !== 'MYR' ? ['MYR', trip.localCurrency] : ['MYR'];

  const myPersonalSpent = (priv.expenses || []).reduce((s, e) => s + Number(e.amountMYR || 0), 0);
  const myGroupShare = (trip.groupExpenses || []).reduce((s, e) => {
    const split = e.splitIds?.length ? e.splitIds : trip.memberIds;
    return split.includes(user.uid) ? s + Number(e.amountMYR || 0) / split.length : s;
  }, 0);
  const totalGroupSpent = (trip.groupExpenses || []).reduce((s, e) => s + Number(e.amountMYR || 0), 0);

  const sharedPack = trip.packingShared || [];
  const minePack = priv.packing || [];
  const totalPack = sharedPack.length + minePack.length;
  const donePack = sharedPack.filter((x) => x.done).length + minePack.filter((x) => x.done).length;
  const readyPct = totalPack ? Math.round((donePack / totalPack) * 100) : 0;

  const settlements = computeSettlements(trip.members, trip.groupExpenses);

  const inviteLink = `${window.location.origin}${window.location.pathname}?join=${trip.inviteCode}`;

  const copyText = async (txt, msg) => {
    try {
      await navigator.clipboard.writeText(txt);
      onToast(msg);
    } catch {
      onToast(txt);
    }
  };

  const addPlan = async (e) => {
    e.preventDefault();
    if (!pTitle.trim()) return;
    const next = [
      ...(trip.plans || []),
      {
        id: uid(),
        date: selectedDay || days[0],
        time: pTime,
        title: pTitle.trim(),
        place: pPlace.trim(),
        cat: pCat,
        addedBy: userName,
      },
    ];
    await updateTrip(trip.id, { plans: next });
    setPTitle('');
    setPPlace('');
    setPlanOpen(false);
    onToast('Aktiviti ditambah & disync!');
  };

  const removePlan = async (id) => {
    await updateTrip(trip.id, { plans: (trip.plans || []).filter((p) => p.id !== id) });
  };

  const addExpense = async (e) => {
    e.preventDefault();
    const num = parseFloat(eAmt);
    if (!eTitle.trim() || !num || num <= 0) return;
    const amountMYR = toMYR(num, eCur);
    const origText = `${CURRENCIES[eCur]?.symbol || ''}${num}`;

    if (expOpen === 'group') {
      const next = [
        {
          id: uid(),
          title: eTitle.trim(),
          cat: eCat,
          amountMYR,
          origText,
          paidByUid: user.uid,
          paidByName: userName,
          splitIds: trip.memberIds,
          createdAt: Date.now(),
        },
        ...(trip.groupExpenses || []),
      ];
      await updateTrip(trip.id, { groupExpenses: next });
      setBudgetSeg('group');
    } else {
      const next = [
        {
          id: uid(),
          title: eTitle.trim(),
          cat: eCat,
          amountMYR,
          origText,
          createdAt: Date.now(),
        },
        ...(priv.expenses || []),
      ];
      await updatePrivateTrip(trip.id, user.uid, { expenses: next });
      setBudgetSeg('mine');
    }
    setETitle('');
    setEAmt('');
    setExpOpen(null);
    onToast('Perbelanjaan disimpan!');
  };

  const addPackItem = async (e) => {
    e.preventDefault();
    if (!packText.trim()) return;
    if (packSeg === 'shared') {
      const next = [...sharedPack, { id: uid(), text: packText.trim(), ownerName: userName, done: false }];
      await updateTrip(trip.id, { packingShared: next });
    } else {
      const next = [...minePack, { id: uid(), text: packText.trim(), done: false }];
      await updatePrivateTrip(trip.id, user.uid, { packing: next });
    }
    setPackText('');
  };

  const togglePack = async (id) => {
    if (packSeg === 'shared') {
      const next = sharedPack.map((x) => (x.id === id ? { ...x, done: !x.done } : x));
      await updateTrip(trip.id, { packingShared: next });
    } else {
      const next = minePack.map((x) => (x.id === id ? { ...x, done: !x.done } : x));
      await updatePrivateTrip(trip.id, user.uid, { packing: next });
    }
  };

  const addDoc = async (e) => {
    e.preventDefault();
    if (!dTitle.trim()) return;
    const next = [
      ...(trip.docs || []),
      { id: uid(), type: dType, title: dTitle.trim(), ref: dRef.trim(), notes: dNotes.trim(), addedBy: userName },
    ];
    await updateTrip(trip.id, { docs: next });
    setDTitle('');
    setDRef('');
    setDNotes('');
    setDocOpen(false);
    onToast('Info tempahan ditambah!');
  };

  const shareSettlementWhatsApp = () => {
    const lines = [`*${trip.title} — Settlement Summary*`];
    if (!settlements.length) lines.push('Semua hutang selesai! 🎉');
    else settlements.forEach((s) => lines.push(`• ${s.fromName} → ${s.toName}: ${fmtMoney(s.amountMYR, 'MYR')}`));
    copyText(lines.join('\n'), 'Ringkasan hutang disalin untuk WhatsApp!');
  };

  const dayPlans = (trip.plans || [])
    .filter((p) => p.date === selectedDay)
    .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

  return (
    <div className="min-h-full pb-tabbar">
      {/* Top iOS NavBar */}
      <header className="sticky top-0 z-30 blurbar border-b hairline pt-safe">
        <div className="max-w-[560px] mx-auto h-12 px-3 flex items-center justify-between gap-2">
          <button type="button" onClick={onBack} className="press flex items-center text-accent text-[16px] font-medium">
            <ChevronLeft size={24} className="-ml-1" /> Trips
          </button>
          <div className="text-[16px] font-semibold truncate">{trip.title}</div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="press h-8 px-2.5 rounded-full bg-accent-soft text-accent-ink text-xs font-semibold flex items-center gap-1"
            >
              <UserPlus size={14} /> Invite
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[560px] mx-auto px-4 pt-3 space-y-4">
        {/* OVERVIEW TAB */}
        {tab === 'overview' && (
          <>
            <div className="rounded-card p-4 text-white bg-hero shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-hero-sub truncate">
                  {trip.destination}
                </span>
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-white/20 text-white"
                >
                  ● Live · {trip.inviteCode}
                </button>
              </div>
              <div className="text-[14px] text-hero-sub mt-0.5">
                {range.text} · {range.nights} nights · {trip.members?.length || 1} travellers
              </div>
              <div className="flex items-end justify-between gap-3 mt-6">
                <div>
                  {st.phase === 'upcoming' && (
                    <>
                      <div className="text-[48px] font-bold leading-none tabular-nums tracking-tight">{st.days}</div>
                      <div className="text-[16px] font-semibold mt-1">{st.days === 1 ? 'day to go' : 'days to go'}</div>
                    </>
                  )}
                  {st.phase === 'ongoing' && (
                    <>
                      <div className="text-[48px] font-bold leading-none tabular-nums">Day {st.day}</div>
                      <div className="text-[16px] font-semibold mt-1">of {st.total}</div>
                    </>
                  )}
                  {st.phase === 'past' && (
                    <>
                      <div className="text-[32px] font-bold leading-none">Completed</div>
                      <div className="text-[15px] font-semibold mt-1">{st.days} days ago</div>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="text-right">
                    <div className="text-xs font-semibold uppercase tracking-wide">Trip ready</div>
                    <div className="text-xs text-hero-sub">Shared + yours</div>
                  </div>
                  <ProgressRing pct={readyPct} size={62} stroke={6} />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => setTab('itinerary')} className="press bg-card rounded-card p-3.5 text-left min-h-[94px] flex flex-col justify-between">
                <span className="h-8 w-8 rounded-[9px] bg-accent text-white flex items-center justify-center"><CalendarDays size={18} /></span>
                <div className="mt-3">
                  <div className="text-[15px] font-semibold">Itinerary</div>
                  <div className="text-[13px] text-tertiary">{(trip.plans || []).length} shared plans</div>
                </div>
              </button>
              <button type="button" onClick={() => setTab('budget')} className="press bg-card rounded-card p-3.5 text-left min-h-[94px] flex flex-col justify-between">
                <span className="h-8 w-8 rounded-[9px] bg-ok text-white flex items-center justify-center"><Wallet size={18} /></span>
                <div className="mt-3">
                  <div className="text-[15px] font-semibold">Budget</div>
                  <div className="text-[13px] text-tertiary tabular-nums">{fmtMoney(myPersonalSpent + myGroupShare, 'MYR')}</div>
                </div>
              </button>
              <button type="button" onClick={() => setTab('packing')} className="press bg-card rounded-card p-3.5 text-left min-h-[94px] flex flex-col justify-between">
                <span className="h-8 w-8 rounded-[9px] bg-blue-600 text-white flex items-center justify-center"><Luggage size={18} /></span>
                <div className="mt-3">
                  <div className="text-[15px] font-semibold">Packing</div>
                  <div className="text-[13px] text-tertiary">{donePack}/{totalPack} packed</div>
                </div>
              </button>
              <button type="button" onClick={() => setTab('docs')} className="press bg-card rounded-card p-3.5 text-left min-h-[94px] flex flex-col justify-between">
                <span className="h-8 w-8 rounded-[9px] bg-violet-600 text-white flex items-center justify-center"><FileText size={18} /></span>
                <div className="mt-3">
                  <div className="text-[15px] font-semibold">Docs</div>
                  <div className="text-[13px] text-tertiary">{(trip.docs || []).length} saved</div>
                </div>
              </button>
            </div>

            <div className="bg-card rounded-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-tertiary">Your Spend ({userName})</span>
                <button type="button" onClick={() => setTab('budget')} className="text-xs font-semibold text-accent">Details</button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-bg">
                  <div className="text-xs text-tertiary">My spending 🔒</div>
                  <div className="text-[16px] font-bold tabular-nums mt-0.5">{fmtMoney(myPersonalSpent, 'MYR')}</div>
                </div>
                <div className="p-3 rounded-2xl bg-bg">
                  <div className="text-xs text-tertiary">Group share 👥</div>
                  <div className="text-[16px] font-bold tabular-nums mt-0.5">{fmtMoney(myGroupShare, 'MYR')}</div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ITINERARY TAB */}
        {tab === 'itinerary' && (
          <>
            <div className="bg-card rounded-card px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <AvatarStack members={trip.members} size={28} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {(trip.members || []).map((m) => m.name).join(', ')}
                  </div>
                  <div className="text-xs text-tertiary">Synced live for all members</div>
                </div>
              </div>
              <button type="button" onClick={() => setPlanOpen(true)} className="press h-8 px-3 rounded-full bg-accent text-white text-xs font-semibold flex items-center gap-1 shrink-0">
                <Plus size={14} /> Add
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5">
              {days.map((d) => {
                const info = fmtShortDate(d);
                const active = d === selectedDay;
                const has = (trip.plans || []).some((p) => p.date === d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelectedDay(d)}
                    className={cx(
                      'press shrink-0 w-[54px] h-[68px] rounded-[14px] flex flex-col items-center justify-center',
                      active ? 'bg-accent text-white' : 'bg-card'
                    )}
                  >
                    <span className={cx('text-[11px] font-medium uppercase', active ? 'text-white/90' : 'text-tertiary')}>
                      {info.dow}
                    </span>
                    <span className="text-[20px] font-semibold leading-tight tabular-nums">{info.day}</span>
                    <span className={cx('h-1.5 w-1.5 rounded-full mt-0.5', has ? (active ? 'bg-white' : 'bg-accent') : 'bg-transparent')} />
                  </button>
                );
              })}
            </div>

            {selectedDay && (
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-tertiary">
                    Day {days.indexOf(selectedDay) + 1}
                  </div>
                  <div className="text-[19px] font-semibold">{fmtShortDate(selectedDay).full}</div>
                </div>
              </div>
            )}

            {dayPlans.length === 0 ? (
              <div className="bg-card rounded-card p-8 text-center text-sm text-tertiary">
                Nothing planned yet for this day — tap <strong>+ Add</strong> above.
              </div>
            ) : (
              <div className="relative space-y-2.5 pt-1">
                <div className="absolute left-[50px] top-4 bottom-4 w-px bg-sep/70" />
                {dayPlans.map((p) => {
                  const meta = PLAN_CATS[p.cat] || PLAN_CATS.Sight;
                  return (
                    <div key={p.id} className="relative flex items-start gap-2.5">
                      <div className="w-[40px] shrink-0 text-right pt-3 text-xs font-semibold tabular-nums">
                        {p.time || '–'}
                      </div>
                      <div className="w-[14px] shrink-0 flex justify-center pt-[16px]">
                        <span className="h-3 w-3 rounded-full ring-4 ring-bg" style={{ background: meta.color }} />
                      </div>
                      <div className="flex-1 min-w-0 bg-card rounded-[16px] p-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-[16px] font-semibold leading-snug">{p.title}</div>
                          <button type="button" onClick={() => removePlan(p.id)} className="text-tertiary hover:text-danger p-1">
                            <Trash2 size={14} />
                          </button>
                        </div>
                        {p.place && (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.place)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-accent flex items-center gap-1 truncate"
                          >
                            <MapPin size={12} /> {p.place} ↗
                          </a>
                        )}
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: meta.color + '1F', color: meta.color }}>
                            {meta.label}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-bg text-tertiary">
                            by {p.addedBy}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* PACKING TAB */}
        {tab === 'packing' && (
          <>
            <Segmented
              value={packSeg}
              onChange={setPackSeg}
              options={[
                { value: 'shared', label: 'Shared 👥' },
                { value: 'mine', label: 'My Bag 🔒' },
              ]}
            />
            <form onSubmit={addPackItem} className="flex gap-2">
              <input
                value={packText}
                onChange={(e) => setPackText(e.target.value)}
                placeholder={packSeg === 'shared' ? 'Add shared item (e.g. Extension plug)' : 'Add your personal item'}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none text-[15px]"
              />
              <button type="submit" className="press px-4 rounded-xl bg-accent text-white font-semibold text-sm">
                Add
              </button>
            </form>
            <div className="bg-card rounded-card overflow-hidden">
              {(packSeg === 'shared' ? sharedPack : minePack).map((item, i, arr) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => togglePack(item.id)}
                  className={cx(
                    'w-full text-left px-3.5 py-3 flex items-center justify-between gap-2',
                    i < arr.length - 1 && 'border-b hairline'
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.done ? (
                      <CheckCircle2 size={21} className="text-ok shrink-0" />
                    ) : (
                      <Circle size={21} className="text-tertiary shrink-0" />
                    )}
                    <span className={cx('text-[15px] truncate', item.done && 'line-through text-tertiary')}>
                      {item.text}
                    </span>
                  </div>
                  {packSeg === 'shared' && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-accent-soft text-accent-ink shrink-0">
                      {item.ownerName}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </>
        )}

        {/* DOCS TAB */}
        {tab === 'docs' && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-tertiary">Shared Bookings</span>
              <button type="button" onClick={() => setDocOpen(true)} className="press h-8 px-3 rounded-full bg-accent text-white text-xs font-semibold flex items-center gap-1">
                <Plus size={14} /> Add Booking
              </button>
            </div>
            {(trip.docs || []).length === 0 ? (
              <div className="bg-card rounded-card p-8 text-center text-sm text-tertiary">
                Simpan nombor flight, alamat hotel, atau rujukan tiket di sini supaya semua ahli mudah rujuk.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(trip.docs || []).map((d) => (
                  <div key={d.id} className="bg-card rounded-card p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-accent-soft text-accent-ink">
                        {d.type}
                      </span>
                      {d.ref && <span className="text-xs font-mono font-semibold">Ref: {d.ref}</span>}
                    </div>
                    <div className="text-[16px] font-semibold">{d.title}</div>
                    {d.notes && <div className="text-xs text-tertiary">{d.notes}</div>}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* BUDGET TAB */}
        {tab === 'budget' && (
          <>
            <Segmented
              value={budgetSeg}
              onChange={setBudgetSeg}
              options={[
                { value: 'mine', label: 'My spending' },
                { value: 'group', label: 'Group fund' },
                { value: 'settle', label: 'Settle' },
              ]}
            />

            {curList.length > 1 && budgetSeg !== 'settle' && (
              <Segmented
                value={dispCur}
                onChange={setDispCur}
                options={curList.map((c) => ({ value: c, label: `${CURRENCIES[c].symbol} ${CURRENCIES[c].name}` }))}
              />
            )}

            {budgetSeg === 'mine' && (
              <>
                <div className="rounded-card p-5 bg-[#1C1C1E] text-white space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wide text-[#D1D1D6]">
                        My Spent · Private 🔒
                      </div>
                      <div className="text-[34px] font-bold leading-tight tabular-nums mt-0.5">
                        {fmtMoney(myPersonalSpent, dispCur)}
                      </div>
                      <div className="text-xs text-[#D1D1D6]">
                        of {fmtMoney(priv.budgetCapMYR || 1000, dispCur)} personal budget
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpOpen('mine')}
                      className="press px-3 py-1.5 rounded-full bg-accent text-white text-xs font-semibold"
                    >
                      + Add
                    </button>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-spent"
                      style={{ width: `${Math.min(100, (myPersonalSpent / (priv.budgetCapMYR || 1000)) * 100)}%` }}
                    />
                  </div>
                </div>

                <div className="bg-card rounded-card overflow-hidden">
                  {(priv.expenses || []).length === 0 ? (
                    <div className="p-6 text-center text-sm text-tertiary">Belum ada belanja peribadi.</div>
                  ) : (
                    (priv.expenses || []).map((e, i, arr) => (
                      <div
                        key={e.id}
                        className={cx('px-4 py-3 flex items-center justify-between gap-2', i < arr.length - 1 && 'border-b hairline')}
                      >
                        <div className="min-w-0">
                          <div className="text-[15px] font-medium truncate">{e.title}</div>
                          <div className="text-xs text-tertiary">{e.cat} · {e.origText}</div>
                        </div>
                        <div className="text-[15px] font-semibold tabular-nums shrink-0">
                          {fmtMoney(e.amountMYR, dispCur)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {budgetSeg === 'group' && (
              <>
                <div className="rounded-card p-5 bg-[#1C1C1E] text-white">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wide text-[#D1D1D6]">
                        Group Fund Total 👥
                      </div>
                      <div className="text-[34px] font-bold leading-tight tabular-nums mt-0.5">
                        {fmtMoney(totalGroupSpent, dispCur)}
                      </div>
                      <div className="text-xs text-[#D1D1D6] mt-0.5">
                        Your share: <strong className="text-white">{fmtMoney(myGroupShare, dispCur)}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpOpen('group')}
                      className="press px-3 py-1.5 rounded-full bg-accent text-white text-xs font-semibold"
                    >
                      + Split
                    </button>
                  </div>
                </div>

                <div className="bg-card rounded-card overflow-hidden">
                  {(trip.groupExpenses || []).length === 0 ? (
                    <div className="p-6 text-center text-sm text-tertiary">Belum ada belanja kumpulan.</div>
                  ) : (
                    (trip.groupExpenses || []).map((e, i, arr) => (
                      <div
                        key={e.id}
                        className={cx('px-4 py-3 flex items-center justify-between gap-2', i < arr.length - 1 && 'border-b hairline')}
                      >
                        <div className="min-w-0">
                          <div className="text-[15px] font-medium truncate">{e.title}</div>
                          <div className="text-xs text-tertiary">
                            Paid by <strong className="text-label">{e.paidByName}</strong> · {e.origText} · ÷{(e.splitIds || trip.memberIds).length}
                          </div>
                        </div>
                        <div className="text-[15px] font-semibold tabular-nums shrink-0">
                          {fmtMoney(e.amountMYR, dispCur)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}

            {budgetSeg === 'settle' && (
              <div className="bg-card rounded-card p-4 space-y-3">
                <div>
                  <div className="text-[16px] font-semibold">Auto-Settle Balances</div>
                  <div className="text-xs text-tertiary">Dikira automatik daripada semua belanja Group fund.</div>
                </div>
                {settlements.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-bg text-sm text-ok font-medium text-center">
                    Semua hutang telah selesai! 🎉
                  </div>
                ) : (
                  <div className="space-y-2">
                    {settlements.map((s, idx) => (
                      <div key={idx} className="p-3 rounded-2xl bg-bg flex items-center justify-between text-sm">
                        <span>
                          <strong>{s.fromName}</strong> pays <strong>{s.toName}</strong>
                        </span>
                        <span className="font-bold tabular-nums text-accent">{fmtMoney(s.amountMYR, 'MYR')}</span>
                      </div>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={shareSettlementWhatsApp}
                  className="press w-full py-3 rounded-xl bg-accent text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <Share2 size={16} /> Copy Summary for WhatsApp
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Jalan 5-Tab Bottom Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-40 blurbar border-t hairline pb-safe">
        <div className="max-w-[560px] mx-auto grid grid-cols-5">
          {TABS.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cx(
                  'min-h-[52px] pt-1.5 pb-1 flex flex-col items-center justify-center gap-0.5',
                  active ? 'text-accent' : 'text-tertiary'
                )}
              >
                <t.icon size={22} strokeWidth={active ? 2.1 : 1.6} />
                <span className="text-[11px] font-medium">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* INVITE & ACCESS SHEET */}
      <BottomSheet open={inviteOpen} onClose={() => setInviteOpen(false)} title="Share Trip">
        <div className="bg-card rounded-card p-4 text-center space-y-2">
          <div className="text-xs uppercase tracking-wide text-tertiary font-semibold">Trip Invite Code</div>
          <div className="text-[32px] font-mono font-bold tracking-widest text-accent">{trip.inviteCode}</div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => copyText(trip.inviteCode, 'Kod trip disalin!')}
              className="press flex-1 py-2.5 rounded-xl bg-bg text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              <Copy size={15} /> Copy Code
            </button>
            <button
              type="button"
              onClick={() => copyText(inviteLink, 'Link jemputan trip disalin!')}
              className="press flex-1 py-2.5 rounded-xl bg-accent text-white text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              <Share2 size={15} /> Copy Link
            </button>
          </div>
        </div>

        <div className="bg-card rounded-card p-4 space-y-2.5">
          <div className="text-xs uppercase tracking-wide text-tertiary font-semibold">
            Members ({trip.members?.length || 1})
          </div>
          {(trip.members || []).map((m) => (
            <div key={m.uid} className="flex items-center justify-between text-sm">
              <span>{m.name}</span>
              {m.uid === trip.hostId && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-accent-soft text-accent-ink font-semibold">Host</span>
              )}
            </div>
          ))}
        </div>

        {isHost && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={async () => {
                await updateTrip(trip.id, { inviteOpen: !trip.inviteOpen });
                onToast(trip.inviteOpen ? 'Jemputan dikunci.' : 'Jemputan dibuka semula.');
              }}
              className="press w-full py-3 rounded-xl bg-card text-sm font-semibold flex items-center justify-center gap-2"
            >
              {trip.inviteOpen ? <Lock size={16} /> : <Unlock size={16} />}
              {trip.inviteOpen ? 'Lock Invite Code (Stop New Joins)' : 'Re-open Invite Code'}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm('Padam trip ini untuk semua ahli?')) return;
                await deleteTrip(trip.id);
                setInviteOpen(false);
                onBack();
              }}
              className="press w-full py-3 rounded-xl bg-danger/10 text-danger text-sm font-semibold"
            >
              Delete Trip
            </button>
          </div>
        )}
      </BottomSheet>

      {/* ADD PLAN SHEET */}
      <BottomSheet open={planOpen} onClose={() => setPlanOpen(false)} title="New Plan">
        <form onSubmit={addPlan} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <input type="time" value={pTime} onChange={(e) => setPTime(e.target.value)} className="px-3 py-2.5 rounded-xl bg-card border hairline outline-none" />
            <select value={pCat} onChange={(e) => setPCat(e.target.value)} className="px-3 py-2.5 rounded-xl bg-card border hairline outline-none">
              {Object.keys(PLAN_CATS).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <input required value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Activity title" className="w-full px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none" />
          <input value={pPlace} onChange={(e) => setPPlace(e.target.value)} placeholder="Location (for Google Maps)" className="w-full px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none" />
          <button type="submit" className="press w-full py-3.5 rounded-2xl bg-accent text-white font-semibold">Save Plan</button>
        </form>
      </BottomSheet>

      {/* ADD EXPENSE SHEET */}
      <BottomSheet open={Boolean(expOpen)} onClose={() => setExpOpen(null)} title={expOpen === 'group' ? 'Add Group Expense' : 'Add Personal Expense'}>
        <form onSubmit={addExpense} className="space-y-3">
          <input required value={eTitle} onChange={(e) => setETitle(e.target.value)} placeholder="What did you pay for?" className="w-full px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none" />
          <div className="grid grid-cols-2 gap-2.5">
            <input required type="number" step="0.01" value={eAmt} onChange={(e) => setEAmt(e.target.value)} placeholder="Amount" className="px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none" />
            <select value={eCur} onChange={(e) => setECur(e.target.value)} className="px-3 py-2.5 rounded-xl bg-card border hairline outline-none">
              {Object.entries(CURRENCIES).map(([code, info]) => (
                <option key={code} value={code}>{info.symbol} {code}</option>
              ))}
            </select>
          </div>
          <select value={eCat} onChange={(e) => setECat(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-card border hairline outline-none">
            {Object.keys(PLAN_CATS).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <p className="text-xs text-tertiary">
            {expOpen === 'group'
              ? `Paid by ${userName} · Split equally among ${trip.members?.length || 1} members.`
              : `Saved privately under your Google account (${userName}).`}
          </p>
          <button type="submit" className="press w-full py-3.5 rounded-2xl bg-accent text-white font-semibold">Save Expense</button>
        </form>
      </BottomSheet>

      {/* ADD DOC SHEET */}
      <BottomSheet open={docOpen} onClose={() => setDocOpen(false)} title="Add Booking">
        <form onSubmit={addDoc} className="space-y-3">
          <select value={dType} onChange={(e) => setDType(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-card border hairline outline-none">
            <option value="Flight">Flight</option>
            <option value="Hotel">Hotel</option>
            <option value="Ticket">Ticket</option>
            <option value="Transport">Transport</option>
          </select>
          <input required value={dTitle} onChange={(e) => setDTitle(e.target.value)} placeholder="Title (e.g. AirAsia AK882)" className="w-full px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none" />
          <input value={dRef} onChange={(e) => setDRef(e.target.value)} placeholder="Booking reference (optional)" className="w-full px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none font-mono" />
          <textarea value={dNotes} onChange={(e) => setDNotes(e.target.value)} placeholder="Notes (time, address, check-in)" rows={2} className="w-full px-3.5 py-2.5 rounded-xl bg-card border hairline outline-none" />
          <button type="submit" className="press w-full py-3.5 rounded-2xl bg-accent text-white font-semibold">Save Booking</button>
        </form>
      </BottomSheet>
    </div>
  );
}
