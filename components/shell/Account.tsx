'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Check,
  CloudOff,
  Eye,
  EyeOff,
  LogOut,
  CloudUpload,
  MailCheck,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { googleAvailable, syncAvailable } from '@/lib/supabase';
import { SESSION_DAYS, useAccount } from '@/store/account';
import { useLibrary } from '@/store/library';
import { useUi } from '@/store/ui';
import { Backdrop } from './Backdrop';
import { cn } from '@/lib/utils';

/** Keeps the library in step with the account, and shows the account's notices. */
export function AccountSync() {
  const start = useAccount((s) => s.start);
  useEffect(() => start(), [start]);
  return syncAvailable ? <Notices /> : null;
}

const REMIND = 'cinesphere-signin-reminder';
const REMIND_AFTER = 3; // things saved before the reminder is worth showing
const REMIND_AGAIN = 1000 * 60 * 60 * 24 * 14; // after "Not now", wait two weeks

/**
 * Small cards in the corner. One reminds a signed-out visitor who has started saving things
 * that their library lives only in this browser. The others confirm signing in and out, and
 * say when the library could not be saved.
 */
function Notices() {
  const ready = useAccount((s) => s.ready);
  const user = useAccount((s) => s.user);
  const open = useAccount((s) => s.open);
  const setOpen = useAccount((s) => s.setOpen);
  const notice = useAccount((s) => s.notice);
  const clearNotice = useAccount((s) => s.clearNotice);
  const ask = useAccount((s) => s.ask);
  const answerAsk = useAccount((s) => s.answerAsk);
  const tour = useUi((s) => s.tour);
  const saved = useLibrary(
    (s) =>
      Object.keys(s.watchlist).length +
      Object.keys(s.seen).length +
      Object.keys(s.tvWatchlist).length +
      Object.keys(s.tvSeen).length,
  );
  const [remind, setRemind] = useState(false);

  // The reminder: a few seconds after it becomes true, so it never lands on top of a click.
  const due = ready && !user && !open && !tour && saved >= REMIND_AFTER;
  useEffect(() => {
    if (!due) return setRemind(false);
    let last = 0;
    try {
      last = Number(localStorage.getItem(REMIND)) || 0;
    } catch {
      return; // storage blocked: do not nag on every visit
    }
    if (Date.now() - last < REMIND_AGAIN) return;
    const t = setTimeout(() => setRemind(true), 4000);
    return () => clearTimeout(t);
  }, [due]);
  const later = () => {
    try {
      localStorage.setItem(REMIND, String(Date.now()));
    } catch {
      /* ignore */
    }
    setRemind(false);
  };

  // Confirmations leave on their own; an error stays until it is read.
  useEffect(() => {
    if (!notice || notice.kind === 'error') return;
    const t = setTimeout(clearNotice, 6000);
    return () => clearTimeout(t);
  }, [notice, clearNotice]);

  if (!notice && !remind && !ask) return null;
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-24 z-[120] flex flex-col items-end gap-2 md:inset-x-auto md:bottom-6 md:right-6" aria-live="polite">
      {notice && (
        <div role="status" className="navbar-panel room-in pointer-events-auto flex w-full items-start gap-3 rounded-2xl p-3.5 md:w-[22rem]">
          <span
            className={cn(
              'grid h-9 w-9 shrink-0 place-items-center rounded-xl',
              notice.kind === 'error' ? 'bg-danger text-white' : 'bg-ink text-paper',
            )}
          >
            {notice.kind === 'error' ? (
              <CloudOff className="h-4 w-4" aria-hidden />
            ) : notice.kind === 'in' ? (
              <Check className="h-4 w-4" aria-hidden />
            ) : (
              <LogOut className="h-4 w-4" aria-hidden />
            )}
          </span>
          <p className="min-w-0 flex-1 break-words pt-1.5 text-[13.5px] leading-snug">{notice.text}</p>
          <button type="button" className="icon-btn h-8 w-8 shrink-0" aria-label="Dismiss" onClick={clearNotice}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {ask && user && (
        <div role="alertdialog" aria-label="Add this browser's titles to your account?" className="navbar-panel room-in pointer-events-auto w-full rounded-2xl p-4 md:w-[22rem]">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink text-paper">
              <CloudUpload className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-semibold">Add this browser&rsquo;s titles to your account?</p>
              <p className="mt-1 break-words text-[13px] leading-snug text-dim">
                You are signed in as <strong className="text-ink">{user.email}</strong>. This browser has {saved} titles saved from before.
                Nothing is uploaded unless you say so.
              </p>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button type="button" className="btn-solid btn-sm" onClick={() => void answerAsk(true)}>
              Add them
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void answerAsk(false)}>
              No, sign out
            </button>
          </div>
        </div>
      )}
      {remind && !notice && !ask && (
        <div role="status" className="navbar-panel room-in pointer-events-auto w-full rounded-2xl p-4 md:w-[22rem]">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink text-paper">
              <CloudUpload className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-semibold">Keep what you have saved</p>
              <p className="mt-1 text-[13px] leading-snug text-dim">
                Your {saved} saved titles live only in this browser. Sign in, free, and they follow you to every device.
              </p>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn-solid btn-sm"
              onClick={() => {
                later();
                setOpen(true);
              }}
            >
              Sign in
            </button>
            <button type="button" className="btn btn-sm" onClick={later}>
              Not now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The account button in the top bar. Signed out it says "Sign in"; signed in it shows your
 * initial. Either way it opens the account window.
 */
export function AccountButton() {
  const ready = useAccount((s) => s.ready);
  const user = useAccount((s) => s.user);
  const status = useAccount((s) => s.status);
  const open = useAccount((s) => s.open);
  const setOpen = useAccount((s) => s.setOpen);
  if (!syncAvailable) return null;

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={user ? `Your account: ${user.email}` : 'Sign in or create an account'}
        data-tour="account"
        onClick={() => setOpen(true)}
        className={cn(
          'relative flex h-10 shrink-0 items-center gap-2 rounded-full border text-[13px] font-semibold transition',
          user
            ? 'w-10 justify-center border-transparent bg-ink text-paper hover:opacity-85'
            : 'border-line bg-ink/[0.03] px-3 hover:border-ink/25 hover:bg-ink/[0.07]',
        )}
      >
        {user ? (
          <>
            <span aria-hidden>{(user.email[0] ?? '?').toUpperCase()}</span>
            {status === 'error' && (
              <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-paper bg-danger" aria-hidden />
            )}
          </>
        ) : (
          <>
            <UserRound className="h-4 w-4" aria-hidden />
            <span className={cn('hidden sm:inline md:hidden xl:inline group-data-[tight=true]/bar:!hidden', !ready && 'opacity-60')}>Sign in</span>
          </>
        )}
      </button>
      {open && <AccountWindow />}
    </>
  );
}

type Mode = 'in' | 'up' | 'forgot';

/** The account window: sign in, create an account, reset a password, or manage the account. */
function AccountWindow() {
  const user = useAccount((s) => s.user);
  const recovering = useAccount((s) => s.recovering);
  const setOpen = useAccount((s) => s.setOpen);
  const close = () => setOpen(false);
  const [mounted, setMounted] = useState(false);
  const [reduced, setReduced] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    setMounted(true);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('keydown', key, true);
    panel.current?.querySelector<HTMLElement>('input, button')?.focus();
    return () => document.removeEventListener('keydown', key, true);
  }, [setOpen]);

  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[140] grid place-items-end sm:place-items-center" role="dialog" aria-modal="true" aria-label="Your account">
      {/* No blur: the site's own dot-field canvas, on solid black, lit by the pointer. */}
      <div className="fade-in absolute inset-0 bg-paper" onClick={close} aria-hidden>
        <Backdrop reduced={reduced} />
      </div>
      <div
        ref={panel}
        className="navbar-panel room-in relative max-h-[92vh] w-full overflow-y-auto rounded-t-[2rem] p-6 sm:w-[min(27rem,calc(100vw-2rem))] sm:rounded-[2rem] sm:p-8"
      >
        <button type="button" className="icon-btn absolute right-4 top-4 h-9 w-9" aria-label="Close" onClick={close}>
          <X className="h-4 w-4" />
        </button>
        {recovering ? <NewPassword /> : user ? <Signed onClose={close} /> : <SignForms />}
      </div>
    </div>,
    document.body,
  );
}

function Mark({ children }: { children: string }) {
  return (
    <p className="t-mono flex items-center gap-2.5 text-dim">
      <span className="h-px w-7 bg-ink/40" aria-hidden />
      {children}
    </p>
  );
}

function Note({ children, tone = 'bad' }: { children: React.ReactNode; tone?: 'bad' | 'good' }) {
  return (
    <p role="status" className={cn('mt-3 text-[13.5px] leading-snug', tone === 'bad' ? 'text-danger' : 'text-ink/80')}>
      {children}
    </p>
  );
}

/** A password box with a show / hide button. */
function Password({
  value,
  onChange,
  label,
  autoComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  autoComplete: 'current-password' | 'new-password';
}) {
  const [shown, setShown] = useState(false);
  return (
    <label className="block">
      <span className="t-mono text-dim">{label}</span>
      <span className="relative mt-1.5 block">
        <input
          type={shown ? 'text' : 'password'}
          required
          minLength={6}
          autoComplete={autoComplete}
          className="field min-h-[46px] pr-12"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-dim transition hover:bg-ink/10 hover:text-ink"
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          onClick={() => setShown((x) => !x)}
        >
          {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
    </label>
  );
}

/** Signed out: two tabs, "Sign in" and "Create account", and a way back in for a lost password. */
function SignForms() {
  const signIn = useAccount((s) => s.signIn);
  const signUp = useAccount((s) => s.signUp);
  const sendReset = useAccount((s) => s.sendReset);
  const google = useAccount((s) => s.google);
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<'confirm' | 'reset' | null>(null);

  const pick = (m: Mode) => {
    setMode(m);
    setError(null);
    setSent(null);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    if (mode === 'in') setError(await signIn(email, password));
    else if (mode === 'up') {
      const res = await signUp(email, password);
      if (res.error) setError(res.error);
      else if (res.confirm) setSent('confirm');
    } else {
      const err = await sendReset(email);
      if (err) setError(err);
      else setSent('reset');
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-ink text-paper">
          <MailCheck className="h-6 w-6" aria-hidden />
        </span>
        <h2 className="t-display mt-5 text-3xl tracking-[-0.03em]">Check your email</h2>
        <p className="mt-2 text-[14.5px] leading-relaxed text-ink/75">
          {sent === 'confirm' ? 'A link to confirm your account' : 'A link to set a new password'} was sent to{' '}
          <strong className="break-all text-ink">{email.trim()}</strong>. Open it on this device.
        </p>
        <button type="button" className="btn mt-6" onClick={() => pick('in')}>
          Back to sign in
        </button>
      </div>
    );
  }

  return (
    <>
      <Mark>{mode === 'forgot' ? 'Reset password' : 'Your account'}</Mark>
      <h2 className="t-display mt-3 pr-8 text-[clamp(1.8rem,5vw,2.4rem)] leading-[1.05] tracking-[-0.04em]">
        {mode === 'in' ? 'Welcome back.' : mode === 'up' ? 'Take your library everywhere.' : 'Forgot your password?'}
      </h2>
      <p className="mt-2 text-[14.5px] leading-relaxed text-ink/70">
        {mode === 'in'
          ? 'Sign in and your watchlist, ratings and lists appear on this device.'
          : mode === 'up'
            ? 'Free. What you have saved in this browser is kept and moves into your account.'
            : 'Type your email and a link to set a new one will be sent.'}
      </p>

      {mode !== 'forgot' && (
        <div role="tablist" aria-label="Sign in or create an account" className="mt-6 grid grid-cols-2 gap-1 rounded-full border border-line bg-ink/[0.04] p-1">
          {(
            [
              ['in', 'Sign in'],
              ['up', 'Create account'],
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => pick(m)}
              className={cn(
                'min-h-[40px] rounded-full text-[13.5px] font-semibold transition',
                mode === m ? 'bg-ink text-paper shadow-sm' : 'text-dim hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <form className="mt-5 space-y-4" onSubmit={submit}>
        <label className="block">
          <span className="t-mono text-dim">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
            className="field mt-1.5 min-h-[46px]"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {mode !== 'forgot' && (
          <div>
            <Password
              label={mode === 'up' ? 'Choose a password' : 'Password'}
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
              value={password}
              onChange={setPassword}
            />
            {mode === 'up' ? (
              <p className="mt-1.5 text-[12px] text-dim">At least 6 characters.</p>
            ) : (
              <button
                type="button"
                className="mt-1.5 text-[12.5px] text-dim underline-offset-4 transition hover:text-ink hover:underline"
                onClick={() => pick('forgot')}
              >
                Forgot password?
              </button>
            )}
          </div>
        )}
        <button type="submit" className="btn-solid h-12 w-full text-[14.5px]" disabled={busy}>
          {busy ? 'One moment…' : mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : 'Send the link'}
          {!busy && <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
      </form>
      {error && (
        <Note>
          {error}{' '}
          {error.includes('already has an account') && (
            <button type="button" className="font-semibold text-ink underline underline-offset-4" onClick={() => pick('in')}>
              Go to sign in
            </button>
          )}
        </Note>
      )}

      {googleAvailable && mode !== 'forgot' && (
        <>
          <p className="my-5 flex items-center gap-3 text-[12px] text-dim">
            <span className="h-px flex-1 bg-line" aria-hidden /> or <span className="h-px flex-1 bg-line" aria-hidden />
          </p>
          <button
            type="button"
            className="btn h-12 w-full"
            disabled={busy}
            onClick={async () => {
              const err = await google();
              if (err) setError(err);
            }}
          >
            Continue with Google
          </button>
        </>
      )}

      {mode === 'forgot' ? (
        <button type="button" className="mt-5 text-[13px] text-dim underline-offset-4 hover:text-ink hover:underline" onClick={() => pick('in')}>
          Back to sign in
        </button>
      ) : (
        <ul className="mt-6 space-y-2 border-t border-line pt-5 text-[12.5px] text-dim">
          <li className="flex items-center gap-2.5">
            <MonitorSmartphone className="h-3.5 w-3.5 shrink-0" aria-hidden /> One library on your phone and your laptop
          </li>
          <li className="flex items-center gap-2.5">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden /> Only you can see it. Delete it whenever you like.
          </li>
          <li className="flex items-center gap-2.5">
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden /> Optional: the site works without an account
          </li>
        </ul>
      )}
    </>
  );
}

/** Arrived from a "reset password" email: choose the new one. */
function NewPassword() {
  const setPassword = useAccount((s) => s.setPassword);
  const [password, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Mark>Reset password</Mark>
      <h2 className="t-display mt-3 pr-8 text-[clamp(1.8rem,5vw,2.4rem)] leading-[1.05] tracking-[-0.04em]">Choose a new password.</h2>
      <form
        className="mt-6 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(await setPassword(password));
          setBusy(false);
        }}
      >
        <Password label="New password" autoComplete="new-password" value={password} onChange={setValue} />
        <button type="submit" className="btn-solid h-12 w-full" disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
      </form>
      {error && <Note>{error}</Note>}
    </>
  );
}

/** Signed in: who you are, whether the library is saved, and the ways out. */
function Signed({ onClose }: { onClose: () => void }) {
  const user = useAccount((s) => s.user)!;
  const status = useAccount((s) => s.status);
  const error = useAccount((s) => s.error);
  const signOut = useAccount((s) => s.signOut);
  const syncNow = useAccount((s) => s.syncNow);
  const deleteAccount = useAccount((s) => s.deleteAccount);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  return (
    <>
      <Mark>Your account</Mark>
      <div className="mt-4 flex items-center gap-4 pr-8">
        <span className="t-display grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-ink text-2xl text-paper" aria-hidden>
          {(user.email[0] ?? '?').toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[16px] font-semibold" title={user.email}>
            {user.email}
          </p>
          <p className={cn('mt-0.5 flex items-center gap-1.5 text-[13px]', status === 'error' ? 'text-danger' : 'text-dim')} role="status">
            {status === 'error' ? (
              <>
                <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden /> Not saved: {error}
              </>
            ) : status === 'synced' ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden /> Library saved to your account
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden /> Saving your library…
              </>
            )}
          </p>
        </div>
      </div>

      <p className="mt-5 rounded-2xl border border-line bg-ink/[0.03] p-3.5 text-[13px] leading-relaxed text-ink/75">
        Sign in with this email on another device and your watchlist, ratings, lists and series progress appear there. You stay
        signed in on this browser for {SESSION_DAYS} days.
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" className="btn" disabled={status === 'syncing'} onClick={() => void syncNow()}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Sync now
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await signOut();
            setBusy(false);
            onClose();
          }}
        >
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </button>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        {confirming ? (
          <>
            <p className="text-[13px] leading-snug text-dim">
              This deletes your account and the library saved in it, for good. The copy in this browser stays.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                className="btn border-danger text-danger hover:bg-danger hover:text-white"
                onClick={async () => {
                  setBusy(true);
                  const err = await deleteAccount();
                  setBusy(false);
                  setConfirming(false);
                  if (err) setNote(err);
                }}
              >
                Yes, delete
              </button>
              <button type="button" className="btn" onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="flex items-center gap-1.5 text-[12.5px] text-dim underline-offset-4 hover:text-danger hover:underline"
            onClick={() => setConfirming(true)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete my account and its data
          </button>
        )}
        {note && <Note>{note}</Note>}
      </div>
    </>
  );
}
