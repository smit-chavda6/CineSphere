'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';

const KEY = 'cinesphere-intro';
const RUN = 2000; // ms the count takes
const FAN = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
const LINES = ['Rolling film', 'Setting the lights', 'Opening the doors'];

/**
 * First-visit loader, built from the same pieces as the home screen so one becomes the
 * other: the dot-field backdrop, the centred headline type with its silver second half,
 * a glass capsule like the navbar (here it is the progress bar), and the arc of poster
 * cards, empty for now, in the place the real posters will take.
 * When the count reaches 100 it blurs away and the home screen is already underneath.
 *
 * Shown once per browser session, never with reduced motion. The cover is in the server
 * HTML (id="intro") so the page never flashes before it; the boot script in
 * app/layout.tsx hides it on repeat visits.
 */
export function Intro() {
  const [show, setShow] = useState(true);
  const [pct, setPct] = useState(0);

  useEffect(() => {
    let skip = false;
    try {
      skip =
        Boolean(sessionStorage.getItem(KEY)) ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      /* storage blocked: still show once */
    }
    if (skip) {
      setShow(false);
      return;
    }

    // Timers, not animation frames: they keep running in a background tab.
    const began = Date.now();
    const tick = setInterval(() => {
      const t = Math.min(1, (Date.now() - began) / RUN);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setPct(Math.round(eased * 100));
      if (t >= 1) clearInterval(tick);
    }, 30);
    const done = setTimeout(() => {
      try {
        sessionStorage.setItem(KEY, '1');
      } catch {
        /* ignore */
      }
      setShow(false);
    }, RUN + 350);
    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
  }, []);

  const line = LINES[Math.min(LINES.length - 1, Math.floor(pct / 34))];

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          id="intro"
          role="status"
          aria-label="Loading CineSphere"
          className="intro fixed inset-0 z-[200] overflow-hidden bg-[#050505] text-[#f5f5f3]"
          exit={{ opacity: 0, scale: 1.04, filter: 'blur(14px)', transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] } }}
        >
          {/* the site's backdrop: key light, dot field, grain, vignette */}
          <span className="intro-key absolute inset-0" aria-hidden />
          <span className="intro-dots absolute inset-0" aria-hidden />
          <span className="backdrop-grain" aria-hidden />
          <span className="intro-vignette absolute inset-0" aria-hidden />

          <div className="relative mx-auto flex h-full max-w-6xl flex-col items-center px-5 pt-[20vh] text-center">
            {/* opening line, as on the home screen */}
            <p className="intro-fade flex items-center gap-4 font-mono text-[10.5px] uppercase tracking-[0.22em] text-[#9c9ca1]">
              <span className="h-px w-10 bg-gradient-to-r from-transparent to-white/40" aria-hidden />
              <span>
                <span className="text-[#f5f5f3]">{line}</span>
                <span className="mx-2 text-white/30">/</span>
                <span className="tabular-nums">{String(pct).padStart(3, '0')}</span>
              </span>
              <span className="h-px w-10 bg-gradient-to-l from-transparent to-white/40" aria-hidden />
            </p>

            {/* the name, in the headline's type */}
            <p className="intro-word mt-7 overflow-hidden" aria-hidden>
              <span className="intro-rise block">
                Cine<span className="intro-silver">Sphere</span>
              </span>
            </p>
            <p className="intro-fade mt-5 max-w-md text-[clamp(1rem,1.5vw,1.15rem)] text-[#9c9ca1]">
              A film for every mood, from 1900 to next month.
            </p>

            {/* the capsule: the navbar's glass, used as the progress bar */}
            <div className="intro-fade mt-9 w-full max-w-md">
              <div className="intro-capsule relative flex h-14 items-center gap-3 overflow-hidden rounded-full pl-2 pr-5">
                <span className="intro-fill absolute inset-y-0 left-0" style={{ width: `${pct}%` }} aria-hidden />
                <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#f5f5f3]" aria-hidden>
                  <span className="intro-mark relative block h-full w-full">
                    <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[#050505]" />
                    <span className="absolute right-[9px] top-[9px] h-1.5 w-1.5 rounded-full bg-[#050505]" />
                  </span>
                </span>
                <span className="relative text-[14px] text-[#c9c9ce]">Getting this week’s films</span>
                <span className="relative ml-auto font-mono text-[12px] tabular-nums text-[#f5f5f3]">{pct}%</span>
              </div>
            </div>
          </div>

          {/* the arc of posters, still empty, where the real one will be */}
          <div className="intro-arc pointer-events-none absolute inset-x-0 bottom-0" aria-hidden>
            {FAN.map((k) => (
              <span
                key={k}
                className="intro-card"
                style={{ '--k': k, '--kk': k * k, '--z': 10 - Math.abs(k), animationDelay: `${0.25 + Math.abs(k) * 0.07}s` } as CSSProperties}
              />
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
