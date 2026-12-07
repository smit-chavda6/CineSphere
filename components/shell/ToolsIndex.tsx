'use client';

import { ArrowUpRight, LayoutGrid, SearchX } from 'lucide-react';
import { MagicCard } from '@/components/ui/magic-card';
import { TextEffect } from '@/components/ui/text-effect';
import { AnimatedGroup } from '@/components/ui/animated-group';
import { Go } from './nav';
import { Credit } from './Credit';
import { STATION_ICON } from './icons';
import { STATIONS, type StationId } from './stations';
import { cn } from '@/lib/utils';

/** Bento spans so the grid has rhythm instead of fourteen equal tiles. */
const SPAN: Partial<Record<StationId, string>> = {
  tonight: 'sm:col-span-2',
  foryou: 'sm:col-span-2',
  swipe: 'lg:row-span-2',
  archive: 'sm:col-span-2',
};

/**
 * Every screen as one bento grid. Each tile is a Magic UI Magic Card: a soft
 * gradient follows the pointer under the border, tinted with that tool's colours.
 */
export function ToolsIndex({ current, unknown }: { current: StationId; unknown: boolean }) {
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
              <span className="truncate">{unknown ? 'error 404' : 'fourteen ways to choose'}</span>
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
                : 'Start from a mood, your own taste, the time you have, or pure chance.'}
            </p>
          </div>
          <span className="room-rule mt-8 block h-px sm:mt-10" aria-hidden />
        </header>

        <AnimatedGroup
          preset="blur-slide"
          className="grid auto-rows-[minmax(150px,auto)] grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {STATIONS.map((s) => {
            const Icon = STATION_ICON[s.id];
            const here = s.id === current;
            return (
              <Go key={s.id} href={s.path} className={cn('group block rounded-3xl', SPAN[s.id])}>
                <MagicCard
                  className="h-full rounded-3xl"
                  gradientSize={260}
                  gradientColor="#1a1a1c"
                  gradientOpacity={0.9}
                  gradientFrom="#ffffff"
                  gradientTo="#5a5a5f"
                >
                  <div className="relative flex h-full min-h-[150px] flex-col justify-between overflow-hidden rounded-3xl p-5">
                    <span
                      aria-hidden
                      className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-ink opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-15"
                    />
                    <div className="relative flex items-start justify-between">
                      <span
                        className="grid h-11 w-11 place-items-center rounded-2xl border border-line bg-ink/[0.06] text-ink transition group-hover:bg-ink group-hover:text-paper"
                      >
                        <Icon className="h-5 w-5" aria-hidden />
                      </span>
                      {here ? (
                        <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-dim">
                          Last open
                        </span>
                      ) : (
                        <ArrowUpRight className="h-5 w-5 text-dim transition duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
                      )}
                    </div>
                    <div className="relative mt-6">
                      <p className="t-display text-2xl">{s.name}</p>
                      <p className="mt-1 text-sm text-dim">{s.place}</p>
                    </div>
                  </div>
                </MagicCard>
              </Go>
            );
          })}
        </AnimatedGroup>
        <Credit className="mt-16 text-center" />
      </div>
    </section>
  );
}
