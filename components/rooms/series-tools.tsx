'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftRight, ArrowUpRight, Check, Dice5, Plus, RefreshCw, Search, Star, Trophy, X } from 'lucide-react';
import type { MoodConfig } from '@/config/moods';
import { languageName } from '@/config/languages';
import { regionName } from '@/config/regions';
import { api } from '@/lib/tmdb/browser';
import { tvQuery } from '@/lib/queries';
import { TV_GENRE_NAMES, tvGenres } from '@/lib/tv';
import { useDebounced, useFocus } from '@/lib/hooks';
import { pickUnseen, randomPage } from '@/lib/recommend/surprise';
import { useLibrary } from '@/store/library';
import { Go, go, useRoomActive } from '@/components/shell/nav';
import { EmptyNote, ErrorNote, GRID, GridSkeleton, Pic, Seg } from '@/components/ui/kit';
import { TvTile } from '@/components/ui/TvTile';
import { cn, formatDate, formatVotes, yearOf } from '@/lib/utils';
import type { Paginated, TvDetails, TvSummary, WatchProvider } from '@/types/tmdb';

export type Kind = 'film' | 'tv';

/** The Films / Series switch the tools share. */
export function KindSwitch({ value, onChange, className }: { value: Kind; onChange: (k: Kind) => void; className?: string }) {
  return (
    <Seg
      label="Films or series"
      value={value}
      onChange={onChange}
      className={className}
      options={[
        { value: 'film', label: 'Films' },
        { value: 'tv', label: 'Series' },
      ]}
    />
  );
}

const discoverTv = (params: Record<string, string | number>) => api<Paginated<TvSummary>>('discover/tv', params);
const unique = (list: TvSummary[]) => Array.from(new Map(list.map((s) => [s.id, s])).values());

/* ------------------------------------------------------------------ Moods */

/** Series for a mood: the mood's genres translated for series, its themes, and a quality bar. */
export function MoodSeries({ mood, keywords, lang }: { mood: MoodConfig; keywords: number[]; lang: string }) {
  const { region, focus } = useFocus();
  const seen = useLibrary((s) => s.tvSeen);
  const q = useQuery({
    queryKey: ['mood-series', mood.id, keywords, lang, region, focus],
    staleTime: 1000 * 60 * 30,
    queryFn: async () => {
      const genres = tvGenres(mood.withGenres);
      const base: Record<string, string | number> = {
        'vote_average.gte': mood.minRating,
        // Series collect far fewer votes than films.
        'vote_count.gte': lang ? 30 : Math.max(60, Math.round(mood.minVotes / 4)),
        sort_by: mood.sort === 'rating' ? 'vote_average.desc' : 'popularity.desc',
      };
      if (genres.length) base.with_genres = genres.join('|');
      const without = tvGenres(mood.withoutGenres ?? []).filter((g) => !genres.includes(g));
      if (without.length) base.without_genres = without.join(',');
      if (lang) base.with_original_language = lang;
      const gather = async (p: Record<string, string | number>) => {
        const [themed, plain, plain2] = await Promise.all([
          keywords.length ? discoverTv({ ...p, with_keywords: keywords.join('|') }).catch(() => null) : null,
          discoverTv(p),
          discoverTv({ ...p, page: 2 }).catch(() => null),
        ]);
        return unique([...(themed?.results ?? []), ...plain.results, ...(plain2?.results ?? [])]);
      };
      // Series from the viewer's own country first, unless a language was chosen or "worldwide" is set.
      const local =
        !lang && focus !== 'world'
          ? await gather({ ...base, with_origin_country: region, 'vote_count.gte': 15 }).catch(() => [])
          : [];
      const world = focus === 'local' && !lang ? [] : await gather(base);
      return unique([...local.slice(0, focus === 'local' ? 40 : 12), ...world]);
    },
  });
  const shows = (q.data ?? []).filter((s) => !seen[s.id]).slice(0, 36);

  if (q.isLoading) return <GridSkeleton />;
  if (q.isError) return <ErrorNote error={q.error} onRetry={() => q.refetch()} />;
  if (!shows.length) return <EmptyNote title="No series fit">Drop the language, or try another mood.</EmptyNote>;
  return (
    <ul className={GRID}>
      {shows.map((s, i) => (
        <li key={s.id}>
          <TvTile show={s} priority={i < 6} />
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------ Surprise Me */

/** One random, well-liked series. Never one you have watched, never the same twice in a visit. */
export function SurpriseSeries() {
  const { region, focus } = useFocus();
  const [rollId, setRollId] = useState(0);
  const shown = useRef(new Set<number>());
  const saved = useLibrary((s) => s.tvWatchlist);
  const toggle = useLibrary((s) => s.toggleTvWatchlist);

  const roll = useQuery({
    queryKey: ['surprise-series', region, focus, rollId],
    staleTime: Infinity,
    gcTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<TvSummary | null> => {
      const local = focus === 'local' || (focus === 'mostly' && rollId % 4 !== 3);
      const params: Record<string, string | number> = local
        ? { 'vote_average.gte': 6.8, 'vote_count.gte': 20, with_origin_country: region }
        : { 'vote_average.gte': 7.2, 'vote_count.gte': 300 };
      const exclude = new Set<number>([...shown.current, ...Object.keys(useLibrary.getState().tvSeen).map(Number)]);
      const first = await discoverTv(params);
      if (!first.total_results) return null;
      for (let i = 0; i < 6; i++) {
        const page = randomPage(first.total_pages);
        const data = page === 1 ? first : await discoverTv({ ...params, page });
        const pick = pickUnseen(data.results, exclude);
        if (pick) {
          shown.current.add(pick.id);
          return pick;
        }
      }
      return null;
    },
  });
  const s = roll.data;
  const busy = roll.isFetching;
  const on = s ? Boolean(saved[s.id]) : false;

  return (
    <div aria-live="polite">
      <button type="button" className="btn-solid mb-6" onClick={() => setRollId((n) => n + 1)} disabled={busy}>
        <Dice5 className={cn('h-4 w-4', busy && 'animate-spin')} aria-hidden /> {s ? 'Roll again' : 'Roll'}
      </button>
      {roll.isError && <ErrorNote error={roll.error} onRetry={() => setRollId((n) => n + 1)} />}
      {roll.isSuccess && !s && <ErrorNote message="No series left to surprise you with this visit. Come back later." />}
      {busy && !s && <div className="skeleton h-[min(58vh,560px)]" />}
      {s && (
        <article
          key={s.id}
          data-theme="night"
          className="fade-in relative overflow-hidden rounded-[2rem] bg-island text-ink shadow-[0_50px_100px_-40px_rgba(0,0,0,0.95)] ring-1 ring-line"
        >
          <div className="absolute inset-0">
            <Pic path={s.backdrop_path} kind="backdrop" alt="" sizes="100vw" className="opacity-50" />
            <div className="absolute inset-0 bg-gradient-to-r from-paper via-paper/75 to-paper/10" />
          </div>
          <div className="relative grid min-h-[min(58vh,560px)] items-end gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_240px]">
            <div>
              <p className="t-mono text-dim">
                Series · {yearOf(s.first_air_date) ?? 'TBA'} · ★ {s.vote_average.toFixed(1)} ·{' '}
                {s.genre_ids
                  .map((g) => TV_GENRE_NAMES[g])
                  .filter(Boolean)
                  .slice(0, 3)
                  .join(' / ')}
              </p>
              <h2 className="t-display mt-4 max-w-[14ch] text-balance text-[clamp(2.6rem,7vw,6.5rem)]">{s.name}</h2>
              <p className="mt-5 line-clamp-4 max-w-2xl text-[16px] leading-relaxed text-ink/85">
                {s.overview || 'No synopsis yet.'}
              </p>
              <div className="mt-7 flex flex-wrap gap-2.5">
                <Go href={`/tv/${s.id}`} className="btn-solid">
                  Open the series <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Go>
                <button type="button" className={cn('btn', on && 'btn-on')} aria-pressed={on} onClick={() => toggle(s)}>
                  {on ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
                  {on ? 'On your watchlist' : 'Add to watchlist'}
                </button>
              </div>
            </div>
            <div className="relative hidden aspect-[2/3] rotate-3 overflow-hidden rounded-2xl shadow-[0_30px_60px_-20px_rgba(0,0,0,0.9)] ring-1 ring-ink/20 transition duration-500 ease-expo hover:rotate-0 hover:scale-105 lg:block">
              <Pic path={s.poster_path} kind="poster" alt={`Poster of ${s.name}`} sizes="240px" priority title={s.name} />
            </div>
          </div>
        </article>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- For You */

/**
 * Series picked from the ones you liked. Each liked series suggests others; a suggestion that
 * several of yours point to, or that a favourite points to strongly, ranks higher.
 */
export function ForYouSeries() {
  const lib = useLibrary();
  const [round, setRound] = useState(0);

  // What counts as liking a series: 4–5 stars most, then your watchlist, then watched and not rated low.
  const seeds = useMemo(() => {
    const weight = new Map<number, number>();
    Object.entries(lib.tvSeen).forEach(([id]) => weight.set(Number(id), 0.6));
    Object.entries(lib.tvWatchlist).forEach(([id]) => weight.set(Number(id), 0.8));
    Object.entries(lib.tvRatings).forEach(([id, r]) => weight.set(Number(id), r.stars >= 4 ? 0.6 + r.stars * 0.2 : r.stars === 3 ? 0.4 : 0));
    return Array.from(weight, ([id, w]) => ({ id, w }))
      .filter((s) => s.w > 0)
      .sort((a, b) => b.w - a.w)
      .slice(0, 12);
  }, [lib.tvSeen, lib.tvWatchlist, lib.tvRatings]);

  const details = useQueries({ queries: seeds.map((s) => ({ ...tvQuery(s.id), enabled: lib.hydrated })) });
  const loading = details.some((d) => d.isLoading);
  const failed = details.length > 0 && details.every((d) => d.isError);
  const loaded = details.map((d) => d.data?.id ?? 0).join('.');

  const picks = useMemo(() => {
    const known = new Set([...Object.keys(lib.tvSeen), ...Object.keys(lib.tvWatchlist), ...Object.keys(lib.tvRatings)].map(Number));
    const byId = new Map<number, { show: TvSummary; score: number; because: { name: string; w: number }[] }>();
    details.forEach((d, i) => {
      const seed = d.data;
      if (!seed) return;
      (seed.recommendations?.results ?? []).forEach((r, rank) => {
        if (known.has(r.id) || !r.poster_path) return;
        const entry = byId.get(r.id) ?? { show: r, score: 0, because: [] };
        entry.score += seeds[i].w * (1 / (1 + rank * 0.15)) + (r.vote_count > 50 ? r.vote_average / 40 : 0);
        entry.because.push({ name: seed.name, w: seeds[i].w });
        byId.set(r.id, entry);
      });
    });
    const ranked = Array.from(byId.values()).sort((a, b) => b.score - a.score);
    // "Fresh picks" moves on to the next thirty, and back to the start after the last.
    const pages = Math.max(1, Math.ceil(ranked.length / 30));
    return ranked.slice((round % pages) * 30, (round % pages) * 30 + 30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, round, seeds, lib.tvSeen, lib.tvWatchlist, lib.tvRatings]);

  if (!lib.hydrated) return <GridSkeleton />;
  if (!seeds.length)
    return (
      <EmptyNote title="Teach it your taste in series">
        Save or rate a few series on{' '}
        <Go className="text-ink underline underline-offset-4" href="/tv">
          TV Shows
        </Go>
        . This feed builds itself from the ones you like.
      </EmptyNote>
    );
  if (loading) return <GridSkeleton count={10} />;
  if (failed) return <ErrorNote error={details[0].error} onRetry={() => details.forEach((d) => d.refetch())} />;
  if (!picks.length)
    return <EmptyNote title="No picks yet">Save or rate a few more series and they will appear here.</EmptyNote>;

  return (
    <>
      <div className="mb-7 flex items-end gap-4">
        <div>
          <p className="t-mono text-dim">Picked for you · read from {seeds.length} series you like</p>
          <h2 className="t-display mt-2 text-[clamp(1.7rem,3vw,2.6rem)]">{picks.length} series, best match first</h2>
        </div>
        <span className="mb-2.5 h-px flex-1 bg-line" aria-hidden />
        <button type="button" className="btn btn-sm mb-1" onClick={() => setRound((r) => r + 1)}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Fresh picks
        </button>
      </div>
      <ul className={GRID}>
        {picks.map(({ show, because }, i) => {
          const top = because.slice().sort((a, b) => b.w - a.w)[0];
          return (
            <li key={show.id}>
              <TvTile
                show={show}
                priority={i < 6}
                note={
                  <span className="block text-[11.5px] leading-snug text-dim">
                    Because you liked {top.name}
                    {because.length > 1 ? ` and ${because.length - 1} more` : ''}
                  </span>
                }
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* ---------------------------------------------------------------- Compare */

interface PickedShow {
  id: number;
  name: string;
  poster_path: string | null;
  first_air_date: string;
}

const tvStreams = (s: TvDetails, region: string): WatchProvider[] => {
  const r = s['watch/providers']?.results?.[region];
  return Array.from(new Map([...(r?.flatrate ?? []), ...(r?.free ?? []), ...(r?.ads ?? [])].map((p) => [p.provider_id, p])).values());
};
const episodeLength = (s: TvDetails) => (s.episode_run_time?.length ? Math.round(s.episode_run_time.reduce((a, b) => a + b, 0) / s.episode_run_time.length) : null);

/** Two series side by side. The pair lives in the address as ?tv=1&a=…&b=…. */
export function CompareSeries() {
  const active = useRoomActive();
  const sp = useSearchParams();
  const region = useLibrary((s) => s.region);
  const [picks, setPicks] = useState<PickedShow[]>([]);

  const ids = active && sp?.get('tv') ? [sp.get('a'), sp.get('b')].map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  const seedA = useQuery({ ...tvQuery(ids[0] ?? 0), enabled: Boolean(ids[0]) });
  const seedB = useQuery({ ...tvQuery(ids[1] ?? 0), enabled: Boolean(ids[1]) });
  const seeded = useRef('');
  useEffect(() => {
    const key = ids.join('.');
    if (!key || seeded.current === key) return;
    const found = [seedA.data, seedB.data].filter((d): d is TvDetails => Boolean(d));
    if (found.length !== ids.length) return;
    seeded.current = key;
    setPicks(found.map((d) => ({ id: d.id, name: d.name, poster_path: d.poster_path, first_air_date: d.first_air_date })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join('.'), seedA.data, seedB.data]);

  useEffect(() => {
    if (!active) return;
    const asked = ids.join('.');
    if (asked && seeded.current !== asked && picks.length === 0) return;
    seeded.current = picks.map((p) => p.id).join('.');
    go(`/recommend/compare?tv=1${picks.map((p, i) => `&${i ? 'b' : 'a'}=${p.id}`).join('')}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, picks]);

  const a = useQuery({ ...tvQuery(picks[0]?.id ?? 0), enabled: Boolean(picks[0]) });
  const b = useQuery({ ...tvQuery(picks[1]?.id ?? 0), enabled: Boolean(picks[1]) });

  return (
    <>
      <div className="max-w-3xl">
        <SeriesPicker value={picks} onChange={setPicks} />
        {picks.length === 2 && (
          <button type="button" className="btn btn-sm mt-3" onClick={() => setPicks([picks[1], picks[0]])}>
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden /> Swap sides
          </button>
        )}
      </div>
      <div className="mt-12" aria-live="polite">
        {picks.length < 2 ? (
          <EmptyNote title={picks.length ? 'One more series' : 'Pick two series'}>
            Search above and choose two. Their scores, seasons, people and where to watch appear side by side.
          </EmptyNote>
        ) : a.isError || b.isError ? (
          <ErrorNote error={a.error ?? b.error} onRetry={() => (a.refetch(), b.refetch())} />
        ) : !a.data || !b.data ? (
          <div className="skeleton h-[520px] rounded-3xl" />
        ) : (
          <SeriesTable a={a.data} b={b.data} region={region} />
        )}
      </div>
    </>
  );
}

/** Search box that holds up to two series. */
function SeriesPicker({ value, onChange }: { value: PickedShow[]; onChange: (v: PickedShow[]) => void }) {
  const id = useId();
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 250);
  const { data, isFetching } = useQuery({
    queryKey: ['pick-series', query],
    enabled: query.length >= 2,
    queryFn: ({ signal }) => api<Paginated<TvSummary>>('search/tv', { query }, signal),
    staleTime: 1000 * 60 * 10,
  });
  const results = (data?.results ?? []).filter((s) => !value.some((v) => v.id === s.id)).slice(0, 7);
  const full = value.length >= 2;

  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-2">
          {value.map((s) => (
            <li key={s.id} className="flex items-center gap-2.5 rounded-2xl border border-line bg-ink/[0.04] py-1.5 pl-1.5 pr-2">
              <span className="relative h-12 w-8 shrink-0 overflow-hidden rounded-lg">
                <Pic path={s.poster_path} kind="poster" alt="" sizes="32px" title={s.name} />
              </span>
              <span className="min-w-0">
                <span className="block max-w-[11rem] truncate text-[13.5px] font-semibold">{s.name}</span>
                <span className="font-mono text-[10.5px] text-dim">{yearOf(s.first_air_date) ?? 'TBA'}</span>
              </span>
              <button
                type="button"
                className="icon-btn h-7 w-7"
                aria-label={`Remove ${s.name}`}
                onClick={() => onChange(value.filter((v) => v.id !== s.id))}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <div className="relative">
          <label htmlFor={id} className="sr-only">
            Add a series to compare
          </label>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" aria-hidden />
          <input
            id={id}
            className="field min-h-[48px] pl-11"
            placeholder="Add a series to compare…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
          />
          {query.length >= 2 && (
            <ul className="navbar-panel absolute left-0 right-0 top-[calc(100%+8px)] z-20 max-h-[22rem] overflow-y-auto rounded-2xl p-1.5">
              {results.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition hover:bg-ink/[0.07]"
                    onClick={() => {
                      onChange([...value, { id: s.id, name: s.name, poster_path: s.poster_path, first_air_date: s.first_air_date }]);
                      setQ('');
                    }}
                  >
                    <span className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg">
                      <Pic path={s.poster_path} kind="poster" alt="" sizes="40px" title={s.name} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold">{s.name}</span>
                      <span className="font-mono text-[11px] text-dim">
                        {yearOf(s.first_air_date) ?? 'TBA'}
                        {s.vote_count > 0 && ` · ★ ${s.vote_average.toFixed(1)}`}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {!results.length && (
                <li className="px-3 py-3 text-[13.5px] text-dim">{isFetching ? 'Searching…' : 'No series found.'}</li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function SeriesTable({ a, b, region }: { a: TvDetails; b: TvDetails; region: string }) {
  const shows = [a, b] as const;
  const better = (x: number | null | undefined, y: number | null | undefined, lowerWins = false) => {
    if (!x || !y || x === y) return null;
    return (lowerWins ? x < y : x > y) ? 0 : 1;
  };
  const cast = [a, b].map((s) => (s.credits?.cast ?? []).slice(0, 4));
  const sharedCast = new Set(cast[0].filter((c) => cast[1].some((d) => d.id === c.id)).map((c) => c.id));
  const sharedGenres = new Set(a.genres.filter((g) => b.genres.some((h) => h.id === g.id)).map((g) => g.id));
  const prov = [tvStreams(a, region), tvStreams(b, region)];
  const rating = better(a.vote_average, b.vote_average);
  const fewer = better(a.number_of_episodes, b.number_of_episodes, true);
  const verdict = [
    rating !== null && `${shows[rating].name} is rated higher (${shows[rating].vote_average.toFixed(1)} against ${shows[1 - rating].vote_average.toFixed(1)})`,
    fewer !== null && `${shows[fewer].name} is the shorter commitment (${shows[fewer].number_of_episodes} episodes against ${shows[1 - fewer].number_of_episodes})`,
    prov[0].length > 0 !== prov[1].length > 0 && `only ${shows[prov[0].length ? 0 : 1].name} is streaming in ${regionName(region)}`,
  ].filter(Boolean) as string[];
  const rows: { label: string; win?: number | null; note?: string; cells: [ReactNode, ReactNode] }[] = [
    {
      label: 'TMDB score',
      win: rating,
      cells: shows.map((s) => (
        <span key={s.id} className="inline-flex items-center gap-1.5">
          <Star className="h-4 w-4 fill-gold text-gold" aria-hidden />
          <span className="t-display text-2xl sm:text-3xl">{s.vote_count ? s.vote_average.toFixed(1) : '—'}</span>
        </span>
      )) as [ReactNode, ReactNode],
    },
    { label: 'Votes', win: better(a.vote_count, b.vote_count), cells: [a, b].map((s) => (s.vote_count ? formatVotes(s.vote_count) : '—')) as [string, string] },
    { label: 'Seasons', cells: [String(a.number_of_seasons || '—'), String(b.number_of_seasons || '—')] },
    { label: 'Episodes', win: fewer, note: 'fewer', cells: [String(a.number_of_episodes || '—'), String(b.number_of_episodes || '—')] },
    {
      label: 'Episode length',
      cells: [a, b].map((s) => (episodeLength(s) ? `${episodeLength(s)} min` : '—')) as [string, string],
    },
    { label: 'First aired', cells: [formatDate(a.first_air_date), formatDate(b.first_air_date)] },
    {
      label: 'Status',
      cells: [a, b].map((s) => (s.in_production ? 'Still running' : s.status || '—')) as [string, string],
    },
    { label: 'Language', cells: [languageName(a.original_language), languageName(b.original_language)] },
    {
      label: 'Genres',
      cells: shows.map((s) => (
        <span key={s.id} className="flex flex-wrap justify-center gap-1">
          {s.genres.map((g) => (
            <span
              key={g.id}
              className={cn(
                'rounded-full border px-2 py-0.5 text-[12px]',
                sharedGenres.has(g.id) ? 'border-transparent bg-ink text-paper' : 'border-line text-dim',
              )}
            >
              {g.name}
            </span>
          ))}
        </span>
      )) as [ReactNode, ReactNode],
    },
    {
      label: 'Created by',
      cells: [a, b].map((s) => s.created_by?.map((c) => c.name).join(', ') || '—') as [string, string],
    },
    {
      label: 'Starring',
      cells: cast.map((list, i) => (
        <span key={i} className="flex flex-col items-center gap-0.5">
          {list.map((c) => (
            <Go
              key={c.id}
              href={`/person/${c.id}`}
              className={cn('transition-colors hover:text-ink', sharedCast.has(c.id) ? 'font-semibold text-ink' : 'text-ink/80')}
            >
              {c.name}
              {sharedCast.has(c.id) && <span className="ml-1.5 text-[11px] text-dim">in both</span>}
            </Go>
          ))}
          {!list.length && '—'}
        </span>
      )) as [ReactNode, ReactNode],
    },
    { label: 'Network', cells: [a, b].map((s) => s.networks?.map((n) => n.name).slice(0, 2).join(', ') || '—') as [string, string] },
    {
      label: `Streaming in ${regionName(region)}`,
      cells: prov.map((list, i) => (
        <span key={i} className="flex flex-wrap items-center justify-center gap-1.5">
          {list.length ? (
            list.slice(0, 5).map((p) => (
              <span key={p.provider_id} className="relative h-9 w-9 overflow-hidden rounded-lg ring-1 ring-line" title={p.provider_name}>
                <Pic path={p.logo_path} kind="logo" alt={p.provider_name} sizes="36px" />
              </span>
            ))
          ) : (
            <span className="text-dim">Not streaming</span>
          )}
        </span>
      )) as [ReactNode, ReactNode],
    },
  ];
  const shownRows = rows.filter((r) => r.label !== 'Episode length' || episodeLength(a) || episodeLength(b));

  return (
    <div className="overflow-hidden rounded-[2rem] border border-line bg-island">
      <div className="grid grid-cols-2">
        {shows.map((s, i) => (
          <Go key={s.id} href={`/tv/${s.id}`} className={cn('group relative block overflow-hidden p-4 sm:p-7', i === 0 && 'border-r border-line')}>
            <div className="absolute inset-0 opacity-25 transition-opacity duration-500 group-hover:opacity-40" aria-hidden>
              <Pic path={s.backdrop_path ?? s.poster_path} kind="backdrop" alt="" sizes="50vw" />
              <div className="absolute inset-0 bg-gradient-to-t from-island via-island/70 to-island/30" />
            </div>
            <div className="relative flex flex-col items-center text-center">
              <span className="relative block aspect-[2/3] w-[min(100%,190px)] overflow-hidden rounded-2xl shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)] ring-1 ring-white/15 transition duration-500 ease-expo group-hover:-translate-y-1.5">
                <Pic path={s.poster_path} kind="poster" alt={`Poster of ${s.name}`} sizes="190px" title={s.name} />
              </span>
              <h2 className="t-display mt-5 text-balance text-[clamp(1.2rem,2.6vw,2.2rem)] leading-tight tracking-[-0.03em]">{s.name}</h2>
              <p className="t-mono mt-2 text-dim">{yearOf(s.first_air_date) ?? 'TBA'} · series</p>
            </div>
          </Go>
        ))}
      </div>
      {verdict.length > 0 && (
        <p className="flex items-start gap-3 border-t border-line bg-ink/[0.03] px-5 py-4 text-[14.5px] sm:px-7">
          <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden />
          <span className="first-letter:uppercase">{verdict.join('; ')}.</span>
        </p>
      )}
      <dl>
        {shownRows.map((r) => (
          <div key={r.label} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-line px-3 py-4 text-center text-[14.5px] sm:gap-6 sm:px-7">
            {[0, 1].map((i) => (
              <dd key={i} className={cn('min-w-0', i === 1 && 'order-3', r.win == null || r.win === i ? 'text-ink' : 'text-dim')}>
                {r.cells[i]}
                {r.win === i && (
                  <span className="mx-auto mt-1.5 block h-0.5 w-8 rounded-full bg-ink" title={r.note ?? 'higher'} aria-label={`better: ${r.note ?? 'higher'}`} />
                )}
              </dd>
            ))}
            <dt className="t-mono order-2 w-[5.5rem] text-dim sm:w-36">{r.label}</dt>
          </div>
        ))}
      </dl>
    </div>
  );
}
