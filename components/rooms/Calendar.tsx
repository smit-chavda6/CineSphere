'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BellPlus, BellRing } from 'lucide-react';
import { api } from '@/lib/tmdb/browser';
import { useLibrary } from '@/store/library';
import { regionName } from '@/config/regions';
import { Go } from '@/components/shell/nav';
import { EmptyNote, ErrorNote, GridSkeleton, Pic, Room, Seg } from '@/components/ui/kit';
import { addDays, cn, isoDate } from '@/lib/utils';
import type { MovieSummary, Paginated } from '@/types/tmdb';

const DAYS_AHEAD = 120;
const MAX_PAGES = 5;

function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoDate(d);
}
const fmt = (date: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', o);

export function Calendar() {
  const region = useLibrary((s) => s.region);
  const watchlist = useLibrary((s) => s.watchlist);
  const add = useLibrary((s) => s.addToWatchlist);
  const remove = useLibrary((s) => s.removeFromWatchlist);
  const [group, setGroup] = useState<'week' | 'month'>('week');

  const q = useQuery({
    queryKey: ['upcoming-calendar', region],
    queryFn: async () => {
      const today = new Date();
      const params = {
        region,
        'release_date.gte': isoDate(addDays(today, 1)),
        'release_date.lte': isoDate(addDays(today, DAYS_AHEAD)),
        with_release_type: '2|3',
        sort_by: 'popularity.desc',
      };
      const first = await api<Paginated<MovieSummary>>('discover/movie', { ...params, page: 1 });
      const rest = await Promise.all(
        Array.from({ length: Math.min(first.total_pages, MAX_PAGES) - 1 }, (_, i) =>
          api<Paginated<MovieSummary>>('discover/movie', { ...params, page: i + 2 }).catch(
            () => null,
          ),
        ),
      );
      const all = [first, ...rest].flatMap((p) => p?.results ?? []);
      const from = isoDate(today);
      // Re-releases of old films carry their original date: they do not belong on a calendar of what is next.
      return Array.from(new Map(all.map((m) => [m.id, m])).values()).filter(
        (m) => m.release_date && m.release_date >= from,
      );
    },
  });

  const groups = useMemo(() => {
    const map = new Map<string, MovieSummary[]>();
    (q.data ?? [])
      .slice()
      .sort((a, b) => a.release_date.localeCompare(b.release_date))
      .forEach((m) => {
        const key = group === 'week' ? weekStart(m.release_date) : m.release_date.slice(0, 7);
        map.set(key, [...(map.get(key) ?? []), m]);
      });
    return Array.from(map.entries());
  }, [q.data, group]);

  return (
    <Room
      mark="Calendar · what is releasing next"
      title="Coming soon"
      lede={`Releases in ${regionName(region)} over the next ${DAYS_AHEAD} days. Change the region in the top bar.`}
      actions={
        <Seg
          label="Group by"
          value={group}
          onChange={setGroup}
          options={[
            { value: 'week', label: 'By week' },
            { value: 'month', label: 'By month' },
          ]}
        />
      }
    >
      {q.isLoading ? (
        <GridSkeleton />
      ) : q.isError ? (
        <ErrorNote error={q.error} onRetry={() => q.refetch()} />
      ) : !groups.length ? (
        <EmptyNote title="Nothing scheduled">
          No releases are listed for this region yet. Try another region.
        </EmptyNote>
      ) : (
        <ol className="space-y-8">
          {groups.map(([key, movies]) => (
            <li key={key} className="grid gap-x-10 gap-y-4 border-t border-line pt-8 first:border-0 first:pt-0 lg:grid-cols-[180px_minmax(0,1fr)]">
              <div className="flex items-baseline gap-3 lg:sticky lg:top-24 lg:block lg:h-fit">
                {group === 'week' ? (
                  <>
                    <p className="t-mono text-dim">Week of</p>
                    <p className="t-display text-5xl lg:mt-1 lg:text-7xl">
                      {fmt(key, { day: '2-digit' })}
                    </p>
                    <p className="text-[15px] text-dim">
                      {fmt(key, { month: 'long', year: 'numeric' })}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="t-display text-5xl lg:text-7xl">
                      {fmt(`${key}-01`, { month: 'short' })}
                    </p>
                    <p className="text-[15px] text-dim">{key.slice(0, 4)}</p>
                  </>
                )}
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {movies.map((m) => {
                  const on = Boolean(watchlist[m.id]?.tags.includes('Upcoming'));
                  return (
                    <li key={m.id} className="group relative">
                      <Go
                        href={`/movie/${m.id}`}
                        className="relative block aspect-[2/3] overflow-hidden rounded-2xl bg-island ring-1 ring-line transition duration-500 ease-expo group-hover:-translate-y-1 group-hover:ring-ink/40"
                        tabIndex={-1}
                        aria-hidden
                      >
                        <Pic
                          path={m.poster_path}
                          kind="poster"
                          alt=""
                          sizes="220px"
                          title={m.title}
                          className="transition duration-700 ease-expo group-hover:scale-105"
                        />
                        {/* the date, like a page torn from a calendar */}
                        <span className="absolute left-2.5 top-2.5 overflow-hidden rounded-xl bg-white text-center text-black shadow-lg">
                          <span className="block bg-black/85 px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-widest text-white">
                            {fmt(m.release_date, { month: 'short' })}
                          </span>
                          <span className="t-display block px-2.5 pb-1 pt-0.5 text-xl leading-none">
                            {fmt(m.release_date, { day: '2-digit' })}
                          </span>
                        </span>
                      </Go>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => (on ? remove(m.id) : add(m, ['Upcoming']))}
                        className={cn(
                          'absolute right-2.5 top-2.5 grid h-9 w-9 place-items-center rounded-full backdrop-blur-md transition duration-300 hover:scale-110',
                          on ? 'bg-white text-black' : 'bg-black/55 text-white hover:bg-black/80',
                        )}
                        aria-label={on ? `Stop reminding me about ${m.title}` : `Remind me about ${m.title}`}
                        title={on ? 'On your watchlist' : 'Remind me'}
                      >
                        {on ? <BellRing className="h-4 w-4" aria-hidden /> : <BellPlus className="h-4 w-4" aria-hidden />}
                      </button>
                      <Go href={`/movie/${m.id}`} className="mt-2.5 block">
                        <span className="line-clamp-2 text-[14px] font-medium leading-snug">{m.title}</span>
                        <span className="mt-1 block font-mono text-[10.5px] uppercase tracking-wide text-dim">
                          {fmt(m.release_date, { weekday: 'short', day: '2-digit', month: 'short' })}
                        </span>
                      </Go>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </Room>
  );
}
