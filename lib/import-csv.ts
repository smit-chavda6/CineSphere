/**
 * Reads the CSV files that Letterboxd and IMDb let you export, and turns their rows into
 * "this title was watched / rated / is on the watchlist". Finding each title on TMDB is done
 * by the caller; nothing here touches the network.
 */

export type ImportKind = 'watchlist' | 'seen' | 'rated';

export interface ImportRow {
  title: string;
  year?: number;
  /** IMDb id ("tt0111161"), when the file has one. It finds the title exactly. */
  imdbId?: string;
  kind: ImportKind;
  /** 1 to 5, for rated rows. */
  stars?: number;
  /** When it was watched or rated, if the file says. */
  at?: number;
}

export type ImportSource = 'letterboxd' | 'imdb';

/** Splits CSV text into rows of cells. Handles quoted cells, doubled quotes and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

const when = (v?: string) => {
  const t = v ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : undefined;
};
const yearNum = (v?: string) => {
  const n = Number((v ?? '').slice(0, 4));
  return n > 1870 && n < 2200 ? n : undefined;
};

/**
 * Works out which site a file came from and what its rows mean.
 * `fileName` settles the one case the columns cannot: Letterboxd's watched.csv and
 * watchlist.csv have identical columns.
 */
export function readExport(
  text: string,
  fileName = '',
): { source: ImportSource; rows: ImportRow[] } | { error: string } {
  const table = parseCsv(text);
  if (table.length < 2) return { error: 'That file has no rows.' };
  const head = table[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => head.indexOf(name);
  const body = table.slice(1);
  const name = fileName.toLowerCase();

  // IMDb: every row carries the title's IMDb id in "Const".
  if (col('const') >= 0) {
    const [iId, iTitle, iYear, iRating, iRated, iAdded] = [
      col('const'),
      col('title'),
      col('year'),
      col('your rating'),
      col('date rated'),
      col('created'),
    ];
    const rows = body.flatMap((r): ImportRow[] => {
      const imdbId = r[iId]?.trim();
      if (!/^tt\d+$/.test(imdbId ?? '')) return [];
      const base = { title: r[iTitle]?.trim() || imdbId, year: yearNum(r[iYear]), imdbId };
      const rating = Number(r[iRating]);
      // IMDb rates out of 10; the library keeps five stars.
      return rating > 0
        ? [{ ...base, kind: 'rated', stars: Math.min(5, Math.max(1, Math.round(rating / 2))), at: when(r[iRated]) }]
        : [{ ...base, kind: 'watchlist', at: when(r[iAdded]) }];
    });
    return rows.length ? { source: 'imdb', rows } : { error: 'No titles were found in that IMDb file.' };
  }

  // Letterboxd: a name and a year. ratings.csv and diary.csv also have a rating.
  if (col('name') >= 0 && col('year') >= 0) {
    const [iName, iYear, iRating, iDate, iWatched] = [
      col('name'),
      col('year'),
      col('rating'),
      col('date'),
      col('watched date'),
    ];
    const list = name.includes('watchlist');
    const rows = body.flatMap((r): ImportRow[] => {
      const title = r[iName]?.trim();
      if (!title) return [];
      const base = { title, year: yearNum(r[iYear]), at: when(r[iWatched]) ?? when(r[iDate]) };
      const rating = iRating >= 0 ? Number(r[iRating]) : 0;
      // Letterboxd has half stars; round up so a 4.5 stays a top rating.
      if (rating > 0) return [{ ...base, kind: 'rated', stars: Math.min(5, Math.max(1, Math.ceil(rating))) }];
      return [{ ...base, kind: list ? 'watchlist' : 'seen' }];
    });
    return rows.length ? { source: 'letterboxd', rows } : { error: 'No films were found in that Letterboxd file.' };
  }

  return { error: 'This does not look like a Letterboxd or IMDb export (a .csv file).' };
}

/** From search results, the one that is this title: same year (or one off) and the closest name. */
export function bestMatch<T extends { title?: string; name?: string; release_date?: string; first_air_date?: string }>(
  results: T[],
  title: string,
  year?: number,
): T | undefined {
  const norm = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const want = norm(title);
  const scored = results
    .map((r, i) => {
      const y = Number((r.release_date ?? r.first_air_date ?? '').slice(0, 4)) || undefined;
      if (year && y && Math.abs(y - year) > 1) return null;
      const same = norm(r.title ?? r.name ?? '') === want;
      return { r, score: (same ? 10 : 0) + (year && y === year ? 5 : 0) - i * 0.1 };
    })
    .filter((x): x is { r: T; score: number } => x !== null)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.r;
}
