'use client';

import {
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Backpack, Check, Eye, Loader2, Plus, Search, Star, X } from 'lucide-react';
import { api } from '@/lib/tmdb/browser';
import { createPortal } from 'react-dom';
import { filmQuery } from '@/lib/queries';
import { pickTrailer } from '@/lib/tmdb/videos';
import { useDebounced } from '@/lib/hooks';
import { useLibrary } from '@/store/library';
import { useUi } from '@/store/ui';
import { Go } from '@/components/shell/nav';
import { GRID, Pic } from './kit';
import { Tilt } from './tilt';
import { Spotlight } from './spotlight';
import { BorderBeam } from './border-beam';
import { cn, yearOf } from '@/lib/utils';
import type { CardMovie } from '@/types/app';
import type { MovieSummary, Paginated } from '@/types/tmdb';
import { entityPath } from '@/lib/slug';

export const FILM_MIME = 'application/x-cinesphere-film';

/** Reads a film dragged from any poster. */
export function droppedFilm(e: DragEvent): CardMovie | null {
  try {
    const raw = e.dataTransfer.getData(FILM_MIME);
    const m = raw ? (JSON.parse(raw) as CardMovie) : null;
    return m && Number.isInteger(m.id) ? m : null;
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------- Trailer on hover */

const PEEK_W = 380;

/**
 * A muted trailer that opens over a poster the pointer has rested on. It is drawn in a
 * portal (so a scrolling row cannot clip it) and ignores the pointer, so the poster under
 * it still receives the hover and the click. Films without a trailer show nothing.
 */
function TrailerPeek({ movie, at }: { movie: CardMovie; at: DOMRect }) {
  const q = useQuery(filmQuery(movie.id));
  const trailer = q.data ? pickTrailer(q.data.videos?.results ?? []) : null;
  if (!trailer || typeof document === 'undefined') return null;

  const height = PEEK_W * (9 / 16) + 76;
  const left = Math.max(12, Math.min(window.innerWidth - PEEK_W - 12, at.left + at.width / 2 - PEEK_W / 2));
  const top = Math.max(84, Math.min(window.innerHeight - height - 12, at.top + at.height / 2 - height / 2));
  const genres = q.data?.genres.slice(0, 3).map((g) => g.name).join(' · ');

  return createPortal(
    <div
      aria-hidden
      className="trailer-peek pointer-events-none fixed z-[70] overflow-hidden rounded-2xl bg-island shadow-[0_40px_90px_-20px_rgba(0,0,0,0.95)] ring-1 ring-white/20"
      style={{ left, top, width: PEEK_W }}
    >
      <div className="relative aspect-video bg-black">
        <iframe
          className="absolute inset-0 h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${trailer.key}?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&start=5`}
          title=""
          tabIndex={-1}
          allow="autoplay; encrypted-media"
        />
        <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-white backdrop-blur-md">
          Trailer · muted
        </span>
      </div>
      <div className="px-4 py-3">
        <p className="truncate text-[15px] font-semibold">{movie.title}</p>
        <p className="mt-0.5 truncate text-[12px] text-dim">
          {[yearOf(movie.release_date), genres].filter(Boolean).join(' · ')} · click the poster to open
        </p>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------------- PosterTile */

interface TileProps {
  movie: CardMovie;
  /** Extra line(s) under the title, e.g. why it was recommended. */
  note?: ReactNode;
  children?: ReactNode;
  priority?: boolean;
  /** Show the full release date instead of the year. */
  date?: string;
  rank?: number;
  sizes?: string;
  className?: string;
}

/**
 * A film card. The poster tilts toward the pointer (Motion Primitives Tilt) under a
 * cursor-following glow (Spotlight); ranked cards get an animated border (Magic UI Border Beam).
 * Click opens it, drag carries it, the corner buttons save or pocket it.
 */
export function PosterTile({
  movie,
  note,
  children,
  priority,
  date,
  rank,
  sizes = '(min-width: 640px) 170px, 45vw',
  className,
}: TileProps) {
  const qc = useQueryClient();
  const inList = useLibrary((s) => Boolean(s.watchlist[movie.id]));
  const seen = useLibrary((s) => Boolean(s.seen[movie.id]));
  const toggleWatchlist = useLibrary((s) => s.toggleWatchlist);
  const carried = useUi((s) => s.pocket.some((p) => p.id === movie.id));
  const carry = useUi((s) => s.carry);
  const year = yearOf(movie.release_date);
  const rating = movie.vote_average ?? 0;

  // Rest the pointer on a poster for a moment and its trailer plays, muted, beside it.
  const trailers = useUi((s) => s.trailers);
  const [peek, setPeek] = useState<DOMRect | null>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>();
  const endPeek = () => {
    clearTimeout(rest.current);
    setPeek(null);
  };
  useEffect(() => () => clearTimeout(rest.current), []);

  return (
    <article
      className={cn('group/tile relative min-w-0', className)}
      draggable
      onPointerEnter={(e) => {
        if (!trailers || e.pointerType !== 'mouse') return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const el = e.currentTarget;
        clearTimeout(rest.current);
        rest.current = setTimeout(() => setPeek(el.getBoundingClientRect()), 950);
      }}
      onPointerLeave={endPeek}
      onPointerDown={endPeek}
      onWheel={endPeek}
      onDragStart={(e) => {
        endPeek();
        e.dataTransfer.setData(
          FILM_MIME,
          JSON.stringify({
            id: movie.id,
            title: movie.title,
            poster_path: movie.poster_path,
            release_date: movie.release_date ?? '',
            vote_average: rating,
            genre_ids: movie.genre_ids ?? [],
          }),
        );
        e.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <Go
        href={entityPath('movie', movie.id, year ? `${movie.title} (${year})` : movie.title)}
        className="block rounded-2xl"
        onPointerEnter={() => void qc.prefetchQuery(filmQuery(movie.id))}
      >
        <Tilt rotationFactor={7} isRevese springOptions={{ stiffness: 260, damping: 22, mass: 0.5 }}>
          <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-island ring-1 ring-line transition duration-300 ease-expo group-hover/tile:shadow-print group-hover/tile:ring-accent/50">
            <Pic
              path={movie.poster_path}
              kind="poster"
              alt={`Poster of ${movie.title} (${year ?? 'TBA'})`}
              sizes={sizes}
              priority={priority}
              title={movie.title}
              className="transition duration-700 ease-expo group-hover/tile:scale-[1.06]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-70 transition group-hover/tile:opacity-100" />
            <Spotlight className="from-white/25 via-white/5 to-transparent blur-2xl" size={180} />
            {rank !== undefined && rank <= 3 && (
              <BorderBeam size={90} duration={7} colorFrom="#ffffff" colorTo="#6e6e74" borderWidth={2} />
            )}
            {rank !== undefined && (
              <span className="t-display absolute bottom-1.5 left-2.5 text-5xl text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                {String(rank).padStart(2, '0')}
              </span>
            )}
            {rating > 0 && (
              <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                <Star className="h-3 w-3 fill-gold text-gold" aria-hidden />
                {rating.toFixed(1)}
              </span>
            )}
            {seen && (
              <span
                className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-ok px-2 py-0.5 text-[10px] font-bold text-black"
                title="Seen"
              >
                <Eye className="h-3 w-3" aria-hidden />
                Seen
              </span>
            )}
          </div>
        </Tilt>
        <p className="mt-2.5 line-clamp-2 text-[14px] font-semibold leading-snug transition group-hover/tile:text-accent">
          {movie.title}
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-dim">{date ?? year ?? 'TBA'}</p>
      </Go>
      <div
        className={cn(
          'absolute right-2 top-2 flex flex-col gap-1.5 transition',
          !inList &&
            !carried &&
            'opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100',
        )}
      >
        <TileButton
          on={inList}
          label={
            inList ? `Remove ${movie.title} from watchlist` : `Add ${movie.title} to watchlist`
          }
          onClick={() => toggleWatchlist(movie)}
          hideWhenOff={carried}
        >
          {inList ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
        </TileButton>
        <TileButton
          on={carried}
          label={carried ? `Drop ${movie.title} from pocket` : `Carry ${movie.title} in pocket`}
          onClick={() => carry(movie)}
          hideWhenOff={inList}
        >
          <Backpack className="h-3.5 w-3.5" />
        </TileButton>
      </div>
      {note && <div className="mt-1.5 text-[12.5px] leading-snug text-dim">{note}</div>}
      {children}
      {peek && <TrailerPeek movie={movie} at={peek} />}
    </article>
  );
}

function TileButton({
  on,
  label,
  onClick,
  children,
  hideWhenOff,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
  hideWhenOff?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'grid h-8 w-8 place-items-center rounded-full backdrop-blur-md transition',
        on
          ? 'bg-accent text-on-accent shadow-[0_0_16px_var(--glow)]'
          : 'bg-black/60 text-white hover:bg-white hover:text-black',
        !on &&
          hideWhenOff &&
          'opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100',
      )}
    >
      {children}
    </button>
  );
}

export function PosterGrid({ movies, className }: { movies: CardMovie[]; className?: string }) {
  return (
    <ul className={cn(GRID, className)}>
      {movies.map((m, i) => (
        <li key={m.id}>
          <PosterTile movie={m} priority={i < 6} />
        </li>
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------------- Scored results */

export interface ScoredItem {
  movie: CardMovie;
  reasons: string[];
  perPerson?: { name: string; percent: number }[];
}

/** Recommendation results: posters with a "why" note and optional per-person match. */
export function ScoredGrid({
  items,
  allowDismiss = true,
}: {
  items: ScoredItem[];
  allowDismiss?: boolean;
}) {
  const markNotInterested = useLibrary((s) => s.markNotInterested);
  const notInterested = useLibrary((s) => s.notInterested);
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-9 sm:grid-cols-[repeat(auto-fill,minmax(176px,1fr))]">
      {items
        .filter((i) => !notInterested[i.movie.id])
        .map(({ movie, reasons, perPerson }, i) => (
          <li key={movie.id}>
            <PosterTile
              movie={movie}
              priority={i < 5}
              note={
                <>
                  {perPerson && (
                    <ul className="mb-2 space-y-1" aria-label="Match per person">
                      {perPerson.map((p) => (
                        <li
                          key={p.name}
                          className="flex items-center gap-2 font-mono text-[10.5px]"
                        >
                          <span className="w-14 truncate text-ink">{p.name}</span>
                          <span className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10">
                            <span
                              className="block h-full bg-accent"
                              style={{ width: `${p.percent}%` }}
                            />
                          </span>
                          <span className="w-8 text-right tabular-nums">{p.percent}%</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {reasons.length > 0 && (
                    <p className="text-[13px] leading-snug text-dim">
                      <span className="sr-only">Why recommended: </span>
                      {reasons.join(' · ')}
                    </p>
                  )}
                </>
              }
            >
              {allowDismiss && (
                <button
                  type="button"
                  onClick={() => markNotInterested(movie)}
                  className="mt-2 text-[11px] text-dim underline-offset-4 hover:text-danger hover:underline"
                >
                  Not interested
                </button>
              )}
            </PosterTile>
          </li>
        ))}
    </ul>
  );
}

/** Converts engine features back into the minimal card shape. */
export function featureToCard(f: {
  id: number;
  title: string;
  year: number | null;
  voteAverage: number;
  genres: number[];
  posterPath: string | null;
}): CardMovie {
  return {
    id: f.id,
    title: f.title,
    poster_path: f.posterPath,
    release_date: f.year ? `${f.year}-01-01` : '',
    vote_average: f.voteAverage,
    genre_ids: f.genres,
  };
}

/* ---------------------------------------------------------------- Reel */

/**
 * A horizontal strip. With `wheel`, a vertical mouse wheel scrolls it sideways
 * (used where the place itself does not scroll).
 */
export function Reel({
  children,
  className,
  wheel,
  label,
  scroller,
}: {
  children: ReactNode;
  className?: string;
  wheel?: boolean;
  label?: string;
  scroller?: RefObject<HTMLDivElement>;
}) {
  const own = useRef<HTMLDivElement>(null);
  const ref = scroller ?? own;
  const [edge, setEdge] = useState({ start: true, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const start = el.scrollLeft <= 2;
      const end = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
      setEdge((p) => (p.start === start && p.end === end ? p : { start, end }));
    };
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1))
        return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    if (wheel) el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('scroll', measure);
      el.removeEventListener('wheel', onWheel);
      ro.disconnect();
    };
  }, [wheel, children, ref]);

  const nudge = (dir: 1 | -1) =>
    ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <div className="group/reel relative">
      <div
        ref={ref}
        aria-label={label}
        className={cn(
          'no-scrollbar flex gap-4 overflow-x-auto overscroll-x-contain pb-3 pl-1 pt-2',
          className,
        )}
      >
        {children}
      </div>
      {!edge.start && (
        <button
          type="button"
          aria-label="Scroll back"
          onClick={() => nudge(-1)}
          className="icon-btn hud absolute -left-3 top-[38%] hidden -translate-y-1/2 md:grid md:opacity-0 md:group-hover/reel:opacity-100"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
      )}
      {!edge.end && (
        <button
          type="button"
          aria-label="Scroll forward"
          onClick={() => nudge(1)}
          className="icon-btn hud absolute -right-3 top-[38%] hidden -translate-y-1/2 md:grid md:opacity-0 md:group-hover/reel:opacity-100"
        >
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function PosterReel({
  movies,
  title,
  aside,
  action,
  rank,
  className,
}: {
  movies: CardMovie[];
  title?: string;
  aside?: string;
  action?: ReactNode;
  rank?: boolean;
  className?: string;
}) {
  if (!movies.length) return null;
  return (
    <section className={className} aria-label={title}>
      {title && (
        <div className="mb-3 flex items-baseline gap-3">
          <h3 className="t-display text-xl sm:text-2xl">{title}</h3>
          {aside && <span className="text-sm text-dim">{aside}</span>}
          {action && <span className="ml-auto">{action}</span>}
        </div>
      )}
      <Reel label={title}>
        {movies.map((m, i) => (
          <PosterTile
            key={m.id}
            movie={m}
            rank={rank ? i + 1 : undefined}
            className="w-[140px] shrink-0 sm:w-[168px]"
            sizes="168px"
          />
        ))}
      </Reel>
    </section>
  );
}

/* ---------------------------------------------------------------- MoviePicker */

export type PickedMovie = Pick<CardMovie, 'id' | 'title' | 'poster_path' | 'release_date'>;

/** Search-and-pick list of films. Also accepts posters dragged onto it and the films in your pocket. */
export function MoviePicker({
  value,
  onChange,
  max = 10,
  min = 3,
  label = 'Add a film you love',
}: {
  value: PickedMovie[];
  onChange: (v: PickedMovie[]) => void;
  max?: number;
  /** Empty places shown until this many films are picked. */
  min?: number;
  label?: string;
}) {
  const id = useId();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [over, setOver] = useState(false);
  const pocket = useUi((s) => s.pocket);
  const query = useDebounced(q.trim(), 250);
  const { data, isFetching } = useQuery({
    queryKey: ['pick', query],
    enabled: query.length >= 2,
    queryFn: ({ signal }) => api<Paginated<MovieSummary>>('search/movie', { query }, signal),
    staleTime: 1000 * 60 * 10,
  });
  const results = (data?.results ?? [])
    .filter((m) => !value.some((v) => v.id === m.id))
    .slice(0, 7);
  const full = value.length >= max;
  const addMany = (movies: PickedMovie[]) => {
    const next = [...value];
    for (const m of movies) {
      if (next.length >= max) break;
      if (!next.some((v) => v.id === m.id))
        next.push({
          id: m.id,
          title: m.title,
          poster_path: m.poster_path,
          release_date: m.release_date,
        });
    }
    if (next.length !== value.length) onChange(next);
  };
  const add = (m: PickedMovie) => {
    addMany([m]);
    setQ('');
    setActive(0);
  };
  const fromPocket = pocket.filter((p) => !value.some((v) => v.id === p.id));

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(FILM_MIME)) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        const m = droppedFilm(e);
        if (m) {
          e.preventDefault();
          addMany([m]);
        }
      }}
      className={cn(
        'rounded-3xl transition',
        over && 'bg-ink/[0.06] outline-dashed outline-2 outline-offset-8 outline-ink/50',
      )}
    >
      <div className="relative">
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <Search
          className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-dim"
          aria-hidden
        />
        {isFetching && (
          <Loader2 className="absolute right-5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-dim" aria-hidden />
        )}
        <input
          id={id}
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={results[active] ? `${id}-${active}` : undefined}
          autoComplete="off"
          disabled={full}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault();
              add(results[active]);
            } else if (e.key === 'Escape' && q) {
              e.stopPropagation();
              setQ('');
            }
          }}
          placeholder={full ? `That’s ${max} — the maximum` : label}
          className="picker-input disabled:opacity-50"
        />
        {query.length >= 2 && (results.length > 0 || isFetching) && (
          <ul
            id={`${id}-list`}
            role="listbox"
            className="navbar-panel absolute inset-x-0 top-[calc(100%+8px)] z-30 max-h-80 overflow-y-auto rounded-2xl p-1.5"
          >
            {isFetching && !results.length && (
              <li className="px-3 py-2 text-sm text-dim">Searching…</li>
            )}
            {results.map((m, i) => (
              <li key={m.id} id={`${id}-${i}`} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => add(m)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left',
                    i === active && 'bg-ink/10',
                  )}
                >
                  <span className="relative h-12 w-8 shrink-0 overflow-hidden rounded-md">
                    <Pic path={m.poster_path} kind="poster" alt="" sizes="32px" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{m.title}</span>
                    <span className="font-mono text-[10.5px] opacity-70">
                      {yearOf(m.release_date) ?? 'TBA'}
                    </span>
                  </span>
                  <Plus className="h-4 w-4 opacity-60" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* The tray: what you have picked, and the empty places still to fill. */}
      <ul className="mt-5 flex flex-wrap gap-3" aria-label="Picked films">
        <AnimatePresence initial={false} mode="popLayout">
          {value.map((m, i) => (
            <motion.li
              key={m.id}
              layout
              initial={{ opacity: 0, scale: 0.7, y: 16, rotate: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.7, y: -10 }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
              className="group/pick relative w-[84px]"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl ring-1 ring-line transition duration-300 group-hover/pick:-translate-y-1 group-hover/pick:ring-ink/40">
                <Pic path={m.poster_path} kind="poster" alt={`Poster of ${m.title}`} sizes="84px" title={m.title} />
                <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 font-mono text-[10px] text-white">
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
              <button
                type="button"
                aria-label={`Remove ${m.title}`}
                onClick={() => onChange(value.filter((v) => v.id !== m.id))}
                className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border border-line bg-island text-ink opacity-0 transition hover:bg-ink hover:text-paper focus-visible:opacity-100 group-hover/pick:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
              <p className="mt-1.5 truncate text-[11px] text-dim">{m.title}</p>
            </motion.li>
          ))}
          {Array.from({ length: Math.max(0, min - value.length) }, (_, i) => (
            <motion.li
              key={`empty-${i}`}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-[84px]"
              aria-hidden
            >
              <div className="grid aspect-[2/3] place-items-center rounded-xl border border-dashed border-ink/20 text-ink/30">
                <Plus className="h-4 w-4" />
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p className="t-mono text-dim">
          <span className="text-ink">{String(value.length).padStart(2, '0')}</span> / {max} picked · or drag any poster here
        </p>
        {fromPocket.length > 0 && !full && (
          <button type="button" className="btn btn-sm" onClick={() => addMany(fromPocket)}>
            <Backpack className="h-3.5 w-3.5" aria-hidden /> Pour in pocket ({fromPocket.length})
          </button>
        )}
      </div>
    </div>
  );
}
