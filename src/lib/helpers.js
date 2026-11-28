export const CURRENCIES = {
  MYR: { symbol: 'RM', name: 'Ringgit', rateFromMYR: 1 },
  THB: { symbol: '฿', name: 'Baht', rateFromMYR: 7.69 },
  JPY: { symbol: '¥', name: 'Yen', rateFromMYR: 34.5 },
  IDR: { symbol: 'Rp', name: 'Rupiah', rateFromMYR: 3580 },
  SGD: { symbol: 'S$', name: 'SGD', rateFromMYR: 0.30 },
  KRW: { symbol: '₩', name: 'Won', rateFromMYR: 315 },
  USD: { symbol: '$', name: 'USD', rateFromMYR: 0.22 },
};

export const PLAN_CATS = {
  Food: { label: 'Food', color: '#EA580C' },
  Sight: { label: 'Sight', color: '#C81E63' },
  Transport: { label: 'Transport', color: '#2563EB' },
  Hotel: { label: 'Hotel', color: '#7C3AED' },
  Shopping: { label: 'Shopping', color: '#DB2777' },
};

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function makeInviteCode(prefix = 'JLN') {
  const clean = prefix.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'JLN';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 4; i++) rand += chars[Math.floor(Math.random() * chars.length)];
  return clean + rand;
}

export function fmtMoney(myr, code = 'MYR', customRate = null) {
  const c = CURRENCIES[code] || CURRENCIES.MYR;
  const rate = customRate && code !== 'MYR' ? customRate : c.rateFromMYR;
  const val = myr * rate;
  if (code === 'MYR' || code === 'SGD' || code === 'USD') {
    return `${c.symbol} ${val.toFixed(2)}`;
  }
  return `${c.symbol} ${Math.round(val).toLocaleString('en-US')}`;
}

export function toMYR(amount, code = 'MYR', customRate = null) {
  const c = CURRENCIES[code] || CURRENCIES.MYR;
  const rate = customRate && code !== 'MYR' ? customRate : c.rateFromMYR;
  return Number(amount) / rate;
}

export function getTripDays(startISO, endISO) {
  if (!startISO || !endISO) return [];
  const days = [];
  const cur = new Date(startISO + 'T00:00:00');
  const end = new Date(endISO + 'T00:00:00');
  let guard = 0;
  while (cur <= end && guard < 31) {
    days.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return days;
}

export function fmtShortDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  return {
    dow: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
    day: d.getDate(),
    full: d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }),
  };
}

export function fmtRange(startISO, endISO) {
  const s = new Date(startISO + 'T00:00:00');
  const e = new Date(endISO + 'T00:00:00');
  const nights = Math.max(0, Math.round((e - s) / 86400000));
  const sTxt = s.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  const eTxt = e.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  return { text: `${sTxt} – ${eTxt}`, nights };
}

export function daysUntil(startISO, endISO) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const s = new Date(startISO + 'T00:00:00');
  const e = new Date(endISO + 'T00:00:00');
  if (today < s) return { phase: 'upcoming', days: Math.round((s - today) / 86400000) };
  if (today <= e) return { phase: 'ongoing', day: Math.round((today - s) / 86400000) + 1, total: Math.round((e - s) / 86400000) + 1 };
  return { phase: 'past', days: Math.round((today - e) / 86400000) };
}

export function computeSettlements(members, groupExpenses) {
  const net = {};
  const names = {};
  (members || []).forEach((m) => {
    net[m.uid] = 0;
    names[m.uid] = m.name;
  });

  (groupExpenses || []).forEach((exp) => {
    const split = exp.splitIds?.length ? exp.splitIds : Object.keys(net);
    if (!split.length) return;
    const share = exp.amountMYR / split.length;
    if (net[exp.paidByUid] !== undefined) net[exp.paidByUid] += exp.amountMYR;
    split.forEach((id) => {
      if (net[id] !== undefined) net[id] -= share;
    });
  });

  const debtors = [];
  const creditors = [];
  Object.entries(net).forEach(([id, bal]) => {
    if (bal < -0.01) debtors.push({ id, name: names[id] || 'Member', amount: -bal });
    else if (bal > 0.01) creditors.push({ id, name: names[id] || 'Member', amount: bal });
  });
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    transfers.push({
      fromUid: debtors[i].id,
      fromName: debtors[i].name,
      toUid: creditors[j].id,
      toName: creditors[j].name,
      amountMYR: pay,
    });
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount < 0.01) i++;
    if (creditors[j].amount < 0.01) j++;
  }
  return transfers;
}
