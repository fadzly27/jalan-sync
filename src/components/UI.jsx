import React from 'react';

export function cx(...classes) {
  return classes.filter(Boolean).join(' ');
}

export function ProgressRing({ pct = 0, size = 64, stroke = 7 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const off = c - (clamped / 100) * c;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={off}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-[15px] font-bold tabular-nums text-white">
        {Math.round(clamped)}%
      </div>
    </div>
  );
}

export function Segmented({ value, onChange, options, className = '' }) {
  return (
    <div
      className={cx(
        'grid gap-1 p-1 rounded-[12px] bg-card2',
        className
      )}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={cx(
              'py-1.5 px-2 rounded-[9px] text-[13px] font-semibold transition truncate',
              active ? 'bg-card text-label shadow-sm' : 'text-tertiary'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

const AVATAR_COLORS = ['#C81E63', '#2563EB', '#0D9488', '#D97706', '#7C3AED', '#DC2626'];

export function Avatar({ member, size = 30 }) {
  const idx = (member?.name || 'A').charCodeAt(0) % AVATAR_COLORS.length;
  if (member?.photoURL) {
    return (
      <img
        src={member.photoURL}
        alt={member.name}
        referrerPolicy="no-referrer"
        className="rounded-full object-cover border-2 border-card shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="rounded-full border-2 border-card flex items-center justify-center text-white text-xs font-bold shrink-0"
      style={{ width: size, height: size, background: AVATAR_COLORS[idx] }}
      title={member?.name}
    >
      {(member?.name || '?')[0].toUpperCase()}
    </span>
  );
}

export function AvatarStack({ members = [], size = 30 }) {
  return (
    <div className="flex -space-x-2">
      {members.slice(0, 5).map((m) => (
        <Avatar key={m.uid} member={m} size={size} />
      ))}
      {members.length > 5 && (
        <span
          className="rounded-full border-2 border-card bg-card2 text-tertiary flex items-center justify-center text-[11px] font-bold"
          style={{ width: size, height: size }}
        >
          +{members.length - 5}
        </span>
      )}
    </div>
  );
}

export function BottomSheet({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] bg-bg rounded-t-[26px] border-t hairline p-4 pb-8 max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <button type="button" onClick={onClose} className="text-[15px] text-accent font-medium">
            Cancel
          </button>
          <h3 className="text-[16px] font-semibold">{title}</h3>
          <span className="w-12" />
        </div>
        {children}
      </div>
    </div>
  );
}
