import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusMessage } from './ui';

interface Props {
  /** Seconds without a click or key press before the warning opens (default 120; `?idle=3` on the page). */
  idleSeconds: number;
  /** Seconds the warning counts down before signing the customer out. */
  countdownSeconds: number;
  /** Where to come back to after signing in again. */
  returnTo: string;
}

/**
 * The bank's inactivity warning: a modal dialog with a countdown, "Stay signed in" and "Log out".
 * Timings are fixed (no randomness), so a test can wait for the dialog or drive it with page.clock.
 */
export default function SessionTimeout({ idleSeconds, countdownSeconds, returnTo }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stay = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<'idle' | 'warning' | 'signing-out'>('idle');
  const [left, setLeft] = useState(countdownSeconds);
  const [round, setRound] = useState(0);
  const [status, setStatus] = useState<string | null>(null);

  const logOut = useCallback(async () => {
    setPhase('signing-out');
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    window.location.assign(`/login?next=${encodeURIComponent(returnTo)}`);
  }, [returnTo]);

  // While idle: open the warning after idleSeconds; any click or key press starts the wait again.
  useEffect(() => {
    if (phase !== 'idle') return;
    const timer = window.setTimeout(() => {
      setLeft(countdownSeconds);
      setPhase('warning');
    }, idleSeconds * 1000);
    const restart = () => setRound((r) => r + 1);
    window.addEventListener('pointerdown', restart, { once: true });
    window.addEventListener('keydown', restart, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', restart);
      window.removeEventListener('keydown', restart);
    };
  }, [phase, round, idleSeconds, countdownSeconds]);

  // While warning: show the modal and count down once a second.
  useEffect(() => {
    if (phase !== 'warning') return;
    if (!dialog.current?.open) dialog.current?.showModal();
    // Start on the safe choice rather than the first button ("Log out").
    stay.current?.focus();
    const tick = window.setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearInterval(tick);
  }, [phase]);

  useEffect(() => {
    if (phase === 'warning' && left === 0) void logOut();
  }, [phase, left, logOut]);

  function staySignedIn() {
    dialog.current?.close();
    setStatus('You are still signed in.');
    setPhase('idle');
  }

  return (
    <>
      <StatusMessage message={status} tone="info" />
      <dialog
        ref={dialog}
        aria-labelledby="timeout-title"
        aria-describedby="timeout-desc"
        className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-xl border border-app-line bg-app-surface p-6 text-app-text backdrop:bg-app-text/50"
        onCancel={(e) => {
          // Escape counts as "Stay signed in".
          e.preventDefault();
          staySignedIn();
        }}
      >
        <h2 id="timeout-title" className="text-lg font-semibold">
          Are you still there?
        </h2>
        <p id="timeout-desc" className="mt-2 text-sm text-app-muted">
          For your security, you’ll be signed out in{' '}
          <span role="timer" className="font-semibold text-app-text tabular-nums">
            {left} {left === 1 ? 'second' : 'seconds'}
          </span>{' '}
          unless you choose to stay.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className="app-btn app-btn-secondary"
            onClick={() => void logOut()}
            disabled={phase === 'signing-out'}
          >
            Log out
          </button>
          <button
            ref={stay}
            type="button"
            className="app-btn"
            onClick={staySignedIn}
            disabled={phase === 'signing-out'}
          >
            {phase === 'signing-out' ? 'Signing out…' : 'Stay signed in'}
          </button>
        </div>
      </dialog>
    </>
  );
}
