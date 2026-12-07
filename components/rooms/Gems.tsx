'use client';

import { useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '@/lib/tmdb/browser';
import { useFocus, useInView } from '@/lib/hooks';
import { blendedDiscover } from '@/lib/queries';
import { GENRES } from '@/config/genres';
import { PINNED_LANGUAGES } from '@/config/languages';
import { useLibrary } from '@/store/library';
import { ArrowRight, Gem, Star } from 'lucide-react';
import { Go } from '@/components/shell/nav';
import { EmptyNote, ErrorNote, GridSkeleton, Pic, Room } from '@/components/ui/kit';
import { cn, yearOf } from '@/lib/utils';
import { PosterGrid } from '@/components/ui/Poster';
import type { MovieSummary, Paginated } from '@/types/tmdb';

const DECADES = Array.from({ length: 11 }, (_, i) => 1920 + i * 10);
/** "Low popularity" ceiling on TMDB's popularity metric. */
const POPULARITY_CEILING = 40;

export function Gems() {
  const [genre, setGenre] = useState('');
  const [lang, setLang] = useState('');
  const [decade, setDecade] = useState('');
  const seen = useLibrary((s) => s.seen);
  const { region, focus } = useFocus();

  const params = useMemo(() => {
    const p: Record<string, string> = {
      'vote_average.gte': '7.2',
      'vote_count.gte': '150',
      'vote_count.lte': '3000',
      sort_by: 'vote_average.desc',
      without_genres: '99,10770',
    };
    if (genre) p.with_genres = genre;
    if (lang) {
      p.with_original_language = lang;
      p['vote_count.gte'] = '60';
    }
    if (decade) {
      p['primary_release_date.gte'] = `${decade}-01-01`;
      p['primary_release_date.lte'] = `${Number(decade) + 9}-12-31`;
    }
    return p;
  }, [genre, lang, decade]);

  const q = useInfiniteQuery({
    queryKey: ['gems', params, focus, region],
    initialPageParam: 1,
    // Blends in hidden gems made in the viewer's region (local films have far fewer votes).
    queryFn: ({ pageParam, signal }) =>
      blendedDiscover(params, pageParam, { region, focus, voteScale: 0.3, signal }),
    getNextPageParam: (l) => (l.page < Math.min(l.total_pages, 500) ? l.page + 1 : undefined),
  });
  const sentinel = useInView<HTMLDivElement>(() => {
    if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
  }, Boolean(q.hasNextPage));
  const movies = Array.from(
    new Map((q.data?.pages.flatMap((p) => p.results) ?? []).map((m) => [m.id, m])).values(),
  ).filter((m) => m.popularity <= POPULARITY_CEILING && !seen[m.id]);

  const top = movies.find((m) => m.backdrop_path) ?? null;
  const rest = top ? movies.filter((m) => m.id !== top.id) : movies;

  return (
    <Room
      mark="Hidden Gems · loved, barely seen"
      title="Buried treasure"
      lede="Rated 7.2 and up by the few who found them. No blockbusters, nothing you have already seen."
    >
      {/* Narrow the dig: every choice is one tap. */}
      <div className="panel space-y-3 rounded-3xl p-4 sm:p-5">
        <Pills label="Genre" value={genre} onChange={setGenre} options={GENRES.map((g) => [String(g.id), g.name])} />
        <Pills label="Decade" value={decade} onChange={setDecade} options={DECADES.map((d) => [String(d), `${d}s`])} />
        <Pills label="Language" value={lang} onChange={setLang} options={PINNED_LANGUAGES.map((l) => [l.code, l.name])} />
      </div>

      <div className="mt-9">
        {q.isLoading ? (
          <GridSkeleton />
        ) : q.isError ? (
          <ErrorNote error={q.error} onRetry={() => q.refetch()} />
        ) : !movies.length && !q.hasNextPage ? (
          <EmptyNote title="No gems here">Try another decade or language.</EmptyNote>
        ) : (
          <>
            {top && (
              <Go
                href={`/movie/${top.id}`}
                className="group relative mb-10 block overflow-hidden rounded-[2rem] ring-1 ring-line transition duration-500 hover:ring-ink/30"
              >
                <div className="absolute inset-0">
                  <Pic
                    path={top.backdrop_path ?? top.poster_path}
                    kind="backdrop"
                    alt=""
                    sizes="100vw"
                    className="opacity-60 transition duration-[1200ms] ease-expo group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-paper via-paper/75 to-transparent" />
                </div>
                <div className="relative flex min-h-[320px] max-w-2xl flex-col justify-end p-6 sm:p-10">
                  <p className="t-mono flex flex-wrap items-center gap-2 text-dim">
                    <Gem className="h-3.5 w-3.5 text-ink" aria-hidden />
                    <span className="text-ink">Top of the dig</span>
                    <span>{yearOf(top.release_date) ?? 'TBA'}</span>
                    <span className="inline-flex items-center gap-1 text-gold">
                      <Star className="h-3 w-3 fill-current" aria-hidden /> {top.vote_average.toFixed(1)}
                    </span>
                  </p>
                  <h2 className="t-display mt-4 text-balance text-[clamp(2.2rem,5vw,4.4rem)] leading-[0.95] tracking-[-0.04em]">
                    {top.title}
                  </h2>
                  <p className="mt-4 line-clamp-2 text-[15px] leading-relaxed text-ink/75">{top.overview}</p>
                  <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold">
                    Open the film
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
                  </span>
                </div>
              </Go>
            )}
            <PosterGrid movies={rest} />
          </>
        )}
      </div>
      <div ref={sentinel} className="mt-10 flex justify-center">
        {q.hasNextPage && (
          <button
            type="button"
            className="btn"
            onClick={() => q.fetchNextPage()}
            disabled={q.isFetchingNextPage}
          >
            {q.isFetchingNextPage ? 'Digging…' : 'Dig deeper'}
          </button>
        )}
      </div>
    </Room>
  );
}

/** One row of single-choice pills; tapping the chosen one clears it. */
function Pills({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="t-mono w-[4.75rem] shrink-0 text-dim">{label}</span>
      <ul className="no-scrollbar mask-x flex min-w-0 flex-1 gap-1 overflow-x-auto px-3" aria-label={label}>
        {[['', 'Any'] as [string, string], ...options].map(([v, name]) => {
          const on = value === v;
          return (
            <li key={v || 'any'} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? '' : v)}
                className={cn(
                  'h-8 rounded-full px-3 text-[13px] transition',
                  on ? 'bg-ink text-paper' : 'text-dim hover:bg-ink/[0.08] hover:text-ink',
                )}
              >
                {name}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
