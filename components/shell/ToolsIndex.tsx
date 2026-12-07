'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ArrowUpRight, LayoutGrid, SearchX, X } from 'lucide-react';
import { MagicCard } from '@/components/ui/magic-card';
import { TextEffect } from '@/components/ui/text-effect';
import { InView } from '@/components/ui/in-view';
import { useChannel } from '@/lib/channels';
import { regionName } from '@/config/regions';
import { Go } from './nav';
import { Footer } from './Footer';
import { STATION_ICON } from './icons';
import { STATION, type StationId } from './stations';
import { TOOL_GROUPS, TOOL_INFO } from './tool-info';
import { ToolDemo, type DemoFilm } from './tool-demos';
import { Pic } from '@/components/ui/kit';
import { usePrefersReducedMotion } from '@/lib/hooks';
import { cn } from '@/lib/utils';

/** "What brings you here?" → the tools that answer it, best first. */
const WANTS: { say: string; ids: StationId[] }[] = [
  { say: 'I know the mood I’m in', ids: ['moods'] },
  { say: 'I only have 90 minutes', ids: ['timefit'] },
  { say: 'We can’t agree on a film', ids: ['together'] },
  { say: 'Something like a film I love', ids: ['blender', 'foryou'] },
  { say: 'Just decide for me', ids: ['dice', 'swipe'] },
  { say: 'Something from another era', ids: ['decades', 'gems'] },
  { say: 'What’s new or coming', ids: ['tonight', 'calendar'] },
  { say: 'A whole series to binge', ids: ['marathon'] },
];

const RISE = { hidden: { opacity: 0, y: 26 }, visible: { opacity: 1, y: 0 } };

/**
 * All fourteen tools.
 * - A finder at the top: say what you want and it names the tool, plays a demo of it,
 *   and lights up the matching cards below while the rest step back.
 * - Each card is a picture first: three posters from your region, which give way to the
 *   tool's live demo under the pointer (Magic UI Magic Card for the light on the border).
 */
export function ToolsIndex({ current, unknown }: { current: StationId; unknown: boolean }) {
  const [want, setWant] = useState<number | null>(null);
  const match = want === null ? null : WANTS[want].ids;
  const lead = match?.[0] ?? null;
  // "Today" follows the region and the films-to-suggest setting in Settings, so the posters
  // here are from where you are. (The home screen does not load this list on arrival.)
  const { list: films, region } = useChannel('today');

  // With nothing picked, the stage plays every tool in turn.
  const order = useMemo(() => TOOL_GROUPS.flatMap((g) => g.ids), []);
  const reduced = usePrefersReducedMotion();
  const [turn, setTurn] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (want !== null || held || reduced) return;
    const t = setInterval(() => setTurn((v) => (v + 1) % order.length), 4600);
    return () => clearInterval(t);
  }, [want, held, reduced, order.length]);
  const shown: StationId = lead ?? order[turn];

  return (
    <section className="fade-top room-in absolute inset-0 overflow-y-auto overscroll-contain px-4 pb-36 pt-24 md:pb-16 sm:px-8 lg:px-12">
      <div className="mx-auto w-full max-w-[1480px]">
        {/* Same masthead as every tool (see Room in components/ui/kit.tsx). */}
        <header className="mb-9 sm:mb-12">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-ink/[0.03] text-ink">
              {unknown ? <SearchX className="h-[18px] w-[18px]" aria-hidden /> : <LayoutGrid className="h-[18px] w-[18px]" aria-hidden />}
            </span>
            <p className="t-mono flex min-w-0 items-center gap-2.5 text-[10.5px] tracking-[0.22em] text-dim">
              <span className="text-ink">{unknown ? 'Page not found' : 'All tools'}</span>
              <span className="h-px w-6 shrink-0 bg-ink/30" aria-hidden />
              <span className="truncate">{unknown ? 'error 404' : 'fourteen tools in four groups'}</span>
            </p>
          </div>
          <div className="mt-6 grid gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end">
            <h1 className="t-display text-balance text-[clamp(2.5rem,6.4vw,5.6rem)] leading-[0.95] tracking-[-0.045em]">
              <TextEffect as="span" per="word" preset="fade-in-blur" speedReveal={1.6}>
                {unknown ? 'That page doesn’t exist.' : 'Pick how to choose.'}
              </TextEffect>
            </h1>
            <p className="max-w-xl text-[clamp(1rem,1.3vw,1.12rem)] leading-relaxed text-dim lg:pb-2">
              {unknown
                ? 'The link may be old or mistyped. Everything CineSphere can do is below.'
                : 'Watch each tool at work, tell it what you want and it points to the right one, or browse all fourteen below.'}
            </p>
          </div>
          <span className="room-rule mt-8 block h-px sm:mt-10" aria-hidden />
        </header>

        {/* ------------------------------------------------ The finder */}
        <div className="panel mb-16 grid overflow-hidden rounded-[2rem] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="p-6 sm:p-8">
            <p className="t-mono flex items-center gap-2.5 text-dim">
              <span className="h-px w-7 bg-ink/40" aria-hidden />
              Tool finder
            </p>
            <h2 className="t-display mt-3 text-[clamp(1.7rem,3vw,2.6rem)] tracking-[-0.04em]">What brings you here?</h2>
            <ul className="mt-6 flex flex-wrap gap-2">
              {WANTS.map((w, i) => {
                const on = want === i;
                return (
                  <li key={w.say}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setWant(on ? null : i)}
                      className={cn(
                        'relative h-11 rounded-full border px-4 text-[14px] font-medium transition duration-300 ease-expo hover:-translate-y-0.5',
                        on
                          ? 'border-transparent bg-ink text-paper shadow-[0_14px_40px_-14px_var(--glow)]'
                          : 'border-line bg-ink/[0.03] text-ink hover:border-ink/30 hover:bg-ink/[0.07]',
                      )}
                    >
                      {w.say}
                    </button>
                  </li>
                );
              })}
            </ul>
            {want !== null && (
              <button
                type="button"
                onClick={() => setWant(null)}
                className="fade-in mt-5 inline-flex items-center gap-1.5 text-[13px] text-dim transition-colors hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden /> Show all tools again
              </button>
            )}
          </div>

          {/* the stage: the answer when a sentence is picked, otherwise every tool in turn */}
          <div
            className="tool-stage relative min-h-[380px] border-t border-line lg:border-l lg:border-t-0"
            aria-live="polite"
            onMouseEnter={() => setHeld(true)}
            onMouseLeave={() => setHeld(false)}
          >
            <p className="t-mono absolute left-6 top-5 text-dim sm:left-8">
              {lead ? 'Use this' : `Now showing · ${String(turn + 1).padStart(2, '0')} / ${order.length}`}
              <span className="ml-2 text-ink/40">· films from {regionName(region)}</span>
            </p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={shown}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                className="grid h-full min-h-[380px] items-center gap-6 p-6 pt-14 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] sm:p-8 sm:pt-14"
              >
                <Answer id={shown} also={lead ? match!.slice(1) : []} />
                <div className="flex justify-center">
                  <ToolDemo id={shown} films={films} />
                </div>
              </motion.div>
            </AnimatePresence>
            {/* which tool the reel is on */}
            {!lead && (
              <div className="absolute inset-x-6 bottom-5 flex gap-1 sm:inset-x-8" aria-hidden>
                {order.map((id, i) => (
                  <span key={id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-ink/12">
                    {i === turn && !held && !reduced && (
                      <motion.span
                        key={turn}
                        className="block h-full bg-ink"
                        initial={{ width: 0 }}
                        animate={{ width: '100%' }}
                        transition={{ duration: 4.6, ease: 'linear' }}
                      />
                    )}
                    {(i < turn || (i === turn && (held || reduced))) && <span className="block h-full bg-ink/60" />}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ------------------------------------------------ Every tool, grouped */}
        <div className="space-y-14">
          {TOOL_GROUPS.map((g, gi) => (
            <InView
              key={g.title}
              variants={RISE}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              viewOptions={{ once: true, margin: '0px 0px -60px 0px' }}
            >
              <section aria-label={g.title}>
                <div className="mb-6 flex items-end gap-4">
                  <div>
                    <p className="t-mono mb-2 flex items-center gap-2.5 text-dim">
                      <span className="h-px w-7 bg-ink/40" aria-hidden />
                      Group {String(gi + 1).padStart(2, '0')}
                    </p>
                    <h2 className="t-display text-[clamp(1.5rem,2.6vw,2.2rem)] tracking-[-0.03em]">{g.title}</h2>
                    <p className="mt-1 text-[14.5px] text-dim">{g.note}</p>
                  </div>
                  <span className="mb-2 hidden h-px flex-1 bg-line sm:block" aria-hidden />
                  <span className="t-mono mb-1.5 hidden text-dim sm:block">
                    {g.ids.length} tool{g.ids.length === 1 ? '' : 's'}
                  </span>
                </div>
                <ul className={cn('grid gap-4 sm:grid-cols-2', g.ids.length === 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3')}>
                  {g.ids.map((id) => (
                    <li key={id}>
                      <ToolCard
                        id={id}
                        films={films}
                        offset={order.indexOf(id) * 3}
                        here={id === current}
                        state={match === null ? 'plain' : match.includes(id) ? 'match' : 'other'}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            </InView>
          ))}
        </div>
        <Footer />
      </div>
    </section>
  );
}

/** The finder's answer: which tool, why, and a way in. */
function Answer({ id, also }: { id: StationId; also: StationId[] }) {
  const s = STATION[id];
  const info = TOOL_INFO[id];
  const Icon = STATION_ICON[id];
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ink text-paper">
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <h3 className="t-display text-[clamp(1.8rem,3vw,2.6rem)] leading-none tracking-[-0.04em]">{s.name}</h3>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-ink/75">{info.pitch}</p>
      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <Go href={s.path} className="btn-solid">
          Open {s.name} <ArrowRight className="h-4 w-4" aria-hidden />
        </Go>
        {also.map((a) => (
          <Go key={a} href={STATION[a].path} className="btn">
            or {STATION[a].name}
          </Go>
        ))}
      </div>
    </div>
  );
}

/**
 * A tool as a picture first: three posters fanned on a stage. Point at the card and the
 * posters give way to the tool's live demo; the words stay short underneath.
 */
function ToolCard({
  id,
  here,
  state,
  films,
  offset,
}: {
  id: StationId;
  here: boolean;
  state: 'plain' | 'match' | 'other';
  films: DemoFilm[];
  offset: number;
}) {
  const s = STATION[id];
  const info = TOOL_INFO[id];
  const Icon = STATION_ICON[id];
  const [live, setLive] = useState(false);
  // Start each card somewhere else in the list so the fourteen cards show different films.
  const mine = useMemo(
    () => (films.length ? [...films.slice(offset % films.length), ...films.slice(0, offset % films.length)] : films),
    [films, offset],
  );

  return (
    <Go
      href={s.path}
      onMouseEnter={() => setLive(true)}
      onMouseLeave={() => setLive(false)}
      onFocus={() => setLive(true)}
      onBlur={() => setLive(false)}
      className={cn(
        'group block h-full rounded-3xl transition duration-500 ease-expo hover:-translate-y-1.5',
        state === 'other' && 'scale-[0.97] opacity-30 saturate-0 hover:opacity-100 hover:saturate-100',
        state === 'match' && 'shadow-[0_0_0_1.5px_var(--ink),0_30px_70px_-30px_var(--glow)]',
      )}
    >
      <MagicCard
        className="h-full rounded-3xl"
        gradientSize={260}
        gradientColor="#1c1c1e"
        gradientOpacity={0.9}
        gradientFrom="#ffffff"
        gradientTo="#55555a"
      >
        <div className="flex h-full flex-col overflow-hidden rounded-3xl">
          {/* the picture */}
          <div className="tool-stage relative h-[236px] overflow-hidden border-b border-line">
            {/* at rest: three posters, fanned */}
            <div
              className={cn(
                'absolute inset-0 flex items-center justify-center transition duration-500 ease-expo',
                live ? 'scale-90 opacity-0' : 'scale-100 opacity-100',
              )}
              aria-hidden
            >
              {mine.slice(0, 3).map((f, k) => (
                <span
                  key={f.id}
                  className="absolute aspect-[2/3] w-[27%] overflow-hidden rounded-xl bg-island-2 shadow-[0_22px_44px_-18px_rgba(0,0,0,0.95)] ring-1 ring-white/15"
                  style={{
                    transform: `translateX(${(k - 1) * 74}%) translateY(${k === 1 ? -4 : 6}%) rotate(${(k - 1) * 8}deg)`,
                    zIndex: k === 1 ? 2 : 1,
                  }}
                >
                  <Pic path={f.poster_path} kind="poster" alt="" sizes="150px" title={f.title} />
                </span>
              ))}
            </div>
            {/* under the pointer: the tool at work */}
            {live && (
              <div className="fade-in absolute inset-0 flex items-center justify-center">
                <div className="flex w-[300px] origin-center scale-[0.66] justify-center">
                  <ToolDemo id={id} films={mine} />
                </div>
              </div>
            )}
            <span className="absolute left-4 top-4 grid h-11 w-11 place-items-center rounded-2xl bg-ink text-paper shadow-[0_10px_24px_-10px_rgba(0,0,0,0.9)] transition duration-500 ease-expo group-hover:-rotate-6 group-hover:scale-110">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <span
              className={cn(
                't-mono absolute right-4 top-4 rounded-full px-2.5 py-1 backdrop-blur-md',
                state === 'match' ? 'bg-ink text-paper' : 'border border-line bg-paper/60 text-dim',
              )}
            >
              {state === 'match' ? 'Good match' : here ? 'Last open' : info.time}
            </span>
          </div>

          {/* the words, kept short */}
          <div className="flex flex-1 items-end justify-between gap-3 p-5">
            <div className="min-w-0">
              <h3 className="t-display text-2xl">{s.name}</h3>
              <p className="mt-1 text-[14px] leading-snug text-dim first-letter:uppercase">When {info.when}</p>
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-dim transition duration-300 group-hover:border-transparent group-hover:bg-ink group-hover:text-paper">
              <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
            </span>
          </div>
        </div>
      </MagicCard>
    </Go>
  );
}
