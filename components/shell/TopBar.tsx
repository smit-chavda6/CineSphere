'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ChevronDown, Keyboard, Search } from 'lucide-react';
import { useUi } from '@/store/ui';
import { Go } from './nav';
import { Pocket } from './Pocket';
import { Settings } from './Settings';
import { AccountButton } from './Account';
import { STATION_ICON } from './icons';
import { STATIONS, type StationId } from './stations';
import { cn } from '@/lib/utils';

const PRIMARY = STATIONS.filter((s) => s.primary);
const TOOLS = STATIONS.filter((s) => !s.primary);
const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

/**
 * The navbar: one floating capsule.
 * - A soft light follows the pointer along the bar.
 * - A pill slides under whichever link you hover; a hairline marks the current screen.
 * - "Tools" opens a panel with every tool; it closes on Esc, on leaving, or on choosing.
 * - The bar tightens once the screen below is scrolled.
 */
export function TopBar({
  station,
  overview,
  onHelp,
}: {
  station: StationId | null;
  overview: boolean;
  onHelp: () => void;
}) {
  const openSearch = useUi((s) => s.openSearch);
  const bar = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [tight, setTight] = useState(false);
  const closing = useRef<ReturnType<typeof setTimeout>>();

  const inTools = overview || TOOLS.some((s) => s.id === station);

  // Scroll does not bubble, so listen in the capture phase: any screen scrolling tightens the bar.
  useEffect(() => {
    const onScroll = (e: Event) => {
      const el = e.target;
      if (el instanceof HTMLElement && el.closest('#main')) setTight(el.scrollTop > 28);
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, []);

  // A new screen starts at its own scroll position; close the menu on the way.
  useEffect(() => {
    setMenu(false);
    setTight(false);
  }, [station, overview]);

  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    const away = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', away);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', away);
    };
  }, [menu]);

  const light = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, []);

  const openMenu = () => {
    clearTimeout(closing.current);
    setMenu(true);
  };
  const closeMenuSoon = () => {
    clearTimeout(closing.current);
    closing.current = setTimeout(() => setMenu(false), 160);
  };

  const link = (on: boolean) =>
    cn(
      'relative flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13.5px] lg:px-3.5 font-medium transition-colors duration-200',
      on ? 'text-ink' : 'text-dim hover:text-ink',
    );

  return (
    <motion.header
      initial={{ y: -28, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
      className="pointer-events-none absolute inset-x-0 top-0 z-30 px-3 pt-3 sm:px-4 sm:pt-4"
    >
      <div
        ref={bar}
        onPointerMove={light}
        data-tight={tight}
        className={cn(
          'navbar group/bar pointer-events-auto relative mx-auto flex items-center gap-1.5 rounded-full px-2 transition-[max-width,height,box-shadow] duration-500 ease-expo sm:gap-2',
          tight ? 'h-12 max-w-[1040px] shadow-[0_18px_50px_-20px_rgba(0,0,0,0.95)]' : 'h-14 max-w-[1240px]',
        )}
      >
        {/* light that follows the pointer */}
        <span aria-hidden className="navbar-light" />

        <Go
          href="/"
          aria-label="CineSphere — home"
          className="group/logo relative flex shrink-0 items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3"
        >
          <span className="relative grid h-8 w-8 place-items-center rounded-full bg-ink text-paper transition-transform duration-700 ease-expo group-hover/logo:rotate-180">
            {/* a sphere: a ring with a small moon */}
            <span className="h-3.5 w-3.5 rounded-full border-[1.5px] border-current" />
            <span className="absolute right-[7px] top-[7px] h-1.5 w-1.5 rounded-full bg-current" />
          </span>
          <span className="t-display hidden text-[17px] tracking-tight sm:inline md:hidden lg:inline">
            Cine<span className="text-dim transition-colors duration-300 group-hover/logo:text-ink">Sphere</span>
          </span>
        </Go>

        <span aria-hidden className="mx-1 hidden h-5 w-px bg-line md:block" />

        <nav aria-label="Main" data-tour="nav" className="relative hidden md:block" onMouseLeave={() => setHover(null)}>
          <ul className="flex items-center">
            {PRIMARY.map((s) => {
              const on = !overview && station === s.id;
              return (
                <li key={s.id}>
                  <Go
                    href={s.path}
                    aria-current={on ? 'page' : undefined}
                    onMouseEnter={() => setHover(s.id)}
                    onFocus={() => setHover(s.id)}
                    onBlur={() => setHover(null)}
                    className={link(on)}
                  >
                    {hover === s.id && (
                      <motion.span layoutId="nav-hover" transition={SPRING} className="absolute inset-0 rounded-full bg-ink/[0.08]" />
                    )}
                    <span className="relative">{s.name}</span>
                    {on && (
                      <motion.span
                        layoutId="nav-here"
                        transition={SPRING}
                        className="absolute inset-x-3.5 -bottom-px h-px bg-gradient-to-r from-transparent via-ink to-transparent"
                      />
                    )}
                  </Go>
                </li>
              );
            })}
            <li onMouseEnter={openMenu} onMouseLeave={closeMenuSoon}>
              <button
                type="button"
                aria-haspopup="true"
                aria-expanded={menu}
                aria-controls="nav-tools"
                data-tour="tools"
                onClick={() => setMenu((m) => !m)}
                onMouseEnter={() => setHover('tools')}
                onFocus={() => setHover('tools')}
                onBlur={() => setHover(null)}
                className={link(inTools || menu)}
              >
                {hover === 'tools' && (
                  <motion.span layoutId="nav-hover" transition={SPRING} className="absolute inset-0 rounded-full bg-ink/[0.08]" />
                )}
                <span className="relative">Tools</span>
                <ChevronDown
                  className={cn('relative h-3.5 w-3.5 transition-transform duration-300', menu && 'rotate-180')}
                  aria-hidden
                />
                {inTools && (
                  <motion.span
                    layoutId="nav-here"
                    transition={SPRING}
                    className="absolute inset-x-3.5 -bottom-px h-px bg-gradient-to-r from-transparent via-ink to-transparent"
                  />
                )}
              </button>
            </li>
          </ul>
        </nav>

        <button
          type="button"
          onClick={() => openSearch()}
          aria-label="Search films, people and franchises (press / or Ctrl+K)"
          data-tour="search"
          className={cn(
            'group/search relative ml-auto flex h-10 shrink-0 items-center gap-2.5 rounded-full border border-line bg-ink/[0.03] px-3 text-[13.5px] text-dim transition-[width,background-color,color,border-color] duration-500 ease-expo hover:border-ink/25 hover:bg-ink/[0.07] hover:text-ink',
            // With five destinations in the bar, the search field only spells itself out on wide screens.
            tight ? 'w-10 justify-center' : 'w-10 justify-center xl:w-40 xl:justify-start 2xl:w-56',
          )}
        >
          <Search className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover/search:scale-110" aria-hidden />
          <span className={cn('hidden truncate', !tight && 'xl:inline')}>Search</span>
          <kbd
            className={cn(
              'ml-auto hidden rounded-md border border-line px-1.5 font-mono text-[10px]',
              !tight && 'xl:inline',
            )}
          >
            /
          </kbd>
        </button>
        <Pocket />
        <button
          type="button"
          onClick={onHelp}
          className="hidden h-10 w-10 shrink-0 place-items-center rounded-full text-dim transition hover:bg-ink/[0.08] hover:text-ink 2xl:grid group-data-[tight=true]/bar:!hidden"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <Keyboard className="h-4 w-4" aria-hidden />
        </button>
        <Settings />
        <AccountButton />

        {/* Every tool, one panel */}
        <AnimatePresence>
          {menu && (
            <motion.div
              id="nav-tools"
              onMouseEnter={openMenu}
              onMouseLeave={closeMenuSoon}
              initial={{ opacity: 0, y: -10, scale: 0.98, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -8, scale: 0.98, filter: 'blur(6px)', transition: { duration: 0.16 } }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="absolute left-1/2 top-full hidden w-[min(760px,calc(100vw-2rem))] -translate-x-1/2 pt-3 md:block"
            >
              <div className="navbar-panel rounded-3xl p-2.5">
                <ul className="grid grid-cols-2 gap-1 lg:grid-cols-3">
                  {TOOLS.map((s, i) => {
                    const Icon = STATION_ICON[s.id];
                    const on = !overview && station === s.id;
                    return (
                      <motion.li
                        key={s.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.03 * i + 0.05, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                      >
                        <Go
                          href={s.path}
                          aria-current={on ? 'page' : undefined}
                          className={cn(
                            'group/tool flex items-center gap-3 rounded-2xl p-2.5 transition-colors hover:bg-ink/[0.07]',
                            on && 'bg-ink/[0.05]',
                          )}
                        >
                          <span
                            className={cn(
                              'grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line transition duration-300 group-hover/tool:border-transparent group-hover/tool:bg-ink group-hover/tool:text-paper',
                              on ? 'bg-ink text-paper' : 'bg-ink/[0.04] text-ink',
                            )}
                          >
                            <Icon className="h-[18px] w-[18px]" aria-hidden />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[14px] font-medium text-ink">{s.name}</span>
                            <span className="block truncate text-[12px] text-dim">{s.place}</span>
                          </span>
                        </Go>
                      </motion.li>
                    );
                  })}
                </ul>
                <Go
                  href="/recommend"
                  className="group/all mt-1.5 flex items-center justify-between rounded-2xl border-t border-line px-3.5 py-3 text-[13px] text-dim transition-colors hover:text-ink"
                >
                  <span>
                    See every tool on one screen <kbd className="ml-1.5 rounded-md border border-line px-1.5 font-mono text-[10px]">M</kbd>
                  </span>
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-300 group-hover/all:-translate-y-0.5 group-hover/all:translate-x-0.5" aria-hidden />
                </Go>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.header>
  );
}
