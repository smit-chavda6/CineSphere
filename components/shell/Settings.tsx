'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Compass, Moon, Settings2, Sun } from 'lucide-react';
import { REGIONS, regionName } from '@/config/regions';
import { FOCUS_OPTIONS, type Focus } from '@/lib/focus';
import { useLibrary } from '@/store/library';
import { useUi } from '@/store/ui';
import { Pic } from '@/components/ui/kit';
import { useProviders } from '@/lib/hooks';
import { Credit } from './Credit';
import { cn } from '@/lib/utils';

/**
 * Region, which films to suggest, your streaming services, hover trailers and the theme,
 * gathered behind one button.
 */
export function Settings() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const region = useLibrary((s) => s.region);
  const setRegion = useLibrary((s) => s.setRegion);
  const focus = useUi((s) => s.focus);
  const setFocus = useUi((s) => s.setFocus);
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const services = useUi((s) => s.services);
  const onlyMine = useUi((s) => s.onlyMine);
  const toggleService = useUi((s) => s.toggleService);
  const setOnlyMine = useUi((s) => s.setOnlyMine);
  const trailers = useUi((s) => s.trailers);
  const setTrailers = useUi((s) => s.setTrailers);
  const startTour = useUi((s) => s.startTour);
  const qc = useQueryClient();
  const filtering = onlyMine && services.length > 0;
  // Lists already on screen were fetched under the old setting: ask for them again.
  const refresh = () => void qc.invalidateQueries();

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', key, true);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Settings: region, films, services and theme"
        data-tour="settings"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-ink/[0.03] px-3 text-[13px] font-medium transition hover:border-ink/25 hover:bg-ink/[0.07]',
          open && 'bg-ink text-paper',
        )}
      >
        <Settings2 className="h-4 w-4" aria-hidden />
        <span>{region}</span>
        {filtering && (
          <span
            className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 font-mono text-[10px] text-on-accent"
            title="Showing only films on your services"
          >
            {services.length}
          </span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Settings"
          className="navbar-panel fade-in absolute right-0 top-[calc(100%+12px)] z-40 max-h-[calc(100vh-7rem)] w-[min(21rem,calc(100vw-1.5rem))] space-y-5 overflow-y-auto rounded-3xl p-4"
        >
          <label className="block">
            <span className="t-mono text-dim">Your region</span>
            <select className="field" value={region} onChange={(e) => setRegion(e.target.value)}>
              {REGIONS.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend className="t-mono text-dim">Films to suggest</legend>
            <div className="mt-2 grid gap-1.5">
              {FOCUS_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={focus === o.value}
                  onClick={() => setFocus(o.value as Focus)}
                  className={cn('btn btn-sm !justify-start', focus === o.value && 'btn-on')}
                >
                  {o.label(regionName(region))}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <p className="t-mono text-dim">Theme</p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={theme === 'day'}
                onClick={() => setTheme('day')}
                className={cn('btn btn-sm', theme === 'day' && 'btn-on')}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden /> Light
              </button>
              <button
                type="button"
                aria-pressed={theme === 'night'}
                onClick={() => setTheme('night')}
                className={cn('btn btn-sm', theme === 'night' && 'btn-on')}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden /> Dark
              </button>
            </div>
          </div>
          <fieldset>
            <legend className="t-mono text-dim">My streaming services</legend>
            <ServiceList region={region} services={services} onToggle={(id) => {
              toggleService(id);
              refresh();
            }} />
            <Switch
              label="Only show films on these"
              hint={services.length ? 'Applies to Discover, Moods, For You and the other tools.' : 'Pick at least one service first.'}
              on={filtering}
              disabled={!services.length}
              onChange={(v) => {
                setOnlyMine(v);
                refresh();
              }}
            />
          </fieldset>
          <Switch
            label="Play trailers on hover"
            hint="A muted trailer after the pointer rests on a poster."
            on={trailers}
            onChange={setTrailers}
          />
          <button
            type="button"
            className="btn btn-sm w-full"
            onClick={() => {
              setOpen(false);
              startTour();
            }}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden /> Take the tour again
          </button>
          <Credit className="border-t border-line pt-3 text-center" />
        </div>
      )}
    </div>
  );
}

/** A labelled on/off switch. */
function Switch({
  label,
  hint,
  on,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="mt-3 flex w-full items-center gap-3 text-left disabled:opacity-45"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-[12px] leading-snug text-dim">{hint}</span>}
      </span>
      <span
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full border transition-colors duration-300',
          on ? 'border-transparent bg-ink' : 'border-line bg-ink/[0.06]',
        )}
      >
        <span
          className={cn(
            'absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full transition-all duration-300 ease-expo',
            on ? 'left-[22px] bg-paper' : 'left-1 bg-dim',
          )}
        />
      </span>
    </button>
  );
}

/**
 * The services offered in a region. Its own component so the list is only requested while
 * Settings is open: asked for on every page, it would fill the cache before Discover (which
 * shows the same list in its filters) has hydrated, and Discover's server HTML would not match.
 */
function ServiceList({
  region,
  services,
  onToggle,
}: {
  region: string;
  services: number[];
  onToggle: (id: number) => void;
}) {
  const providers = useProviders(region);
  const offered = (providers.data?.results ?? [])
    .slice()
    .sort(
      (a, b) =>
        (a.display_priorities?.[region] ?? a.display_priority) - (b.display_priorities?.[region] ?? b.display_priority),
    )
    .slice(0, 12);

  if (providers.isLoading) return <div className="skeleton mt-2 h-[88px] rounded-xl" />;
  if (offered.length === 0)
    return <p className="mt-2 text-[13px] text-dim">No services are listed for {regionName(region)}.</p>;
  return (
    <ul className="mt-2 grid grid-cols-6 gap-1.5">
      {offered.map((p) => {
        const on = services.includes(p.provider_id);
        return (
          <li key={p.provider_id}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={p.provider_name}
              title={p.provider_name}
              onClick={() => onToggle(p.provider_id)}
              className={cn(
                'relative block aspect-square w-full overflow-hidden rounded-xl ring-1 transition duration-200',
                on ? 'ring-2 ring-ink' : 'opacity-45 ring-line hover:opacity-100',
              )}
            >
              <Pic path={p.logo_path} kind="logo" alt="" sizes="48px" title={p.provider_name} />
              {on && (
                <span className="absolute bottom-0.5 right-0.5 grid h-4 w-4 place-items-center rounded-full bg-ink text-paper">
                  <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden />
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
