'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from '@/lib/storage';
import type { CardMovie } from '@/types/app';
import type { Focus } from '@/lib/focus';

export type Theme = 'day' | 'night';
export const POCKET_MAX = 10;

/** Shell state: search, the theme and the pocket of carried films. */
interface UiState {
  searchOpen: boolean;
  searchSeed: string;
  openSearch: (seed?: string) => void;
  closeSearch: () => void;

  /** The guided tour is showing. Not saved: whether it has been seen lives in localStorage. */
  tour: boolean;
  startTour: () => void;
  endTour: () => void;

  theme: Theme;
  setTheme: (t: Theme) => void;

  /** How strongly suggestions favour films made in the viewer's region. */
  focus: Focus;
  setFocus: (f: Focus) => void;

  /** Streaming services you have (TMDB provider ids), and whether to show only films on them. */
  services: number[];
  onlyMine: boolean;
  toggleService: (id: number) => void;
  setOnlyMine: (on: boolean) => void;

  /** Play a muted trailer when the pointer rests on a poster. */
  trailers: boolean;
  setTrailers: (on: boolean) => void;

  /** Films you are carrying between places. They feed the Blender and Together. */
  pocket: CardMovie[];
  /** Adds or removes a film. Returns true when it is now in the pocket. */
  carry: (m: CardMovie) => boolean;
  drop: (id: number) => void;
  emptyPocket: () => void;
}

const slim = (m: CardMovie): CardMovie => ({
  id: m.id,
  title: m.title,
  poster_path: m.poster_path ?? null,
  release_date: m.release_date ?? '',
  vote_average: m.vote_average ?? 0,
  genre_ids: m.genre_ids ?? [],
});

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      searchOpen: false,
      searchSeed: '',
      openSearch: (seed = '') => set({ searchOpen: true, searchSeed: seed }),
      closeSearch: () => set({ searchOpen: false }),

      tour: false,
      startTour: () => set({ tour: true, searchOpen: false }),
      endTour: () => set({ tour: false }),

      theme: 'night',
      setTheme: (theme) => set({ theme }),

      focus: 'mostly',
      setFocus: (focus) => set({ focus }),

      services: [],
      onlyMine: false,
      toggleService: (id) =>
        set((s) => {
          const services = s.services.includes(id) ? s.services.filter((x) => x !== id) : [...s.services, id];
          // Choosing a first service switches the filter on; removing the last switches it off.
          return { services, onlyMine: services.length ? (s.services.length ? s.onlyMine : true) : false };
        }),
      setOnlyMine: (onlyMine) => set({ onlyMine }),

      trailers: true,
      setTrailers: (trailers) => set({ trailers }),

      pocket: [],
      carry: (m) => {
        const has = get().pocket.some((p) => p.id === m.id);
        if (has) {
          set((s) => ({ pocket: s.pocket.filter((p) => p.id !== m.id) }));
          return false;
        }
        if (get().pocket.length >= POCKET_MAX) return false;
        set((s) => ({ pocket: [...s.pocket, slim(m)] }));
        return true;
      },
      drop: (id) => set((s) => ({ pocket: s.pocket.filter((p) => p.id !== id) })),
      emptyPocket: () => set({ pocket: [] }),
    }),
    {
      name: 'cinesphere-ui',
      // v2: the redesign is dark by default, so earlier saved themes start over.
      version: 2,
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Partial<UiState>;
        return (version < 2 ? { ...state, theme: 'night' } : state) as UiState;
      },
      storage: createJSONStorage(() => safeStorage('local')),
      skipHydration: true,
      partialize: (s) => ({
        theme: s.theme,
        pocket: s.pocket,
        focus: s.focus,
        services: s.services,
        onlyMine: s.onlyMine,
        trailers: s.trailers,
      }),
    },
  ),
);
