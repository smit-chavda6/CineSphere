'use client';

import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { MOODS, type MoodConfig } from '@/config/moods';
import { SORT_OPTIONS } from '@/lib/tmdb/discover';
import { discoverQuery } from '@/lib/queries';
import type { MovieSummary } from '@/types/tmdb';

/** The mood's recipe as a plain discover query (genres and quality bar; no keywords). */
function recipe(m: MoodConfig) {
  const p: Record<string, string> = {
    with_genres: m.withGenres.join('|'),
    'vote_average.gte': String(m.minRating),
    'vote_count.gte': String(Math.max(m.minVotes, 1500)),
    sort_by: SORT_OPTIONS.find((s) => s.key === m.sort)?.tmdb ?? 'popularity.desc',
  };
  if (m.withoutGenres?.length) p.without_genres = m.withoutGenres.join(',');
  return p;
}

/**
 * A few well-known films for every mood, to put faces on the mood cards.
 * One film never appears under two moods, so the twelve cards look different.
 * Returns an empty list per mood until its films arrive.
 */
export function useMoodFilms(enabled = true, perMood = 5): Record<string, MovieSummary[]> {
  const results = useQueries({
    queries: MOODS.map((m) => ({ ...discoverQuery(recipe(m)), enabled, staleTime: 1000 * 60 * 60 * 6 })),
  });
  // Recompute only when a query's data changes, not on every render.
  const stamp = results.map((r) => r.dataUpdatedAt).join(',');
  return useMemo(() => {
    const taken = new Set<number>();
    const out: Record<string, MovieSummary[]> = {};
    MOODS.forEach((m, i) => {
      const picks = (results[i]?.data?.results ?? [])
        .filter((f) => f.poster_path && !taken.has(f.id))
        .slice(0, perMood);
      picks.forEach((f) => taken.add(f.id));
      out[m.id] = picks;
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, perMood]);
}
