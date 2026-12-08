'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from '@/lib/storage';
import { DEFAULT_REGION } from '@/config/regions';
import type { CardMovie, Entity, MovieSnapshot } from '@/types/app';
import type { SwipeAction } from '@/lib/recommend/feed';

export interface CustomList {
  id: string;
  name: string;
  movieIds: number[];
  /** Series in the list. Missing on lists made before series could be added. */
  tvIds?: number[];
  createdAt: number;
}

/**
 * How far you are into a series. `counts` is how many episodes each season has (so the next
 * episode can be worked out without asking TMDB); `watched` is the episode numbers you ticked.
 */
export interface SeriesProgress {
  counts: Record<number, number>;
  watched: Record<number, number[]>;
  at: number;
}

/** The first episode not ticked yet, in season order. Null when everything is watched. */
export function nextEpisode(p?: SeriesProgress): { season: number; episode: number } | null {
  if (!p) return null;
  for (const season of Object.keys(p.counts).map(Number).sort((a, b) => a - b)) {
    const done = new Set(p.watched[season] ?? []);
    for (let e = 1; e <= p.counts[season]; e++) if (!done.has(e)) return { season, episode: e };
  }
  return null;
}

/** Episodes watched and episodes in all. */
export function progressTotals(p?: SeriesProgress): { done: number; total: number } {
  if (!p) return { done: 0, total: 0 };
  const total = Object.values(p.counts).reduce((a, b) => a + b, 0);
  const done = Object.entries(p.watched).reduce(
    (a, [season, eps]) => a + eps.filter((e) => e >= 1 && e <= (p.counts[Number(season)] ?? 0)).length,
    0,
  );
  return { done, total };
}

/**
 * What we keep about a saved series. Series have their own maps because TMDB numbers films
 * and series separately: a film and a series can share an id.
 */
export interface SeriesSnapshot {
  id: number;
  name: string;
  poster_path: string | null;
  backdrop_path?: string | null;
  first_air_date: string;
  vote_average: number;
  vote_count: number;
  genre_ids: number[];
  original_language?: string;
}

/** Anything series-shaped: a list result or full details. */
export type SeriesLike = Omit<SeriesSnapshot, 'genre_ids'> & { genre_ids?: number[]; genres?: { id: number }[] };

/** An actor or director whose new films you want to hear about. */
export interface Followed {
  id: number;
  name: string;
  profile_path: string | null;
  department?: string;
  at: number;
}

export interface SwipeRecord {
  id: number;
  action: SwipeAction;
  at: number;
  /** Whether this swipe added the movie to watchlist/seen, so undo can revert exactly that. */
  added?: boolean;
}

export interface SavedFilter {
  id: string;
  name: string;
  query: string;
  at: number;
}

interface PersistedState {
  region: string;
  movies: Record<number, MovieSnapshot>;
  watchlist: Record<number, { addedAt: number; tags: string[] }>;
  seen: Record<number, { at: number }>;
  ratings: Record<number, { stars: number; at: number }>;
  notInterested: Record<number, { at: number }>;
  lists: CustomList[];
  swipes: SwipeRecord[];
  savedFilters: SavedFilter[];
  recentSearches: string[];
  following: Followed[];
  series: Record<number, SeriesSnapshot>;
  tvWatchlist: Record<number, { addedAt: number }>;
  tvSeen: Record<number, { at: number }>;
  tvRatings: Record<number, { stars: number; at: number }>;
  tvProgress: Record<number, SeriesProgress>;
}

interface Actions {
  setRegion: (code: string) => void;
  remember: (movie: CardMovie | MovieSnapshot) => void;
  patchMovie: (id: number, patch: Partial<MovieSnapshot>) => void;
  toggleWatchlist: (movie: CardMovie, tags?: string[]) => boolean;
  addToWatchlist: (movie: CardMovie, tags?: string[]) => void;
  removeFromWatchlist: (id: number) => void;
  setSeen: (movie: CardMovie, seen: boolean) => void;
  toggleSeen: (movie: CardMovie) => boolean;
  rate: (movie: CardMovie, stars: number) => void;
  markNotInterested: (movie: CardMovie) => void;
  clearNotInterested: (id: number) => void;
  createList: (name: string) => string;
  renameList: (id: string, name: string) => void;
  deleteList: (id: string) => void;
  toggleInList: (listId: string, movie: CardMovie) => void;
  recordSwipe: (movie: CardMovie, action: SwipeAction) => void;
  undoSwipe: () => SwipeRecord | undefined;
  saveFilter: (name: string, query: string) => void;
  deleteFilter: (id: string) => void;
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  /** Series: the same three actions as films. Each returns the new state. */
  toggleTvWatchlist: (show: SeriesLike) => boolean;
  toggleTvSeen: (show: SeriesLike) => boolean;
  rateTv: (show: SeriesLike, stars: number) => void;
  toggleTvInList: (listId: string, show: SeriesLike) => void;
  /**
   * Ticks or unticks episodes of one season. `counts` is the series' episodes per season.
   * Finishing the last episode marks the series watched.
   */
  setEpisodes: (show: SeriesLike, counts: Record<number, number>, season: number, episodes: number[], on: boolean) => void;
  /** Follows or unfollows a person. Returns true when they are now followed. */
  toggleFollow: (p: Omit<Followed, 'at'>) => boolean;
  exportData: () => ExportShape;
  importData: (raw: unknown) => { ok: true } | { ok: false; error: string };
  /** Like importData, but what is saved here is replaced, not merged. Used by account sync. */
  replaceData: (raw: unknown) => { ok: true } | { ok: false; error: string };
}

export interface ExportShape extends PersistedState {
  app: 'cinesphere';
  version: 1;
  exportedAt: string;
}

export type LibraryState = PersistedState & Actions & { hydrated: boolean };

const uid = () => Math.random().toString(36).slice(2, 10);

/** Copies only the fields we persist, so stored snapshots stay small. */
export function toSnapshot(m: CardMovie | MovieSnapshot): MovieSnapshot {
  const s = m as MovieSnapshot & { genres?: { id: number }[] };
  return {
    id: m.id,
    title: m.title,
    poster_path: m.poster_path ?? null,
    backdrop_path: m.backdrop_path ?? null,
    release_date: m.release_date ?? '',
    vote_average: m.vote_average ?? 0,
    vote_count: m.vote_count ?? 0,
    original_language: m.original_language,
    genre_ids: s.genre_ids ?? s.genres?.map((g) => g.id) ?? [],
    runtime: s.runtime ?? undefined,
    directors: s.directors as Entity[] | undefined,
  };
}

/** Copies only the fields we persist about a series. */
export function seriesSnapshot(t: SeriesLike): SeriesSnapshot {
  return {
    id: t.id,
    name: t.name,
    poster_path: t.poster_path ?? null,
    backdrop_path: t.backdrop_path ?? null,
    first_air_date: t.first_air_date ?? '',
    vote_average: t.vote_average ?? 0,
    vote_count: t.vote_count ?? 0,
    genre_ids: t.genre_ids ?? t.genres?.map((g) => g.id) ?? [],
    original_language: t.original_language,
  };
}

const initial: PersistedState = {
  region: DEFAULT_REGION,
  movies: {},
  watchlist: {},
  seen: {},
  ratings: {},
  notInterested: {},
  lists: [],
  swipes: [],
  savedFilters: [],
  recentSearches: [],
  following: [],
  series: {},
  tvWatchlist: {},
  tvSeen: {},
  tvRatings: {},
  tvProgress: {},
};

const omit = <T extends Record<number, unknown>>(rec: T, id: number): T => {
  const copy = { ...rec };
  delete copy[id];
  return copy;
};

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => {
      const remember = (movie: CardMovie | MovieSnapshot) =>
        set((s) => {
          const prev = s.movies[movie.id];
          const snap = toSnapshot(movie);
          // Never lose enrichment (runtime/directors) we already have.
          const merged: MovieSnapshot = {
            ...prev,
            ...snap,
            genre_ids: snap.genre_ids.length ? snap.genre_ids : (prev?.genre_ids ?? []),
            runtime: snap.runtime ?? prev?.runtime,
            directors: snap.directors ?? prev?.directors,
          };
          return { movies: { ...s.movies, [movie.id]: merged } };
        });

      return {
        ...initial,
        hydrated: false,

        setRegion: (region) => set({ region }),
        remember,
        patchMovie: (id, patch) =>
          set((s) =>
            s.movies[id] ? { movies: { ...s.movies, [id]: { ...s.movies[id], ...patch } } } : s,
          ),

        addToWatchlist: (movie, tags = []) => {
          remember(movie);
          set((s) => {
            const cur = s.watchlist[movie.id];
            const merged = Array.from(new Set([...(cur?.tags ?? []), ...tags]));
            return {
              watchlist: {
                ...s.watchlist,
                [movie.id]: { addedAt: cur?.addedAt ?? Date.now(), tags: merged },
              },
              notInterested: omit(s.notInterested, movie.id),
            };
          });
        },
        removeFromWatchlist: (id) => set((s) => ({ watchlist: omit(s.watchlist, id) })),
        toggleWatchlist: (movie, tags) => {
          const has = Boolean(get().watchlist[movie.id]);
          if (has) get().removeFromWatchlist(movie.id);
          else get().addToWatchlist(movie, tags);
          return !has;
        },

        setSeen: (movie, seen) => {
          if (seen) remember(movie);
          set((s) => ({
            seen: seen ? { ...s.seen, [movie.id]: { at: Date.now() } } : omit(s.seen, movie.id),
            // Watching something takes it off the watchlist.
            watchlist: seen ? omit(s.watchlist, movie.id) : s.watchlist,
          }));
        },
        toggleSeen: (movie) => {
          const next = !get().seen[movie.id];
          get().setSeen(movie, next);
          return next;
        },

        rate: (movie, stars) => {
          remember(movie);
          set((s) => {
            if (!stars) return { ratings: omit(s.ratings, movie.id) };
            return {
              ratings: { ...s.ratings, [movie.id]: { stars, at: Date.now() } },
              seen: s.seen[movie.id] ? s.seen : { ...s.seen, [movie.id]: { at: Date.now() } },
              watchlist: omit(s.watchlist, movie.id),
            };
          });
        },

        markNotInterested: (movie) => {
          remember(movie);
          set((s) => ({
            notInterested: { ...s.notInterested, [movie.id]: { at: Date.now() } },
            watchlist: omit(s.watchlist, movie.id),
          }));
        },
        clearNotInterested: (id) => set((s) => ({ notInterested: omit(s.notInterested, id) })),

        createList: (name) => {
          const id = uid();
          set((s) => ({
            lists: [
              ...s.lists,
              { id, name: name.trim() || 'Untitled list', movieIds: [], createdAt: Date.now() },
            ],
          }));
          return id;
        },
        renameList: (id, name) =>
          set((s) => ({
            lists: s.lists.map((l) => (l.id === id ? { ...l, name: name.trim() || l.name } : l)),
          })),
        deleteList: (id) => set((s) => ({ lists: s.lists.filter((l) => l.id !== id) })),
        toggleInList: (listId, movie) => {
          remember(movie);
          set((s) => ({
            lists: s.lists.map((l) =>
              l.id !== listId
                ? l
                : {
                    ...l,
                    movieIds: l.movieIds.includes(movie.id)
                      ? l.movieIds.filter((x) => x !== movie.id)
                      : [...l.movieIds, movie.id],
                  },
            ),
          }));
        },

        recordSwipe: (movie, action) => {
          remember(movie);
          const s = get();
          let added = false;
          if (action === 'watch' && !s.watchlist[movie.id]) {
            s.addToWatchlist(movie);
            added = true;
          }
          if (action === 'seen' && !s.seen[movie.id]) {
            s.setSeen(movie, true);
            added = true;
          }
          set((st) => ({
            swipes: [...st.swipes.slice(-499), { id: movie.id, action, at: Date.now(), added }],
          }));
        },
        undoSwipe: () => {
          const last = get().swipes.at(-1);
          if (!last) return undefined;
          set((s) => ({
            swipes: s.swipes.slice(0, -1),
            watchlist:
              last.added && last.action === 'watch' ? omit(s.watchlist, last.id) : s.watchlist,
            seen: last.added && last.action === 'seen' ? omit(s.seen, last.id) : s.seen,
          }));
          return last;
        },

        saveFilter: (name, query) =>
          set((s) => ({
            savedFilters: [
              { id: uid(), name: name.trim() || 'My filter', query, at: Date.now() },
              ...s.savedFilters,
            ].slice(0, 30),
          })),
        deleteFilter: (id) =>
          set((s) => ({ savedFilters: s.savedFilters.filter((f) => f.id !== id) })),

        addRecentSearch: (q) => {
          const query = q.trim();
          if (!query) return;
          set((s) => ({
            recentSearches: [
              query,
              ...s.recentSearches.filter((x) => x.toLowerCase() !== query.toLowerCase()),
            ].slice(0, 8),
          }));
        },
        clearRecentSearches: () => set({ recentSearches: [] }),

        toggleTvWatchlist: (show) => {
          const has = Boolean(get().tvWatchlist[show.id]);
          set((s) => ({
            series: has ? s.series : { ...s.series, [show.id]: seriesSnapshot(show) },
            tvWatchlist: has ? omit(s.tvWatchlist, show.id) : { ...s.tvWatchlist, [show.id]: { addedAt: Date.now() } },
          }));
          return !has;
        },
        toggleTvSeen: (show) => {
          const has = Boolean(get().tvSeen[show.id]);
          set((s) => ({
            series: has ? s.series : { ...s.series, [show.id]: seriesSnapshot(show) },
            tvSeen: has ? omit(s.tvSeen, show.id) : { ...s.tvSeen, [show.id]: { at: Date.now() } },
            // Watching a series takes it off the watchlist.
            tvWatchlist: has ? s.tvWatchlist : omit(s.tvWatchlist, show.id),
          }));
          return !has;
        },
        rateTv: (show, stars) =>
          set((s) => ({
            series: { ...s.series, [show.id]: seriesSnapshot(show) },
            tvRatings: stars > 0 ? { ...s.tvRatings, [show.id]: { stars, at: Date.now() } } : omit(s.tvRatings, show.id),
            // Rating it means you have watched it.
            tvSeen: stars > 0 && !s.tvSeen[show.id] ? { ...s.tvSeen, [show.id]: { at: Date.now() } } : s.tvSeen,
            tvWatchlist: stars > 0 ? omit(s.tvWatchlist, show.id) : s.tvWatchlist,
          })),

        toggleTvInList: (listId, show) =>
          set((s) => ({
            series: { ...s.series, [show.id]: s.series[show.id] ?? seriesSnapshot(show) },
            lists: s.lists.map((l) => {
              if (l.id !== listId) return l;
              const ids = l.tvIds ?? [];
              return { ...l, tvIds: ids.includes(show.id) ? ids.filter((x) => x !== show.id) : [...ids, show.id] };
            }),
          })),

        setEpisodes: (show, counts, season, episodes, on) =>
          set((s) => {
            const prev = s.tvProgress[show.id];
            const had = new Set(prev?.watched[season] ?? []);
            episodes.forEach((e) => (on ? had.add(e) : had.delete(e)));
            const next: SeriesProgress = {
              counts,
              watched: { ...prev?.watched, [season]: Array.from(had).sort((a, b) => a - b) },
              at: Date.now(),
            };
            const { done, total } = progressTotals(next);
            const finished = total > 0 && done >= total;
            return {
              series: { ...s.series, [show.id]: s.series[show.id] ?? seriesSnapshot(show) },
              tvProgress: done === 0 ? omit(s.tvProgress, show.id) : { ...s.tvProgress, [show.id]: next },
              // The last episode: the series is watched, and comes off the watchlist.
              tvSeen: finished && !s.tvSeen[show.id] ? { ...s.tvSeen, [show.id]: { at: Date.now() } } : s.tvSeen,
              tvWatchlist: finished ? omit(s.tvWatchlist, show.id) : s.tvWatchlist,
            };
          }),

        toggleFollow: (p) => {
          const has = get().following.some((f) => f.id === p.id);
          set((s) => ({
            following: has
              ? s.following.filter((f) => f.id !== p.id)
              : [{ ...p, at: Date.now() }, ...s.following].slice(0, 40),
          }));
          return !has;
        },

        exportData: () => {
          const s = get();
          const data: PersistedState = {
            region: s.region,
            movies: s.movies,
            watchlist: s.watchlist,
            seen: s.seen,
            ratings: s.ratings,
            notInterested: s.notInterested,
            lists: s.lists,
            swipes: s.swipes,
            savedFilters: s.savedFilters,
            recentSearches: s.recentSearches,
            following: s.following,
            series: s.series,
            tvWatchlist: s.tvWatchlist,
            tvSeen: s.tvSeen,
            tvRatings: s.tvRatings,
            tvProgress: s.tvProgress,
          };
          return { app: 'cinesphere', version: 1, exportedAt: new Date().toISOString(), ...data };
        },

        importData: (raw) => {
          if (!raw || typeof raw !== 'object')
            return { ok: false, error: 'That file is not valid JSON data.' };
          const d = raw as Partial<ExportShape>;
          if (d.app !== 'cinesphere')
            return { ok: false, error: 'This file was not exported from CineSphere.' };
          const isObj = (v: unknown): v is Record<string, unknown> =>
            !!v && typeof v === 'object' && !Array.isArray(v);
          if (!isObj(d.movies) || !isObj(d.watchlist) || !isObj(d.seen)) {
            return { ok: false, error: 'The file is missing required sections.' };
          }
          set((s) => ({
            movies: { ...s.movies, ...(d.movies as PersistedState['movies']) },
            watchlist: { ...s.watchlist, ...(d.watchlist as PersistedState['watchlist']) },
            seen: { ...s.seen, ...(d.seen as PersistedState['seen']) },
            ratings: {
              ...s.ratings,
              ...(isObj(d.ratings) ? (d.ratings as PersistedState['ratings']) : {}),
            },
            notInterested: {
              ...s.notInterested,
              ...(isObj(d.notInterested)
                ? (d.notInterested as PersistedState['notInterested'])
                : {}),
            },
            lists: [
              ...s.lists,
              ...(Array.isArray(d.lists) ? d.lists : []).filter(
                (l) => !s.lists.some((x) => x.id === l.id),
              ),
            ],
            swipes: Array.isArray(d.swipes) ? [...s.swipes, ...d.swipes].slice(-500) : s.swipes,
            savedFilters: Array.isArray(d.savedFilters)
              ? [...d.savedFilters, ...s.savedFilters].slice(0, 30)
              : s.savedFilters,
            following: [
              ...s.following,
              ...(Array.isArray(d.following) ? d.following : []).filter(
                (f) => f && typeof f.id === 'number' && !s.following.some((x) => x.id === f.id),
              ),
            ].slice(0, 40),
            series: { ...s.series, ...(isObj(d.series) ? (d.series as PersistedState['series']) : {}) },
            tvWatchlist: {
              ...s.tvWatchlist,
              ...(isObj(d.tvWatchlist) ? (d.tvWatchlist as PersistedState['tvWatchlist']) : {}),
            },
            tvSeen: { ...s.tvSeen, ...(isObj(d.tvSeen) ? (d.tvSeen as PersistedState['tvSeen']) : {}) },
            tvRatings: {
              ...s.tvRatings,
              ...(isObj(d.tvRatings) ? (d.tvRatings as PersistedState['tvRatings']) : {}),
            },
            tvProgress: {
              ...s.tvProgress,
              ...(isObj(d.tvProgress) ? (d.tvProgress as PersistedState['tvProgress']) : {}),
            },
          }));
          return { ok: true };
        },

        replaceData: (raw) => {
          const d = raw as Partial<ExportShape> | null;
          const isObj = (v: unknown): v is Record<string, unknown> =>
            !!v && typeof v === 'object' && !Array.isArray(v);
          if (!d || d.app !== 'cinesphere' || !isObj(d.movies) || !isObj(d.watchlist) || !isObj(d.seen))
            return { ok: false, error: 'The saved library could not be read.' };
          const rec = <K extends keyof PersistedState>(k: K): PersistedState[K] =>
            (isObj(d[k]) ? d[k] : {}) as PersistedState[K];
          const arr = <K extends keyof PersistedState>(k: K): PersistedState[K] =>
            (Array.isArray(d[k]) ? d[k] : []) as PersistedState[K];
          // Region and recent searches belong to this device, so they are left alone.
          set({
            movies: rec('movies'),
            watchlist: rec('watchlist'),
            seen: rec('seen'),
            ratings: rec('ratings'),
            notInterested: rec('notInterested'),
            lists: arr('lists'),
            swipes: arr('swipes'),
            savedFilters: arr('savedFilters'),
            following: arr('following'),
            series: rec('series'),
            tvWatchlist: rec('tvWatchlist'),
            tvSeen: rec('tvSeen'),
            tvRatings: rec('tvRatings'),
            tvProgress: rec('tvProgress'),
          });
          return { ok: true };
        },
      };
    },
    {
      name: 'cinesphere-library',
      version: 1,
      storage: createJSONStorage(() => safeStorage('local')),
      skipHydration: true,
      partialize: (s): PersistedState => ({
        region: s.region,
        movies: s.movies,
        watchlist: s.watchlist,
        seen: s.seen,
        ratings: s.ratings,
        notInterested: s.notInterested,
        lists: s.lists,
        swipes: s.swipes,
        savedFilters: s.savedFilters,
        recentSearches: s.recentSearches,
        following: s.following,
        series: s.series,
        tvWatchlist: s.tvWatchlist,
        tvSeen: s.tvSeen,
        tvRatings: s.tvRatings,
        tvProgress: s.tvProgress,
      }),
    },
  ),
);

/** Ids of movies the user never wants to see recommended again (seen + not interested). */
export function excludedIds(s: Pick<LibraryState, 'seen' | 'notInterested'>): Set<number> {
  return new Set([...Object.keys(s.seen), ...Object.keys(s.notInterested)].map(Number));
}
