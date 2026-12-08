'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftRight, ArrowUpRight, Star, Trophy } from 'lucide-react';
import { filmLiteQuery, filmQuery } from '@/lib/queries';
import { formatRuntime } from '@/lib/recommend/time';
import { languageName } from '@/config/languages';
import { regionName } from '@/config/regions';
import { useLibrary } from '@/store/library';
import { Go, go, useRoomActive } from '@/components/shell/nav';
import { EmptyNote, ErrorNote, Pic, Room } from '@/components/ui/kit';
import { MoviePicker, type PickedMovie } from '@/components/ui/Poster';
import { cn, formatDate, formatMoney, formatVotes, yearOf } from '@/lib/utils';
import type { MovieDetails, WatchProvider } from '@/types/tmdb';
import { KindSwitch, CompareSeries, type Kind } from './series-tools';

const PATH = '/recommend/compare';

/** Two films side by side: the numbers, the people, and where each one can be watched. */
export function Compare() {
  const active = useRoomActive();
  const sp = useSearchParams();
  const region = useLibrary((s) => s.region);
  const [picks, setPicks] = useState<PickedMovie[]>([]);
  const [kind, setKind] = useState<Kind>('film');
  const tvLink = Boolean(sp?.get('tv'));
  // A link such as /recommend/compare?tv=1&a=1396&b=60059 opens on the series side.
  useEffect(() => {
    if (active && tvLink) setKind('tv');
  }, [active, tvLink]);
  const pickKind = (k: Kind) => {
    // Leave the other side's pair out of the address before switching.
    go(k === 'tv' ? `${PATH}?tv=1` : PATH, { replace: true });
    setKind(k);
  };

  // Arriving with /recommend/compare?a=27205&b=157336 (a film page links here with `a`).
  const ids = active && !tvLink ? [sp?.get('a'), sp?.get('b')].map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  const seedA = useQuery({ ...filmLiteQuery(ids[0] ?? 0), enabled: Boolean(ids[0]) });
  const seedB = useQuery({ ...filmLiteQuery(ids[1] ?? 0), enabled: Boolean(ids[1]) });
  const seeded = useRef('');
  useEffect(() => {
    const key = ids.join('.');
    if (!key || seeded.current === key) return;
    const found = [seedA.data, seedB.data].filter((d): d is MovieDetails => Boolean(d));
    if (found.length !== ids.length) return;
    seeded.current = key;
    setPicks(found.map((d) => ({ id: d.id, title: d.title, poster_path: d.poster_path, release_date: d.release_date })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join('.'), seedA.data, seedB.data]);

  // The pair lives in the address, so a comparison can be shared.
  useEffect(() => {
    if (!active || kind === 'tv' || new URLSearchParams(window.location.search).has('tv')) return;
    // The address names a pair that has not loaded yet: do not wipe it with an empty one.
    const asked = ids.join('.');
    if (asked && seeded.current !== asked && picks.length === 0) return;
    const qs = picks.map((p, i) => `${i ? 'b' : 'a'}=${p.id}`).join('&');
    seeded.current = picks.map((p) => p.id).join('.');
    go(`${PATH}${qs ? `?${qs}` : ''}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, picks, kind]);

  const a = useQuery({ ...filmQuery(picks[0]?.id ?? 0), enabled: Boolean(picks[0]) });
  const b = useQuery({ ...filmQuery(picks[1]?.id ?? 0), enabled: Boolean(picks[1]) });

  return (
    <Room
      mark="Compare · two titles, side by side"
      title="Which one tonight?"
      lede="Pick two films or two series. See their ratings, length, people and where to watch them next to each other."
      actions={
        kind === 'film' && picks.length === 2 && (
          <button type="button" className="btn" onClick={() => setPicks([picks[1], picks[0]])}>
            <ArrowLeftRight className="h-4 w-4" aria-hidden /> Swap sides
          </button>
        )
      }
    >
      <KindSwitch value={kind} onChange={pickKind} className="mb-6" />
      {kind === 'tv' && <CompareSeries />}
      <div className={cn('max-w-3xl', kind === 'tv' && 'hidden')}>
        <MoviePicker value={picks} onChange={setPicks} max={2} min={2} label="Add a film to compare…" />
      </div>

      <div className={cn('mt-12', kind === 'tv' && 'hidden')} aria-live="polite">
        {picks.length < 2 ? (
          <EmptyNote title={picks.length ? 'One more film' : 'Pick two films'}>
            Search above, or drag two posters in. You can also start from any film page with its Compare button.
          </EmptyNote>
        ) : a.isError || b.isError ? (
          <ErrorNote error={a.error ?? b.error} onRetry={() => (a.refetch(), b.refetch())} />
        ) : !a.data || !b.data ? (
          <div className="skeleton h-[520px] rounded-3xl" />
        ) : (
          <Table a={a.data} b={b.data} region={region} />
        )}
      </div>
    </Room>
  );
}

const directors = (m: MovieDetails) =>
  Array.from(new Map((m.credits?.crew ?? []).filter((c) => c.job === 'Director').map((c) => [c.id, c])).values());
const streams = (m: MovieDetails, region: string): WatchProvider[] => {
  const r = m['watch/providers']?.results?.[region];
  return Array.from(new Map([...(r?.flatrate ?? []), ...(r?.free ?? []), ...(r?.ads ?? [])].map((p) => [p.provider_id, p])).values());
};

function Table({ a, b, region }: { a: MovieDetails; b: MovieDetails; region: string }) {
  const films = [a, b] as const;
  /** 0 or 1 for the side that wins a row, null for a tie or when a value is missing. */
  const better = (x: number | null | undefined, y: number | null | undefined, lowerWins = false) => {
    if (!x || !y || x === y) return null;
    return (lowerWins ? x < y : x > y) ? 0 : 1;
  };
  const castA = (a.credits?.cast ?? []).slice(0, 6);
  const castB = (b.credits?.cast ?? []).slice(0, 6);
  const sharedCast = new Set(castA.filter((c) => castB.some((d) => d.id === c.id)).map((c) => c.id));
  const sharedGenres = new Set(a.genres.filter((g) => b.genres.some((h) => h.id === g.id)).map((g) => g.id));
  const prov = [streams(a, region), streams(b, region)];

  const rating = better(a.vote_average, b.vote_average);
  const shorter = better(a.runtime, b.runtime, true);
  const verdict = [
    rating !== null && `${films[rating].title} is rated higher (${films[rating].vote_average.toFixed(1)} against ${films[1 - rating].vote_average.toFixed(1)})`,
    shorter !== null && `${films[shorter].title} is ${Math.abs((a.runtime ?? 0) - (b.runtime ?? 0))} minutes shorter`,
    prov[0].length > 0 !== prov[1].length > 0 &&
      `only ${films[prov[0].length ? 0 : 1].title} is streaming in ${regionName(region)}`,
  ].filter(Boolean) as string[];

  return (
    <div className="overflow-hidden rounded-[2rem] border border-line bg-island">
      {/* the two films */}
      <div className="grid grid-cols-2">
        {films.map((m, i) => (
          <Go
            key={m.id}
            href={`/movie/${m.id}`}
            className={cn('group relative block overflow-hidden p-4 sm:p-7', i === 0 && 'border-r border-line')}
          >
            <div className="absolute inset-0 opacity-25 transition-opacity duration-500 group-hover:opacity-40" aria-hidden>
              <Pic path={m.backdrop_path ?? m.poster_path} kind="backdrop" alt="" sizes="50vw" />
              <div className="absolute inset-0 bg-gradient-to-t from-island via-island/70 to-island/30" />
            </div>
            <div className="relative flex flex-col items-center text-center">
              <span className="relative block aspect-[2/3] w-[min(100%,190px)] overflow-hidden rounded-2xl shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)] ring-1 ring-white/15 transition duration-500 ease-expo group-hover:-translate-y-1.5">
                <Pic path={m.poster_path} kind="poster" alt={`Poster of ${m.title}`} sizes="190px" title={m.title} />
              </span>
              <h2 className="t-display mt-5 text-balance text-[clamp(1.2rem,2.6vw,2.2rem)] leading-tight tracking-[-0.03em]">
                {m.title}
              </h2>
              <p className="t-mono mt-2 flex items-center gap-1.5 text-dim">
                {yearOf(m.release_date) ?? 'TBA'}
                <ArrowUpRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" aria-hidden />
              </p>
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
        <Row label="TMDB score" win={rating}>
          {films.map((m) => (
            <span key={m.id} className="inline-flex items-center gap-1.5">
              <Star className="h-4 w-4 fill-gold text-gold" aria-hidden />
              <span className="t-display text-2xl sm:text-3xl">{m.vote_count ? m.vote_average.toFixed(1) : '—'}</span>
            </span>
          ))}
        </Row>
        <Row label="Votes" win={better(a.vote_count, b.vote_count)}>
          {films.map((m) => (
            <span key={m.id}>{m.vote_count ? formatVotes(m.vote_count) : '—'}</span>
          ))}
        </Row>
        <Row label="Runtime" win={shorter} note="shorter">
          {films.map((m) => (
            <span key={m.id}>{m.runtime ? formatRuntime(m.runtime) : '—'}</span>
          ))}
        </Row>
        <Row label="Released">
          {films.map((m) => (
            <span key={m.id}>{formatDate(m.release_date)}</span>
          ))}
        </Row>
        <Row label="Language">
          {films.map((m) => (
            <span key={m.id}>{languageName(m.original_language)}</span>
          ))}
        </Row>
        <Row label="Genres">
          {films.map((m) => (
            <span key={m.id} className="flex flex-wrap justify-center gap-1">
              {m.genres.map((g) => (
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
          ))}
        </Row>
        <Row label="Director">
          {films.map((m) => (
            <span key={m.id}>
              {directors(m)
                .map((d) => d.name)
                .join(', ') || '—'}
            </span>
          ))}
        </Row>
        <Row label="Starring">
          {[castA, castB].map((cast, i) => (
            <span key={i} className="flex flex-col items-center gap-0.5">
              {cast.slice(0, 4).map((c) => (
                <Go
                  key={c.id}
                  href={`/person/${c.id}`}
                  className={cn('transition-colors hover:text-ink', sharedCast.has(c.id) ? 'font-semibold text-ink' : 'text-ink/80')}
                >
                  {c.name}
                  {sharedCast.has(c.id) && <span className="ml-1.5 text-[11px] text-dim">in both</span>}
                </Go>
              ))}
              {!cast.length && '—'}
            </span>
          ))}
        </Row>
        <Row label="Box office" win={better(a.revenue, b.revenue)}>
          {films.map((m) => (
            <span key={m.id}>{formatMoney(m.revenue)}</span>
          ))}
        </Row>
        <Row label={`Streaming in ${regionName(region)}`}>
          {prov.map((list, i) => (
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
          ))}
        </Row>
      </dl>
    </div>
  );
}

/** One line of the comparison: left value, label, right value. The winning side is marked. */
function Row({
  label,
  win = null,
  note,
  children,
}: {
  label: string;
  win?: number | null;
  note?: string;
  children: ReactNode[];
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-line px-3 py-4 text-center text-[14.5px] sm:gap-6 sm:px-7">
      {[0, 1].map((i) => (
        <dd
          key={i}
          className={cn(
            'min-w-0 transition-colors',
            i === 1 && 'order-3',
            win === null ? 'text-ink' : win === i ? 'text-ink' : 'text-dim',
          )}
        >
          {children[i]}
          {win === i && (
            <span className="mx-auto mt-1.5 block h-0.5 w-8 rounded-full bg-ink" title={note ?? 'higher'} aria-label={`better: ${note ?? 'higher'}`} />
          )}
        </dd>
      ))}
      <dt className="t-mono order-2 w-[5.5rem] text-dim sm:w-36">{label}</dt>
    </div>
  );
}
