'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Star } from 'lucide-react';
import { tvListQuery } from '@/lib/queries';
import { regionName } from '@/config/regions';
import { useLibrary } from '@/store/library';
import { Go } from '@/components/shell/nav';
import { ErrorNote, Pic, ReelSkeleton, Room } from '@/components/ui/kit';
import { TvReel } from '@/components/ui/TvTile';
import { cn, yearOf } from '@/lib/utils';
import type { TvSummary } from '@/types/tmdb';

/** TMDB's genre ids for series (they differ from the film ones). */
const GENRES: [number, string][] = [
  [18, 'Drama'],
  [35, 'Comedy'],
  [80, 'Crime'],
  [10759, 'Action & Adventure'],
  [10765, 'Sci-Fi & Fantasy'],
  [9648, 'Mystery'],
  [16, 'Animation'],
  [99, 'Documentary'],
  [10751, 'Family'],
  [10764, 'Reality'],
];

/** Series: what is trending, what is airing, the best of all time, and a row per genre. */
export function Tv() {
  const region = useLibrary((s) => s.region);
  const [genre, setGenre] = useState<number | null>(null);

  const trending = useQuery(tvListQuery('trending/tv/week'));
  const lead = (trending.data?.results ?? []).find((s) => s.backdrop_path && s.overview);
  const local = useQuery(
    tvListQuery('discover/tv', { with_origin_country: region, sort_by: 'popularity.desc', 'vote_count.gte': 20 }),
  );
  const airing = useQuery(tvListQuery('tv/on_the_air'));
  const top = useQuery(tvListQuery('tv/top_rated'));

  return (
    <Room
      mark="TV Shows · series worth starting"
      title="Find a series"
      lede="What everyone is watching this week, what is airing now, and the best rated of all time."
    >
      {trending.isError ? (
        <ErrorNote error={trending.error} onRetry={() => trending.refetch()} />
      ) : (
        lead && <Lead show={lead} />
      )}

      <div className="mt-14 space-y-14">
        <Row label="This week" title="Trending series" q={trending} skip={lead?.id} />
        <Row label={regionName(region)} title={`Popular from ${regionName(region)}`} q={local} hideEmpty />
        <Row label="Airing now" title="On the air" q={airing} />
        <Row label="All-time" title="The top rated" q={top} rank />

        {/* one more row, of the genre you pick */}
        <section aria-label="By genre">
          <div className="mb-5 flex items-end gap-4">
            <div>
              <p className="t-mono flex items-center gap-2.5 text-dim">
                <span className="h-px w-7 bg-ink/40" aria-hidden />
                By genre
              </p>
              <h2 className="t-display mt-3 text-[clamp(1.7rem,3vw,2.6rem)] tracking-[-0.04em]">Pick a genre</h2>
            </div>
            <span className="mb-3 hidden h-px flex-1 bg-line sm:block" aria-hidden />
          </div>
          <ul className="no-scrollbar mask-x -mx-1 flex gap-1.5 overflow-x-auto px-4">
            {GENRES.map(([id, name]) => {
              const on = genre === id;
              return (
                <li key={id} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setGenre(on ? null : id)}
                    className={cn(
                      'h-10 rounded-full border px-4 text-[14px] font-medium transition duration-300',
                      on ? 'border-transparent bg-ink text-paper' : 'border-line bg-ink/[0.03] hover:border-ink/30 hover:bg-ink/[0.07]',
                    )}
                  >
                    {name}
                  </button>
                </li>
              );
            })}
          </ul>
          {genre !== null && <GenreRow key={genre} genre={genre} />}
        </section>
      </div>
    </Room>
  );
}

function GenreRow({ genre }: { genre: number }) {
  const q = useQuery(
    tvListQuery('discover/tv', { with_genres: genre, sort_by: 'popularity.desc', 'vote_count.gte': 200 }),
  );
  if (q.isLoading) return <ReelSkeleton w="w-[168px]" />;
  const shows = (q.data?.results ?? []).filter((s) => s.poster_path);
  if (!shows.length) return <p className="mt-6 text-dim">No series found for this genre.</p>;
  return <TvReel shows={shows} className="mt-5" />;
}

function Row({
  label,
  title,
  q,
  rank,
  hideEmpty,
  skip,
}: {
  label: string;
  title: string;
  q: { data?: { results: TvSummary[] }; isLoading: boolean };
  rank?: boolean;
  hideEmpty?: boolean;
  skip?: number;
}) {
  const shows = (q.data?.results ?? []).filter((s) => s.poster_path && s.id !== skip);
  if (!q.isLoading && !shows.length && hideEmpty) return null;
  return (
    <section aria-label={title}>
      <div className="mb-5 flex items-end gap-4">
        <div>
          <p className="t-mono flex items-center gap-2.5 text-dim">
            <span className="h-px w-7 bg-ink/40" aria-hidden />
            {label}
          </p>
          <h2 className="t-display mt-3 text-[clamp(1.7rem,3vw,2.6rem)] tracking-[-0.04em]">{title}</h2>
        </div>
        <span className="mb-3 hidden h-px flex-1 bg-line sm:block" aria-hidden />
      </div>
      {q.isLoading ? <ReelSkeleton w="w-[168px]" /> : <TvReel shows={shows} rank={rank} />}
    </section>
  );
}

/** The week's most-watched series, large. */
function Lead({ show }: { show: TvSummary }) {
  return (
    <Go
      href={`/tv/${show.id}`}
      className="group relative block overflow-hidden rounded-[2rem] ring-1 ring-line transition duration-500 hover:ring-ink/30"
    >
      <div className="absolute inset-0">
        <Pic
          path={show.backdrop_path}
          kind="backdrop"
          alt=""
          sizes="100vw"
          priority
          className="opacity-65 transition duration-[1200ms] ease-expo group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-paper via-paper/75 to-transparent" />
      </div>
      <div className="relative flex min-h-[340px] max-w-2xl flex-col justify-end p-6 sm:p-10">
        <p className="t-mono flex flex-wrap items-center gap-2 text-dim">
          <span className="text-ink">No. 1 this week</span>
          <span>{yearOf(show.first_air_date) ?? 'TBA'}</span>
          {show.vote_count > 0 && (
            <span className="inline-flex items-center gap-1 text-gold">
              <Star className="h-3 w-3 fill-current" aria-hidden /> {show.vote_average.toFixed(1)}
            </span>
          )}
        </p>
        <h2 className="t-display mt-4 text-balance text-[clamp(2.2rem,5vw,4.4rem)] leading-[0.95] tracking-[-0.04em]">
          {show.name}
        </h2>
        <p className="mt-4 line-clamp-2 text-[15px] leading-relaxed text-ink/75">{show.overview}</p>
        <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold">
          Open the series
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
        </span>
      </div>
    </Go>
  );
}
