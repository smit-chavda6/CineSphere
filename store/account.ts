'use client';

import { create } from 'zustand';
import { supabase, syncAvailable } from '@/lib/supabase';
import { useLibrary, type LibraryState } from '@/store/library';
import { EMPTY_LIBRARY } from '@/lib/sanitize-library';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface AccountState {
  /** We know whether someone is signed in. */
  ready: boolean;
  user: { id: string; email: string } | null;
  status: SyncStatus;
  syncedAt: number | null;
  error: string | null;
  /** Starts listening for sign-in and library changes. Call once; returns the cleanup. */
  start: () => () => void;
  /**
   * The person signed in without using the form here (a link, or a restored session) and this
   * browser holds titles saved before any sign-in. They are asked before those are uploaded.
   */
  ask: boolean;
  answerAsk: (add: boolean) => Promise<void>;
  /** A short message shown in the corner: signed in, signed out, could not save. */
  notice: { kind: 'in' | 'out' | 'error'; text: string } | null;
  clearNotice: () => void;
  /** The sign-in window is showing. */
  open: boolean;
  setOpen: (open: boolean) => void;
  /** You arrived by a "reset my password" email: the window asks for a new password. */
  recovering: boolean;
  /** Each returns an error message, or null when it worked. */
  signIn: (email: string, password: string) => Promise<string | null>;
  /** `confirm` is true when the account was made but its email must be confirmed first. */
  signUp: (email: string, password: string) => Promise<{ error: string | null; confirm?: boolean }>;
  sendReset: (email: string) => Promise<string | null>;
  setPassword: (password: string) => Promise<string | null>;
  google: () => Promise<string | null>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  /** Deletes the account and its saved library. This browser keeps its own copy. */
  deleteAccount: () => Promise<string | null>;
}

/**
 * What this browser remembers about its last sync: whose library it was, the time stamp of the
 * copy it last saw on the server, and whether it has changes the server does not have yet.
 */
interface Mark {
  uid: string;
  at: number;
  dirty: boolean;
}
const MARK = 'cinesphere-sync';
function readMark(): Mark | null {
  try {
    const m = JSON.parse(localStorage.getItem(MARK) ?? 'null') as Mark | null;
    return m && typeof m.uid === 'string' ? m : null;
  } catch {
    return null;
  }
}
function writeMark(m: Mark | null) {
  try {
    if (m) localStorage.setItem(MARK, JSON.stringify(m));
    else localStorage.removeItem(MARK);
  } catch {
    /* storage blocked: sync still works, it just merges more often */
  }
}

/** The parts of the library that are synced. A change to any of them is sent to the server. */
const SYNCED: (keyof LibraryState)[] = [
  'movies',
  'watchlist',
  'seen',
  'ratings',
  'notInterested',
  'lists',
  'swipes',
  'savedFilters',
  'following',
  'series',
  'tvWatchlist',
  'tvSeen',
  'tvRatings',
  'tvProgress',
];

/**
 * How long a sign-in lasts in one browser. Within it you stay signed in across visits (the
 * session is kept in browser storage and renewed quietly). After it you are signed out and asked
 * to sign in again.
 */
export const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const SINCE = 'cinesphere-signed-in';
/** When this browser signed in to this account. Starts the clock if it was not running. */
function signedInAt(uid: string, restart = false): number {
  try {
    const s = JSON.parse(localStorage.getItem(SINCE) ?? 'null') as { uid?: string; at?: number } | null;
    if (!restart && s && s.uid === uid && typeof s.at === 'number') return s.at;
    localStorage.setItem(SINCE, JSON.stringify({ uid, at: Date.now() }));
  } catch {
    /* storage blocked: the session cannot be timed, so it is left alone */
  }
  return Date.now();
}

/**
 * "I am signing in on purpose, from this page." Set when the sign-in form (or the Google button)
 * is used, kept for a few minutes, and read once. Only with it is a library saved before
 * sign-in added to the account without asking.
 */
const INTENT = 'cinesphere-signin-intent';
const INTENT_MS = 1000 * 60 * 10;
function noteIntent() {
  try {
    sessionStorage.setItem(INTENT, String(Date.now()));
  } catch {
    /* without storage the person is simply asked */
  }
}
function takeIntent(): boolean {
  try {
    const at = Number(sessionStorage.getItem(INTENT)) || 0;
    sessionStorage.removeItem(INTENT);
    return Date.now() - at < INTENT_MS;
  } catch {
    return false;
  }
}

/** Titles and lists saved in this browser (not counting the film details kept alongside). */
function localCount(): number {
  const s = useLibrary.getState();
  const n = (r: object) => Object.keys(r).length;
  return (
    n(s.watchlist) + n(s.seen) + n(s.ratings) + n(s.notInterested) + n(s.tvWatchlist) + n(s.tvSeen) + n(s.tvRatings) +
    n(s.tvProgress) + s.lists.length + s.following.length + s.savedFilters.length + s.swipes.length
  );
}

let applying = false; // the server's copy is being written into the store: not a local change
let rev = 0; // counts local changes, so a change made during an upload is not marked as sent
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;

/** Supabase's wording, turned into something a person can act on. */
const message = (e: unknown) => {
  const raw = (e as { message?: string })?.message ?? '';
  const m = raw.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Wrong email or password.';
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'This email already has an account. Sign in instead.';
  if (m.includes('not confirmed')) return 'Confirm your email first: open the link that was sent to you.';
  if (m.includes('rate limit') || m.includes('security purposes'))
    return 'Too many emails were sent just now. Wait a while and try again.';
  if (m.includes('at least')) return 'Use a password of at least 6 characters.';
  if (m.includes('different from the old')) return 'Choose a password you have not used here before.';
  if (m.includes('failed to fetch') || !raw) return 'Something went wrong. Check your connection and try again.';
  return raw;
};
const NOT_SET_UP = 'Sign-in is not set up on this site.';

export const useAccount = create<AccountState>()((set, get) => {
  /** Sends this browser's library to the server. */
  const push = async (uid: string) => {
    const sb = await supabase()!;
    const sent = rev;
    const at = new Date();
    const { error } = await sb
      .from('libraries')
      .upsert({ user_id: uid, data: useLibrary.getState().exportData(), updated_at: at.toISOString() });
    if (error) throw error;
    writeMark({ uid, at: at.getTime(), dirty: rev !== sent });
    if (rev !== sent) schedule();
  };

  /**
   * Brings this browser and the server into line. Which library wins depends on whose it is:
   * - This browser last synced a DIFFERENT account: what is here belongs to that account. It is
   *   never merged or uploaded; this account's own copy replaces it.
   * - This browser has never synced (titles saved while signed out): they are added to the
   *   account, but only when the person signed in on purpose from this page. Otherwise they are
   *   asked first.
   * - Same account as last time: send our changes, or take the server's newer copy.
   */
  const sync = async (uid: string, allowAdd = false) => {
    const sb = await supabase()!;
    const { data: row, error } = await sb
      .from('libraries')
      .select('data, updated_at')
      .eq('user_id', uid)
      .maybeSingle();
    if (error) throw error;

    const lib = useLibrary.getState();
    const mark = readMark();
    const at = row ? Date.parse(row.updated_at as string) : 0;
    const apply = (fn: () => { ok: boolean }) => {
      applying = true;
      try {
        return fn().ok;
      } finally {
        applying = false;
      }
    };

    // Another account's library is in this browser.
    if (mark && mark.uid !== uid) {
      apply(() => lib.replaceData(row ? row.data : EMPTY_LIBRARY)) || apply(() => lib.replaceData(EMPTY_LIBRARY));
      set({ notice: { kind: 'in', text: 'This browser was showing another account\u2019s library. It now shows yours.' } });
      if (row) writeMark({ uid, at, dirty: false });
      else await push(uid);
      return;
    }

    // Never synced here: the library was saved while signed out.
    if (!mark) {
      const has = localCount() > 0;
      if (has && !allowAdd && !takeIntent()) {
        set({ ask: true });
        return;
      }
      if (!row) return push(uid);
      if (has) {
        apply(() => lib.importData(row.data)); // both kept; an unreadable stored copy is replaced by ours
        await push(uid);
      } else if (apply(() => lib.replaceData(row.data))) writeMark({ uid, at, dirty: false });
      else await push(uid);
      return;
    }

    // Same account as last time.
    if (!row) return push(uid);
    // The server still has the copy we last saw: nothing to fetch. Send our changes, if any.
    // (Merging here would bring back things that were just removed in this browser.)
    if (mark.at === at) return mark.dirty ? push(uid) : undefined;
    if (!mark.dirty) {
      if (apply(() => lib.replaceData(row.data))) writeMark({ uid, at, dirty: false });
      else await push(uid); // the stored copy is unreadable: replace it with ours
      return;
    }
    apply(() => lib.importData(row.data));
    await push(uid);
  };

  /** One sync at a time; shows its progress. */
  const run = (uid: string, allowAdd = false) => {
    running ??= (async () => {
      set({ status: 'syncing', error: null, ask: false });
      try {
        await sync(uid, allowAdd);
        if (get().ask) set({ status: 'idle' });
        else set({ status: 'synced', syncedAt: Date.now() });
      } catch (e) {
        if (get().status !== 'error') set({ notice: { kind: 'error', text: `Your library could not be saved: ${message(e)}` } });
        set({ status: 'error', error: message(e) });
      } finally {
        running = null;
      }
    })();
    return running;
  };

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const uid = get().user?.id;
      if (uid) void run(uid);
    }, 2000);
  }

  return {
    ready: !syncAvailable,
    user: null,
    status: 'idle',
    syncedAt: null,
    error: null,

    start: () => {
      const pending = supabase();
      if (!pending) return () => {};
      let stopped = false;
      const stops: (() => void)[] = [];

      // The library is read from this browser's storage first; sync only after that.
      const whenLibraryReady = (fn: () => void) => {
        if (useLibrary.persist.hasHydrated()) fn();
        else stops.push(useLibrary.persist.onFinishHydration(fn));
      };

      /** Signs out a session that has outlived its limit, and says why. */
      const expire = async (sb: Awaited<NonNullable<ReturnType<typeof supabase>>>) => {
        try {
          localStorage.removeItem(SINCE);
        } catch {
          /* ignore */
        }
        await sb.auth.signOut({ scope: 'local' });
        set({
          ready: true,
          user: null,
          status: 'idle',
          ask: false,
          notice: { kind: 'out', text: `You were signed out after ${SESSION_DAYS} days. Sign in again to keep syncing.` },
        });
      };

      void pending.then((sb) => {
        if (stopped) return;
        // Also checked when you come back to a tab that has been open for a long time.
        const tooOld = () => {
          const uid = get().user?.id;
          if (uid && document.visibilityState === 'visible' && Date.now() - signedInAt(uid) > SESSION_MS) void expire(sb);
        };
        document.addEventListener('visibilitychange', tooOld);
        stops.push(() => document.removeEventListener('visibilitychange', tooOld));
        const { data } = sb.auth.onAuthStateChange((event, session) => {
          if (event === 'PASSWORD_RECOVERY') set({ recovering: true, open: true });
          const u = session?.user;
          const prev = get().user?.id;
          // Say so when someone signs in or out here. Not on page load, when the first event
          // only reports what was already true.
          const first = !get().ready;
          if (u) {
            // A fresh sign-in restarts the clock; a session older than the limit ends here.
            const fresh = event === 'SIGNED_IN' && !first && !prev;
            if (Date.now() - signedInAt(u.id, fresh) > SESSION_MS) {
              setTimeout(() => void expire(sb), 0);
              return;
            }
          }
          if (!first && u && !prev)
            set({ notice: { kind: 'in', text: `Signed in as ${u.email ?? 'you'}. Your library is being saved.` }, open: get().recovering });
          if (!first && !u && prev) {
            set({ notice: { kind: 'out', text: 'Signed out. Your library stays in this browser.' } });
            try {
              localStorage.removeItem(SINCE);
            } catch {
              /* ignore */
            }
          }
          set({ ready: true, user: u ? { id: u.id, email: u.email ?? '' } : null });
          if (!u) set({ status: 'idle', syncedAt: null, error: null, ask: false });
          // Not inside this callback: Supabase asks that no other call is awaited here.
          else if (u.id !== prev) setTimeout(() => whenLibraryReady(() => void run(u.id)), 0);
        });
        stops.push(() => data.subscription.unsubscribe());
      });

      // Any change to the library, a moment after it stops changing, goes to the server.
      stops.push(
        useLibrary.subscribe((s, p) => {
          const uid = get().user?.id;
          if (applying || get().ask || !SYNCED.some((k) => s[k] !== p[k])) return;
          if (!uid) {
            // Signed out, but this browser last synced an account: remember that it has changes
            // that account has not seen, so they are sent (not overwritten) when it signs back in.
            const last = readMark();
            if (last && !last.dirty) writeMark({ ...last, dirty: true });
            return;
          }
          rev += 1;
          const mark = readMark();
          writeMark({ uid, at: mark?.uid === uid ? mark.at : 0, dirty: true });
          schedule();
        }),
      );

      // Coming back to the tab: another device may have changed things meanwhile.
      const back = () => {
        const uid = get().user?.id;
        if (uid && document.visibilityState === 'visible') void run(uid);
      };
      document.addEventListener('visibilitychange', back);
      stops.push(() => document.removeEventListener('visibilitychange', back));

      return () => {
        stopped = true;
        clearTimeout(timer);
        stops.forEach((stop) => stop());
      };
    },

    ask: false,
    answerAsk: async (add) => {
      const uid = get().user?.id;
      set({ ask: false });
      if (!uid) return;
      if (add) await run(uid, true);
      // "No": leave everything as it is and sign out, so nothing saved here reaches the account.
      else await (await supabase())?.auth.signOut();
    },
    notice: null,
    clearNotice: () => set({ notice: null }),
    open: false,
    setOpen: (open) => set({ open }),
    recovering: false,

    signIn: async (email, password) => {
      const sb = await supabase();
      if (!sb) return NOT_SET_UP;
      noteIntent();
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      return error ? message(error) : null;
    },

    signUp: async (email, password) => {
      const sb = await supabase();
      if (!sb) return { error: NOT_SET_UP };
      noteIntent();
      const { data, error } = await sb.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) return { error: message(error) };
      // With email confirmation on, an address that already has an account comes back looking
      // like a new one, but with no sign-in methods attached.
      if (data.user && data.user.identities?.length === 0)
        return { error: 'This email already has an account. Sign in instead.' };
      return { error: null, confirm: !data.session };
    },

    sendReset: async (email) => {
      const sb = await supabase();
      if (!sb) return NOT_SET_UP;
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      return error ? message(error) : null;
    },

    setPassword: async (password) => {
      const sb = await supabase();
      if (!sb) return NOT_SET_UP;
      const { error } = await sb.auth.updateUser({ password });
      if (error) return message(error);
      set({ recovering: false });
      return null;
    },

    google: async () => {
      const sb = await supabase();
      if (!sb) return NOT_SET_UP;
      noteIntent();
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      return error ? message(error) : null;
    },

    signOut: async () => {
      const sb = await supabase();
      clearTimeout(timer);
      const uid = get().user?.id;
      // Send anything still waiting, so signing out never loses the last change.
      if (uid && readMark()?.dirty) await run(uid);
      await sb?.auth.signOut();
    },

    syncNow: async () => {
      const uid = get().user?.id;
      if (uid) await run(uid);
    },

    deleteAccount: async () => {
      const sb = await supabase();
      if (!sb) return NOT_SET_UP;
      clearTimeout(timer);
      const { error } = await sb.rpc('delete_my_account');
      if (error) return message(error);
      writeMark(null);
      await sb.auth.signOut({ scope: 'local' });
      return null;
    },
  };
});
