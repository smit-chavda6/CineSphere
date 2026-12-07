'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const GROUPS: { title: string; keys: [string, string[]][] }[] = [
  {
    title: 'Anywhere',
    keys: [
      ['Search films, people and franchises', ['/', 'Ctrl K']],
      ['Open or close all tools', ['M']],
      ['Previous or next screen', ['Shift ←', 'Shift →']],
      ['Close a film, the tools or this panel', ['Esc']],
      ['Let go of a text box or dropdown', ['Esc']],
      ['Show these shortcuts', ['?']],
    ],
  },
  {
    title: 'Home',
    keys: [
      ['Previous or next film', ['←', '→']],
      ['Previous or next list', ['↑', '↓']],
      ['Open the featured film', ['Enter']],
    ],
  },
  {
    title: 'Film, person or franchise',
    keys: [
      ['Jump to a section', ['1', '2', '3', '4', '5']],
      ['Previous or next section', ['←', '→']],
      ['Step back to the previous film', ['Backspace']],
    ],
  },
  {
    title: 'Swipe',
    keys: [
      ['Skip · like · save · seen', ['←', '→', '↑', '↓']],
      ['Undo the last swipe', ['Backspace']],
    ],
  },
];

/** The keyboard shortcuts, grouped by where they work. */
export function KeysHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) close.current?.focus();
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fade-in absolute inset-0 z-[85] grid place-items-center bg-black/70 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        onClick={(e) => e.stopPropagation()}
        className="navbar-panel room-in max-h-[86vh] w-full max-w-4xl overflow-y-auto rounded-[2rem] p-5 sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="t-mono flex items-center gap-2.5 text-[10.5px] tracking-[0.22em] text-dim">
              <span className="text-ink">Keyboard</span>
              <span className="h-px w-6 bg-ink/30" aria-hidden />
              everything without the mouse
            </p>
            <h2 className="t-display mt-3 text-[clamp(1.8rem,3.4vw,2.8rem)] tracking-[-0.04em]">Shortcuts</h2>
          </div>
          <button
            ref={close}
            type="button"
            onClick={onClose}
            className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-ink/[0.03] px-3.5 text-[13px] font-medium transition hover:border-ink/25 hover:bg-ink/[0.08]"
            aria-label="Close shortcuts"
          >
            <X className="h-4 w-4" aria-hidden /> Close
            <kbd className="rounded-md border border-line px-1.5 font-mono text-[10px] text-dim">Esc</kbd>
          </button>
        </div>

        <div className="mt-7 grid gap-4 md:grid-cols-2">
          {GROUPS.map((g, i) => (
            <section
              key={g.title}
              aria-label={g.title}
              className={
                i === 0
                  ? 'rounded-2xl border border-line bg-ink/[0.02] p-4 sm:p-5 md:row-span-3'
                  : 'rounded-2xl border border-line bg-ink/[0.02] p-4 sm:p-5'
              }
            >
              <h3 className="t-mono text-dim">{g.title}</h3>
              <dl className="mt-2 divide-y divide-line">
                {g.keys.map(([what, keys]) => (
                  <div key={what} className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-[14px] text-ink/90">{what}</dt>
                    <dd className="flex shrink-0 flex-wrap justify-end gap-1">
                      {keys.map((k) => (
                        <kbd key={k} className="key">
                          {k}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
