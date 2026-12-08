'use client';

import { useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { personQuery } from '@/lib/queries';
import { BellPlus, BellRing, X } from 'lucide-react';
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
      <Following />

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
              <div className="flex items-baseline gap-3 lg:sticky lg:top-0 lg:block lg:h-fit">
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

/** Upcoming films from the actors and directors you follow, soonest first. */
function Following() {
  const following = useLibrary((s) => s.following);
  const toggleFollow = useLibrary((s) => s.toggleFollow);
  const people = useQueries({ queries: following.slice(0, 12).map((f) => personQuery(f.id)) });
  const today = isoDate(new Date());

  const films = useMemo(() => {
    const by = new Map<number, { film: MovieSummary; who: string[] }>();
    people.forEach((q, i) => {
      const who = following[i]?.name;
      if (!q.data || !who) return;
      const credits = [
        ...(q.data.movie_credits?.cast ?? []),
        ...(q.data.movie_credits?.crew ?? []).filter((c) => c.department === 'Directing'),
      ];
      for (const c of credits) {
        if (!c.release_date || c.release_date < today) continue;
        const cur = by.get(c.id);
        if (cur) cur.who.includes(who) || cur.who.push(who);
        else by.set(c.id, { film: c, who: [who] });
      }
    });
    return Array.from(by.values()).sort((a, b) => a.film.release_date.localeCompare(b.film.release_date));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people.map((p) => p.dataUpdatedAt).join(','), following, today]);

  const loading = people.some((p) => p.isLoading);
  return (
    <section aria-label="From people you follow" className="mb-12 rounded-3xl border border-line bg-island p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="t-mono flex items-center gap-2.5 text-dim">
            <span className="h-px w-7 bg-ink/40" aria-hidden />
            Following
          </p>
          <h2 className="t-display mt-2 text-[clamp(1.5rem,2.6vw,2.2rem)] tracking-[-0.03em]">From people you follow</h2>
        </div>
        {following.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {following.slice(0, 12).map((f) => (
              <li key={f.id} className="group flex items-center gap-2 rounded-full border border-line bg-ink/[0.03] py-1 pl-1 pr-1.5">
                <Go href={`/person/${f.id}`} className="flex items-center gap-2">
                  <span className="relative h-7 w-7 overflow-hidden rounded-full">
                    <Pic path={f.profile_path} kind="profile" alt="" sizes="28px" />
                  </span>
                  <span className="text-[13px] font-medium">{f.name}</span>
                </Go>
                <button
                  type="button"
                  onClick={() => toggleFollow(f)}
                  aria-label={`Stop following ${f.name}`}
                  title="Stop following"
                  className="grid h-5 w-5 place-items-center rounded-full text-dim transition hover:bg-ink hover:text-paper"
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {following.length === 0 ? (
        <p className="mt-4 max-w-xl text-[15px] text-dim">
          Follow an actor or director from their page and their upcoming films appear here.
        </p>
      ) : loading && !films.length ? (
        <div className="skeleton mt-5 h-40 rounded-2xl" />
      ) : !films.length ? (
        <p className="mt-4 text-[15px] text-dim">Nothing announced yet from the people you follow.</p>
      ) : (
        <ul className="no-scrollbar -mx-5 mt-5 flex gap-4 overflow-x-auto px-5 pb-1 sm:-mx-6 sm:px-6">
          {films.map(({ film, who }) => (
            <li key={film.id} className="w-[150px] shrink-0">
              <Go href={`/movie/${film.id}`} className="group block">
                <span className="relative block aspect-[2/3] overflow-hidden rounded-2xl bg-island-2 ring-1 ring-line transition duration-500 ease-expo group-hover:-translate-y-1 group-hover:ring-ink/40">
                  <Pic path={film.poster_path} kind="poster" alt="" sizes="150px" title={film.title} />
                  <span className="absolute left-2 top-2 rounded-lg bg-white px-2 py-1 font-mono text-[10px] uppercase text-black shadow-lg">
                    {fmt(film.release_date, { day: '2-digit', month: 'short', year: '2-digit' })}
                  </span>
                </span>
                <span className="mt-2 block line-clamp-2 text-[13.5px] font-medium leading-snug">{film.title}</span>
                <span className="mt-0.5 block truncate text-[12px] text-dim">with {who.join(', ')}</span>
              </Go>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
