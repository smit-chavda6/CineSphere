'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { tvListQuery, type ListParams } from '@/lib/queries';
import { blend, type Focus } from '@/lib/focus';
import { addDays, isoDate } from '@/lib/utils';
import { useLibrary } from '@/store/library';
import { useUi } from '@/store/ui';

export type TvChannelId = 'trending' | 'airing' | 'top' | 'genre';

/** The worldwide list for a channel: TMDB's own chart where it has one. */
function world(id: TvChannelId, genre?: number): [string, ListParams] {
  if (id === 'trending') return ['trending/tv/week', {}];
  if (id === 'airing') return ['tv/on_the_air', {}];
  if (id === 'top') return ['tv/top_rated', {}];
  return ['discover/tv', { with_genres: genre ?? 18, sort_by: 'popularity.desc', 'vote_count.gte': 200 }];
}

/**
 * The same channel, limited to series made in the viewer's region. TMDB's charts are mostly
 * American, so this second list is what makes the TV screen follow the region setting.
 * Local series collect far fewer votes, so the vote floors are low.
 */
function local(id: TvChannelId, region: string, genre?: number): ListParams {
  const base: ListParams = { with_origin_country: region, sort_by: 'popularity.desc' };
  const today = new Date();
  if (id === 'trending') return { ...base, 'first_air_date.gte': isoDate(addDays(today, -365 * 3)), 'vote_count.gte': 5 };
  if (id === 'airing')
    return { ...base, 'air_date.gte': isoDate(addDays(today, -7)), 'air_date.lte': isoDate(addDays(today, 7)) };
  if (id === 'top') return { ...base, sort_by: 'vote_average.desc', 'vote_count.gte': 40 };
  return { ...base, with_genres: genre ?? 18, 'vote_count.gte': 10 };
}

/**
 * One list of series, blended the way film lists are: "Mostly from your region" puts three
 * local series for every worldwide one, "Only from" shows local alone, "Worldwide" leaves
 * TMDB's list untouched. Series without a poster are dropped.
 */
export function useTvChannel(id: TvChannelId, genre?: number) {
  const region = useLibrary((s) => s.region);
  const focus: Focus = useUi((s) => s.focus);
  const [path, params] = world(id, genre);
  // The dates in the local query change daily; round them so the cache key holds for the day.
  const localParams = useMemo(() => local(id, region, genre), [id, region, genre]);

  const worldQ = useQuery({ ...tvListQuery(path, params), enabled: focus !== 'local' });
  const localQ = useQuery({ ...tvListQuery('discover/tv', localParams), enabled: focus !== 'world' });
  const q = focus === 'local' ? localQ : focus === 'world' ? worldQ : worldQ.isError ? localQ : worldQ;

  const list = useMemo(
    () => blend(localQ.data?.results ?? [], worldQ.data?.results ?? [], focus).filter((s) => s.poster_path),
    [localQ.data, worldQ.data, focus],
  );

  return {
    list,
    region,
    local: focus !== 'world',
    isLoading: q.isLoading && !list.length,
    isError: q.isError && !list.length,
    error: q.error,
    refetch: q.refetch,
  };
}
