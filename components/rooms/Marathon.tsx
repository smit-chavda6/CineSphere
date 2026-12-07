'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Loader2, Search } from 'lucide-react';
import { api } from '@/lib/tmdb/browser';
import { useDebounced } from '@/lib/hooks';
import { Go } from '@/components/shell/nav';
import { EmptyNote, GridSkeleton, Pic, Room } from '@/components/ui/kit';
import { cn } from '@/lib/utils';
import type { CollectionSummary, Paginated } from '@/types/tmdb';

const SUGGESTIONS = [
  'Baahubali',
  'Dhoom',
  'Golmaal',
  'Harry Potter',
  'Lord of the Rings',
  'Mission: Impossible',
  'Avengers',
  'Star Wars',
  'Toy Story',
  'Spider-Verse',
];

export function Marathon() {
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const { data, isFetching } = useQuery({
    queryKey: ['collections', query],
    enabled: query.length >= 2,
    queryFn: ({ signal }) =>
      api<Paginated<CollectionSummary>>('search/collection', { query }, signal),
  });

  return (
    <Room
      mark="Marathons · franchises in order"
      title="Plan a marathon"
      lede="Find a franchise and get every film in release order, with total runtime and what you have left."
    >
      <div className="max-w-3xl">
        <div className="relative">
          <label htmlFor="franchise" className="sr-only">
            Search franchises
          </label>
          <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-dim" aria-hidden />
          {isFetching && (
            <Loader2 className="absolute right-5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-dim" aria-hidden />
          )}
          <input
            id="franchise"
            className="picker-input"
            placeholder="Search a franchise…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <span className="t-mono mr-1 text-dim">Try</span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={q === s}
              className={cn('chip', q === s && 'chip-on')}
              onClick={() => setQ(q === s ? '' : s)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-10">
        {query.length < 2 ? (
          <EmptyNote title="Pick a franchise">
            Search above or tap a suggestion. You get every film in release order, the total runtime, and what you
            have left.
          </EmptyNote>
        ) : isFetching && !data ? (
          <GridSkeleton count={6} />
        ) : !data?.results.length ? (
          <EmptyNote title="No franchises found">Check the spelling or try a shorter name.</EmptyNote>
        ) : (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {data.results.map((c, i) => (
              <li key={c.id} className="room-in" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
                <Go href={`/collection/${c.id}`} className="group block">
                  <span className="relative block aspect-[2/3] overflow-hidden rounded-2xl bg-island ring-1 ring-line transition duration-500 ease-expo group-hover:-translate-y-1.5 group-hover:shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)] group-hover:ring-ink/40">
                    <Pic
                      path={c.poster_path}
                      kind="poster"
                      alt=""
                      sizes="240px"
                      title={c.name}
                      className="transition duration-700 ease-expo group-hover:scale-105"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent p-4 pt-16 text-white">
                      <span className="t-mono block text-white/60">Franchise</span>
                      <span className="t-display mt-1.5 block text-xl leading-tight">
                        {c.name.replace(/ Collection$/, '')}
                      </span>
                    </span>
                    <span className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white text-black opacity-0 transition duration-300 group-hover:opacity-100">
                      <ArrowUpRight className="h-4 w-4" aria-hidden />
                    </span>
                  </span>
                </Go>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Room>
  );
}
