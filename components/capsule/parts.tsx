'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Shared tab strip for capsule chapters. Number keys jump between them. */
export function Chapters<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest('input,textarea,select')) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= options.length) {
        onChange(options[n - 1].value);
        return;
      }
      // Left and right step through the chapters.
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey) {
        const i = options.findIndex((o) => o.value === value);
        const next = options[i + (e.key === 'ArrowRight' ? 1 : -1)];
        if (next) {
          e.preventDefault();
          onChange(next.value);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [options, onChange, value]);

  return (
    <div
      role="tablist"
      aria-label="Chapters"
      className="no-scrollbar inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full border border-line bg-ink/[0.04] p-1"
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'relative min-h-[36px] shrink-0 rounded-full px-3.5 text-[13px] font-medium transition',
            value === o.value ? 'bg-ink text-paper' : 'text-dim hover:bg-ink/[0.07] hover:text-ink',
          )}
        >
          <span className={cn('mr-1.5 font-mono text-[11px]', value === o.value ? 'text-paper/50' : 'text-accent')}>
            {i + 1}
          </span>
          {o.label}
          {o.count !== undefined && <span className="ml-1.5 opacity-60">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Two-column capsule body: a fixed side column and a main column whose last child scrolls. */
export function CapsuleLayout({
  backdrop,
  side,
  children,
}: {
  backdrop?: ReactNode;
  side: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative h-full">
      {backdrop && (
        <div
          className="absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_75%_15%,#000_0%,#000_30%,transparent_78%)]"
          aria-hidden
        >
          {backdrop}
        </div>
      )}
      <div className="fade-top relative mx-auto h-full max-w-[1480px] overflow-y-auto px-5 pb-12 pt-24 sm:px-8 lg:grid lg:grid-cols-[minmax(210px,290px)_minmax(0,1fr)] lg:gap-12 lg:overflow-hidden lg:px-12 lg:pb-10">
        <aside className="no-scrollbar lg:min-h-0 lg:overflow-y-auto lg:pb-2">{side}</aside>
        <div className="mt-6 min-w-0 lg:mt-0 lg:flex lg:min-h-0 lg:flex-col">{children}</div>
      </div>
    </div>
  );
}

export function CapsuleSkeleton() {
  return (
    <CapsuleLayout side={<div className="skeleton mx-auto aspect-[2/3] w-44 lg:w-full" />}>
      <div role="status" aria-label="Loading" className="space-y-4">
        <div className="skeleton h-4 w-56" />
        <div className="skeleton h-[clamp(3rem,6vw,5rem)] w-4/5" />
        <div className="skeleton h-6 w-2/5" />
        <div className="skeleton h-40 w-full max-w-3xl" />
      </div>
    </CapsuleLayout>
  );
}

/**
 * A capsule as one scrolling page: which section is on screen, and a way to jump to one.
 * Mark each section with <Sec id="…">; put `scroller` on the element that scrolls.
 */
export function useSections<T extends string>(first: T, ready: boolean, key: unknown) {
  const scroller = useRef<HTMLDivElement>(null);
  const [section, setSection] = useState<T>(first);
  const jump = useCallback((s: T) => {
    setSection(s);
    scroller.current?.querySelector(`[data-sec="${s}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);
  useEffect(() => {
    const root = scroller.current;
    if (!root || !ready) return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).pop();
        const id = hit?.target.getAttribute('data-sec') as T | null;
        if (id) setSection(id);
      },
      { root, rootMargin: '-25% 0px -65% 0px' },
    );
    root.querySelectorAll('[data-sec]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ready, key]);
  return { scroller, section, jump };
}

/** One section of a capsule page: a small label, a title, a hairline, and the content. */
export function Sec({
  id,
  label,
  title,
  aside,
  children,
}: {
  id: string;
  label: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section data-sec={id} className="scroll-mt-44" aria-label={title}>
      <div className="mb-7 flex items-end gap-4">
        <div>
          <p className="t-mono text-dim">{label}</p>
          <h2 className="t-display mt-2 text-[clamp(1.7rem,3vw,2.6rem)]">{title}</h2>
        </div>
        <span className="mb-2.5 h-px flex-1 bg-line" aria-hidden />
        {aside && <span className="t-mono mb-1 text-dim">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** A grid of small labelled cells (facts, stats). */
export function Cells({ items, className }: { items: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={cn('grid gap-px overflow-hidden rounded-2xl border border-line bg-line', className)}>
      {items.map(([k, v]) => (
        <div key={k} className="bg-island p-4">
          <dt className="t-mono text-dim">{k}</dt>
          <dd className="mt-1.5 min-w-0 text-[15px]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Loading state for the one-page capsules. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto max-w-[1400px] space-y-5 px-5 pt-[22vh] sm:px-8 lg:px-12">
      <div className="skeleton h-3 w-48" />
      <div className="skeleton h-[clamp(3rem,7vw,6rem)] w-3/5" />
      <div className="skeleton h-5 w-2/5" />
      <div className="skeleton h-48 w-full max-w-3xl" />
    </div>
  );
}

/**
 * The section tabs of a capsule page. They stick to the top while the page scrolls, and
 * once stuck a blurred band slides in behind them (and behind the back/close buttons), so
 * the page never shows through the tabs.
 * Must be a direct child of the element that scrolls.
 */
export function SectionBar({ children }: { children: ReactNode }) {
  const mark = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = mark.current;
    const root = el?.parentElement;
    if (!el || !root) return;
    const io = new IntersectionObserver(
      ([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 200),
      { root, rootMargin: '-80px 0px 0px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div ref={mark} aria-hidden />
      {/* Full width and 68–76px taller than the tabs: that extra height sits under the header. */}
      <div className="pointer-events-none sticky top-0 z-20 -mt-[68px] pt-[68px] sm:-mt-[76px] sm:pt-[76px]">
        <span
          aria-hidden
          className={cn(
            'absolute inset-0 border-b border-line bg-paper/75 backdrop-blur-2xl transition-opacity duration-300',
            stuck ? 'opacity-100' : 'opacity-0',
          )}
        />
        <div className="relative mx-auto max-w-[1400px] px-5 py-3 sm:px-8 lg:px-12">
          <div className="pointer-events-auto inline-block max-w-full">{children}</div>
        </div>
      </div>
    </>
  );
}
