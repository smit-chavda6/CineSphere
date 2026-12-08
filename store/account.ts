'use client';

import { create } from 'zustand';
import { supabase, syncAvailable } from '@/lib/supabase';
import { useLibrary, type LibraryState } from '@/store/library';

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
   * Brings this browser and the server into line.
   * - Nothing on the server yet: upload.
   * - First sync of this account in this browser, or this browser has unsent changes: merge
   *   both, so nothing saved on either side is lost, then upload the result.
   * - Otherwise the server is simply newer (another device changed it): take its copy, so
   *   things removed on the other device are removed here too.
   */
  const sync = async (uid: string) => {
    const sb = await supabase()!;
    const { data: row, error } = await sb
      .from('libraries')
      .select('data, updated_at')
      .eq('user_id', uid)
      .maybeSingle();
    if (error) throw error;
    if (!row) return push(uid);

    const at = Date.parse(row.updated_at as string);
    const mark = readMark();
    const mine = mark?.uid === uid ? mark : null;
    // The server still has the copy we last saw: nothing to fetch. Send our changes, if any.
    // (Merging here would bring back things that were just removed in this browser.)
    if (mine && mine.at === at) return mine.dirty ? push(uid) : undefined;

    const lib = useLibrary.getState();
    const takeTheirs = Boolean(mine && !mine.dirty);
    applying = true;
    try {
      const res = takeTheirs ? lib.replaceData(row.data) : lib.importData(row.data);
      if (!res.ok) return push(uid); // the stored copy is unreadable: replace it with ours
    } finally {
      applying = false;
    }
    if (takeTheirs) writeMark({ uid, at, dirty: false });
    else await push(uid);
  };

  /** One sync at a time; shows its progress. */
  const run = (uid: string) => {
    running ??= (async () => {
      set({ status: 'syncing', error: null });
      try {
        await sync(uid);
        set({ status: 'synced', syncedAt: Date.now() });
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

      void pending.then((sb) => {
        if (stopped) return;
        const { data } = sb.auth.onAuthStateChange((event, session) => {
          if (event === 'PASSWORD_RECOVERY') set({ recovering: true, open: true });
          const u = session?.user;
          const prev = get().user?.id;
          // Say so when someone signs in or out here. Not on page load, when the first event
          // only reports what was already true.
          const first = !get().ready;
          if (!first && u && !prev)
            set({ notice: { kind: 'in', text: `Signed in as ${u.email ?? 'you'}. Your library is being saved.` }, open: get().recovering });
          if (!first && !u && prev)
            set({ notice: { kind: 'out', text: 'Signed out. Your library stays in this browser.' } });
          set({ ready: true, user: u ? { id: u.id, email: u.email ?? '' } : null });
          if (!u) set({ status: 'idle', syncedAt: null, error: null });
          // Not inside this callback: Supabase asks that no other call is awaited here.
          else if (u.id !== prev) setTimeout(() => whenLibraryReady(() => void run(u.id)), 0);
        });
        stops.push(() => data.subscription.unsubscribe());
      });

      // Any change to the library, a moment after it stops changing, goes to the server.
      stops.push(
        useLibrary.subscribe((s, p) => {
          const uid = get().user?.id;
          if (applying || !uid || !SYNCED.some((k) => s[k] !== p[k])) return;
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

    notice: null,
    clearNotice: () => set({ notice: null }),
    open: false,
    setOpen: (open) => set({ open }),
    recovering: false,

    signIn: async (email, password) => {
      const sb = await supabase();
      if (!sb) return NOT_SET_UP;
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      return error ? message(error) : null;
    },

    signUp: async (email, password) => {
      const sb = await supabase();
      if (!sb) return { error: NOT_SET_UP };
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
