'use client';

import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { AnimatePresence } from 'motion/react';
import { usePrefersReducedMotion } from '@/lib/hooks';
import { SITE } from '@/config/site';
import { useUi } from '@/store/ui';
import { Backdrop } from './Backdrop';
import { RoomActive, go, isTyping, parseRoute, trackPointer } from './nav';
import { Spyglass } from './Spyglass';
import { STATION, STATIONS, type StationId } from './stations';
import { TopBar } from './TopBar';
import { DockNav } from './DockNav';
import { ToolsIndex } from './ToolsIndex';
import { KeysHelp } from './KeysHelp';
import { Intro } from './Intro';
import { Tour } from './Tour';
import { AccountSync } from './Account';

const loading = () => (
  <div className="absolute inset-0 grid place-items-center">
    <span className="h-8 w-8 animate-spin rounded-full border-2 border-ink/15 border-t-accent" />
  </div>
);

/** Each screen is its own chunk, loaded the first time you open it. */
const ROOMS: Record<StationId, ComponentType> = {
  tonight: dynamic(() => import('@/components/rooms/Tonight').then((m) => m.Tonight), { loading }),
  moods: dynamic(() => import('@/components/rooms/Moods').then((m) => m.Moods), { loading }),
  archive: dynamic(() => import('@/components/rooms/Archive').then((m) => m.Archive), { loading }),
  timefit: dynamic(() => import('@/components/rooms/Archive').then((m) => m.TimeFit), { loading }),
  foryou: dynamic(() => import('@/components/rooms/ForYou').then((m) => m.ForYou), { loading }),
  blender: dynamic(() => import('@/components/rooms/Blender').then((m) => m.Blender), { loading }),
  swipe: dynamic(() => import('@/components/rooms/Swipe').then((m) => m.Swipe), { loading }),
  together: dynamic(() => import('@/components/rooms/Together').then((m) => m.Together), {
    loading,
  }),
  gems: dynamic(() => import('@/components/rooms/Gems').then((m) => m.Gems), { loading }),
  decades: dynamic(() => import('@/components/rooms/TimeMachine').then((m) => m.TimeMachine), {
    loading,
  }),
  dice: dynamic(() => import('@/components/rooms/Dice').then((m) => m.Dice), { loading }),
  marathon: dynamic(() => import('@/components/rooms/Marathon').then((m) => m.Marathon), {
    loading,
  }),
  calendar: dynamic(() => import('@/components/rooms/Calendar').then((m) => m.Calendar), {
    loading,
  }),
  shelf: dynamic(() => import('@/components/rooms/Shelf').then((m) => m.Shelf), { loading }),
  compare: dynamic(() => import('@/components/rooms/Compare').then((m) => m.Compare), { loading }),
  tv: dynamic(() => import('@/components/rooms/Tv').then((m) => m.Tv), { loading }),
};

const Capsule = dynamic(() => import('@/components/capsule/Capsule').then((m) => m.Capsule));

export interface TrailStop {
  href: string;
  label: string;
}

/**
 * The shell. One fixed stage: the screen you are on, the tools index, and films that
 * open on top. Nothing here ever unloads; the URL changes and the stage stays, so
 * screens keep their scroll position and filters as you move around.
 */
export function Stage() {
  const pathname = usePathname() ?? '/';
  const params = useSearchParams();
  const qs = params?.toString() ?? '';
  const route = useMemo(() => parseRoute(pathname), [pathname]);
  const reduced = usePrefersReducedMotion();
  const searchOpen = useUi((s) => s.searchOpen);

  /* ---------- where we are ---------- */
  const [station, setStation] = useState<StationId>(route.station ?? 'tonight');
  // Arriving on the all-tools screen mounts no room behind it. A room mounted there would
  // hydrate late (rooms are lazy) against a query cache the tools screen has already filled,
  // and its server HTML would no longer match. It mounts when you first go to it.
  const [visited, setVisited] = useState<StationId[]>(
    route.station ? [route.station] : route.overview ? [] : ['tonight'],
  );
  /** Full URL of the screen underneath, so closing a film returns to it with its filters intact. */
  const stationHref = useRef(route.station ? pathname + (qs ? `?${qs}` : '') : '/');
  const overview = route.overview;
  const entity = route.entity;

  useEffect(() => {
    const id = route.station;
    if (!id) return;
    stationHref.current = pathname + (qs ? `?${qs}` : '');
    setStation(id);
    setVisited((v) => (v.includes(id) ? v : [...v, id]));
  }, [route.station, pathname, qs]);

  useEffect(() => {
    if (route.search) useUi.getState().openSearch(new URLSearchParams(qs).get('q') ?? '');
  }, [route.search, qs]);

  /* ---------- the trail of films / people opened in a row ---------- */
  const entityHref = entity ? `/${entity.kind}/${entity.id}` : null;
  const [trail, setTrail] = useState<TrailStop[]>([]);
  useEffect(() => {
    setTrail((t) => {
      if (!entityHref) return t.length ? [] : t;
      const i = t.findIndex((s) => s.href === entityHref);
      return i >= 0 ? t.slice(0, i + 1) : [...t, { href: entityHref, label: '…' }];
    });
  }, [entityHref]);
  const nameStop = useCallback((href: string, label: string) => {
    setTrail((t) =>
      t.some((s) => s.href === href && s.label !== label)
        ? t.map((s) => (s.href === href ? { ...s, label } : s))
        : t,
    );
  }, []);

  /* ---------- actions ---------- */
  const toggleTools = useCallback(
    () => go(parseRoute(window.location.pathname).overview ? stationHref.current : '/recommend'),
    [],
  );
  const closeEntity = useCallback(() => go(stationHref.current), []);
  const closeSearch = useCallback(() => {
    useUi.getState().closeSearch();
    if (parseRoute(window.location.pathname).search) go(stationHref.current, { replace: true });
  }, []);

  /* ---------- keyboard ---------- */
  const [help, setHelp] = useState(false);
  const helpRef = useRef(help);
  helpRef.current = help;

  // A dropdown keeps the keyboard after you pick from it (arrows would keep changing it), so let go.
  useEffect(() => {
    const onChange = (e: Event) => {
      if (e.target instanceof HTMLSelectElement) e.target.blur();
    };
    document.addEventListener('change', onChange, true);
    return () => document.removeEventListener('change', onChange, true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A browser filling in a saved email or password sends a key event with no key.
      if (e.defaultPrevented || typeof e.key !== 'string') return;
      const typing = isTyping(e.target);
      // '?' (Shift + /) lists the keys; check it before '/' opens search.
      if ((e.key === '?' || (e.key === '/' && e.shiftKey)) && !typing) {
        e.preventDefault();
        setHelp((h) => !h);
        return;
      }
      if ((e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        useUi.getState().openSearch();
        return;
      }
      // Esc inside a text box or dropdown first lets go of it, so the shortcuts work again.
      if (e.key === 'Escape' && typing) {
        (e.target as HTMLElement).blur();
        return;
      }
      if (useUi.getState().searchOpen) return;
      const r = parseRoute(window.location.pathname);
      if (e.key === 'Escape') {
        if (helpRef.current) setHelp(false);
        else if (r.entity) closeEntity();
        else if (r.overview) go(stationHref.current);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        if (r.entity) go('/recommend');
        else toggleTools();
        return;
      }
      if (r.entity) return;
      // Shift + ← / → steps through the screens in order.
      if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && r.station) {
        const i = STATIONS.findIndex((s) => s.id === r.station);
        const next = STATIONS[(i + (e.key === 'ArrowRight' ? 1 : -1) + STATIONS.length) % STATIONS.length];
        e.preventDefault();
        go(next.path);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeEntity, toggleTools]);

  /* ---------- document title (navigation never reloads the document) ---------- */
  const last = trail[trail.length - 1];
  useEffect(() => {
    if (entity) {
      if (last && last.label !== '…') document.title = `${last.label} — ${SITE.name}`;
    } else if (overview) document.title = `Tools — ${SITE.name}`;
    else
      document.title =
        station === 'tonight'
          ? `${SITE.name} — ${SITE.tagline}`
          : `${STATION[station].name} — ${SITE.name}`;
  }, [entity, overview, station, last]);

  return (
    <div className="stage fixed inset-0 overflow-hidden text-ink" onPointerDownCapture={trackPointer}>
      <Backdrop reduced={reduced} />

      <main id="main" className="absolute inset-0" aria-hidden={entity ? true : undefined}>
        {visited.map((id) => {
          const Screen = ROOMS[id];
          const on = !overview && id === station;
          return (
            <div key={id} className={on ? 'room-in absolute inset-0' : 'hidden'}>
              <RoomActive.Provider value={on && !entity && !searchOpen}>
                <Screen />
              </RoomActive.Provider>
            </div>
          );
        })}
        {overview && <ToolsIndex current={station} unknown={route.unknown} />}
      </main>

      <TopBar station={overview ? null : station} overview={overview} onHelp={() => setHelp((h) => !h)} />
      <DockNav station={overview ? null : station} overview={overview} hidden={Boolean(entity)} />

      <AnimatePresence>
        {entity && (
          <Capsule
            key="capsule"
            kind={entity.kind}
            id={entity.id}
            trail={trail}
            onName={nameStop}
            onClose={closeEntity}
            reduced={reduced}
          />
        )}
      </AnimatePresence>
      <Spyglass onClose={closeSearch} />
      <KeysHelp open={help} onClose={() => setHelp(false)} />
      <Intro />
      <Tour />
      <AccountSync />
    </div>
  );
}
