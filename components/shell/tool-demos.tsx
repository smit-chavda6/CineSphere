'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Bookmark, Check, Dice5, Eye, Heart, Sparkles, Star, X } from 'lucide-react';
import { Pic } from '@/components/ui/kit';
import { usePrefersReducedMotion } from '@/lib/hooks';
import { useChannel } from '@/lib/channels';
import { useMoodFilms } from '@/lib/mood-films';
import { collectionQuery, filmLiteQuery, tvListQuery } from '@/lib/queries';
import { api } from '@/lib/tmdb/browser';
import { MOODS } from '@/config/moods';
import { GENRE_NAMES } from '@/config/genres';
import { useLibrary } from '@/store/library';
import type { CollectionSummary, Paginated } from '@/types/tmdb';
import { cn } from '@/lib/utils';
import type { StationId } from './stations';

/**
 * A film as the demos need it. Every fact a demo prints next to a poster (its decade, its
 * rating, its runtime, its release date, its genre) is read from that same film, so the
 * picture and the words never disagree.
 */
export interface DemoFilm {
  id: number;
  title: string;
  poster_path: string | null;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
}

const yearOf = (f: DemoFilm) => (f.release_date ? Number(f.release_date.slice(0, 4)) : null);
/** `preferred` when it has enough films, otherwise the general list. */
const pool = (preferred: DemoFilm[], fallback: DemoFilm[], min = 3) =>
  preferred.filter((f) => f.poster_path).length >= min ? preferred.filter((f) => f.poster_path) : fallback;

interface DemoProps {
  films: DemoFilm[];
  on: boolean;
}

const EASE = [0.16, 1, 0.3, 1] as const;
// Only opacity and position: animating blur repaints the whole poster every frame and stutters.
const SWAP = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.28 },
};

/** Counts up on a timer while `on`; stays at 0 with reduced motion. */
function useTick(ms: number, on: boolean) {
  const reduced = usePrefersReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on || reduced) return;
    const t = setInterval(() => setN((v) => v + 1), ms);
    return () => clearInterval(t);
  }, [ms, on, reduced]);
  return n;
}

const card = 'overflow-hidden rounded-xl bg-island-2 ring-1 ring-white/15 shadow-[0_20px_44px_-18px_rgba(0,0,0,0.95)]';
const pill = 'whitespace-nowrap rounded-full bg-ink px-3 py-1 font-mono text-[10.5px] text-paper';

function Poster({ film, className }: { film?: DemoFilm; className?: string }) {
  return (
    <span className={cn('relative block aspect-[2/3]', card, className)}>
      {film && <Pic path={film.poster_path} kind="poster" alt="" sizes="200px" title={film.title} />}
    </span>
  );
}

/** One poster that cross-fades whenever the film changes. */
function Swap({ film, className }: { film: DemoFilm; className?: string }) {
  return (
    <div className={className}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={film.id} {...SWAP}>
          <Poster film={film} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------ Swipe */
/** A deck that swipes itself: right with a heart, left with a cross. */
function SwipeDemo({ films, on }: DemoProps) {
  const n = useTick(1700, on);
  const L = films.length;
  const top = films[n % L];
  const like = n % 3 !== 2; // two likes, then a skip
  return (
    <div className="relative mx-auto aspect-[2/3] w-[64%]">
      <Poster film={films[(n + 2) % L]} className="absolute inset-0 translate-y-5 scale-[0.86] opacity-40" />
      <Poster film={films[(n + 1) % L]} className="absolute inset-0 translate-y-2.5 scale-[0.93] opacity-70" />
      <AnimatePresence initial={false} custom={like}>
        <motion.div
          key={top.id + ':' + n}
          custom={like}
          className="absolute inset-0"
          variants={{
            wait: { scale: 0.93, y: 10, opacity: 0.7 },
            show: { scale: 1, y: 0, opacity: 1, x: 0, rotate: 0 },
            gone: (liked: boolean) => ({ x: liked ? 180 : -180, rotate: liked ? 16 : -16, opacity: 0 }),
          }}
          initial="wait"
          animate="show"
          exit="gone"
          transition={{ duration: 0.55, ease: EASE }}
        >
          <Poster film={top} className="h-full" />
          <motion.span
            key={n}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: [0, 0, 1, 1], scale: [0.6, 0.6, 1.1, 1] }}
            transition={{ duration: 1.5, times: [0, 0.55, 0.75, 1] }}
            className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-black"
          >
            {like ? <Heart className="h-5 w-5 fill-current" /> : <X className="h-5 w-5" />}
          </motion.span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------ Together */
const VOTERS = ['A', 'B', 'C'];

/**
 * One film, three people. A heart rises from each of them to the poster, the count climbs
 * to 3/3, and the next film comes up. Everything moves by transform and opacity only.
 */
function TogetherDemo({ films, on }: DemoProps) {
  const n = useTick(3000, on);
  const film = films[n % films.length];
  return (
    <div className="mx-auto flex w-full flex-col items-center">
      <div className="relative w-[58%]">
        <Swap film={film} />
        {/* the verdict, once all three hearts have landed */}
        <motion.span
          key={`v-${n}`}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 1.45 }}
          className={cn(pill, 'absolute -right-5 -top-3 flex items-center gap-1.5')}
        >
          <Heart className="h-3 w-3 fill-current" /> 3 / 3
        </motion.span>
      </div>

      <div className="mt-5 flex w-[78%] justify-between">
        {VOTERS.map((who, k) => (
          <span key={who} className="relative grid h-10 w-10 place-items-center">
            {/* the heart this person sends up */}
            <motion.span
              key={`h-${n}`}
              className="absolute left-1/2 top-0 -ml-2.5 text-ink will-change-transform"
              initial={{ y: 0, opacity: 0, scale: 0.5 }}
              animate={{ y: [0, -34, -78], opacity: [0, 1, 0], scale: [0.5, 1, 0.8] }}
              transition={{ duration: 0.9, delay: 0.35 + k * 0.32, ease: 'easeOut', times: [0, 0.4, 1] }}
            >
              <Heart className="h-5 w-5 fill-current" />
            </motion.span>
            <motion.span
              key={`a-${n}`}
              className="grid h-10 w-10 place-items-center rounded-full border border-line bg-island font-mono text-xs"
              initial={{ backgroundColor: 'rgba(245,245,243,0)', color: 'var(--dim)' }}
              animate={{ backgroundColor: 'rgba(245,245,243,1)', color: '#050505' }}
              transition={{ duration: 0.25, delay: 0.35 + k * 0.32 }}
            >
              {who}
            </motion.span>
          </span>
        ))}
      </div>
      <p className="t-mono mt-3 text-dim">everyone is in</p>
    </div>
  );
}

/* ------------------------------------------------------------ Taste Blender */
/** Three favourites slide together and a fourth film comes out of them. */
function BlendDemo({ films, on }: DemoProps) {
  const n = useTick(1900, on);
  const mixed = n % 2 === 1;
  const base = Math.floor(n / 2) * 4;
  const pick = (k: number) => films[(base + k) % films.length];
  return (
    <div className="relative mx-auto flex h-[250px] w-full items-center justify-center">
      {[-1, 0, 1].map((k) => (
        <motion.div
          key={k}
          className="absolute w-[31%]"
          animate={{ x: mixed ? 0 : `${k * 110}%`, rotate: mixed ? 0 : k * 5, scale: mixed ? 0.7 : 1, opacity: mixed ? 0 : 1 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <Poster film={pick(k + 1)} />
        </motion.div>
      ))}
      <motion.div
        className="absolute w-[46%]"
        animate={{ scale: mixed ? 1 : 0.6, opacity: mixed ? 1 : 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: mixed ? 0.35 : 0 }}
      >
        <Poster film={pick(3)} />
        <span className={cn(pill, 'absolute -top-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5')}>
          <Sparkles className="h-3 w-3" /> your blend
        </span>
      </motion.div>
    </div>
  );
}

/* ------------------------------------------------------------ Time Fit */
/** Films against the time you have, using each film's real runtime. */
function TimeFitDemo({ films, on }: DemoProps) {
  const n = useTick(3200, on);
  const six = films.slice(0, 6);
  const details = useQueries({ queries: six.map((f) => ({ ...filmLiteQuery(f.id), enabled: on })) });
  // Only films whose runtime has arrived are shown: nothing here is made up.
  const timed = six
    .map((f, i) => ({ f, mins: details[i]?.data?.runtime ?? 0 }))
    .filter((r) => r.mins > 0);
  const rows = timed.length ? [0, 1, 2].map((k) => timed[(n * 3 + k) % timed.length]) : [];
  // The time you "have" is set from these films (the middle runtime, to the nearest ten
  // minutes), so some always fit and some never do, whatever the region's films run to.
  const sorted = timed.map((r) => r.mins).sort((a, b) => a - b);
  const have = sorted.length ? Math.round(sorted[Math.floor((sorted.length - 1) / 2)] / 10) * 10 : 120;
  return (
    <div className="w-full">
      <p className="flex items-baseline justify-between">
        <span className="t-mono text-dim">You have</span>
        <span className="t-display text-3xl">
          {Math.floor(have / 60)}h {have % 60}m
        </span>
      </p>
      <ul className="mt-4 min-h-[190px] space-y-3">
        {rows.map(({ f, mins }, k) => {
          const fits = mins <= have;
          return (
            <motion.li
              key={`${f.id}:${n}:${k}`}
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: fits ? 1 : 0.35, x: 0 }}
              transition={{ duration: 0.4, delay: k * 0.09, ease: EASE }}
              className="flex items-center gap-3"
            >
              <Poster film={f} className="w-11 shrink-0 rounded-md" />
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate text-[13.5px] font-medium', !fits && 'line-through')}>{f.title}</span>
                <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-ink/10">
                  <motion.span
                    className={cn('block h-full rounded-full', fits ? 'bg-ink' : 'bg-ink/35')}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, (mins / 200) * 100)}%` }}
                    transition={{ duration: 0.8, delay: 0.15 + k * 0.09, ease: EASE }}
                  />
                </span>
              </span>
              <span className="w-12 shrink-0 text-right font-mono text-[11px] text-dim">
                {Math.floor(mins / 60)}h {mins % 60}m
              </span>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------ Surprise Me */
/** The dice spins and the poster flips to a new film. */
function DiceDemo({ films, on }: DemoProps) {
  const n = useTick(1900, on);
  const film = films[(n * 5) % films.length];
  return (
    <div className="relative mx-auto w-[74%]" style={{ perspective: 900 }}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={film.id}
          initial={{ rotateY: -90, opacity: 0 }}
          animate={{ rotateY: 0, opacity: 1 }}
          exit={{ rotateY: 90, opacity: 0 }}
          transition={{ duration: 0.32, ease: 'easeInOut' }}
        >
          <Poster film={film} />
        </motion.div>
      </AnimatePresence>
      <motion.span
        animate={{ rotate: n * 180 }}
        transition={{ duration: 0.7, ease: EASE }}
        className="absolute -right-4 -top-4 grid h-14 w-14 place-items-center rounded-2xl bg-ink text-paper shadow-[0_14px_30px_-10px_rgba(0,0,0,0.9)]"
      >
        <Dice5 className="h-6 w-6" />
      </motion.span>
    </div>
  );
}

/* ------------------------------------------------------------ Time Machine */
/** Steps through the decades, showing a film that was really released in each one. */
function DecadeDemo({ films, on }: DemoProps) {
  const n = useTick(1700, on);
  // The all-time list spans many decades; the general list is the fallback.
  const top = useChannel('top', on).list;
  const eras = useMemo(() => {
    const by = new Map<number, DemoFilm[]>();
    for (const f of pool(top, films, 6)) {
      const y = yearOf(f);
      if (!y) continue;
      const d = Math.floor(y / 10) * 10;
      by.set(d, [...(by.get(d) ?? []), f]);
    }
    return Array.from(by.entries()).sort((a, b) => a[0] - b[0]);
  }, [top, films]);
  if (!eras.length) return null;

  const at = n % eras.length;
  const [decade, list] = eras[at];
  const film = list[Math.floor(n / eras.length) % list.length];
  return (
    <div className="mx-auto flex w-full flex-col items-center gap-3">
      <div className="h-[52px] overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p
            key={decade}
            initial={{ y: 52, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -52, opacity: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="t-display text-[48px] leading-[52px] tracking-[-0.04em]"
          >
            {decade}s
          </motion.p>
        </AnimatePresence>
      </div>
      <div className="flex w-full items-center gap-1 px-1">
        {eras.map(([d], i) => (
          <span key={d} className={cn('h-1 flex-1 rounded-full transition-colors duration-300', i === at ? 'bg-ink' : 'bg-ink/15')} />
        ))}
      </div>
      <Swap film={film} className="mt-1 w-[58%]" />
      <p className="w-full truncate text-center font-mono text-[10.5px] uppercase tracking-wider text-dim">
        {film.title} · {yearOf(film)}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------ Home */
/** The home screen's lists: each tab shows films that are really on that list. */
function HomeDemo({ films, on }: DemoProps) {
  const n = useTick(2400, on);
  const week = useChannel('week', on).list;
  const cinemas = useChannel('cinemas', on).list;
  const soon = useChannel('soon', on).list;
  const lists = [
    { name: 'Trending', films: pool(week, films) },
    { name: 'In cinemas', films: pool(cinemas, films) },
    { name: 'Soon', films: pool(soon, films) },
  ];
  const at = n % lists.length;
  const round = Math.floor(n / lists.length);
  const row = lists[at].films;
  return (
    <div className="w-full">
      <div className="flex gap-1 rounded-full border border-line bg-ink/[0.04] p-1">
        {lists.map((l, i) => (
          <span key={l.name} className={cn('relative flex-1 rounded-full py-1.5 text-center text-[11.5px] font-medium', i === at ? 'text-paper' : 'text-dim')}>
            {i === at && <motion.span layoutId="demo-home" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
            <span className="relative">{l.name}</span>
          </span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        {[0, 1, 2].map((k) => (
          <motion.div
            key={`${n}-${k}`}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: k * 0.08, ease: EASE }}
          >
            <Poster film={row[(round * 3 + k) % row.length]} className={k === 0 ? 'ring-white/50' : undefined} />
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Discover */
/**
 * Six films, and three filters taken from the first of them: its genre, its decade, its
 * rating. Each filter that switches on dims the films that really fail it.
 */
function DiscoverDemo({ films, on }: DemoProps) {
  const n = useTick(1400, on);
  const step = n % 5 > 3 ? 3 : n % 5; // 0..3, then hold
  const six = films.slice(0, 6);
  const lead = six[0];
  const genre = lead.genre_ids?.[0];
  const decade = Math.floor((yearOf(lead) ?? 2020) / 10) * 10;
  const floor = Math.floor(lead.vote_average ?? 0);
  const tests: [string, (f: DemoFilm) => boolean][] = [
    [genre ? (GENRE_NAMES[genre] ?? 'Genre') : 'Genre', (f) => !genre || Boolean(f.genre_ids?.includes(genre))],
    [`${decade}s`, (f) => Math.floor((yearOf(f) ?? 0) / 10) * 10 === decade],
    [`${floor}+ rated`, (f) => (f.vote_average ?? 0) >= floor],
  ];
  const passes = (f: DemoFilm) => tests.slice(0, step).every(([, ok]) => ok(f));
  const left = six.filter(passes).length;
  return (
    <div className="w-full">
      <div className="flex items-baseline justify-between">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={left + ':' + step} {...SWAP} className="t-display text-3xl tabular-nums">
            {left} <span className="text-lg text-dim">of 6</span>
          </motion.span>
        </AnimatePresence>
        <span className="t-mono text-dim">match</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {tests.map(([label], i) => (
          <span
            key={label}
            className={cn(
              'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors duration-300',
              i < step ? 'border-transparent bg-ink text-paper' : 'border-line text-dim',
            )}
          >
            {label}
          </span>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {six.map((f) => {
          const keep = passes(f);
          return (
            <motion.div key={f.id} animate={{ opacity: keep ? 1 : 0.12, scale: keep ? 1 : 0.94 }} transition={{ duration: 0.4 }}>
              <Poster film={f} className="rounded-lg" />
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ For You */
/** A pick with its reason. The reason is the film's real genre: no score is invented. */
function ForYouDemo({ films, on }: DemoProps) {
  const n = useTick(2400, on);
  const film = films[(n * 2 + 1) % films.length];
  const genre = film.genre_ids?.map((g) => GENRE_NAMES[g]).find(Boolean);
  return (
    <div className="relative mx-auto w-[66%]">
      <Swap film={film} />
      <span className={cn(pill, 'absolute -right-5 top-4 flex items-center gap-1')}>
        <Sparkles className="h-3 w-3" /> for you
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={film.id}
          {...SWAP}
          className="absolute -bottom-4 left-1/2 w-[130%] -translate-x-1/2 truncate rounded-full border border-line bg-island px-3 py-1.5 text-center text-[11px] text-dim"
        >
          Because you like <span className="text-ink">{genre ?? 'films like this'}</span>
        </motion.p>
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------ Moods */
const FEELINGS = ['feel-good', 'edge-of-seat', 'romantic', 'mind-bending']
  .map((id) => MOODS.find((m) => m.id === id))
  .filter((m): m is (typeof MOODS)[number] => Boolean(m));

/** The mood changes and the film is one that mood really returns. */
function MoodDemo({ on }: DemoProps) {
  const n = useTick(2000, on);
  const byMood = useMoodFilms(on, 3);
  const at = n % FEELINGS.length;
  const mood = FEELINGS[at];
  const list = byMood[mood.id] ?? [];
  const film = list.length ? list[Math.floor(n / FEELINGS.length) % list.length] : undefined;
  return (
    <div className="mx-auto flex w-full flex-col items-center gap-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {FEELINGS.map((m, i) => (
          <span
            key={m.id}
            className={cn(
              'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors duration-300',
              i === at ? 'border-transparent bg-ink text-paper' : 'border-line text-dim',
            )}
          >
            {m.label}
          </span>
        ))}
      </div>
      {film ? <Swap film={film} className="w-[58%]" /> : <Poster className="w-[58%]" />}
    </div>
  );
}

/* ------------------------------------------------------------ Hidden Gems */
/** A real hidden gem, with its real rating and how few people have rated it. */
function GemsDemo({ films, on }: DemoProps) {
  const n = useTick(2400, on);
  const gems = useChannel('gems', on).list;
  const from = pool(gems, films);
  const film = from[n % from.length];
  const votes = film.vote_count ?? 0;
  return (
    <div className="mx-auto w-[66%]">
      <div className="relative">
        <Swap film={film} />
        {film.vote_average ? (
          <span className={cn(pill, 'absolute -left-4 top-4 flex items-center gap-1')}>
            <Star className="h-3 w-3 fill-current" /> {film.vote_average.toFixed(1)}
          </span>
        ) : null}
      </div>
      <div className="mt-4">
        <p className="flex justify-between font-mono text-[10.5px] uppercase tracking-wider text-dim">
          <span>Rated by</span>
          <span className="text-ink">{votes ? `${votes.toLocaleString('en-US')} people` : 'very few'}</span>
        </p>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/10">
          {/* against 20,000 votes, roughly what a well-known film collects */}
          <motion.div
            key={film.id}
            className="h-full rounded-full bg-ink"
            initial={{ width: '60%' }}
            animate={{ width: `${Math.max(3, Math.min(100, (votes / 20000) * 100))}%` }}
            transition={{ duration: 1, ease: EASE }}
          />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Marathons */
/** A real franchise in release order: the films tick off one by one and the bar fills. */
function MarathonDemo({ on }: DemoProps) {
  const n = useTick(1100, on);
  const region = useLibrary((s) => s.region);
  const name = region === 'IN' ? 'Baahubali' : 'Harry Potter';
  const found = useQuery({
    queryKey: ['demo-franchise', name],
    enabled: on,
    staleTime: 1000 * 60 * 60 * 24,
    queryFn: () => api<Paginated<CollectionSummary>>('search/collection', { query: name }),
  });
  const id = found.data?.results[0]?.id;
  const franchise = useQuery({ ...collectionQuery(id ?? 0), enabled: on && Boolean(id) });
  const parts = (franchise.data?.parts ?? [])
    .filter((f) => f.poster_path && f.release_date)
    .sort((a, b) => a.release_date.localeCompare(b.release_date))
    .slice(0, 4);
  if (!parts.length) return <div className="h-[240px] w-full" />;

  const total = parts.length;
  const done = Math.min(n % (total + 2), total); // tick through, then hold
  return (
    <div className="w-full">
      <p className="t-mono mb-3 truncate text-dim">{franchise.data?.name.replace(/ Collection$/, '')}</p>
      <ul className="space-y-2">
        {parts.map((f, k) => {
          const seen = k < done;
          return (
            <li key={f.id} className={cn('flex items-center gap-3 transition-opacity duration-300', seen && 'opacity-45')}>
              <span
                className={cn(
                  'grid h-7 w-7 shrink-0 place-items-center rounded-full border font-mono text-[10.5px] transition-colors duration-300',
                  seen ? 'border-transparent bg-ink text-paper' : 'border-line text-dim',
                )}
              >
                {seen ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : `0${k + 1}`}
              </span>
              <Poster film={f} className="w-9 shrink-0 rounded-md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{f.title}</span>
                <span className="font-mono text-[10px] text-dim">{f.release_date.slice(0, 4)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex items-center gap-3">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10">
          <div className="h-full rounded-full bg-ink transition-[width] duration-500 ease-expo" style={{ width: `${(done / total) * 100}%` }} />
        </div>
        <span className="font-mono text-[11px] tabular-nums text-dim">
          {done}/{total}
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Calendar */
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Upcoming films on the weekday and date they really release; the bell saves one. */
function CalendarDemo({ films, on }: DemoProps) {
  const n = useTick(1700, on);
  const soon = useChannel('soon', on).list;
  const from = pool(soon, films).filter((f) => f.release_date);
  if (!from.length) return null;
  const film = from[n % from.length];
  const date = new Date(`${film.release_date}T00:00:00`);
  const day = (date.getDay() + 6) % 7; // Monday first
  const saved = n % 2 === 1;
  return (
    <div className="mx-auto flex w-full flex-col items-center gap-4">
      <div className="w-full">
        <p className="t-mono mb-2 text-center text-dim">
          {date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
        <div className="grid w-full grid-cols-7 gap-1">
          {DAYS.map((d, i) => (
            <span
              key={i}
              className={cn(
                'grid h-9 place-items-center rounded-lg border font-mono text-[11px] transition-colors duration-300',
                i === day ? 'border-transparent bg-ink text-paper' : 'border-line text-dim',
              )}
            >
              {d}
            </span>
          ))}
        </div>
      </div>
      <div className="relative w-[52%]">
        <Swap film={film} />
        <motion.span
          animate={{ scale: saved ? [1, 1.25, 1] : 1 }}
          transition={{ duration: 0.4 }}
          className={cn(
            'absolute -right-3 -top-3 grid h-10 w-10 place-items-center rounded-full shadow-lg transition-colors duration-300',
            saved ? 'bg-white text-black' : 'border border-line bg-island text-dim',
          )}
        >
          <Bell className={cn('h-4 w-4', saved && 'fill-current')} />
        </motion.span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Library */
const SHELVES = [
  { name: 'Watchlist', Icon: Bookmark },
  { name: 'Seen', Icon: Eye },
  { name: 'Rated', Icon: Star },
];

/** Films drop onto your shelves and the counts go up. */
function LibraryDemo({ films, on }: DemoProps) {
  const n = useTick(1400, on);
  const at = n % SHELVES.length;
  const film = films[n % films.length];
  return (
    <div className="w-full">
      <ul className="space-y-2">
        {SHELVES.map((s, i) => {
          const here = i === at;
          return (
            <li
              key={s.name}
              className={cn(
                'flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-300',
                here ? 'border-transparent bg-ink text-paper' : 'border-line text-ink',
              )}
            >
              <s.Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1 text-[13px] font-medium">{s.name}</span>
              {here && (
                <motion.span key={film.id} initial={{ opacity: 0, x: 24, scale: 0.6 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ duration: 0.45, ease: EASE }}>
                  <Poster film={film} className="w-6 rounded shadow-none ring-0" />
                </motion.span>
              )}
              {here && <span className="font-mono text-[11px] opacity-70">+1</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------ Compare */
/** Two films and their real scores; the higher one is marked. */
function CompareDemo({ films, on }: DemoProps) {
  const n = useTick(2600, on);
  const L = films.length;
  const pair = [films[(n * 2) % L], films[(n * 2 + 1) % L]];
  const [x, y] = pair.map((f) => f.vote_average ?? 0);
  const win = x === y ? -1 : x > y ? 0 : 1;
  return (
    <div className="grid w-full grid-cols-2 gap-3">
      {pair.map((f, i) => (
        <div key={i} className="relative">
          <Swap film={f} />
          <span
            className={cn(
              pill,
              'absolute -bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 transition-colors duration-300',
              win !== i && 'bg-island text-dim ring-1 ring-line',
            )}
          >
            <Star className="h-3 w-3 fill-current" /> {(f.vote_average ?? 0).toFixed(1)}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ TV Shows */
/** Series trending this week, with each one's real first year. */
function TvDemo({ on }: DemoProps) {
  const n = useTick(2200, on);
  const q = useQuery({ ...tvListQuery('trending/tv/week'), enabled: on });
  const shows = (q.data?.results ?? []).filter((s) => s.poster_path).slice(0, 12);
  if (shows.length < 3) return <div className="h-[240px] w-full" />;
  const at = n % shows.length;
  const show = shows[at];
  return (
    <div className="mx-auto w-[62%]">
      <div className="relative">
        <Swap film={{ id: show.id, title: show.name, poster_path: show.poster_path }} />
        <span className={cn(pill, 'absolute -left-4 top-4')}>series</span>
      </div>
      <p className="mt-3 truncate text-center font-mono text-[10.5px] uppercase tracking-wider text-dim">
        {show.name} · {show.first_air_date.slice(0, 4)}
      </p>
    </div>
  );
}

const DEMOS: Record<StationId, (p: DemoProps) => JSX.Element | null> = {
  tonight: HomeDemo,
  archive: DiscoverDemo,
  foryou: ForYouDemo,
  moods: MoodDemo,
  blender: BlendDemo,
  swipe: SwipeDemo,
  together: TogetherDemo,
  timefit: TimeFitDemo,
  gems: GemsDemo,
  decades: DecadeDemo,
  dice: DiceDemo,
  marathon: MarathonDemo,
  calendar: CalendarDemo,
  shelf: LibraryDemo,
  compare: CompareDemo,
  tv: TvDemo,
};

/**
 * A small moving picture of what a tool does, played with real posters.
 * Purely illustrative (hidden from assistive tech); nothing in it is interactive.
 */
export function ToolDemo({ id, films, on = true }: { id: StationId; films: DemoFilm[]; on?: boolean }) {
  const Demo = DEMOS[id];
  if (films.length < 6) return null;
  return (
    <div aria-hidden className="pointer-events-none flex w-full max-w-[300px] select-none items-center justify-center">
      <Demo films={films} on={on} />
    </div>
  );
}
