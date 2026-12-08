'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ListPlus } from 'lucide-react';
import { nextEpisode, progressTotals, useLibrary, type SeriesLike } from '@/store/library';
import { Pic } from '@/components/ui/kit';
import { cn, yearOf } from '@/lib/utils';
import type { TvSeason } from '@/types/tmdb';

/** Episodes per season, the shape the library keeps so it can work out the next episode. */
export const seasonCounts = (seasons: TvSeason[]) =>
  Object.fromEntries(seasons.map((x) => [x.season_number, x.episode_count])) as Record<number, number>;

/**
 * One season: its poster and blurb, how many episodes you have watched, a button for the
 * whole season, and a numbered button per episode.
 */
export function SeasonCard({
  show,
  season,
  counts,
  fallbackPoster,
}: {
  show: SeriesLike;
  season: TvSeason;
  counts: Record<number, number>;
  fallbackPoster: string | null;
}) {
  const n = season.season_number;
  const watched = useLibrary((s) => s.tvProgress[show.id]?.watched[n]);
  const setEpisodes = useLibrary((s) => s.setEpisodes);
  const [open, setOpen] = useState(false);
  const done = new Set(watched ?? []);
  const count = Array.from(done).filter((e) => e <= season.episode_count).length;
  const all = count >= season.episode_count;
  const episodes = Array.from({ length: season.episode_count }, (_, i) => i + 1);

  return (
    <li className="rounded-2xl border border-line bg-island p-3">
      <div className="flex gap-4">
        <span className="relative aspect-[2/3] w-20 shrink-0 self-start overflow-hidden rounded-xl ring-1 ring-line">
          <Pic path={season.poster_path ?? fallbackPoster} kind="poster" alt="" sizes="80px" title={season.name} />
        </span>
        <div className="min-w-0 flex-1 py-1">
          <h3 className="t-display truncate text-xl">{season.name}</h3>
          <p className="t-mono mt-1.5 text-dim">
            {season.episode_count} episodes{season.air_date ? ` · ${yearOf(season.air_date)}` : ''}
          </p>
          {season.overview && <p className="mt-2 line-clamp-2 text-[13px] leading-snug text-dim">{season.overview}</p>}
          {/* how far through this season */}
          <div className="mt-3 flex items-center gap-2.5">
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10" aria-hidden>
              <span
                className="block h-full rounded-full bg-ink transition-[width] duration-500 ease-expo"
                style={{ width: `${(count / season.episode_count) * 100}%` }}
              />
            </span>
            <span className="font-mono text-[11px] text-dim">
              {count}/{season.episode_count}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          aria-pressed={all}
          className={cn('btn btn-sm flex-1', all && 'btn-on')}
          onClick={() => setEpisodes(show, counts, n, episodes, !all)}
        >
          {all && <Check className="h-3.5 w-3.5" aria-hidden />}
          {all ? 'Season watched' : 'Mark season watched'}
        </button>
        <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Episodes <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </div>

      {open && (
        <ul className="fade-in mt-3 grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1.5" aria-label={`Episodes of ${season.name}`}>
          {episodes.map((e) => {
            const on = done.has(e);
            return (
              <li key={e}>
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={`Episode ${e}${on ? ', watched' : ''}`}
                  onClick={() => setEpisodes(show, counts, n, [e], !on)}
                  className={cn(
                    'h-10 w-full rounded-xl border font-mono text-[12.5px] transition',
                    on ? 'border-transparent bg-ink text-paper' : 'border-line text-dim hover:border-ink/40 hover:text-ink',
                  )}
                >
                  {e}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/** "Next: S2 E4" with a button that ticks it. Shown once you have started the series. */
export function NextUp({ show, counts }: { show: SeriesLike; counts: Record<number, number> }) {
  const progress = useLibrary((s) => s.tvProgress[show.id]);
  const setEpisodes = useLibrary((s) => s.setEpisodes);
  if (!progress) return null;
  // Seasons can be added after you started: read the totals from the series as it is now.
  const live = { ...progress, counts };
  const next = nextEpisode(live);
  const { done, total } = progressTotals(live);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
      <span className="min-w-0">
        <span className="t-mono block text-dim">{next ? 'Next episode' : 'Progress'}</span>
        <span className="mt-0.5 block text-[14px] font-semibold">
          {next ? `Season ${next.season}, episode ${next.episode}` : 'All caught up'}
          <span className="ml-2 font-mono text-[11px] font-normal text-dim">
            {done}/{total}
          </span>
        </span>
      </span>
      {next && (
        <button type="button" className="btn btn-sm shrink-0" onClick={() => setEpisodes(show, counts, next.season, [next.episode], true)}>
          <Check className="h-3.5 w-3.5" aria-hidden /> Watched
        </button>
      )}
    </div>
  );
}

/** "Add to a list" for a series: tick your lists, or make a new one. */
export function SeriesLists({ show }: { show: SeriesLike }) {
  const lists = useLibrary((s) => s.lists);
  const toggle = useLibrary((s) => s.toggleTvInList);
  const create = useLibrary((s) => s.createList);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const inLists = lists.filter((l) => l.tvIds?.includes(show.id)).length;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div ref={root} className="relative border-t border-line pt-3">
      <button type="button" className="btn btn-sm w-full" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <ListPlus className="h-3.5 w-3.5" aria-hidden />
        {inLists ? `In ${inLists} list${inLists === 1 ? '' : 's'}` : 'Add to a list'}
      </button>
      {open && (
        <div role="menu" className="panel absolute bottom-[calc(100%+6px)] left-0 right-0 z-30 p-2 shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)]">
          {lists.length === 0 && <p className="px-2 py-2 text-sm text-dim">No lists yet. Create one below.</p>}
          <div className="max-h-56 overflow-y-auto">
            {lists.map((l) => {
              const has = Boolean(l.tvIds?.includes(show.id));
              return (
                <button
                  key={l.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={has}
                  onClick={() => toggle(l.id, show)}
                  className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-left text-sm hover:bg-ink/10"
                >
                  <span className="truncate">{l.name}</span>
                  {has && <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden />}
                </button>
              );
            })}
          </div>
          <form
            className="mt-1 flex items-end gap-2 border-t border-line px-1 pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              toggle(create(name), show);
              setName('');
            }}
          >
            <label className="flex-1">
              <span className="sr-only">New list name</span>
              <input className="field min-h-[34px] text-sm" placeholder="New list…" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="submit" className="btn btn-sm">
              Add
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
