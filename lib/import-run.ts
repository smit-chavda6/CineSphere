'use client';

import { api } from '@/lib/tmdb/browser';
import { bestMatch, readExport, type ImportRow } from '@/lib/import-csv';
import { mapLimit } from '@/lib/utils';
import { seriesSnapshot, toSnapshot, useLibrary, type SeriesLike } from '@/store/library';
import type { CardMovie } from '@/types/app';

/** More than this in one go would hammer TMDB; the rest can be imported in a second run. */
const MAX = 3000;

type Found = { film: CardMovie } | { show: SeriesLike } | null;

/** Finds one row on TMDB: exactly by IMDb id when there is one, otherwise by name and year. */
async function find(row: ImportRow): Promise<Found> {
  if (row.imdbId) {
    const r = await api<{ movie_results: CardMovie[]; tv_results: SeriesLike[] }>(`find/${row.imdbId}`, {
      external_source: 'imdb_id',
    });
    if (r.movie_results[0]) return { film: r.movie_results[0] };
    if (r.tv_results[0]) return { show: r.tv_results[0] };
    return null;
  }
  const search = (year?: number) =>
    api<{ results: CardMovie[] }>('search/movie', { query: row.title, year, include_adult: false });
  let hit = bestMatch((await search(row.year)).results, row.title, row.year);
  // Sites disagree on a film's year now and then: look again without it.
  if (!hit && row.year) hit = bestMatch((await search()).results, row.title, row.year);
  return hit ? { film: hit } : null;
}

export interface ImportSummary {
  watchlist: number;
  seen: number;
  rated: number;
  series: number;
  missed: string[];
  skipped: number;
}

/**
 * Imports Letterboxd / IMDb export files into the library. What is already saved is kept;
 * the files only add to it.
 */
export async function runImport(
  files: File[],
  onProgress: (done: number, total: number) => void,
): Promise<{ ok: true; summary: ImportSummary } | { ok: false; error: string }> {
  // One entry per title, however many files mention it (watched.csv and ratings.csv overlap).
  const byKey = new Map<string, ImportRow[]>();
  let lastError = '';
  for (const file of files) {
    const res = readExport(await file.text(), file.name);
    if ('error' in res) {
      lastError = res.error;
      continue;
    }
    for (const row of res.rows) {
      const key = row.imdbId ?? `${row.title.toLowerCase()}|${row.year ?? ''}`;
      byKey.set(key, [...(byKey.get(key) ?? []), row]);
    }
  }
  if (byKey.size === 0) return { ok: false, error: lastError || 'No titles were found in those files.' };

  const all = Array.from(byKey.values());
  const groups = all.slice(0, MAX);
  let done = 0;
  const found = await mapLimit(groups, 6, async (rows) => {
    const hit = await find(rows[0]);
    onProgress(++done, groups.length);
    return hit;
  });

  const lib = useLibrary.getState();
  const now = Date.now();
  const data = {
    app: 'cinesphere' as const,
    movies: {} as Record<number, unknown>,
    watchlist: {} as Record<number, unknown>,
    seen: {} as Record<number, unknown>,
    ratings: {} as Record<number, unknown>,
    series: {} as Record<number, unknown>,
    tvWatchlist: {} as Record<number, unknown>,
    tvSeen: {} as Record<number, unknown>,
    tvRatings: {} as Record<number, unknown>,
  };
  const summary: ImportSummary = { watchlist: 0, seen: 0, rated: 0, series: 0, missed: [], skipped: all.length - groups.length };

  groups.forEach((rows, i) => {
    const hit = found[i];
    if (!hit) {
      summary.missed.push(rows[0].year ? `${rows[0].title} (${rows[0].year})` : rows[0].title);
      return;
    }
    const tv = 'show' in hit;
    const id = tv ? hit.show.id : hit.film.id;
    if (tv) {
      data.series[id] = seriesSnapshot(hit.show);
      summary.series += 1;
    } else data.movies[id] = toSnapshot(hit.film);

    const rated = rows.find((r) => r.kind === 'rated');
    const seenRow = rows.find((r) => r.kind === 'seen');
    const [seenMap, ratingMap, listMap] = tv
      ? [data.tvSeen, data.tvRatings, data.tvWatchlist]
      : [data.seen, data.ratings, data.watchlist];
    const [hadSeen, hadRating] = tv ? [lib.tvSeen[id], lib.tvRatings[id]] : [lib.seen[id], lib.ratings[id]];

    if (rated || seenRow) {
      // A rating means it was watched. What you already marked here is not overwritten.
      if (!hadSeen) {
        seenMap[id] = { at: seenRow?.at ?? rated?.at ?? now };
        summary.seen += 1;
      }
      if (rated && !hadRating) {
        ratingMap[id] = { stars: rated.stars ?? 3, at: rated.at ?? now };
        summary.rated += 1;
      }
    } else if (!hadSeen && !(tv ? lib.tvWatchlist[id] : lib.watchlist[id])) {
      const at = rows[0].at ?? now;
      listMap[id] = tv ? { addedAt: at } : { addedAt: at, tags: [] };
      summary.watchlist += 1;
    }
  });

  const res = lib.importData(data);
  if (!res.ok) return res;
  // Anything now marked watched comes off the watchlist, as it does when you mark it by hand.
  const after = useLibrary.getState();
  Object.keys(data.seen).forEach((id) => after.watchlist[Number(id)] && after.removeFromWatchlist(Number(id)));
  return { ok: true, summary };
}

/** One sentence saying what an import did. */
export function describeImport(s: ImportSummary): string {
  const parts = [
    s.seen && `${s.seen} watched`,
    s.rated && `${s.rated} rated`,
    s.watchlist && `${s.watchlist} added to your watchlist`,
  ].filter(Boolean);
  const got = parts.length ? `Imported: ${parts.join(', ')}.` : 'Nothing new to import: it was all in your library already.';
  const series = s.series ? (s.series === 1 ? ' One of them is a series.' : ` ${s.series} of them are series.`) : '';
  const missed = s.missed.length
    ? ` ${s.missed.length} could not be found (${s.missed.slice(0, 3).join(', ')}${s.missed.length > 3 ? '…' : ''}).`
    : '';
  const skipped = s.skipped ? ` ${s.skipped} more were left out: import them in a second file.` : '';
  return got + series + missed + skipped;
}
