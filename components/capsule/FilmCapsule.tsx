'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Backpack,
  Check,
  Eye,
  ListPlus,
  Play,
  Plus,
  Scale,
  Share2,
  ThumbsDown,
} from 'lucide-react';
import { discoverQuery, filmQuery } from '@/lib/queries';
import { pickTrailer } from '@/lib/tmdb/videos';
import { languageName } from '@/config/languages';
import { regionName } from '@/config/regions';
import { providerLink } from '@/lib/tmdb/providers';
import { formatRuntime } from '@/lib/recommend/time';
import { useLibrary } from '@/store/library';
import { useUi } from '@/store/ui';
import { Go } from '@/components/shell/nav';
import { ErrorNote, Pic, Stars } from '@/components/ui/kit';
import { PosterReel } from '@/components/ui/Poster';
import { Chapters, PageSkeleton, SectionBar } from './parts';
import { Lens } from '@/components/ui/lens';
import { BorderBeam } from '@/components/ui/border-beam';
import { cn, formatDate, formatMoney, formatVotes, yearOf } from '@/lib/utils';
import type { MovieSnapshot } from '@/types/app';
import type {
  MovieDetails,
  ReleaseDatesResult,
  Video,
  WatchProvider,
  WatchProviderRegion,
} from '@/types/tmdb';

type Chapter = 'story' | 'cast' | 'watch' | 'facts' | 'more';

export function FilmCapsule({ id, onName }: { id: number; onName: (label: string) => void }) {
  const q = useQuery(filmQuery(id));
  const m = q.data;
  const region = useLibrary((s) => s.region);
  const [chapter, setChapter] = useState<Chapter>('story');

  // One scrolling page; the section bar follows what is on screen and jumps on demand.
  const scroller = useRef<HTMLDivElement>(null);
  const jump = (c: Chapter, target?: string) => {
    setChapter(c);
    scroller.current
      ?.querySelector(`#${target ?? `film-${c}`}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const loaded = Boolean(q.data);
  useEffect(() => {
    const root = scroller.current;
    if (!root || !loaded) return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).pop();
        const id = hit?.target.getAttribute('data-film-section') as Chapter | null;
        if (id) setChapter(id);
      },
      { root, rootMargin: '-25% 0px -65% 0px' },
    );
    root.querySelectorAll('[data-film-section]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [loaded, id]);

  const year = m ? yearOf(m.release_date) : null;
  useEffect(() => {
    if (m) onName(`${m.title}${year ? ` (${year})` : ''}`);
  }, [m, year, onName]);

  const crew = m?.credits?.crew ?? [];
  const directors = Array.from(
    new Map(crew.filter((c) => c.job === 'Director').map((c) => [c.id, c])).values(),
  );
  const director = directors[0];
  const fromDirector = useQuery({
    ...discoverQuery({ with_crew: director?.id ?? 0, sort_by: 'vote_count.desc' }),
    enabled: Boolean(director),
  });

  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !m) {
    return (
      <div className="grid h-full place-items-center p-8">
        <ErrorNote error={q.error} onRetry={() => q.refetch()} className="max-w-xl" />
      </div>
    );
  }

  const writers = Array.from(
    new Map(
      crew.filter((c) => ['Screenplay', 'Writer', 'Story'].includes(c.job)).map((c) => [c.id, c]),
    ).values(),
  ).slice(0, 3);
  const composer = crew.find((c) => c.job === 'Original Music Composer');
  const dop = crew.find((c) => c.job === 'Director of Photography');
  const cast = (m.credits?.cast ?? []).slice(0, 24);
  const trailer = pickTrailer(m.videos?.results ?? []);
  const keywords = m.keywords?.keywords ?? [];
  const cert = certification(m.release_dates?.results ?? [], region);
  const directorMovies = (fromDirector.data?.results ?? []).filter((x) => x.id !== m.id);
  const recs = m.recommendations?.results ?? [];
  const similar = m.similar?.results ?? [];

  const snapshot: MovieSnapshot = {
    id: m.id,
    title: m.title,
    poster_path: m.poster_path,
    backdrop_path: m.backdrop_path,
    release_date: m.release_date,
    vote_average: m.vote_average,
    vote_count: m.vote_count,
    original_language: m.original_language,
    genre_ids: m.genres.map((g) => g.id),
    runtime: m.runtime,
    directors: directors.map((c) => ({ id: c.id, name: c.name })),
  };

  const person = (p: { id: number; name: string }, last: boolean) => (
    <span key={p.id}>
      <Go
        href={`/person/${p.id}`}
        className="underline decoration-ink/30 underline-offset-4 transition hover:text-accent hover:decoration-accent"
      >
        {p.name}
      </Go>
      {!last && ', '}
    </span>
  );
  const people = (list: { id: number; name: string }[]) =>
    list.map((p, i) => person(p, i === list.length - 1));

  const facts: [string, ReactNode][] = [
    ['Directed by', directors.length ? people(directors) : '—'],
    ...(writers.length ? ([['Written by', people(writers)]] as [string, ReactNode][]) : []),
    ...(composer ? ([['Music', people([composer])]] as [string, ReactNode][]) : []),
    ...(dop ? ([['Cinematography', people([dop])]] as [string, ReactNode][]) : []),
    ['Released', formatDate(m.release_date)],
    ['Language', languageName(m.original_language)],
    ['Status', m.status],
    ['Budget', formatMoney(m.budget)],
    ['Box office', formatMoney(m.revenue)],
    ['Countries', m.production_countries.map((c) => c.name).join(', ') || '—'],
    [
      'Studios',
      m.production_companies.length
        ? m.production_companies.slice(0, 4).map((c, i, a) => (
            <span key={c.id}>
              <Go
                className="underline decoration-ink/30 underline-offset-4 hover:text-accent"
                href={`/discover?co=${encodeURIComponent(`${c.id}:${c.name}`)}`}
              >
                {c.name}
              </Go>
              {i < a.length - 1 && ', '}
            </span>
          ))
        : '—',
    ],
  ];

  const sections: { value: Chapter; label: string; count?: number }[] = [
    { value: 'story', label: 'Story' },
    { value: 'cast', label: 'Cast', count: m.credits?.cast.length },
    { value: 'watch', label: 'Watch' },
    { value: 'facts', label: 'Facts' },
    { value: 'more', label: 'More like this' },
  ];

  return (
    <div ref={scroller} className="h-full overflow-y-auto overflow-x-hidden overscroll-contain">
      {/* ------------------------------------------------ Opening shot */}
      <header className="relative">
        <div className="absolute inset-x-0 top-0 h-[min(78vh,760px)] overflow-hidden" aria-hidden>
          <div className="film-backdrop absolute inset-0">
            <Pic path={m.backdrop_path ?? m.poster_path} kind="backdrop" alt="" sizes="100vw" priority />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-paper via-paper/70 to-paper/10" />
          <div className="absolute inset-0 bg-gradient-to-r from-paper/90 via-paper/30 to-transparent" />
        </div>

        <div className="relative mx-auto grid max-w-[1400px] gap-8 px-5 pb-8 pt-[min(22vh,200px)] sm:px-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-end lg:gap-14 lg:px-12">
          <div className="min-w-0">
            <p className="t-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-dim">
              {year && <span className="text-ink">{year}</span>}
              {m.runtime ? <span>{formatRuntime(m.runtime)}</span> : null}
              <span className="rounded border border-line px-1.5 py-px">{cert ?? 'NR'}</span>
              <span>{languageName(m.original_language)}</span>
            </p>
            <h1 className="t-display mt-4 text-balance text-[clamp(2.6rem,6.4vw,6rem)] leading-[0.95] tracking-[-0.04em]">
              {m.title}
            </h1>
            {m.original_title !== m.title && (
              <p className="mt-2 text-sm text-dim">Original title: {m.original_title}</p>
            )}
            {m.tagline && (
              <p className="mt-4 max-w-2xl text-[clamp(1.05rem,1.7vw,1.4rem)] text-ink/70">{m.tagline}</p>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Score value={m.vote_average} votes={m.vote_count} />
              <ul className="flex flex-wrap gap-1.5" aria-label="Genres">
                {m.genres.map((g) => (
                  <li key={g.id}>
                    <Go href={`/discover?g=${g.id}`} className="chip">
                      {g.name}
                    </Go>
                  </li>
                ))}
              </ul>
            </div>

            {trailer && (
              <button
                type="button"
                onClick={() => jump('story', 'film-trailer')}
                className="group mt-7 inline-flex items-center gap-3 rounded-full border border-line bg-ink/[0.04] py-1.5 pl-1.5 pr-5 text-sm font-medium transition hover:border-ink/30 hover:bg-ink/[0.08]"
              >
                <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-paper transition-transform duration-300 group-hover:scale-110">
                  <Play className="h-4 w-4 translate-x-px fill-current" aria-hidden />
                </span>
                Watch the trailer
              </button>
            )}
          </div>

          {/* Poster and your own actions */}
          <aside className="navbar-panel min-w-0 rounded-3xl p-4 lg:p-3.5">
            {/* On a phone the backdrop already shows the film, so this card is the actions alone,
                using the full width; the poster joins it from tablet width up. */}
            <div className="flex gap-5 lg:block">
              <figure className="relative hidden w-36 shrink-0 self-start overflow-hidden rounded-2xl ring-1 ring-line sm:block lg:w-full">
                <Lens zoomFactor={1.6} lensSize={150} ariaLabel={`Zoom into the poster of ${m.title}`}>
                  <div className="relative aspect-[2/3]">
                    <Pic
                      path={m.poster_path}
                      kind="poster"
                      alt={`Poster of ${m.title} (${year ?? 'unreleased'})`}
                      sizes="290px"
                      priority
                      title={m.title}
                    />
                  </div>
                </Lens>
                <BorderBeam size={120} duration={9} colorFrom="#ffffff" colorTo="#6e6e74" borderWidth={1.5} />
              </figure>
              <div className="min-w-0 flex-1 lg:mt-4 lg:px-1 lg:pb-1">
                <FilmActions movie={snapshot} />
              </div>
            </div>
          </aside>
        </div>
      </header>

      {/* ------------------------------------------------ Section bar (sticks under the header) */}
      <SectionBar>
        <Chapters value={chapter} onChange={(c) => jump(c)} options={sections} />
      </SectionBar>

      {/* ------------------------------------------------ The film, top to bottom */}
      <div className="mx-auto max-w-[1400px] space-y-20 px-5 pb-24 pt-6 sm:px-8 lg:px-12">
        <Sec id="story" label="Story" title="What it is about">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
            <div>
              <p className="text-[clamp(1.1rem,1.6vw,1.4rem)] leading-relaxed text-ink/90">
                {m.overview || 'No synopsis yet.'}
              </p>
              <dl className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
                <div className="bg-island p-4">
                  <dt className="t-mono text-dim">Directed by</dt>
                  <dd className="mt-1.5 text-[15px]">{directors.length ? people(directors) : '—'}</dd>
                </div>
                <div className="bg-island p-4">
                  <dt className="t-mono text-dim">Starring</dt>
                  <dd className="mt-1.5 text-[15px]">{cast.length ? people(cast.slice(0, 3)) : '—'}</dd>
                </div>
              </dl>
              {m.belongs_to_collection && (
                <Go
                  href={`/collection/${m.belongs_to_collection.id}`}
                  className="panel group mt-4 flex items-center gap-4 p-3 transition hover:border-ink/40"
                >
                  <span className="relative h-20 w-14 shrink-0 overflow-hidden rounded-xl">
                    <Pic path={m.belongs_to_collection.poster_path} kind="poster" alt="" sizes="56px" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="t-mono block text-dim">Part of a franchise</span>
                    <span className="t-display mt-1 block truncate text-2xl">{m.belongs_to_collection.name}</span>
                    <span className="text-sm text-dim">Plan the marathon in release order</span>
                  </span>
                  <ArrowUpRight className="h-5 w-5 shrink-0 transition group-hover:rotate-45" aria-hidden />
                </Go>
              )}
            </div>
            <div id="film-trailer" className="scroll-mt-44">
              {trailer ? (
                <Trailer video={trailer} title={m.title} />
              ) : (
                <div className="relative aspect-video overflow-hidden rounded-2xl border border-line">
                  <Pic path={m.backdrop_path} kind="backdrop" alt="" sizes="700px" />
                </div>
              )}
            </div>
          </div>
        </Sec>

        <Sec id="cast" label="Cast" title="Who is in it" aside={cast.length ? `${m.credits?.cast.length} credited` : undefined}>
          {cast.length ? (
            <ul className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12">
              {cast.map((c) => (
                <li key={c.id} className="w-[132px] shrink-0 snap-start">
                  <Go href={`/person/${c.id}`} className="group block">
                    <span className="relative block aspect-[3/4] overflow-hidden rounded-2xl ring-1 ring-line transition duration-300 group-hover:-translate-y-1 group-hover:ring-ink/40">
                      <Pic
                        path={c.profile_path}
                        kind="profile"
                        alt={`Photo of ${c.name}`}
                        sizes="140px"
                        title={c.name}
                        className="grayscale transition duration-500 group-hover:scale-105 group-hover:grayscale-0"
                      />
                    </span>
                    <span className="mt-2 block truncate text-[13.5px] font-semibold">{c.name}</span>
                    <span className="block truncate text-[12px] text-dim">{c.character}</span>
                  </Go>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-dim">No cast listed yet.</p>
          )}
        </Sec>

        <Sec id="watch" label="Watch" title="Stream, rent or buy">
          <div className="max-w-2xl">
            <WhereToWatch
              providers={m['watch/providers']?.results ?? {}}
              region={region}
              title={m.title}
              year={year}
            />
          </div>
        </Sec>

        <Sec id="facts" label="Facts" title="The details">
          <dl className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {facts.map(([k, v]) => (
              <div key={k} className="bg-island p-4">
                <dt className="t-mono text-dim">{k}</dt>
                <dd className="mt-1.5 min-w-0 text-[15px]">{v}</dd>
              </div>
            ))}
          </dl>
          {keywords.length > 0 && (
            <>
              <p className="t-mono mt-8 text-dim">Themes — tap one to find more like it</p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {keywords.map((k) => (
                  <li key={k.id}>
                    <Go href={`/discover?kw=${encodeURIComponent(`${k.id}:${k.name}`)}`} className="chip">
                      #{k.name}
                    </Go>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Sec>

        <Sec id="more" label="More" title="Keep going">
          <div className="space-y-10">
            <PosterReel title="If you liked this" movies={recs} />
            <PosterReel title="Similar films" movies={similar} />
            {director && (
              <PosterReel
                title={`More from ${director.name}`}
                movies={directorMovies}
                action={
                  <Go href={`/person/${director.id}`} className="t-mono text-dim underline-offset-4 hover:text-ink hover:underline">
                    Filmography →
                  </Go>
                }
              />
            )}
            {!recs.length && !similar.length && !directorMovies.length && (
              <p className="text-dim">Nothing related is listed for this film yet.</p>
            )}
          </div>
        </Sec>
      </div>
    </div>
  );
}

/** One section of the film page: a small label, a title, and the content. */
function Sec({
  id,
  label,
  title,
  aside,
  children,
}: {
  id: Chapter;
  label: string;
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section id={`film-${id}`} data-film-section={id} className="scroll-mt-44" aria-labelledby={`film-${id}-h`}>
      <div className="mb-7 flex items-end gap-4">
        <div>
          <p className="t-mono text-dim">{label}</p>
          <h2 id={`film-${id}-h`} className="t-display mt-2 text-[clamp(1.7rem,3vw,2.6rem)]">
            {title}
          </h2>
        </div>
        <span className="mb-2.5 h-px flex-1 bg-line" aria-hidden />
        {aside && <span className="t-mono mb-1 text-dim">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** The TMDB score as a ring. */
export function Score({ value, votes }: { value: number; votes: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const has = votes > 0;
  return (
    <div className="flex items-center gap-3">
      <span className="relative grid h-14 w-14 place-items-center">
        <svg viewBox="0 0 52 52" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="26" cy="26" r={r} fill="none" stroke="var(--line)" strokeWidth="3" />
          <circle
            cx="26"
            cy="26"
            r={r}
            fill="none"
            stroke="var(--gold)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - (has ? value / 10 : 0))}
            className="transition-[stroke-dashoffset] duration-1000 ease-expo"
          />
        </svg>
        <span className="t-display text-[17px]">{has ? value.toFixed(1) : '—'}</span>
      </span>
      <span className="text-[13px] leading-tight">
        <span className="block font-medium">TMDB score</span>
        <span className="text-dim">{has ? `${formatVotes(votes)} votes` : 'not rated yet'}</span>
      </span>
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

/** Certification for the viewer's region, falling back to India, then the US. */
function certification(results: ReleaseDatesResult[], region: string): string | null {
  const pick = (code: string) => {
    const r = results.find((x) => x.iso_3166_1 === code);
    if (!r) return null;
    const sorted = r.release_dates
      .slice()
      .sort((a, b) => Number(b.type === 3) - Number(a.type === 3));
    return sorted.find((d) => d.certification)?.certification ?? null;
  };
  return pick(region) ?? pick('IN') ?? pick('US');
}

function FilmActions({ movie }: { movie: MovieSnapshot }) {
  const lib = useLibrary();
  const carried = useUi((s) => s.pocket.some((p) => p.id === movie.id));
  const carry = useUi((s) => s.carry);
  const inWatchlist = Boolean(lib.watchlist[movie.id]);
  const seen = Boolean(lib.seen[movie.id]);
  const notInterested = Boolean(lib.notInterested[movie.id]);
  const stars = lib.ratings[movie.id]?.stars ?? 0;
  const [toast, setToast] = useState<string | null>(null);
  const [listsOpen, setListsOpen] = useState(false);
  const [newList, setNewList] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);

  // Keep the stored snapshot enriched (runtime, directors) whenever this film is opened.
  const { remember, hydrated } = lib;
  const tracked = Boolean(lib.movies[movie.id]);
  const stamp = `${movie.id}:${movie.runtime}:${movie.directors?.length}`;
  useEffect(() => {
    if (hydrated && tracked) remember(movie);
    // Re-run only when the film or its enrichment changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, tracked, stamp, remember]);

  useEffect(() => {
    if (!listsOpen) return;
    const close = (e: MouseEvent) =>
      !menuRef.current?.contains(e.target as Node) && setListsOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [listsOpen]);

  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2200);
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: movie.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      flash('Link copied');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') flash('Could not share');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={inWatchlist}
          onClick={() => lib.toggleWatchlist(movie)}
          className={cn(inWatchlist ? 'btn btn-on' : 'btn-solid', 'flex-1 whitespace-nowrap')}
        >
          {inWatchlist ? (
            <Check className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden />
          )}
          {inWatchlist ? 'On watchlist' : 'Watchlist'}
        </button>
        <button
          type="button"
          aria-pressed={seen}
          onClick={() => lib.toggleSeen(movie)}
          className={cn('btn flex-1 whitespace-nowrap', seen && 'border-ok text-ok')}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden /> {seen ? 'Seen it' : 'Seen?'}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={cn('icon-btn', carried && 'border-accent bg-accent text-on-accent')}
          aria-pressed={carried}
          aria-label={carried ? 'Drop from pocket' : 'Carry in pocket'}
          title={carried ? 'In your pocket' : 'Carry in pocket'}
          onClick={() => carry(movie)}
        >
          <Backpack className="h-4 w-4" />
        </button>
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            className="icon-btn"
            aria-haspopup="menu"
            aria-expanded={listsOpen}
            aria-label="Add to a list"
            title="Add to a list"
            onClick={() => setListsOpen((o) => !o)}
          >
            <ListPlus className="h-4 w-4" />
          </button>
          {listsOpen && (
            <div
              role="menu"
              className="panel absolute left-0 top-[calc(100%+6px)] z-30 w-64 p-2 shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)]"
            >
              {lib.lists.length === 0 && (
                <p className="px-2 py-2 text-sm text-dim">No lists yet — create one below.</p>
              )}
              {lib.lists.map((l) => {
                const has = l.movieIds.includes(movie.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={has}
                    onClick={() => lib.toggleInList(l.id, movie)}
                    className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-left text-sm hover:bg-ink/10"
                  >
                    {l.name}
                    {has && <Check className="h-4 w-4 text-accent" aria-hidden />}
                  </button>
                );
              })}
              <form
                className="mt-1 flex items-end gap-2 border-t border-line px-1 pt-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newList.trim()) return;
                  const id = lib.createList(newList);
                  lib.toggleInList(id, movie);
                  setNewList('');
                }}
              >
                <label className="flex-1">
                  <span className="sr-only">New list name</span>
                  <input
                    className="field min-h-[34px] text-sm"
                    placeholder="New list…"
                    value={newList}
                    onChange={(e) => setNewList(e.target.value)}
                  />
                </label>
                <button type="submit" className="btn btn-sm">
                  Add
                </button>
              </form>
            </div>
          )}
        </div>
        <Go
          href={`/recommend/compare?a=${movie.id}`}
          className="icon-btn"
          aria-label="Compare with another film"
          title="Compare with another film"
        >
          <Scale className="h-4 w-4" />
        </Go>
        <button type="button" className="icon-btn" onClick={share} aria-label="Share" title="Share">
          <Share2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={cn('icon-btn', notInterested && 'border-danger text-danger')}
          aria-pressed={notInterested}
          aria-label={notInterested ? 'Undo not interested' : 'Not interested'}
          title="Not interested"
          onClick={() =>
            notInterested ? lib.clearNotInterested(movie.id) : lib.markNotInterested(movie)
          }
        >
          <ThumbsDown className="h-4 w-4" />
        </button>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3 lg:justify-start">
        <span className="t-mono shrink-0 text-dim">Your rating</span>
        <Stars
          value={stars}
          onChange={(n) => lib.rate(movie, n)}
          label={`Your rating for ${movie.title}`}
        />
      </div>
      <p
        aria-live="polite"
        className={cn(
          't-mono text-accent transition-opacity',
          toast ? 'opacity-100' : 'h-0 opacity-0',
        )}
      >
        {toast ?? ''}
      </p>
    </div>
  );
}

const GROUPS: { key: keyof Omit<WatchProviderRegion, 'link'>; label: string }[] = [
  { key: 'flatrate', label: 'Stream' },
  { key: 'free', label: 'Free' },
  { key: 'ads', label: 'With ads' },
  { key: 'rent', label: 'Rent' },
  { key: 'buy', label: 'Buy' },
];

export function WhereToWatch({
  providers,
  region,
  title,
  year,
}: {
  providers: Record<string, WatchProviderRegion>;
  region: string;
  title: string;
  year: number | null;
}) {
  const data = providers[region];
  return (
    <section aria-labelledby="wtw">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 id="wtw" className="t-display text-2xl">
          Where to watch
        </h2>
        <span className="t-place text-lg text-dim">in {regionName(region)}</span>
      </div>
      {!data ? (
        <p className="border-t border-line pt-4 text-[15px] text-dim">
          Not streaming, renting or selling in {regionName(region)} right now. You can switch region
          from the top bar.
        </p>
      ) : (
        <div className="divide-y divide-ink/15 border-y border-line">
          {GROUPS.map(({ key, label }) => {
            const list = (data[key] ?? []) as WatchProvider[];
            if (!list.length) return null;
            return (
              <div key={key} className="flex items-center gap-4 py-3">
                <span className="t-mono w-20 shrink-0 text-dim">{label}</span>
                <ul className="flex flex-wrap gap-2">
                  {list.map((p) => (
                    <li key={p.provider_id}>
                      {/* Opens the service itself, searching for this film there. */}
                      <a
                        href={providerLink(p.provider_name, title, year, region)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`${label} on ${p.provider_name}: opens ${p.provider_name} in a new tab`}
                        className="group flex items-center gap-2 border border-line bg-island py-1 pl-1 pr-2.5 transition hover:-translate-y-0.5 hover:border-accent"
                      >
                        <Pic
                          path={p.logo_path}
                          kind="logo"
                          alt=""
                          fill={false}
                          width={30}
                          height={30}
                          className="rounded-xl"
                        />
                        <span className="text-[14px] leading-tight group-hover:text-accent">
                          {p.provider_name}
                        </span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 text-dim group-hover:text-accent"
                          aria-hidden
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-3 text-xs text-dim">
        Each service opens in a new tab, searching for this film. Availability data by{' '}
        <a
          href="https://www.justwatch.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4 hover:text-ink"
        >
          JustWatch
        </a>
      </p>
    </section>
  );
}

/** Click-to-load: no YouTube code is downloaded until the viewer presses play. */
export function Trailer({ video, title }: { video: Video; title: string }) {
  const [play, setPlay] = useState(false);
  return (
    <figure className="max-w-2xl">
      <div className="relative aspect-video overflow-hidden rounded-xl border border-line bg-island">
        {play ? (
          <iframe
            className="absolute inset-0 h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${video.key}?autoplay=1&rel=0`}
            title={`${title} — ${video.name}`}
            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlay(true)}
            className="group absolute inset-0 grid place-items-center"
            aria-label={`Play trailer: ${video.name}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`https://i.ytimg.com/vi/${video.key}/hqdefault.jpg`}
              alt=""
              loading="lazy"
              width={480}
              height={360}
              className="absolute inset-0 h-full w-full object-cover opacity-60 transition duration-700 group-hover:scale-105 group-hover:opacity-85"
            />
            <span className="relative flex items-center gap-3 rounded-full bg-accent py-2 pl-2 pr-5 text-on-accent shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)] transition duration-300 group-hover:scale-105">
              <Play className="h-5 w-5 fill-current" aria-hidden />
              <span className="t-mono font-semibold">Play trailer</span>
            </span>
          </button>
        )}
      </div>
      <figcaption className="mt-2 text-[13px] text-dim">{video.name}</figcaption>
    </figure>
  );
}
