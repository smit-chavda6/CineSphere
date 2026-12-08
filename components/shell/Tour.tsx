'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Backpack,
  Check,
  Clapperboard,
  Compass,
  LayoutGrid,
  MousePointerClick,
  Search,
  Settings2,
  Sparkles,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useUi } from '@/store/ui';
import { cn } from '@/lib/utils';

const KEY = 'cinesphere-tour';

/**
 * "The tour has been shown in this browser." Kept in two places, storage and a year-long cookie,
 * so clearing one of them does not bring the tour back.
 */
function tourSeen(): boolean {
  try {
    if (localStorage.getItem(KEY)) return true;
  } catch {
    return true; // storage blocked: do not nag on every visit
  }
  return document.cookie.split('; ').some((c) => c.startsWith(`${KEY}=`));
}
function rememberTour() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* ignore */
  }
  document.cookie = `${KEY}=1; max-age=31536000; path=/; samesite=lax`;
}
const PAD = 8; // breathing room around the highlighted element
const GAP = 16; // between the highlight and the card

interface Step {
  /** Elements to point at, first visible one wins. None: the card sits in the middle. */
  target?: string[];
  icon: LucideIcon;
  title: string;
  body: string;
}

/** The tour, in order. Targets are `data-tour` attributes on the shell's own controls. */
const STEPS: Step[] = [
  {
    icon: Clapperboard,
    title: 'Welcome to CineSphere',
    body: 'A site for one job: finding something to watch. Films and series from 1900 to next month, in every language. This quick tour shows where everything is.',
  },
  {
    target: ['[data-tour="nav"]', '[data-tour="tabs"]'],
    icon: Compass,
    title: 'The main screens',
    body: 'Home shows what is trending. Discover filters every film. For You learns your taste. TV Shows covers series. Library keeps what you save.',
  },
  {
    target: ['[data-tour="tools"]', '[data-tour="tabs-tools"]'],
    icon: LayoutGrid,
    title: 'Tools for choosing',
    body: 'Pick by mood, fit a film to the time you have, find one a whole group will like, compare two films, or let it surprise you. They are all in here.',
  },
  {
    target: ['[data-tour="search"]'],
    icon: Search,
    title: 'Search anything',
    body: 'Films, series, actors, directors, franchises and themes. On a keyboard, press / from anywhere to open it.',
  },
  {
    target: ['[data-tour="mood"]'],
    icon: Sparkles,
    title: 'Not sure what you want?',
    body: 'Start with a mood. Choose how you want to feel and get films that fit, with the option to add the time you have and a language.',
  },
  {
    target: ['[data-tour="pocket"]'],
    icon: Backpack,
    title: 'Your pocket',
    body: 'Drag any poster here, or press the backpack on it, to carry films between screens. Then blend them or use them for a group pick.',
  },
  {
    target: ['[data-tour="settings"]'],
    icon: Settings2,
    title: 'Make it yours',
    body: 'Set your region, choose the streaming services you have so you only see films on them, and switch between dark and light.',
  },
  {
    target: ['[data-tour="account"]'],
    icon: UserRound,
    title: 'Sign in, if you like',
    body: 'Without an account, what you save stays in this browser. Sign in with an email and a password and your watchlist, ratings and lists follow you to your phone and laptop. It is free and optional.',
  },
  {
    icon: MousePointerClick,
    title: 'Posters do more than open',
    body: 'Open one to see its trailer, cast and where to watch. Its corner buttons save it or mark it seen, and on a computer, resting the pointer on it plays the trailer. You can save, rate and build lists without ever signing in.',
  },
];

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** The first of these selectors that is on screen and has a size. */
function locate(selectors?: string[]): Box | null {
  if (!selectors) return null;
  for (const sel of selectors) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = el.getBoundingClientRect();
      const visible = r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < window.innerHeight && el.offsetParent !== null;
      if (visible) return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
    }
  }
  return null;
}

/**
 * A guided tour for a first visit. One thing is lit at a time while the rest of the page
 * dims, with a card explaining it and Back / Next / Skip. It starts once the loader has
 * gone, never repeats on its own, and can be started again from Settings.
 * Keys: → or Enter next, ← back, Esc skip.
 */
export function Tour() {
  const open = useUi((s) => s.tour);
  const startTour = useUi((s) => s.startTour);
  const endTour = useUi((s) => s.endTour);
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [card, setCard] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // First visit: wait for the loader to leave, then begin.
  useEffect(() => {
    if (tourSeen()) return;
    let tries = 0;
    const wait = setInterval(() => {
      tries += 1;
      const loading = document.getElementById('intro') && !document.documentElement.classList.contains('intro-done');
      if (!loading || tries > 30) {
        clearInterval(wait);
        rememberTour();
        setTimeout(startTour, 500);
      }
    }, 300);
    return () => clearInterval(wait);
  }, [startTour]);

  const finish = useCallback(() => {
    rememberTour();
    endTour();
  }, [endTour]);

  // Steps whose target is not on this screen (the mood button away from Home, say) are skipped.
  const usable = useCallback((i: number) => !STEPS[i].target || locate(STEPS[i].target) !== null, []);
  const move = useCallback(
    (dir: 1 | -1) => {
      let i = at + dir;
      while (i >= 0 && i < STEPS.length && !usable(i)) i += dir;
      if (i >= STEPS.length) finish();
      else if (i >= 0) setAt(i);
    },
    [at, usable, finish],
  );

  useEffect(() => {
    if (open) setAt(0);
  }, [open]);

  // Where the light and the card go. Measured again when the step or the window changes.
  const place = useCallback(() => {
    const b = locate(STEPS[at].target);
    setBox(b);
    const el = cardRef.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!b) {
      setCard({ top: Math.max(12, (vh - h) / 2), left: (vw - w) / 2 });
      return;
    }
    let top = b.top + b.height + GAP;
    if (top + h > vh - 12) top = b.top - h - GAP; // no room below: go above
    if (top < 12) top = Math.max(12, (vh - h) / 2); // nor above: centre it
    const left = Math.max(12, Math.min(vw - w - 12, b.left + b.width / 2 - w / 2));
    setCard({ top, left });
  }, [at]);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const again = () => place();
    window.addEventListener('resize', again);
    window.addEventListener('scroll', again, true);
    const settle = setTimeout(place, 350); // after the navbar's own transitions
    return () => {
      window.removeEventListener('resize', again);
      window.removeEventListener('scroll', again, true);
      clearTimeout(settle);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    nextRef.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight') move(1);
      else if (e.key === 'ArrowLeft') move(-1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open, at, move, finish]);

  if (!open) return null;

  const step = STEPS[at];
  const Icon = step.icon;
  const last = at === STEPS.length - 1;
  const first = at === 0;

  return (
    <div className="fixed inset-0 z-[150]" role="dialog" aria-modal="true" aria-label="Tour of CineSphere">
      {/* catches clicks so the page underneath stays still during the tour */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      {/* the light: a hole in the dark, moved from one control to the next */}
      <div
        aria-hidden
        className="tour-light pointer-events-none absolute rounded-[22px]"
        style={
          box
            ? { top: box.top, left: box.left, width: box.width, height: box.height }
            : { top: '50%', left: '50%', width: 0, height: 0 }
        }
      />

      <div
        ref={cardRef}
        className={cn(
          'navbar-panel absolute w-[min(360px,calc(100vw-24px))] rounded-3xl p-5 transition-[top,left,opacity] duration-500 ease-expo',
          card ? 'opacity-100' : 'opacity-0',
        )}
        style={card ?? { top: 0, left: 0 }}
      >
        <div className="flex items-center justify-between">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-ink text-paper">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <span className="t-mono text-dim" aria-live="polite">
            {String(at + 1).padStart(2, '0')} / {String(STEPS.length).padStart(2, '0')}
          </span>
        </div>

        <div key={at} className="fade-in">
          <h2 className="t-display mt-4 text-2xl tracking-[-0.03em]">{step.title}</h2>
          <p className="mt-2 text-[14.5px] leading-relaxed text-ink/75">{step.body}</p>
        </div>

        {/* how far through */}
        <div className="mt-5 flex gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={cn('h-1 flex-1 rounded-full transition-colors duration-300', i <= at ? 'bg-ink' : 'bg-ink/12')}
            />
          ))}
        </div>

        <div className="mt-5 flex items-center gap-2">
          {!last && (
            <button
              type="button"
              onClick={finish}
              className="mr-auto text-[13px] font-medium text-dim underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              Skip tour
            </button>
          )}
          {!first && (
            <button type="button" onClick={() => move(-1)} className={cn('btn', last && 'mr-auto')}>
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back
            </button>
          )}
          <button ref={nextRef} type="button" onClick={() => (last ? finish() : move(1))} className="btn-solid">
            {last ? (
              <>
                Start exploring <Check className="h-4 w-4" aria-hidden />
              </>
            ) : (
              <>
                {first ? 'Show me around' : 'Next'} <ArrowRight className="h-4 w-4" aria-hidden />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
