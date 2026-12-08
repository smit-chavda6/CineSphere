'use client';

import type { ReactNode } from 'react';
import { Check, Eye, Plus, Star } from 'lucide-react';
import { Go } from '@/components/shell/nav';
import { useLibrary, type SeriesLike } from '@/store/library';
import { Pic } from './kit';
import { cn, yearOf } from '@/lib/utils';
import { entityPath } from '@/lib/slug';

/**
 * A series as a poster card. The poster opens the series page; the corner button saves it
 * to your series watchlist. `children` go under the title (the Library puts Remove there).
 */
export function TvTile({
  show,
  rank,
  priority,
  note,
  children,
}: {
  show: SeriesLike;
  rank?: number;
  priority?: boolean;
  note?: ReactNode;
  children?: ReactNode;
}) {
  const saved = useLibrary((s) => Boolean(s.tvWatchlist[show.id]));
  const seen = useLibrary((s) => Boolean(s.tvSeen[show.id]));
  const toggle = useLibrary((s) => s.toggleTvWatchlist);
  const year = yearOf(show.first_air_date);
  const href = entityPath('tv', show.id, year ? `${show.name} (${year})` : show.name);

  return (
    <article className="group relative min-w-0">
      <Go href={href} className="block rounded-2xl" aria-label={`${show.name}${year ? ` (${year})` : ''}`}>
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
          {seen && (
            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-black">
              <Eye className="h-3 w-3" aria-hidden /> Watched
            </span>
          )}
          {rank !== undefined && (
            <span className="t-display absolute bottom-1 left-3 text-5xl text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
              {String(rank).padStart(2, '0')}
            </span>
          )}
        </span>
      </Go>

      {/* outside the link: a button inside a link is not valid, and it must not open the page */}
      <button
        type="button"
        aria-pressed={saved}
        aria-label={saved ? `Remove ${show.name} from your series watchlist` : `Add ${show.name} to your series watchlist`}
        title={saved ? 'On your watchlist' : 'Add to watchlist'}
        onClick={() => toggle(show)}
        className={cn(
          'absolute right-2.5 top-2.5 grid h-9 w-9 place-items-center rounded-full backdrop-blur-md transition duration-300 hover:scale-110 focus-visible:opacity-100',
          saved
            ? 'bg-white text-black opacity-100'
            : 'bg-black/60 text-white opacity-0 hover:bg-black/85 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
        )}
      >
        {saved ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
      </button>

      <Go href={href} className="mt-2.5 block" tabIndex={-1} aria-hidden>
        <span className="block truncate text-[14px] font-semibold">{show.name}</span>
        <span className="font-mono text-[10.5px] text-dim">{year ?? 'TBA'} · series</span>
      </Go>
      {note && <div className="mt-1">{note}</div>}
      {children}
    </article>
  );
}

/** A sideways row of series. */
export function TvReel({ shows, rank, className }: { shows: SeriesLike[]; rank?: boolean; className?: string }) {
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
