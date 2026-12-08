'use client';

import { ArrowUp, ArrowUpRight, Dice5, Sparkles } from 'lucide-react';
import { Marquee } from '@/components/ui/marquee';
import { InView } from '@/components/ui/in-view';
import { SITE } from '@/config/site';
import { useUi } from '@/store/ui';
import { Go } from './nav';
import { STATION_ICON } from './icons';
import { STATION, STATIONS, type StationId } from './stations';
import { cn } from '@/lib/utils';
import { syncAvailable } from '@/lib/supabase';

const COLUMNS: { title: string; ids: StationId[] }[] = [
  { title: 'Browse', ids: ['tonight', 'archive', 'tv', 'calendar', 'decades', 'gems'] },
  { title: 'Decide', ids: ['moods', 'timefit', 'dice', 'together', 'compare', 'marathon'] },
  { title: 'Yours', ids: ['foryou', 'blender', 'swipe', 'shelf'] },
];

const RISE = { hidden: { opacity: 0, y: 30 }, visible: { opacity: 1, y: 0 } };

/**
 * The foot of every scrolling screen.
 * A running strip of the tools (Magic UI Marquee), the name with two ways in, every screen
 * in three columns, a giant wordmark that fills in on hover, and the small print.
 */
export function Footer({ className }: { className?: string }) {
  const openSearch = useUi((s) => s.openSearch);

  const toTop = (e: React.MouseEvent<HTMLButtonElement>) =>
    e.currentTarget.closest('section')?.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <footer className={cn('relative mt-24', className)}>
      {/* the tools, running past */}
      <div className="mask-x -mx-4 border-y border-line py-3 sm:-mx-8 lg:-mx-12">
        <Marquee pauseOnHover className="[--duration:46s] [--gap:2.25rem] p-0">
          {STATIONS.map((s) => {
            const Icon = STATION_ICON[s.id];
            return (
              <Go
                key={s.id}
                href={s.path}
                className="group flex items-center gap-2.5 text-[13px] text-dim transition-colors hover:text-ink"
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span className="t-display text-lg text-ink/70 transition-colors group-hover:text-ink">{s.name}</span>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.18em]">{s.place}</span>
              </Go>
            );
          })}
        </Marquee>
      </div>

      <InView variants={RISE} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }} viewOptions={{ once: true }}>
        <div className="grid gap-12 py-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
          {/* who we are, and two ways in */}
          <div>
            <Go href="/" className="group/logo inline-flex items-center gap-3" aria-label="CineSphere — home">
              <span className="relative grid h-11 w-11 place-items-center rounded-full bg-ink text-paper transition-transform duration-700 ease-expo group-hover/logo:rotate-180">
                <span className="h-[18px] w-[18px] rounded-full border-[1.5px] border-current" />
                <span className="absolute right-[10px] top-[10px] h-2 w-2 rounded-full bg-current" />
              </span>
              <span className="t-display text-2xl">
                Cine<span className="text-dim">Sphere</span>
              </span>
            </Go>
            <p className="t-display mt-7 max-w-md text-balance text-[clamp(1.7rem,3.2vw,2.6rem)] leading-[1.05] tracking-[-0.04em]">
              Stop scrolling. <span className="aurora-text">Start watching.</span>
            </p>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-dim">
              A film for every mood, from 1900 to next month, in every language.{' '}
              {syncAvailable
                ? 'Free, and no account is needed: what you save stays in your browser. Sign in if you want it on every device.'
                : 'Free, with no sign-up: everything you save stays in your browser.'}
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <Go href="/recommend/mood" className="btn-solid">
                <Sparkles className="h-4 w-4" aria-hidden /> Pick by mood
              </Go>
              <Go href="/recommend/surprise" className="btn">
                <Dice5 className="h-4 w-4" aria-hidden /> Surprise me
              </Go>
              <button type="button" className="btn" onClick={() => openSearch()}>
                Search
                <kbd className="rounded-md border border-line px-1.5 font-mono text-[10px] text-dim">/</kbd>
              </button>
            </div>
          </div>

          {/* every screen */}
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
            {COLUMNS.map((c) => (
              <div key={c.title}>
                <p className="t-mono flex items-center gap-2.5 text-dim">
                  <span className="h-px w-5 bg-ink/40" aria-hidden />
                  {c.title}
                </p>
                <ul className="mt-4 space-y-1">
                  {c.ids.map((id) => (
                    <li key={id}>
                      <Go
                        href={STATION[id].path}
                        className="group flex items-center gap-1.5 py-1 text-[15px] text-ink/80 transition-colors hover:text-ink"
                      >
                        <span className="h-px w-0 bg-ink transition-all duration-300 ease-expo group-hover:w-3" aria-hidden />
                        {STATION[id].name}
                        <ArrowUpRight
                          className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100"
                          aria-hidden
                        />
                      </Go>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </InView>

      {/* the name, as large as the screen allows: an outline that fills when you point at it */}
      <div className="footer-word group/word relative -mx-4 select-none overflow-hidden sm:-mx-8 lg:-mx-12" aria-hidden>
        <p className="footer-word-outline">CineSphere</p>
        <p className="footer-word-fill">CineSphere</p>
      </div>

      {/* small print */}
      <div className="flex flex-col gap-4 border-t border-line py-6 text-[13px] text-dim md:flex-row md:items-center md:justify-between">
        <p>
          © {new Date().getFullYear()} {SITE.name} · Made by <span className="text-ink">{SITE.author}</span>
        </p>
        <p className="max-w-xl md:text-center">
          Film data and images from{' '}
          <a
            href="https://www.themoviedb.org"
            target="_blank"
            rel="noreferrer noopener"
            className="text-ink underline decoration-ink/30 underline-offset-4 transition hover:decoration-ink"
          >
            TMDB
          </a>
          . This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
        <button
          type="button"
          onClick={toTop}
          className="group inline-flex items-center gap-2 self-start rounded-full border border-line bg-ink/[0.03] py-1.5 pl-1.5 pr-4 font-medium text-ink transition hover:border-ink/30 hover:bg-ink/[0.08] md:self-auto"
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-paper transition-transform duration-300 group-hover:-translate-y-0.5">
            <ArrowUp className="h-4 w-4" aria-hidden />
          </span>
          Back to top
        </button>
      </div>
    </footer>
  );
}
