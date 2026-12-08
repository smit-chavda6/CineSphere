'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, Backpack, Check, Dice5, Plus, Search, Sparkles, Star } from 'lucide-react';
import { CHANNELS, useChannel, useWatchlistFilms, type ChannelId, type Film } from '@/lib/channels';
import { discoverQuery, filmQuery } from '@/lib/queries';
import { tmdbImage } from '@/lib/tmdb/images';
import { GENRE_NAMES, HOME_GENRE_ROWS } from '@/config/genres';
import { MOODS } from '@/config/moods';
import { regionName } from '@/config/regions';
import { useLibrary } from '@/store/library';
import { useUi } from '@/store/ui';
import { Go, go, isTyping, useRoomActive } from '@/components/shell/nav';
import { Footer } from '@/components/shell/Footer';
import { STATION, type StationId } from '@/components/shell/stations';
import { TOOL_INFO } from '@/components/shell/tool-info';
import { ToolDemo } from '@/components/shell/tool-demos';
import { Spotlight } from '@/components/ui/spotlight';
import { STATION_ICON } from '@/components/shell/icons';
import { ErrorNote, Pic, ReelSkeleton, Seg } from '@/components/ui/kit';
import { TvReel } from '@/components/ui/TvTile';
import { useTvChannel } from '@/lib/tv-channels';
import { PosterReel, Reel } from '@/components/ui/Poster';
import { Marquee } from '@/components/ui/marquee';
import { MOOD_ICON, MoodStack, moodVars } from '@/components/ui/mood';
import { useMoodFilms } from '@/lib/mood-films';
import { useInView } from '@/lib/hooks';
import { InView } from '@/components/ui/in-view';
import { cn, formatDate, yearOf } from '@/lib/utils';

const RISE = {
  hidden: { opacity: 0, y: 28, filter: 'blur(6px)' },
  visible: { opacity: 1, y: 0, filter: 'blur(0px)' },
};

/** Section heading: a small label, a title and an optional link. */
function Head({
  label,
  title,
  aside,
  href,
  link = 'See all',
}: {
  label: string;
  title: string;
  aside?: string;
  href?: string;
  link?: string;
}) {
  return (
    <div className="mb-7 flex items-end gap-5">
      <div className="min-w-0">
        <p className="t-mono flex items-center gap-2.5 text-[10.5px] tracking-[0.22em] text-dim">
          <span className="h-px w-7 bg-ink/40" aria-hidden />
          {label}
        </p>
        <h2 className="t-display mt-3 text-[clamp(1.9rem,3.8vw,3.2rem)] tracking-[-0.04em]">{title}</h2>
        {aside && <p className="mt-1.5 text-[15px] text-dim first-letter:uppercase">{aside}</p>}
      </div>
      <span className="mb-3 hidden h-px flex-1 bg-line sm:block" aria-hidden />
      {href && (
        <Go
          href={href}
          className="group mb-1 ml-auto inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-dim transition-colors hover:text-ink"
        >
          <span className="border-b border-line pb-0.5 transition-colors group-hover:border-ink">{link}</span>
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
        </Go>
      )}
    </div>
  );
}

function Rise({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <InView
      variants={RISE}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      viewOptions={{ once: true, margin: '0px 0px -80px 0px' }}
    >
      <section className={className}>{children}</section>
    </InView>
  );
}

/* ---------------------------------------------------------------- Hero */

const FAN = 4; // posters visible on each side of the centre one

/**
 * The opening screen: a plain statement, a search bar, and an arc of this week's films.
 * The arc turns by itself, pauses under the pointer, and every poster opens its film.
 */
function Hero({ films }: { films: Film[] }) {
  const openSearch = useUi((s) => s.openSearch);
  const reduced = useReducedMotion();
  const list = useMemo(() => films.slice(0, 14), [films]);
  const n = list.length;
  const [centre, setCentre] = useState(0);
  const [held, setHeld] = useState(false);
  const [lift, setLift] = useState<number | null>(null);

  // The arc is sized from the room it has, so it reads the same on a phone and a cinema display.
  const arc = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1200);
  useEffect(() => {
    const el = arc.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const card = Math.max(104, Math.min(196, width * 0.14));
  const step = card * 0.82;

  useEffect(() => {
    if (reduced || held || n < 2) return;
    const t = setInterval(() => setCentre((c) => (c + 1) % n), 3200);
    return () => clearInterval(t);
  }, [reduced, held, n]);
  useEffect(() => {
    if (centre >= n) setCentre(0);
  }, [centre, n]);

  const turn = (by: number) => n && setCentre((c) => (c + by + n) % n);
  const shown = list[lift ?? centre] ?? list[0];

  return (
    <section className="relative -mx-4 -mt-24 overflow-hidden sm:-mx-8 lg:-mx-12" aria-label="Introduction">
      <div className="relative mx-auto flex max-w-6xl flex-col items-center px-5 pt-32 text-center sm:pt-32">
        {/* A quiet opening line: three of this week's posters and what the list is. */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex items-center gap-4"
        >
          <span className="hidden h-px w-10 bg-gradient-to-r from-transparent to-ink/40 sm:block" aria-hidden />
          <span className="flex items-center gap-3">
            {list.length >= 3 && (
              <span className="flex -space-x-2.5" aria-hidden>
                {list.slice(0, 3).map((m) => (
                  <span key={m.id} className="relative h-7 w-7 overflow-hidden rounded-full ring-2 ring-paper">
                    <Pic path={m.poster_path} kind="poster" alt="" sizes="28px" />
                  </span>
                ))}
              </span>
            )}
            <span className="t-mono text-[10.5px] tracking-[0.22em] text-dim">
              <span className="text-ink">Trending now</span>
              <span className="mx-2 text-ink/30">/</span>
              updated daily
            </span>
          </span>
          <span className="hidden h-px w-10 bg-gradient-to-l from-transparent to-ink/40 sm:block" aria-hidden />
        </motion.div>

        <h1 className="t-display mt-6 text-[clamp(2.9rem,8vw,6.4rem)] leading-[0.94] tracking-[-0.045em]">
          {['Stop scrolling.', 'Start watching.'].map((line, i) => (
            <span key={line} className="-mb-[0.16em] block overflow-hidden">
              <motion.span
                initial={{ y: '105%' }}
                animate={{ y: 0 }}
                transition={{ duration: 1, delay: 0.1 + i * 0.12, ease: [0.16, 1, 0.3, 1] }}
                className={cn("block pb-[0.22em]", i === 1 && "aurora-text")}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.4 }}
          className="mt-7 max-w-xl text-balance text-[clamp(1rem,1.6vw,1.2rem)] text-dim"
        >
          Tell CineSphere your mood, your taste or the time you have. It finds the film, from 1900 to next month, in
          every language.
        </motion.p>

        {/* The search bar is the main action; two shortcuts sit beside it. */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.52 }}
          className="mt-7 flex w-full max-w-2xl flex-col items-stretch gap-2.5 sm:flex-row"
        >
          <button
            type="button"
            onClick={() => openSearch()}
            className="hero-search group flex h-14 min-w-0 shrink-0 items-center sm:flex-1 gap-3 rounded-full px-5 text-left text-[15px] text-dim"
          >
            <Search className="h-[18px] w-[18px] shrink-0 text-ink transition-transform duration-300 group-hover:scale-110" aria-hidden />
            <span className="truncate">Search a film, an actor, a franchise…</span>
            <kbd className="ml-auto hidden rounded-md border border-line px-2 py-0.5 font-mono text-[11px] sm:inline">/</kbd>
          </button>
          <div className="flex gap-2.5">
            <Go href="/recommend/mood" data-tour="mood" className="btn-solid h-14 flex-1 px-6 text-[15px] sm:flex-none">
              <Sparkles className="h-4 w-4" aria-hidden /> By mood
            </Go>
            <Go
              href="/recommend/surprise"
              aria-label="Surprise me"
              title="Surprise me"
              className="group grid h-14 w-14 shrink-0 place-items-center rounded-full border border-line bg-ink/[0.03] transition hover:border-ink/25 hover:bg-ink/[0.08]"
            >
              <Dice5 className="h-5 w-5 transition-transform duration-500 ease-expo group-hover:rotate-180" aria-hidden />
            </Go>
          </div>
        </motion.div>
      </div>

      {/* The arc of this week's films */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.1, delay: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="relative mt-10"
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => {
          setHeld(false);
          setLift(null);
        }}
      >
        <div
          ref={arc}
          role="group"
          aria-label="Trending this week"
          className="hero-arc relative mx-auto w-full max-w-[1500px]"
          style={{ height: card * 1.5 + card * 0.62 }}
        >
          {list.map((m, i) => {
            // Signed distance from the centre, wrapping around the list.
            const k = ((((i - centre) % n) + n + Math.floor(n / 2)) % n) - Math.floor(n / 2);
            const far = Math.abs(k) > FAN;
            const up = lift === i;
            return (
              <motion.div
                key={m.id}
                className="absolute left-1/2 top-3"
                style={{ width: card, marginLeft: -card / 2, zIndex: up ? 30 : 20 - Math.abs(k) }}
                initial={false}
                animate={{
                  x: k * step,
                  y: k * k * card * 0.038 - (up ? 16 : 0),
                  rotate: k * 5,
                  scale: up ? 1.07 : k === 0 ? 1.04 : 1,
                  opacity: far ? 0 : 1,
                }}
                transition={{ type: 'spring', stiffness: 170, damping: 24, mass: 0.9 }}
              >
                <Go
                  href={`/movie/${m.id}`}
                  tabIndex={far ? -1 : 0}
                  aria-hidden={far || undefined}
                  aria-label={`${m.title}${m.release_date ? ` (${yearOf(m.release_date)})` : ''}`}
                  onMouseEnter={() => setLift(i)}
                  onMouseLeave={() => setLift(null)}
                  onFocus={() => setLift(i)}
                  onBlur={() => setLift(null)}
                  className={cn(
                    'relative block aspect-[2/3] overflow-hidden rounded-2xl bg-island ring-1 ring-line transition-[filter,box-shadow] duration-500',
                    far && 'pointer-events-none',
                    up || k === 0 ? 'shadow-[0_30px_70px_-20px_rgba(0,0,0,0.9)] ring-ink/30' : 'brightness-[0.55] saturate-[0.7] hover:brightness-100',
                  )}
                >
                  <Pic path={m.poster_path} kind="poster" alt="" sizes="200px" priority={Math.abs(k) <= 2} title={m.title} />
                </Go>
              </motion.div>
            );
          })}
        </div>

        {/* What the arc is pointing at */}
        <div className="relative z-10 mx-auto -mt-2 flex max-w-xl items-center justify-center gap-3 px-5 pb-2">
          <button type="button" onClick={() => turn(-1)} className="icon-btn" aria-label="Previous film">
            <ArrowRight className="h-4 w-4 rotate-180" aria-hidden />
          </button>
          <div className="min-w-0 flex-1 text-center" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              {shown && (
                <motion.div
                  key={shown.id}
                  initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
                  transition={{ duration: 0.25 }}
                >
                  <p className="t-display truncate text-xl sm:text-2xl">{shown.title}</p>
                  <p className="t-mono mt-1.5 flex items-center justify-center gap-2 text-dim">
                    <span>Trending this week</span>
                    {shown.release_date && <span>· {yearOf(shown.release_date)}</span>}
                    {Boolean(shown.vote_average) && (
                      <span className="inline-flex items-center gap-1 text-gold">
                        · <Star className="h-3 w-3 fill-current" aria-hidden /> {shown.vote_average!.toFixed(1)}
                      </span>
                    )}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <button type="button" onClick={() => turn(1)} className="icon-btn" aria-label="Next film">
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </motion.div>
    </section>
  );
}

/* ---------------------------------------------------------------- Now showing */

/** The channel stage: pick a list, step through it, see one film large. */
function NowShowing() {
  const active = useRoomActive();
  const qc = useQueryClient();
  const mine = useWatchlistFilms();
  const watchlist = useLibrary((s) => s.watchlist);
  const toggleWatchlist = useLibrary((s) => s.toggleWatchlist);
  const pocket = useUi((s) => s.pocket);
  const carry = useUi((s) => s.carry);

  const [channel, setChannel] = useState<ChannelId>('week');
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);

  const channels = CHANNELS.filter((c) => c.id !== 'mine' || mine.length > 0);
  const current = channels.find((c) => c.id === channel) ?? channels[0];
  const { list, region, local, isLoading, isError, error, refetch } = useChannel(current.id);
  const at = Math.min(index, Math.max(0, list.length - 1));
  const film: Film | undefined = list[at];

  const pick = (id: ChannelId) => {
    setChannel(id);
    setIndex(0);
    strip.current?.scrollTo({ left: 0 });
  };

  // Keep the selected film centred in the strip.
  useEffect(() => {
    const reel = strip.current;
    const el = reel?.children[at] as HTMLElement | undefined;
    if (!reel || !el) return;
    reel.scrollTo({ left: el.offsetLeft - reel.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
  }, [at, current.id]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(list.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const i = channels.findIndex((c) => c.id === current.id);
        const next = channels[(i + (e.key === 'ArrowDown' ? 1 : -1) + channels.length) % channels.length];
        e.preventDefault();
        setChannel(next.id);
        setIndex(0);
      } else if (e.key === 'Enter' && film && !(e.target instanceof HTMLElement && e.target.closest('a,button'))) {
        go(`/movie/${film.id}`);
      } else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, list.length, channels, current.id, film]);

  const inList = film ? Boolean(watchlist[film.id]) : false;
  const carried = film ? pocket.some((p) => p.id === film.id) : false;
  const year = film ? yearOf(film.release_date) : null;

  return (
    <Rise>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="t-mono text-accent">Now showing</p>
          <h2 className="t-display mt-2 text-[clamp(1.6rem,3vw,2.4rem)]">
            {current.label} <span className="font-normal text-dim">{current.line(region, local)}</span>
          </h2>
        </div>
        <Seg
          label="Choose a list"
          value={current.id}
          onChange={pick}
          options={channels.map((c) => ({ value: c.id, label: c.label }))}
        />
      </div>

      {isError ? (
        <ErrorNote error={error} onRetry={() => refetch()} />
      ) : (
        <div className="relative overflow-hidden rounded-[2rem] ring-1 ring-line">
          {/* Backdrop of the selected film */}
          <div className="absolute inset-0" aria-hidden>
            <AnimatePresence mode="popLayout">
              {film && (
                <motion.div
                  key={film.id}
                  className="absolute inset-0"
                  initial={{ opacity: 0, scale: 1.06 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Pic
                    path={film.backdrop_path ?? film.poster_path}
                    kind={film.backdrop_path ? 'backdrop' : 'poster'}
                    alt=""
                    sizes="100vw"
                    priority
                  />
                </motion.div>
              )}
            </AnimatePresence>
            <div className="absolute inset-0 bg-gradient-to-r from-paper via-paper/85 to-paper/20" />
            <div className="absolute inset-0 bg-gradient-to-t from-paper via-transparent to-paper/40" />
          </div>

          <div className="relative p-5 sm:p-8 lg:p-10">
            <div className="min-h-[300px] max-w-2xl" aria-live="polite">
              {isLoading || !film ? (
                <div className="space-y-3">
                  <div className="skeleton h-5 w-40" />
                  <div className="skeleton h-14 w-3/4" />
                  <div className="skeleton h-20 w-full" />
                </div>
              ) : (
                <motion.div
                  key={film.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                    <span className="rounded-full bg-accent px-2.5 py-1 font-mono text-on-accent">
                      {String(at + 1).padStart(2, '0')} / {list.length}
                    </span>
                    {(film.vote_average ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-ink/10 px-2.5 py-1 backdrop-blur">
                        <Star className="h-3 w-3 fill-gold text-gold" aria-hidden />
                        {film.vote_average!.toFixed(1)}
                      </span>
                    )}
                    {year && <span className="rounded-full bg-ink/10 px-2.5 py-1 backdrop-blur">{year}</span>}
                    {(film.genre_ids ?? []).slice(0, 2).map((g) => (
                      <span key={g} className="rounded-full bg-ink/10 px-2.5 py-1 backdrop-blur">
                        {GENRE_NAMES[g]}
                      </span>
                    ))}
                  </div>
                  <h3 className="t-display mt-4 text-balance text-[clamp(2rem,5vw,3.8rem)]">{film.title}</h3>
                  {film.overview && (
                    <p className="mt-3 line-clamp-3 max-w-xl text-[15px] leading-relaxed text-ink/75">{film.overview}</p>
                  )}
                  <div className="mt-6 flex flex-wrap gap-2.5">
                    <Go
                      href={`/movie/${film.id}`}
                      className="btn-solid"
                      onPointerEnter={() => void qc.prefetchQuery(filmQuery(film.id))}
                    >
                      Open film <ArrowUpRight className="h-4 w-4" aria-hidden />
                    </Go>
                    <button type="button" className={cn('btn', inList && 'btn-on')} aria-pressed={inList} onClick={() => toggleWatchlist(film)}>
                      {inList ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                      {inList ? 'On your list' : 'Watchlist'}
                    </button>
                    <button type="button" className={cn('btn', carried && 'btn-on')} aria-pressed={carried} onClick={() => carry(film)}>
                      <Backpack className="h-4 w-4" aria-hidden /> {carried ? 'In pocket' : 'Pocket'}
                    </button>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Strip of the whole list */}
            <div className="mt-8">
              {isLoading ? (
                <ReelSkeleton w="w-24" />
              ) : (
                <Reel scroller={strip} label={`${current.label} films`} className="gap-3">
                  {list.map((m, i) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => (i === at ? go(`/movie/${m.id}`) : setIndex(i))}
                      aria-label={`${m.title}${i === at ? ' — open' : ''}`}
                      aria-current={i === at ? 'true' : undefined}
                      className={cn(
                        'relative aspect-[2/3] w-[84px] shrink-0 overflow-hidden rounded-xl transition duration-300 sm:w-[104px]',
                        i === at
                          ? 'scale-100 ring-2 ring-accent shadow-[0_0_30px_-6px_var(--glow)]'
                          : 'scale-[0.94] opacity-55 ring-1 ring-line hover:opacity-100',
                      )}
                    >
                      <Pic path={m.poster_path} kind="poster" alt="" sizes="104px" title={m.title} />
                    </button>
                  ))}
                </Reel>
              )}
            </div>
          </div>
        </div>
      )}
    </Rise>
  );
}

/* ---------------------------------------------------------------- Sections */

/**
 * In cinemas — after Aceternity's Focus Cards: hovering one card keeps it sharp
 * while the rest blur and dim.
 */
function InCinemas() {
  const { list, region } = useChannel('cinemas');
  const [hovered, setHovered] = useState<number | null>(null);
  const films = list.filter((m) => m.backdrop_path).slice(0, 6);
  if (!films.length) return null;
  return (
    <Rise>
      <Head label="In theatres" title="Now in cinemas" aside={`across ${regionName(region)}`} href="/discover?status=theatres" />
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {films.map((m, i) => (
          <li key={m.id}>
            <Go
              href={`/movie/${m.id}`}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              className={cn(
                'group relative block aspect-[16/10] overflow-hidden rounded-3xl ring-1 ring-line transition-all duration-300 ease-out',
                hovered !== null && hovered !== i && 'scale-[0.98] blur-[3px] brightness-75',
              )}
            >
              <Pic path={m.backdrop_path} kind="backdrop" alt="" sizes="(min-width:1024px) 33vw, 100vw" className="transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                <p className="t-display text-xl sm:text-2xl">{m.title}</p>
                <p className={cn('mt-1 line-clamp-2 text-[13px] text-white/75 transition-all duration-300', hovered === i ? 'max-h-12 opacity-100' : 'max-h-0 opacity-0')}>
                  {m.overview}
                </p>
              </div>
              {(m.vote_average ?? 0) > 0 && (
                <span className="absolute left-4 top-4 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
                  <Star className="h-3 w-3 fill-gold text-gold" aria-hidden /> {m.vote_average!.toFixed(1)}
                </span>
              )}
            </Go>
          </li>
        ))}
      </ul>
    </Rise>
  );
}

/** Coming soon — a Magic UI Marquee of upcoming releases, pausing on hover. */
function ComingSoon() {
  const { list } = useChannel('soon');
  const films = list.filter((m) => m.backdrop_path && m.release_date).slice(0, 14);
  if (films.length < 4) return null;
  return (
    <Rise>
      <Head label="Coming soon" title="Releasing next" aside="the next 60 days" href="/recommend/upcoming" link="Calendar" />
      <div className="mask-x -mx-4 sm:-mx-8 lg:-mx-12">
        <Marquee pauseOnHover className="[--duration:60s] [--gap:1rem] py-2">
          {films.map((m) => (
            <Go
              key={m.id}
              href={`/movie/${m.id}`}
              className="group relative block h-44 w-72 shrink-0 overflow-hidden rounded-2xl ring-1 ring-line"
            >
              <Pic path={m.backdrop_path} kind="backdrop" alt="" sizes="288px" className="transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent" />
              <span className="absolute left-3 top-3 rounded-full bg-accent px-2.5 py-1 font-mono text-[11px] font-semibold text-on-accent">
                {formatDate(m.release_date)}
              </span>
              <p className="absolute inset-x-0 bottom-0 p-4 font-display text-lg font-semibold leading-tight text-white">{m.title}</p>
            </Go>
          ))}
        </Marquee>
      </div>
    </Rise>
  );
}

/** Moods — Aceternity Wobble Cards that lean toward the pointer. */
/**
 * Mood dial: one tall panel per mood. The one under the pointer (or focus) opens up and
 * the rest fold into slim coloured spines. Phones get a swipeable row of cards instead.
 */
function MoodCards() {
  const [open, setOpen] = useState(0);
  // Fetch the mood films only when the section is about to scroll into view.
  const [near, setNear] = useState(false);
  const watch = useInView<HTMLDivElement>(() => setNear(true), !near);
  const films = useMoodFilms(near, 3);
  return (
    <Rise>
      <div ref={watch} aria-hidden />
      <Head label="Moods" title="How do you want to feel?" aside="Twelve moods. Point at one to open it, press to see the films." href="/recommend/mood" link="All moods" />

      {/* Desktop: the dial */}
      <ul className="hidden h-[400px] gap-2 lg:flex">
        {MOODS.map((m, i) => {
          const Icon = MOOD_ICON[m.id] ?? Sparkles;
          const on = open === i;
          const posters = films[m.id] ?? [];
          return (
            <li
              key={m.id}
              style={moodVars(m)}
              className={cn(
                'relative min-w-0 overflow-hidden rounded-3xl border border-line transition-[flex-grow,box-shadow] duration-500 ease-expo',
                on ? 'mood-ring grow-[9]' : 'grow',
              )}
            >
              <Go
                href={`/recommend/mood?m=${m.id}`}
                onMouseEnter={() => setOpen(i)}
                onFocus={() => setOpen(i)}
                aria-label={`${m.label}: ${m.blurb}`}
                className="mood-wash group absolute inset-0 block outline-hidden focus-visible:ring-2 focus-visible:ring-accent"
              >
                {/* folded: the mood's best-known film, dimmed, behind the spine */}
                {posters[0] && (
                  <span
                    aria-hidden
                    className={cn(
                      'absolute inset-0 transition-opacity duration-500',
                      on ? 'opacity-0' : 'opacity-35 grayscale group-hover:opacity-55 group-hover:grayscale-0',
                    )}
                  >
                    <Pic path={posters[0].poster_path} kind="poster" alt="" sizes="140px" />
                    <span className="absolute inset-0 bg-gradient-to-b from-island/30 via-island/75 to-island" />
                  </span>
                )}
                {/* glow that only shows on the open panel */}
                <span
                  aria-hidden
                  className={cn(
                    'absolute -right-24 -top-24 h-80 w-80 rounded-full blur-3xl transition-opacity duration-500',
                    on ? 'opacity-60' : 'opacity-0',
                  )}
                  style={{ background: 'linear-gradient(135deg, var(--m1), var(--m2))' }}
                />
                <span
                  aria-hidden
                  className={cn(
                    't-display pointer-events-none absolute -bottom-6 right-4 text-[11rem] leading-none text-ink/[0.06] transition-opacity duration-300',
                    on && !posters.length ? 'opacity-100' : 'opacity-0',
                  )}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>

                {/* open: three films that fit this mood, fanned out */}
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-y-7 right-6 flex w-[44%] items-center justify-center transition duration-500 ease-expo',
                    on ? 'translate-x-0 opacity-100 delay-150' : 'translate-x-6 opacity-0',
                  )}
                >
                  {posters.slice(0, 3).map((f, k) => (
                    <span
                      key={f.id}
                      className="absolute aspect-[2/3] w-[44%] overflow-hidden rounded-xl shadow-[0_24px_50px_-18px_rgba(0,0,0,0.95)] ring-1 ring-white/15 transition-transform duration-500 ease-expo group-hover:scale-[1.04]"
                      style={{
                        transform: `translateX(${(k - 1) * 64}%) translateY(${k === 1 ? -5 : 5}%) rotate(${(k - 1) * 7}deg)`,
                        zIndex: k === 1 ? 2 : 1,
                      }}
                    >
                      <Pic path={f.poster_path} kind="poster" alt="" sizes="150px" title={f.title} />
                    </span>
                  ))}
                </span>

                {/* folded: icon on top, name running down the spine */}
                <span
                  className={cn(
                    'absolute inset-0 flex flex-col items-center gap-4 py-5 transition-opacity duration-300',
                    on ? 'opacity-0' : 'opacity-100',
                  )}
                >
                  <span className="mood-solid grid h-9 w-9 shrink-0 place-items-center rounded-full">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="vertical t-display whitespace-nowrap text-lg text-ink/80">{m.label}</span>
                </span>

                {/* open: the full card */}
                <span
                  className={cn(
                    'absolute inset-0 flex w-[56%] min-w-[300px] flex-col justify-between p-7 transition duration-500 ease-expo',
                    on ? 'translate-y-0 opacity-100 delay-100' : 'pointer-events-none translate-y-3 opacity-0',
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span className="mood-solid grid h-12 w-12 place-items-center rounded-2xl">
                      <Icon className="h-6 w-6" aria-hidden />
                    </span>
                    <span className="t-mono text-dim">
                      Mood {String(i + 1).padStart(2, '0')} / {MOODS.length}
                    </span>
                  </span>
                  <span>
                    <span className="t-display mood-text block pb-1 text-5xl">{m.label}</span>
                    <span className="mt-2 block max-w-xs text-[15px] text-ink/80">{m.blurb}</span>
                    <span className="mt-5 flex flex-wrap gap-1.5">
                      {m.withGenres.slice(0, 3).map((g) => (
                        <span key={g} className="rounded-full border border-line bg-paper/40 px-2.5 py-1 text-[11px] text-ink/80">
                          {GENRE_NAMES[g]}
                        </span>
                      ))}
                    </span>
                    <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-ink">
                      See the films
                      <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
                    </span>
                  </span>
                </span>
              </Go>
            </li>
          );
        })}
      </ul>

      {/* Phone and tablet: a row to swipe */}
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:hidden">
        {MOODS.map((m) => {
          const Icon = MOOD_ICON[m.id] ?? Sparkles;
          const posters = films[m.id] ?? [];
          return (
            <li key={m.id} style={moodVars(m)} className="w-[210px] shrink-0 snap-start">
              <Go
                href={`/recommend/mood?m=${m.id}`}
                className="mood-wash flex h-[230px] flex-col justify-between rounded-3xl border border-line p-5"
              >
                <span className="flex items-start justify-between">
                  <span className="mood-solid grid h-11 w-11 place-items-center rounded-2xl">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <MoodStack films={posters} />
                </span>
                <span>
                  <span className="t-display mood-text block pb-0.5 text-2xl">{m.label}</span>
                  <span className="mt-1 block text-[13px] text-ink/75">{m.blurb}</span>
                </span>
              </Go>
            </li>
          );
        })}
      </ul>
    </Rise>
  );
}

function ChannelReel({ id, label, title, aside, href, rank }: { id: ChannelId; label: string; title: string; aside?: string; href?: string; rank?: boolean }) {
  const { list, isLoading } = useChannel(id);
  if (!isLoading && !list.length) return null;
  return (
    <Rise>
      <Head label={label} title={title} aside={aside} href={href} />
      {isLoading ? <ReelSkeleton w="w-[168px]" /> : <PosterReel movies={list.slice(0, 20)} rank={rank} />}
    </Rise>
  );
}

/** Series on the home screen: this week's, blended by region like every film row. */
function SeriesReel() {
  const { list, isLoading, region, local } = useTvChannel('trending');
  if (!isLoading && !list.length) return null;
  return (
    <Rise>
      <Head
        label="Series"
        title="Series to start"
        aside={local ? `${regionName(region)} first, then the world` : 'trending this week'}
        href="/tv"
        link="All TV shows"
      />
      {isLoading ? <ReelSkeleton w="w-[168px]" /> : <TvReel shows={list.slice(0, 20)} />}
    </Rise>
  );
}

function GenreReel({ genre }: { genre: number }) {
  const q = useQuery(discoverQuery({ with_genres: genre, sort_by: 'popularity.desc', 'vote_count.gte': 300 }));
  const films = (q.data?.results ?? []).filter((m) => m.poster_path);
  if (!q.isLoading && !films.length) return null;
  return (
    <Rise>
      <Head label="Genre" title={GENRE_NAMES[genre]} aside="popular now" href={`/discover?g=${genre}`} />
      {q.isLoading ? <ReelSkeleton w="w-[168px]" /> : <PosterReel movies={films} />}
    </Rise>
  );
}

/** A strip of the other tools, each with an animated border on hover. */
const QUICK: StationId[] = ['swipe', 'together', 'blender', 'timefit', 'dice', 'decades'];

/**
 * Six tools as a list with a live preview: point at one (or focus it) and the card beside
 * it shows what the tool gives you, the three steps, and how long it takes.
 * On a phone there is no preview; each row carries its own one-line pitch instead.
 */
function ToolStrip() {
  const [at, setAt] = useState(0);
  const id = QUICK[at];
  const s = STATION[id];
  const info = TOOL_INFO[id];
  const Icon = STATION_ICON[id];
  // Posters for the moving demos: the all-time list, already loaded for the row above.
  const { list: films } = useChannel('top');
  // Until you point at one, the preview walks through the tools by itself.
  const [touched, setTouched] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (touched || reduced) return;
    const t = setInterval(() => setAt((v) => (v + 1) % QUICK.length), 5200);
    return () => clearInterval(t);
  }, [touched, reduced]);
  const choose = (i: number) => {
    setTouched(true);
    setAt(i);
  };

  return (
    <Rise>
      <Head
        label="Tools"
        title="More ways to choose"
        aside="Six quick ones. Point at a tool and watch how it works."
        href="/recommend"
        link="All tools"
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <ul className="overflow-hidden rounded-3xl border border-line bg-island">
          {QUICK.map((tid, i) => {
            const t = STATION[tid];
            const TIcon = STATION_ICON[tid];
            const on = i === at;
            return (
              <li key={tid} className="border-b border-line last:border-0">
                <Go
                  href={t.path}
                  onMouseEnter={() => choose(i)}
                  onFocus={() => choose(i)}
                  className="group relative flex items-center gap-4 px-4 py-4 outline-hidden sm:px-5"
                >
                  {on && (
                    <motion.span
                      layoutId="tool-here"
                      className="absolute inset-0 bg-ink/[0.06]"
                      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    />
                  )}
                  {on && !touched && !reduced && (
                    <motion.span
                      key={`run-${at}`}
                      aria-hidden
                      className="absolute bottom-0 left-0 h-px bg-ink"
                      initial={{ width: 0 }}
                      animate={{ width: '100%' }}
                      transition={{ duration: 5.2, ease: 'linear' }}
                    />
                  )}
                  <span className="relative w-6 shrink-0 font-mono text-[11px] tabular-nums text-dim">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span
                    className={cn(
                      'relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl border transition duration-300',
                      on ? 'border-transparent bg-ink text-paper' : 'border-line bg-ink/[0.04] text-ink',
                    )}
                  >
                    <TIcon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="relative min-w-0 flex-1">
                    <span className="t-display block text-xl">{t.name}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-dim lg:truncate">
                      <span className="lg:hidden">{TOOL_INFO[tid].pitch}</span>
                      <span className="hidden lg:inline">When {TOOL_INFO[tid].when}</span>
                    </span>
                  </span>
                  <ArrowUpRight
                    className={cn(
                      'relative h-5 w-5 shrink-0 transition duration-300',
                      on ? 'translate-x-0 text-ink opacity-100' : '-translate-x-1 text-dim opacity-40',
                    )}
                    aria-hidden
                  />
                </Go>
              </li>
            );
          })}
        </ul>

        {/* preview of the tool under the pointer: what it is on the left, a moving demo on the right */}
        <div
          className="panel group/preview relative hidden min-h-[480px] overflow-hidden rounded-3xl lg:block"
          aria-live="polite"
          onMouseEnter={() => setTouched(true)}
        >
          <Spotlight className="from-white/15 via-white/5 to-transparent blur-3xl" size={420} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative grid h-full min-h-[480px] grid-cols-[minmax(0,1fr)_minmax(0,0.82fr)]"
            >
              <div className="flex flex-col p-8">
                <div className="flex items-center gap-3">
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ink text-paper">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <span className="t-mono rounded-full border border-line px-3 py-1.5 text-dim">{info.time}</span>
                </div>
                <h3 className="t-display mt-7 text-[clamp(2rem,3.2vw,2.9rem)] leading-none tracking-[-0.04em]">
                  {s.name}
                </h3>
                <p className="mt-3 text-[15.5px] leading-relaxed text-ink/75">{info.pitch}</p>

                <ol className="relative mt-6 space-y-3">
                  <span className="absolute bottom-3 left-[13px] top-3 w-px bg-line" aria-hidden />
                  {info.steps.map((step, k) => (
                    <motion.li
                      key={step}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.12 + k * 0.08, duration: 0.35 }}
                      className="relative flex items-center gap-4"
                    >
                      <span className="relative z-10 grid h-[27px] w-[27px] shrink-0 place-items-center rounded-full border border-line bg-island font-mono text-[11px] text-dim">
                        {k + 1}
                      </span>
                      <span className="text-[14.5px]">{step}</span>
                    </motion.li>
                  ))}
                </ol>

                <Go href={s.path} className="btn-solid mt-auto self-start">
                  Open {s.name} <ArrowRight className="h-4 w-4" aria-hidden />
                </Go>
              </div>

              {/* the stage: a moving picture of the tool, with real posters */}
              <div className="tool-stage relative flex items-center justify-center border-l border-line p-6">
                <span className="t-mono absolute left-5 top-5 text-dim">How it works</span>
                <ToolDemo id={id} films={films} />
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </Rise>
  );
}

/* ---------------------------------------------------------------- Home */

/**
 * Mounts its children only once they are within about a screen of the viewport, holding
 * their place until then. The home screen is long; building all of it up front is most of
 * the work a phone does on arrival.
 */
function Later({ children, height = 440 }: { children: React.ReactNode; height?: number }) {
  const [show, setShow] = useState(false);
  const ref = useInView<HTMLDivElement>(() => setShow(true), !show);
  if (show) return <>{children}</>;
  return <div ref={ref} style={{ minHeight: height }} aria-hidden />;
}

export function Tonight() {
  const week = useChannel('week');
  // Arriving here always starts at the top.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, []);

  return (
    <section ref={ref} className="absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-36 pt-24 md:pb-16 sm:px-8 lg:px-12">
      <Hero films={week.list} />
      <div className="mx-auto mt-10 w-full max-w-[1480px] space-y-20 sm:space-y-24">
        <NowShowing />
        <InCinemas />
        {/* Everything below the first two sections mounts as it comes near the screen. */}
        <Later>
          <SeriesReel />
        </Later>
        <Later>
          <ComingSoon />
        </Later>
        <Later>
          <ChannelReel id="top" label="All-time" title="The top rated" aside="of all time" href="/discover?sort=rating&votes=5000" rank />
        </Later>
        <Later height={520}>
          <MoodCards />
        </Later>
        <Later>
          <ChannelReel id="gems" label="Hidden gems" title="Loved, barely seen" href="/recommend/hidden-gems" />
        </Later>
        <Later height={620}>
          <ToolStrip />
        </Later>
        {HOME_GENRE_ROWS.map((g) => (
          <Later key={g}>
            <GenreReel genre={g} />
          </Later>
        ))}
        <Later height={700}>
          <Footer />
        </Later>
      </div>
    </section>
  );
}
