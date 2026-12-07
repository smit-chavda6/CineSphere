'use client';

import { useEffect, useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Check, Play } from 'lucide-react';
import { collectionQuery, filmLiteQuery } from '@/lib/queries';
import { formatRuntime } from '@/lib/recommend/time';
import { useLibrary } from '@/store/library';
import { Go } from '@/components/shell/nav';
import { ErrorNote, Pic } from '@/components/ui/kit';
import { BorderBeam } from '@/components/ui/border-beam';
import { Cells, PageSkeleton, Sec } from './parts';
import { cn, formatDate, isoDate, yearOf } from '@/lib/utils';

/** A franchise as a marathon plan: every film in release order, with runtime and progress. */
export function CollectionCapsule({ id, onName }: { id: number; onName: (label: string) => void }) {
  const q = useQuery(collectionQuery(id));
  const c = q.data;
  const seen = useLibrary((s) => s.seen);
  const setSeen = useLibrary((s) => s.setSeen);
  const name = c?.name.replace(/ Collection$/, '') ?? '';

  useEffect(() => {
    if (name) onName(name);
  }, [name, onName]);

  const ordered = useMemo(
    () =>
      (c?.parts ?? [])
        .slice()
        .sort((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999')),
    [c],
  );
  // Runtimes are not in the collection payload; fetch each film's details (cached for a day).
  const details = useQueries({ queries: ordered.map((p) => filmLiteQuery(p.id)) });
  const parts = ordered.map((p, i) => ({ ...p, runtime: details[i]?.data?.runtime ?? null }));

  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !c) {
    return (
      <div className="grid h-full place-items-center p-8">
        <ErrorNote error={q.error} onRetry={() => q.refetch()} className="max-w-xl" />
      </div>
    );
  }

  const today = isoDate(new Date());
  const released = parts.filter((p) => p.release_date && p.release_date <= today);
  const seenCount = released.filter((p) => seen[p.id]).length;
  const total = released.reduce((s, p) => s + (p.runtime ?? 0), 0);
  const remaining = released.filter((p) => !seen[p.id]).reduce((s, p) => s + (p.runtime ?? 0), 0);
  const pct = released.length ? Math.round((seenCount / released.length) * 100) : 0;
  const nextUp = released.find((p) => !seen[p.id]);
  const years = parts.map((p) => yearOf(p.release_date)).filter((y): y is number => Boolean(y));

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden overscroll-contain">
      {/* ------------------------------------------------ Opening shot */}
      <header className="relative">
        <div className="absolute inset-x-0 top-0 h-[min(78vh,760px)] overflow-hidden" aria-hidden>
          <div className="film-backdrop absolute inset-0">
            <Pic path={c.backdrop_path ?? c.poster_path} kind="backdrop" alt="" sizes="100vw" priority />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-paper via-paper/70 to-paper/10" />
          <div className="absolute inset-0 bg-gradient-to-r from-paper/90 via-paper/30 to-transparent" />
        </div>

        <div className="relative mx-auto grid max-w-[1400px] gap-8 px-5 pb-8 pt-[min(22vh,200px)] sm:px-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-end lg:gap-14 lg:px-12">
          <div className="min-w-0">
            <p className="t-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-dim">
              <span className="text-ink">Franchise</span>
              <span>{parts.length} films</span>
              {years.length > 0 && (
                <span>
                  {Math.min(...years)} – {Math.max(...years)}
                </span>
              )}
            </p>
            <h1 className="t-display mt-4 text-balance text-[clamp(2.6rem,6.4vw,6rem)] leading-[0.95] tracking-[-0.04em]">
              {name}
            </h1>
            {c.overview && (
              <p className="mt-4 line-clamp-3 max-w-2xl text-[clamp(1.05rem,1.5vw,1.25rem)] leading-relaxed text-ink/70">
                {c.overview}
              </p>
            )}
            {nextUp && (
              <Go
                href={`/movie/${nextUp.id}`}
                className="group mt-7 inline-flex max-w-full items-center gap-3 rounded-full border border-line bg-ink/[0.04] py-1.5 pl-1.5 pr-5 text-sm font-medium transition hover:border-ink/30 hover:bg-ink/[0.08]"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper transition-transform duration-300 group-hover:scale-110">
                  <Play className="h-4 w-4 translate-x-px fill-current" aria-hidden />
                </span>
                <span className="truncate">
                  <span className="text-dim">{seenCount ? 'Next up: ' : 'Start with: '}</span>
                  {nextUp.title}
                </span>
              </Go>
            )}
          </div>

          <figure className="relative mx-auto hidden w-full overflow-hidden rounded-3xl ring-1 ring-line shadow-[0_40px_80px_-30px_rgba(0,0,0,0.95)] lg:block">
            <div className="relative aspect-[2/3]">
              <Pic path={c.poster_path} kind="poster" alt={`Poster of ${c.name}`} sizes="280px" priority title={name} />
            </div>
            <BorderBeam size={120} duration={9} colorFrom="#ffffff" colorTo="#6e6e74" borderWidth={1.5} />
          </figure>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] space-y-16 px-5 pb-24 pt-4 sm:px-8 lg:px-12">
        {/* ------------------------------------------------ The plan in numbers */}
        <section aria-label="Marathon progress">
          <Cells
            className="grid-cols-2 lg:grid-cols-4"
            items={[
              ['Films out', <span key="a" className="t-display text-3xl sm:text-4xl">{released.length}</span>],
              ['Total runtime', <span key="b" className="t-display text-3xl sm:text-4xl">{formatRuntime(total)}</span>],
              ['Left to watch', <span key="c" className="t-display text-3xl sm:text-4xl">{formatRuntime(remaining)}</span>],
              ['Watched', <span key="d" className="t-display text-3xl sm:text-4xl">{seenCount}<span className="text-dim">/{released.length}</span></span>],
            ]}
          />
          <div className="mt-4 flex items-center gap-4">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Marathon progress"
            >
              <div className="h-full rounded-full bg-ink transition-[width] duration-700 ease-expo" style={{ width: `${pct}%` }} />
            </div>
            <span className="t-mono w-10 text-right text-ink">{pct}%</span>
          </div>
        </section>

        {/* ------------------------------------------------ Every film, in order */}
        <Sec id="order" label="Marathon" title="In release order" aside="tick them off as you go">
          <ol className="relative space-y-2.5">
            {/* the thread the films hang on */}
            <span className="absolute bottom-6 left-[27px] top-6 w-px bg-line sm:left-[31px]" aria-hidden />
            {parts.map((p, i) => {
              const isSeen = Boolean(seen[p.id]);
              const upcoming = !p.release_date || p.release_date > today;
              return (
                <li key={p.id} className="relative grid grid-cols-[56px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[64px_minmax(0,1fr)] sm:gap-5">
                  <span
                    className={cn(
                      'relative z-10 mx-auto grid h-11 w-11 place-items-center rounded-full border font-mono text-[13px] tabular-nums transition-colors duration-500',
                      isSeen ? 'border-transparent bg-ink text-paper' : 'border-line bg-paper text-dim',
                    )}
                  >
                    {isSeen ? <Check className="h-4 w-4" aria-hidden /> : String(i + 1).padStart(2, '0')}
                  </span>
                  <div
                    className={cn(
                      'group flex items-center gap-4 rounded-2xl border border-line bg-island p-2.5 pr-3 transition duration-300 hover:border-ink/25 sm:pr-4',
                      isSeen && 'opacity-60 hover:opacity-100',
                    )}
                  >
                    <Go
                      href={`/movie/${p.id}`}
                      className="relative aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-xl ring-1 ring-line sm:w-16"
                      tabIndex={-1}
                      aria-hidden
                    >
                      <Pic path={p.poster_path} kind="poster" alt="" sizes="64px" title={p.title} className="transition duration-500 group-hover:scale-105" />
                    </Go>
                    <div className="min-w-0 flex-1">
                      <Go href={`/movie/${p.id}`} className="t-display block truncate text-xl sm:text-2xl">
                        {p.title}
                      </Go>
                      <p className="t-mono mt-1.5 text-dim">
                        {p.release_date ? formatDate(p.release_date) : (yearOf(p.release_date) ?? 'TBA')}
                        {p.runtime ? ` · ${formatRuntime(p.runtime)}` : ''}
                      </p>
                    </div>
                    {upcoming ? (
                      <span className="rounded-full border border-line px-3 py-1 text-xs text-dim">Coming</span>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={isSeen}
                        onClick={() => setSeen(p, !isSeen)}
                        className={cn('btn btn-sm shrink-0', isSeen && 'btn-on')}
                        aria-label={isSeen ? `Mark ${p.title} as not watched` : `Mark ${p.title} as watched`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden />{' '}
                        <span className="hidden sm:inline">{isSeen ? 'Watched' : 'Watched it'}</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </Sec>
      </div>
    </div>
  );
}
