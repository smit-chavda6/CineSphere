import { G } from '@/config/genres';

/** TMDB's genres for series. Some are shared with films, some are series-only. */
export const TV_GENRE_NAMES: Record<number, string> = {
  10759: 'Action & Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  10762: 'Kids',
  9648: 'Mystery',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
  37: 'Western',
};

/**
 * A film genre as series genres. Series have no Horror, Thriller, Romance, Music or History
 * genre of their own, so those map to the nearest ones; a mood's themes (keywords) then do
 * the narrowing.
 */
const FILM_TO_TV: Record<number, number[]> = {
  [G.action]: [10759],
  [G.adventure]: [10759],
  [G.scifi]: [10765],
  [G.fantasy]: [10765],
  [G.war]: [10768],
  [G.history]: [10768, 99],
  [G.horror]: [9648, 10765],
  [G.thriller]: [80, 9648],
  [G.romance]: [18],
  [G.music]: [],
  [G.tvMovie]: [],
};

/** Film genre ids translated for a series search. Duplicates removed. */
export function tvGenres(filmGenres: number[]): number[] {
  return Array.from(new Set(filmGenres.flatMap((g) => FILM_TO_TV[g] ?? [g])));
}
