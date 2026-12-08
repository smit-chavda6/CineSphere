'use client';

import { useCallback, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { useUi } from '@/store/ui';
import { Go, go, type EntityKind } from '@/components/shell/nav';
import type { TrailStop } from '@/components/shell/Stage';
import { FilmCapsule } from './FilmCapsule';
import { PersonCapsule } from './PersonCapsule';
import { CollectionCapsule } from './CollectionCapsule';
import { TvCapsule } from './TvCapsule';
import { cn } from '@/lib/utils';
import { entityPath } from '@/lib/slug';

interface Props {
  kind: EntityKind;
  id: number;
  trail: TrailStop[];
  onName: (href: string, label: string) => void;
  onClose: () => void;
  reduced: boolean;
}

/**
 * The projection room. A film, person or franchise rises over the current screen. Walking from film to person to film leaves a
 * trail along the top that you can step back along.
 */
export function Capsule({ kind, id, trail, onName, onClose, reduced }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const openSearch = useUi((s) => s.openSearch);
  const href = `/${kind}/${id}`;
  const name = useCallback(
    (label: string) => {
      onName(href, label);
      // Now that the name is known, put it in the address: /movie/27205 -> /movie/27205-inception-2010.
      // Only while this page is still the one in the address, and without adding a history entry.
      const want = entityPath(kind, id, label);
      const here = window.location.pathname;
      if (here !== want && new RegExp(`^/${kind}/${id}(-[^/]*)?/?$`).test(here))
        window.history.replaceState(window.history.state, '', want + window.location.search + window.location.hash);
    },
    [href, onName, kind, id],
  );

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, [href]);

  const previous = trail.length > 1 ? trail[trail.length - 2] : null;

  // Backspace steps back along the trail (or closes from the first stop).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Backspace' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        e.target instanceof Element &&
        e.target.closest('input,textarea,select,[contenteditable]')
      )
        return;
      if (useUi.getState().searchOpen) return;
      e.preventDefault();
      if (previous) go(previous.href);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previous, onClose]);

  return (
    <motion.div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={trail[trail.length - 1]?.label ?? 'Details'}
      tabIndex={-1}
      className="stage absolute inset-0 z-50 text-ink outline-hidden"
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 24 }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.22 } }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      <div key={href} className="fade-in absolute inset-0">
        {kind === 'movie' ? (
          <FilmCapsule id={id} onName={name} />
        ) : kind === 'person' ? (
          <PersonCapsule id={id} onName={name} />
        ) : kind === 'tv' ? (
          <TvCapsule id={id} onName={name} />
        ) : (
          <CollectionCapsule id={id} onName={name} />
        )}
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center gap-2 p-3 sm:p-4">
        {previous ? (
          <Go
            href={previous.href}
            className="hud pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full transition hover:bg-ink hover:text-paper"
            aria-label={`Back to ${previous.label}`}
            title={`Back to ${previous.label}`}
          >
            <ArrowLeft className="h-4 w-4" />
          </Go>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="hud pointer-events-auto grid h-11 w-11 shrink-0 place-items-center rounded-full transition hover:bg-ink hover:text-paper"
            aria-label="Back"
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        <nav
          aria-label="Trail"
          className="hud pointer-events-auto hidden h-11 min-w-0 items-center gap-1.5 overflow-hidden rounded-full px-4 text-[13px] md:flex"
        >
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 text-dim transition hover:text-accent"
          >
            Back to browsing
          </button>
          {trail.map((s, i) => {
            const last = i === trail.length - 1;
            return (
              <span key={s.href} className="flex min-w-0 items-center gap-1">
                <span className="text-dim/60" aria-hidden>
                  /
                </span>
                {last ? (
                  <span className="max-w-[18rem] truncate font-medium text-ink" aria-current="page">
                    {s.label}
                  </span>
                ) : (
                  <Go
                    href={s.href}
                    className={cn(
                      'max-w-[10rem] truncate text-dim transition hover:text-accent',
                      trail.length > 4 && i < trail.length - 3 && 'hidden xl:inline',
                    )}
                  >
                    {s.label}
                  </Go>
                )}
              </span>
            );
          })}
        </nav>
        <div className="pointer-events-auto ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => openSearch()}
            className="hud grid h-11 w-11 place-items-center rounded-full transition hover:bg-ink hover:text-paper"
            aria-label="Search"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="hud flex h-11 items-center gap-2 rounded-full px-4 text-[13px] font-medium transition hover:bg-ink hover:text-paper"
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Close</span>
            <kbd className="hidden rounded-md border border-current px-1 font-mono text-[10px] opacity-60 sm:inline">
              Esc
            </kbd>
          </button>
        </div>
      </header>
    </motion.div>
  );
}
