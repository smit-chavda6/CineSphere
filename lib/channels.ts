'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { discoverQuery, listQuery, type ListParams } from '@/lib/queries';
import { regionName } from '@/config/regions';
import { useLibrary } from '@/store/library';
import { useUi } from '@/store/ui';
import { addDays, isoDate } from '@/lib/utils';
import { blend, type Focus } from '@/lib/focus';
import type { CardMovie } from '@/types/app';
import type { MovieSummary, Paginated } from '@/types/tmdb';

/**
 * The home screen's lists ("channels"). Each one exists twice: worldwide and limited to
 * films made in the viewer's region; the two are blended by the viewer's focus setting.
 */

export type ChannelId = 'week' | 'today' | 'cinemas' | 'soon' | 'top' | 'gems' | 'mine';
export type Film = CardMovie & { overview?: string };

interface ListDef {
  queryKey: readonly unknown[];
  queryFn: () => Promise<Paginated<MovieSummary>>;
  staleTime: number;
}

export const CHANNELS: {
  id: ChannelId;
  label: string;
  line: (region: string, local: boolean) => string;
}[] = [
  {
    id: 'week',
    label: 'This week',
    line: (r, l) => (l ? `trending in ${regionName(r)} this week` : 'trending this week'),
  },
  {
    id: 'today',
    label: 'Today',
    line: (r, l) => (l ? `new and talked about in ${regionName(r)}` : 'trending in the last day'),
  },
  { id: 'cinemas', label: 'In cinemas', line: (r) => `on screens in ${regionName(r)}` },
  { id: 'soon', label: 'Coming soon', line: (r) => `releasing in ${regionName(r)}, next 60 days` },
  {
    id: 'top',
    label: 'All-time',
    line: (r, l) => (l ? `the best of ${regionName(r)} and the world` : 'the highest rated ever'),
  },
  { id: 'gems', label: 'Hidden gems', line: () => 'loved, barely seen' },
  { id: 'mine', label: 'Your list', line: () => 'waiting on your watchlist' },
];

/** The same channel, limited to films made in the viewer's region. */
function localChannelQuery(id: ChannelId, region: string): ListDef {
  const today = new Date();
  const local = (p: ListParams): ListDef => discoverQuery({ with_origin_country: region, ...p });
  switch (id) {
    case 'today':
      return local({
        'primary_release_date.gte': isoDate(addDays(today, -45)),
        'primary_release_date.lte': isoDate(today),
        sort_by: 'popularity.desc',
      });
    case 'cinemas':
      return local({
        region,
        with_release_type: '2|3',
        'release_date.gte': isoDate(addDays(today, -45)),
        'release_date.lte': isoDate(today),
        sort_by: 'popularity.desc',
      });
    case 'soon':
      return local({
        region,
        with_release_type: '2|3',
        'release_date.gte': isoDate(today),
        'release_date.lte': isoDate(addDays(today, 60)),
        sort_by: 'popularity.desc',
      });
    case 'top':
      return local({
        sort_by: 'vote_average.desc',
        'vote_count.gte': 500,
        without_genres: '99,10770',
      });
    case 'gems':
      return local({
        'vote_average.gte': 7.2,
        'vote_count.gte': 40,
        'vote_count.lte': 800,
        sort_by: 'vote_average.desc',
        without_genres: '99,10770',
      });
    default:
      return local({
        'primary_release_date.gte': isoDate(addDays(today, -150)),
        'primary_release_date.lte': isoDate(addDays(today, 3)),
        sort_by: 'popularity.desc',
      });
  }
}

function channelQuery(id: ChannelId, region: string): ListDef {
  const today = new Date();
  switch (id) {
    case 'today':
      return listQuery('trending/movie/day');
    case 'cinemas':
      return listQuery('movie/now_playing', { region });
    case 'soon':
      return discoverQuery({
        region,
        'release_date.gte': isoDate(today),
        'release_date.lte': isoDate(addDays(today, 60)),
        with_release_type: '2|3',
        sort_by: 'popularity.desc',
      });
    case 'top':
      return discoverQuery({
        sort_by: 'vote_average.desc',
        'vote_count.gte': 3000,
        without_genres: '99,10770',
      });
    case 'gems':
      return discoverQuery({
        'vote_average.gte': 7.2,
        'vote_count.gte': 150,
        'vote_count.lte': 3000,
        sort_by: 'vote_average.desc',
        without_genres: '99,10770',
      });
    default:
      return listQuery('trending/movie/week');
  }
}

/** Films on the watchlist, newest first. */
export function useWatchlistFilms(): Film[] {
  const watchlist = useLibrary((s) => s.watchlist);
  const saved = useLibrary((s) => s.movies);
  return useMemo(
    () =>
      Object.entries(watchlist)
        .sort((a, b) => b[1].addedAt - a[1].addedAt)
        .map(([id]) => saved[Number(id)])
        .filter(Boolean),
    [watchlist, saved],
  );
}

/** One channel's films, blended by region focus. Films without artwork are dropped. */
export function useChannel(id: ChannelId, enabled = true) {
  const region = useLibrary((s) => s.region);
  const focus: Focus = useUi((s) => s.focus);
  const mine = useWatchlistFilms();
  const live = enabled && id !== 'mine';

  const worldQ = useQuery({ ...channelQuery(id, region), enabled: live && focus !== 'local' });
  const localQ = useQuery({ ...localChannelQuery(id, region), enabled: live && focus !== 'world' });
  // Errors only matter when the list we would show is the one that failed.
  const q =
    focus === 'local' ? localQ : focus === 'world' ? worldQ : worldQ.isError ? localQ : worldQ;

  const list: Film[] = useMemo(() => {
    if (id === 'mine') return mine;
    return blend(localQ.data?.results ?? [], worldQ.data?.results ?? [], focus).filter(
      (m) => m.poster_path,
    );
  }, [id, mine, worldQ.data, localQ.data, focus]);

  return {
    list,
    region,
    local: focus !== 'world',
    isLoading: live && q.isLoading && !list.length,
    isError: live && q.isError && !list.length,
    error: q.error,
    refetch: q.refetch,
  };
}
