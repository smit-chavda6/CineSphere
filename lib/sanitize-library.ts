/**
 * Library data arrives from three places the app does not control: a file someone imports,
 * the row stored in their account, and whatever is sitting in browser storage. All three pass
 * through here before they become state. Every section is rebuilt from scratch and an entry is
 * kept only if it has the shape the rest of the app reads; anything else is dropped. Without
 * this, one malformed entry (a `null` where an object is expected) is saved and then breaks the
 * app on every load.
 */

const MAX_ENTRIES = 5000; // per section; far above any real library
const MAX_TEXT = 300;

type Rec = Record<string, unknown>;
const isObj = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);
const text = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.slice(0, max) : null);
const pathOrNull = (v: unknown) => (typeof v === 'string' && /^\/[\w.-]+$/.test(v) ? v : null);
const ints = (v: unknown, max = MAX_ENTRIES) =>
  Array.isArray(v) ? Array.from(new Set(v.map(int).filter((x): x is number => x !== null))).slice(0, max) : [];

/** A record keyed by a positive integer id, each value rebuilt by `make` (null drops it). */
function byId<T>(v: unknown, make: (value: Rec, id: number) => T | null): Record<number, T> {
  const out: Record<number, T> = {};
  if (!isObj(v)) return out;
  let n = 0;
  for (const key of Object.keys(v)) {
    const id = Number(key);
    if (!Number.isInteger(id) || id <= 0 || !isObj(v[key])) continue;
    const made = make(v[key] as Rec, id);
    if (made === null) continue;
    out[id] = made;
    if (++n >= MAX_ENTRIES) break;
  }
  return out;
}

function list<T>(v: unknown, make: (value: Rec) => T | null, max: number): T[] {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const item of v) {
    if (!isObj(item)) continue;
    const made = make(item);
    if (made !== null) out.push(made);
    if (out.length >= max) break;
  }
  return out;
}

const SWIPES = new Set(['like', 'skip', 'watch', 'seen']);
const stars = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5 ? v : null);

/**
 * Returns the library sections in `raw`, cleaned, or null when `raw` is not a CineSphere
 * library at all. The result is loosely typed on purpose: the store casts it to its own
 * state shape, which this function is written to match.
 */
export function sanitizeLibrary(raw: unknown) {
  if (!isObj(raw) || raw.app !== 'cinesphere') return null;
  if (!isObj(raw.movies) || !isObj(raw.watchlist) || !isObj(raw.seen)) return null;

  const movies = byId(raw.movies, (m, id) => {
    const title = text(m.title);
    if (title === null) return null;
    return {
      id,
      title,
      poster_path: pathOrNull(m.poster_path),
      backdrop_path: pathOrNull(m.backdrop_path),
      release_date: text(m.release_date, 20) ?? '',
      vote_average: num(m.vote_average),
      vote_count: num(m.vote_count),
      original_language: text(m.original_language, 10) ?? undefined,
      genre_ids: ints(m.genre_ids, 20),
      runtime: typeof m.runtime === 'number' && Number.isFinite(m.runtime) ? m.runtime : undefined,
      directors: Array.isArray(m.directors)
        ? list(m.directors, (d) => (int(d.id) && text(d.name) !== null ? { id: d.id as number, name: text(d.name)! } : null), 10)
        : undefined,
    };
  });

  const series = byId(raw.series, (s, id) => {
    const name = text(s.name);
    if (name === null) return null;
    return {
      id,
      name,
      poster_path: pathOrNull(s.poster_path),
      backdrop_path: pathOrNull(s.backdrop_path),
      first_air_date: text(s.first_air_date, 20) ?? '',
      vote_average: num(s.vote_average),
      vote_count: num(s.vote_count),
      genre_ids: ints(s.genre_ids, 20),
      original_language: text(s.original_language, 10) ?? undefined,
    };
  });

  const at = (v: Rec) => ({ at: num(v.at) });
  const rating = (v: Rec) => (stars(v.stars) === null ? null : { stars: v.stars as number, at: num(v.at) });

  return {
    movies,
    watchlist: byId(raw.watchlist, (v) => ({
      addedAt: num(v.addedAt),
      tags: Array.isArray(v.tags) ? v.tags.filter((t): t is string => typeof t === 'string').slice(0, 20).map((t) => t.slice(0, 60)) : [],
    })),
    seen: byId(raw.seen, at),
    ratings: byId(raw.ratings, rating),
    notInterested: byId(raw.notInterested, at),
    lists: list(
      raw.lists,
      (l) => {
        const id = text(l.id, 40);
        const name = text(l.name, 80);
        if (!id || name === null) return null;
        return { id, name: name || 'Untitled list', movieIds: ints(l.movieIds), tvIds: ints(l.tvIds), createdAt: num(l.createdAt) };
      },
      200,
    ),
    swipes: list(
      raw.swipes,
      (s) => {
        const id = int(s.id);
        if (id === null || typeof s.action !== 'string' || !SWIPES.has(s.action)) return null;
        return { id, action: s.action, at: num(s.at), added: s.added === true ? true : undefined };
      },
      500,
    ),
    savedFilters: list(
      raw.savedFilters,
      (f) => {
        const id = text(f.id, 40);
        const query = text(f.query, 2000);
        if (!id || query === null) return null;
        return { id, name: text(f.name, 80) || 'My filter', query, at: num(f.at) };
      },
      30,
    ),
    following: list(
      raw.following,
      (p) => {
        const id = int(p.id);
        const name = text(p.name);
        if (id === null || name === null) return null;
        return { id, name, profile_path: pathOrNull(p.profile_path), department: text(p.department, 40) ?? undefined, at: num(p.at) };
      },
      40,
    ),
    series,
    tvWatchlist: byId(raw.tvWatchlist, (v) => ({ addedAt: num(v.addedAt) })),
    tvSeen: byId(raw.tvSeen, at),
    tvRatings: byId(raw.tvRatings, rating),
    tvProgress: byId(raw.tvProgress, (p) => {
      if (!isObj(p.counts)) return null;
      const counts: Record<number, number> = {};
      const watched: Record<number, number[]> = {};
      for (const key of Object.keys(p.counts).slice(0, 200)) {
        const season = Number(key);
        const count = (p.counts as Rec)[key];
        // An episode count is a loop bound elsewhere, so it is capped.
        if (!Number.isInteger(season) || season < 0 || typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > 2000) continue;
        counts[season] = count;
        const eps = isObj(p.watched) ? (p.watched as Rec)[key] : undefined;
        watched[season] = ints(eps, 2000).filter((e) => e <= count).sort((a, b) => a - b);
      }
      return { counts, watched, at: num(p.at) };
    }),
    recentSearches: Array.isArray(raw.recentSearches)
      ? raw.recentSearches.filter((s): s is string => typeof s === 'string' && s.trim() !== '').slice(0, 8).map((s) => s.slice(0, 120))
      : [],
  };
}

/** An empty library in the shape `sanitizeLibrary` accepts. */
export const EMPTY_LIBRARY = { app: 'cinesphere', movies: {}, watchlist: {}, seen: {} } as const;
