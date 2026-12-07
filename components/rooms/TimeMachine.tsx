'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { api } from '@/lib/tmdb/browser';
import { G, GENRE_NAMES } from '@/config/genres';
import { ReelSkeleton, Room } from '@/components/ui/kit';
import { PosterReel } from '@/components/ui/Poster';
import { cn } from '@/lib/utils';
import { useFocus } from '@/lib/hooks';
import { blend, localize } from '@/lib/focus';
import type { MovieSummary, Paginated } from '@/types/tmdb';

const DECADES = Array.from({ length: 13 }, (_, i) => 1900 + i * 10);
const GROUPS = [
  G.drama,
  G.comedy,
  G.romance,
  G.action,
  G.thriller,
  G.crime,
  G.scifi,
  G.horror,
  G.animation,
  G.western,
  G.war,
  G.music,
];

export function TimeMachine() {
  const [decade, setDecade] = useState(1990);
  const [year, setYear] = useState('');
  const exact = /^\d{4}$/.test(year) ? Number(year) : null;
  const from = exact ?? decade;
  const to = exact ?? decade + 9;
  const label = exact ? String(exact) : `${decade}s`;
  const minVotes = from < 1950 ? 30 : from < 1980 ? 100 : 300;
  const base = useMemo(
    () => ({
      'primary_release_date.gte': `${from}-01-01`,
      'primary_release_date.lte': `${to}-12-31`,
    }),
    [from, to],
  );

  const { region, focus } = useFocus();
  const queries = useQueries({
    queries: [
      { ...base, sort_by: 'vote_average.desc', 'vote_count.gte': String(minVotes) },
      { ...base, sort_by: 'vote_count.desc' },
      ...GROUPS.map((g) => ({
        ...base,
        with_genres: String(g),
        sort_by: 'vote_count.desc',
        'vote_count.gte': String(Math.round(minVotes / 3)),
      })),
    ].map((params) => ({
      queryKey: ['decade', params, focus, region],
      // Each row blends that decade's worldwide films with those made in the viewer's region.
      queryFn: async (): Promise<Paginated<MovieSummary>> => {
        const [world, local] = await Promise.all([
          focus === 'local' ? null : api<Paginated<MovieSummary>>('discover/movie', params),
          focus === 'world'
            ? null
            : api<Paginated<MovieSummary>>('discover/movie', localize(params, region, 0.15)).catch(
                () => null,
              ),
        ]);
        const page = (world ?? local)!;
        return { ...page, results: blend(local?.results ?? [], world?.results ?? [], focus) };
      },
      staleTime: 1000 * 60 * 60,
    })),
  });
  const [best, popular, ...genres] = queries;

  // Keep the chosen decade in view when the ruler is wider than the screen.
  const ruler = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ruler.current;
    const on = el?.querySelector<HTMLElement>('[data-on]');
    if (el && on) el.scrollTo({ left: on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2 });
  }, [decade]);

  return (
    <Room
      mark="Time Machine · any decade, any year"
      title={
        <>
          The best of <span className="text-accent">{label}</span>
        </>
      }
      lede="Pick a decade on the dial, or type a single year."
    >
      {/* The dial: one pill per decade, and the marker slides to the one you pick. */}
      <div className="flex flex-wrap items-center gap-3">
        <div
          ref={ruler}
          role="radiogroup"
          aria-label="Decade"
          className="no-scrollbar flex min-w-0 max-w-full flex-1 basis-full items-center gap-0.5 overflow-x-auto rounded-full border border-line bg-ink/[0.03] p-1.5 lg:basis-0"
        >
          {DECADES.map((d) => {
            const on = !exact && decade === d;
            return (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={on}
                data-on={on || undefined}
                onClick={() => {
                  setDecade(d);
                  setYear('');
                }}
                className={cn(
                  'relative h-11 min-w-[62px] flex-1 rounded-full px-2 font-mono text-[13px] tabular-nums transition-colors duration-300',
                  on ? 'text-paper' : 'text-dim hover:text-ink',
                )}
              >
                {on && (
                  <motion.span
                    layoutId="tm-here"
                    className="absolute inset-0 rounded-full bg-ink"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
                <span className="relative">{d}s</span>
              </button>
            );
          })}
        </div>
        <label className="relative w-full sm:w-44">
          <span className="sr-only">Or one year</span>
          <input
            className={cn('field min-h-[58px] rounded-full px-5 font-mono', exact && 'border-ink/50')}
            inputMode="numeric"
            maxLength={4}
            placeholder="or a year: 1975"
            value={year}
            onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
          />
        </label>
      </div>

      <div className="mt-10 space-y-12">
        <Row title={`Best of ${label}`} aside="highest rated" q={best} rank />
        <Row title="Most watched" aside={label} q={popular} />
        {genres.map((q, i) => (
          <Row key={GROUPS[i]} title={GENRE_NAMES[GROUPS[i]]} aside={label} q={q} hideEmpty />
        ))}
      </div>
    </Room>
  );
}

function Row({
  title,
  aside,
  q,
  hideEmpty,
  rank,
}: {
  title: string;
  aside?: string;
  q: { data?: Paginated<MovieSummary>; isLoading: boolean };
  hideEmpty?: boolean;
  rank?: boolean;
}) {
  if (q.isLoading) return <ReelSkeleton />;
  const movies = q.data?.results ?? [];
  if (!movies.length)
    return hideEmpty ? null : <p className="text-dim">No films found for {title.toLowerCase()}.</p>;
  return <PosterReel title={title} aside={aside} movies={movies} rank={rank} />;
}
