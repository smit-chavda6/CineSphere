'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Star } from 'lucide-react';
import { tvListQuery } from '@/lib/queries';
import { regionName } from '@/config/regions';
import { useUi } from '@/store/ui';
import { useTvChannel } from '@/lib/tv-channels';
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
  const [genre, setGenre] = useState<number | null>(null);

  // Every row follows the region and "films to suggest" settings, as the film screens do.
  const trending = useTvChannel('trending');
  const { region, local: regional } = trending;
  const focus = useUi((s) => s.focus);
  // The slider at the top: the first six of the trending list that have a wide picture.
  const leads = trending.list.filter((s) => s.backdrop_path && s.overview).slice(0, 6);
  const popular = useQuery({
    ...tvListQuery('discover/tv', { with_origin_country: region, sort_by: 'popularity.desc', 'vote_count.gte': 20 }),
    // With "Only from your region" every row is already local: this one would repeat them.
    enabled: focus !== 'local',
  });
  const airing = useTvChannel('airing');
  const top = useTvChannel('top');
  const place = regionName(region);

  return (
    <Room
      mark="TV Shows · series worth starting"
      title="Find a series"
      lede={
        focus === 'local'
          ? `Series from ${place}: what is popular, what is airing now, and the best rated.`
          : regional
            ? `Series from ${place} first, then the rest of the world. Change this in Settings.`
            : 'What everyone is watching this week, what is airing now, and the best rated of all time.'
      }
    >
      {trending.isError ? (
        <ErrorNote error={trending.error} onRetry={() => trending.refetch()} />
      ) : (
        leads.length > 0 && (
          <Leads
            key={`${region}-${focus}`}
            shows={leads}
            label={regional ? `Most popular in ${place}` : 'Trending this week'}
          />
        )
      )}

      <div className="mt-14 space-y-14">
        <Row label="This week" title="Trending series" shows={trending.list} loading={trending.isLoading} />
        {focus !== 'local' && (
          <Row
            label={place}
            title={`Popular from ${place}`}
            shows={(popular.data?.results ?? []).filter((s) => s.poster_path)}
            loading={popular.isLoading}
            hideEmpty
          />
        )}
        <Row label="Airing now" title="On the air" shows={airing.list} loading={airing.isLoading} hideEmpty />
        <Row label="All-time" title="The top rated" shows={top.list} loading={top.isLoading} rank />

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
  const q = useTvChannel('genre', genre);
  if (q.isLoading) return <ReelSkeleton w="w-[168px]" />;
  const shows = q.list;
  if (!shows.length) return <p className="mt-6 text-dim">No series found for this genre.</p>;
  return <TvReel shows={shows} className="mt-5" />;
}

function Row({
  label,
  title,
  shows: all,
  loading,
  rank,
  hideEmpty,
  skip,
}: {
  label: string;
  title: string;
  shows: TvSummary[];
  loading: boolean;
  rank?: boolean;
  hideEmpty?: boolean;
  skip?: number;
}) {
  const shows = all.filter((s) => s.id !== skip).slice(0, 20);
  if (!loading && !shows.length && hideEmpty) return null;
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
      {loading ? <ReelSkeleton w="w-[168px]" /> : <TvReel shows={shows} rank={rank} />}
    </section>
  );
}

const SLIDE_MS = 6500;

/**
 * The top series right now, one large slide at a time. It moves on by itself, and stops while
 * the pointer or the keyboard is on it. Arrows, the numbered bars underneath, the arrow keys
 * and a sideways swipe all change the slide.
 */
function Leads({ shows, label }: { shows: TvSummary[]; label: string }) {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const touch = useRef<number | null>(null);
  const n = shows.length;
  const go = (i: number) => setAt(((i % n) + n) % n);

  useEffect(() => {
    if (held || n < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setTimeout(() => setAt((i) => (i + 1) % n), SLIDE_MS);
    return () => clearTimeout(t);
  }, [at, held, n]);

  const show = shows[Math.min(at, n - 1)];
  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className="group/lead relative overflow-hidden rounded-[2rem] ring-1 ring-line"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(at + 1);
        else if (e.key === 'ArrowLeft') go(at - 1);
        else return;
        e.preventDefault();
      }}
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX;
        setHeld(true);
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
        if (Math.abs(dx) > 45) go(at + (dx < 0 ? 1 : -1));
        touch.current = null;
        setHeld(false);
      }}
    >
      {/* every slide's picture, crossfading */}
      <div className="absolute inset-0" aria-hidden>
        {shows.map((x, i) => (
          <div
            key={x.id}
            className={cn('absolute inset-0 transition-opacity duration-700 ease-out', i === at ? 'opacity-100' : 'opacity-0')}
          >
            <Pic path={x.backdrop_path} kind="backdrop" alt="" sizes="100vw" priority={i === 0} className="opacity-65" />
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-paper via-paper/75 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-paper/80 to-transparent" />
      </div>

      <Go href={`/tv/${show.id}`} className="group relative block" aria-label={`${show.name}: open the series`}>
        <div key={show.id} className="fade-in flex min-h-[380px] max-w-2xl flex-col justify-end p-6 pb-20 sm:min-h-[420px] sm:p-10 sm:pb-24">
          <p className="t-mono flex flex-wrap items-center gap-x-2.5 gap-y-1 text-dim">
            <span className="rounded-full bg-ink px-2.5 py-1 text-paper">No. {at + 1}</span>
            <span className="text-ink">{label}</span>
            <span>{yearOf(show.first_air_date) ?? 'TBA'}</span>
            {show.vote_count > 0 && (
              <span className="inline-flex items-center gap-1 text-gold">
                <Star className="h-3 w-3 fill-current" aria-hidden /> {show.vote_average.toFixed(1)}
              </span>
            )}
          </p>
          <h2 className="t-display mt-4 text-balance text-[clamp(2.2rem,5vw,4.4rem)] leading-[0.95] tracking-[-0.04em]">{show.name}</h2>
          <p className="mt-4 line-clamp-2 text-[15px] leading-relaxed text-ink/75">{show.overview}</p>
          <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold">
            Open the series
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </span>
        </div>
      </Go>

      {n > 1 && (
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-3 p-5 sm:px-10 sm:pb-7">
          {/* one bar per slide; the current one fills as its time runs */}
          <ol className="flex flex-1 items-center gap-1.5">
            {shows.map((x, i) => (
              <li key={x.id} className="flex-1">
                <button
                  type="button"
                  aria-label={`Slide ${i + 1} of ${n}: ${x.name}`}
                  aria-current={i === at}
                  onClick={() => go(i)}
                  className="block w-full py-2.5"
                >
                  <span className="block h-[3px] overflow-hidden rounded-full bg-ink/20">
                    <span
                      key={i === at ? `on-${at}-${held}` : 'off'}
                      className={cn('block h-full rounded-full bg-ink', i < at && 'w-full', i > at && 'w-0', i === at && (held ? 'w-full' : 'lead-fill'))}
                      style={i === at && !held ? { animationDuration: `${SLIDE_MS}ms` } : undefined}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <span className="font-mono text-[11px] text-dim" aria-hidden>
            {String(at + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
          </span>
          <button type="button" className="icon-btn h-10 w-10 bg-paper/60" aria-label="Previous series" onClick={() => go(at - 1)}>
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button type="button" className="icon-btn h-10 w-10 bg-paper/60" aria-label="Next series" onClick={() => go(at + 1)}>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </section>
  );
}
