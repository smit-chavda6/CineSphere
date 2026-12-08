'use client';

import { Star } from 'lucide-react';
import { Go } from '@/components/shell/nav';
import { Pic } from './kit';
import { cn, yearOf } from '@/lib/utils';
import type { TvSummary } from '@/types/tmdb';

/** A series as a poster card. Opens the series page. */
export function TvTile({ show, rank, priority }: { show: TvSummary; rank?: number; priority?: boolean }) {
  const year = yearOf(show.first_air_date);
  return (
    <Go href={`/tv/${show.id}`} className="group block" aria-label={`${show.name}${year ? ` (${year})` : ''}`}>
      <span className="relative block aspect-[2/3] overflow-hidden rounded-2xl bg-island ring-1 ring-line transition duration-500 ease-expo group-hover:-translate-y-1.5 group-hover:shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)] group-hover:ring-ink/40">
        <Pic
          path={show.poster_path}
          kind="poster"
          alt=""
          sizes="200px"
          priority={priority}
          title={show.name}
          className="transition duration-700 ease-expo group-hover:scale-105"
        />
        {show.vote_count > 0 && (
          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-1 font-mono text-[11px] text-white backdrop-blur-md">
            <Star className="h-3 w-3 fill-gold text-gold" aria-hidden /> {show.vote_average.toFixed(1)}
          </span>
        )}
        {rank !== undefined && (
          <span className="t-display absolute bottom-1 left-3 text-5xl text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
            {String(rank).padStart(2, '0')}
          </span>
        )}
      </span>
      <span className="mt-2.5 block truncate text-[14px] font-semibold">{show.name}</span>
      <span className="font-mono text-[10.5px] text-dim">{year ?? 'TBA'} · series</span>
    </Go>
  );
}

/** A sideways row of series. */
export function TvReel({ shows, rank, className }: { shows: TvSummary[]; rank?: boolean; className?: string }) {
  return (
    <ul className={cn('no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 pt-2 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12', className)}>
      {shows.map((s, i) => (
        <li key={s.id} className="w-[168px] shrink-0 snap-start">
          <TvTile show={s} rank={rank ? i + 1 : undefined} priority={i < 4} />
        </li>
      ))}
    </ul>
  );
}
