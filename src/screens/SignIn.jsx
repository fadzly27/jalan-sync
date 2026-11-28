import React, { useState } from 'react';
import { Compass, Lock, Users, Wallet } from 'lucide-react';
import { isFirebaseConfigured, signInWithGoogle } from '../firebase';

export default function SignIn({ pendingCode, onDemoSignIn }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(e?.message || 'Gagal log masuk dengan Google.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-full flex flex-col justify-between max-w-[440px] mx-auto px-5 py-10 pt-safe pb-safe">
      <div className="space-y-6 mt-6">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-[16px] bg-accent text-white flex items-center justify-center shadow-md">
            <Compass size={30} strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-[30px] font-bold tracking-tight leading-none">Jalan Sync</h1>
            <p className="text-[14px] text-tertiary mt-1">Shared travel planner, live together</p>
          </div>
        </div>

        {pendingCode && (
          <div className="rounded-card p-4 bg-accent-soft border border-accent/20">
            <div className="text-xs font-semibold uppercase tracking-wide text-accent-ink">
              Trip Invitation Detected
            </div>
            <div className="text-[15px] font-semibold mt-0.5">
              Sign in with Google to join trip <span className="font-mono">{pendingCode}</span>
            </div>
          </div>
        )}

        <div className="bg-card rounded-card p-4 space-y-3.5">
          <div className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-[9px] bg-accent/15 text-accent flex items-center justify-center shrink-0">
              <Users size={18} />
            </span>
            <div>
              <div className="text-[15px] font-semibold">Real-time Itinerary & Group Fund</div>
              <div className="text-[13px] text-tertiary">Everyone in the trip sees updates & split bills instantly.</div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-[9px] bg-ok/15 text-ok flex items-center justify-center shrink-0">
              <Wallet size={18} />
            </span>
            <div>
              <div className="text-[15px] font-semibold">Personal & Group Budget</div>
              <div className="text-[13px] text-tertiary">Track your private spending separately from shared group bills.</div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="w-8 h-8 rounded-[9px] bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Lock size={18} />
            </span>
            <div>
              <div className="text-[15px] font-semibold">Private by Default</div>
              <div className="text-[13px] text-tertiary">Share the app link without exposing your trips — only people with your trip code can join.</div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 mt-8">
        {error && (
          <div className="p-3 rounded-2xl bg-danger/10 text-danger text-xs font-medium text-center">
            {error}
          </div>
        )}

        {isFirebaseConfigured ? (
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogle}
            className="press w-full py-3.5 px-4 rounded-2xl bg-card border hairline shadow-sm flex items-center justify-center gap-3 text-[16px] font-semibold disabled:opacity-60"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.65z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.88-3c-1.07.72-2.44 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.95H1.3v3.09A12 12 0 0 0 12 24z" />
              <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.61H1.3a12 12 0 0 0 0 10.78l4-3.09z" />
              <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.61l4 3.09c.94-2.84 3.58-4.95 6.7-4.95z" />
            </svg>
            <span>{loading ? 'Signing in…' : 'Continue with Google'}</span>
          </button>
        ) : (
          <div className="space-y-2.5">
            <div className="p-3 rounded-2xl bg-warn/10 text-warn text-xs">
              <strong>Mod Pratonton (Demo):</strong> Kunci Firebase belum dimasukkan ke <code>.env</code>. Awak boleh cuba app dalam mod demo dahulu, atau masukkan konfigurasi Firebase untuk aktifkan Sign in with Google sebenar.
            </div>
            <button
              type="button"
              onClick={onDemoSignIn}
              className="press w-full py-3.5 px-4 rounded-2xl bg-accent text-white text-[16px] font-semibold"
            >
              Cuba Mod Demo (Tanpa Firebase)
            </button>
          </div>
        )}

        <p className="text-[12px] text-center text-tertiary px-4">
          Google Sign-In hanya menggunakan nama & email asas untuk kenal pasti ahli trip anda.
        </p>
      </div>
    </div>
  );
}
