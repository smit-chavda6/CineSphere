'use client';

import { LayoutGrid } from 'lucide-react';
import { Go } from './nav';
import { STATION_ICON } from './icons';
import { STATIONS, type StationId } from './stations';
import { cn } from '@/lib/utils';

const MOBILE: StationId[] = ['tonight', 'archive', 'foryou', 'shelf'];

/**
 * Bottom tab bar for phones. From tablet width up, the navbar at the top holds everything.
 */
export function DockNav({
  station,
  overview,
  hidden,
}: {
  station: StationId | null;
  overview: boolean;
  hidden: boolean;
}) {
  return (
    <nav
      aria-label="Screens"
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 transition duration-300 md:hidden',
        hidden && 'translate-y-24 opacity-0',
      )}
    >
      {/* Phone tab bar */}
      <ul data-tour="tabs" className="hud pointer-events-auto grid w-full max-w-md grid-cols-5 rounded-2xl p-1.5 md:hidden">
        {MOBILE.map((id) => {
          const s = STATIONS.find((x) => x.id === id)!;
          const Icon = STATION_ICON[id];
          const on = !overview && station === id;
          return (
            <li key={id}>
              <Go
                href={s.path}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition',
                  on ? 'bg-ink/10 text-accent' : 'text-dim',
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
                {s.name}
              </Go>
            </li>
          );
        })}
        <li data-tour="tabs-tools">
          <Go
            href="/recommend"
            aria-current={overview ? 'page' : undefined}
            className={cn(
              'flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition',
              overview ? 'bg-ink/10 text-accent' : 'text-dim',
            )}
          >
            <LayoutGrid className="h-5 w-5" aria-hidden />
            Tools
          </Go>
        </li>
      </ul>
    </nav>
  );
}
