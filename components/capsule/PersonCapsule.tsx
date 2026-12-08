'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, BellPlus, BellRing } from 'lucide-react';
import { useLibrary } from '@/store/library';
import { personQuery } from '@/lib/queries';
import { Go } from '@/components/shell/nav';
import { ErrorNote, Pic, Seg } from '@/components/ui/kit';
import { PosterReel, PosterTile } from '@/components/ui/Poster';
import { BorderBeam } from '@/components/ui/border-beam';
import { Cells, Chapters, PageSkeleton, Sec, SectionBar, useSections } from './parts';
import { cn, formatDate, yearOf } from '@/lib/utils';
import type { MovieSummary } from '@/types/tmdb';

type Chapter = 'start' | 'known' | 'films' | 'bio';
type Credit = MovieSummary & { role: 'Acting' | 'Directing' | 'Writing'; detail: string };
type Role = 'All' | 'Acting' | 'Directing' | 'Writing';

export function PersonCapsule({ id, onName }: { id: number; onName: (label: string) => void }) {
  const q = useQuery(personQuery(id));
  const p = q.data;
  const { scroller, section, jump } = useSections<Chapter>('start', Boolean(q.data), id);
  const followed = useLibrary((s) => s.following.some((f) => f.id === id));
  const toggleFollow = useLibrary((s) => s.toggleFollow);

  useEffect(() => {
    if (p) onName(p.name);
  }, [p, onName]);

  const { credits, unique, startHere, knownFor } = useMemo(() => {
    const cast = p?.movie_credits?.cast ?? [];
    const crew = p?.movie_credits?.crew ?? [];
    const credits: Credit[] = [
      ...cast.map((c) => ({ ...c, role: 'Acting' as const, detail: c.character })),
      ...crew
        .filter((c) => c.department === 'Directing' || c.department === 'Writing')
        .map((c) => ({ ...c, role: c.department as 'Directing' | 'Writing', detail: c.job })),
    ];
    const unique = Array.from(
      new Map([...cast, ...crew].map((m) => [m.id, m as MovieSummary])).values(),
    );
    return {
      credits,
      unique,
      startHere: unique
        .filter((m) => m.vote_count >= 300)
        .sort((a, b) => b.vote_average - a.vote_average)
        .slice(0, 5),
      knownFor: unique
        .slice()
        .sort((a, b) => b.vote_count - a.vote_count)
        .slice(0, 18),
    };
  }, [p]);

  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !p) {
    return (
      <div className="grid h-full place-items-center p-8">
        <ErrorNote error={q.error} onRetry={() => q.refetch()} className="max-w-xl" />
      </div>
    );
  }

  const age = p.birthday
    ? Math.floor(
        ((p.deathday ? new Date(p.deathday) : new Date()).getTime() - new Date(p.birthday).getTime()) /
          (365.25 * 24 * 3600 * 1000),
      )
    : null;
  const facts: [string, string][] = [
    ['Born', p.birthday ? `${formatDate(p.birthday)}${age !== null && !p.deathday ? ` · ${age}` : ''}` : '—'],
    ...(p.deathday ? ([['Died', `${formatDate(p.deathday)}${age !== null ? ` · aged ${age}` : ''}`]] as [string, string][]) : []),
    ...(p.place_of_birth ? ([['From', p.place_of_birth]] as [string, string][]) : []),
    ['Known for', p.known_for_department],
  ];
  const years = unique.map((m) => yearOf(m.release_date)).filter((y): y is number => Boolean(y));
  const span = years.length ? `${Math.min(...years)} – ${Math.max(...years)}` : null;

  return (
    <div ref={scroller} className="h-full overflow-y-auto overflow-x-hidden overscroll-contain">
      {/* ------------------------------------------------ Portrait and name */}
      <header className="relative">
        {/* the portrait again, huge and out of focus, as the room's light */}
        <div className="absolute inset-x-0 top-0 h-[min(80vh,760px)] overflow-hidden" aria-hidden>
          <div className="absolute inset-0 scale-125 opacity-30 blur-3xl saturate-50">
            <Pic path={p.profile_path} kind="profile" alt="" sizes="400px" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-paper via-paper/60 to-paper/20" />
        </div>

        <div className="relative mx-auto grid max-w-[1400px] gap-8 px-5 pb-8 pt-28 sm:px-8 lg:grid-cols-[minmax(240px,340px)_minmax(0,1fr)] lg:items-end lg:gap-14 lg:px-12 lg:pt-32">
          <figure className="group relative mx-auto w-52 overflow-hidden rounded-3xl ring-1 ring-line shadow-[0_40px_80px_-30px_rgba(0,0,0,0.95)] sm:w-60 lg:mx-0 lg:w-full">
            <div className="relative aspect-[3/4]">
              <Pic
                path={p.profile_path}
                kind="profile"
                alt={`Photo of ${p.name}`}
                sizes="340px"
                priority
                title={p.name}
                className="grayscale transition duration-700 ease-expo group-hover:scale-105 group-hover:grayscale-0"
              />
            </div>
            <BorderBeam size={120} duration={9} colorFrom="#ffffff" colorTo="#6e6e74" borderWidth={1.5} />
          </figure>

          <div className="min-w-0">
            <p className="t-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-dim">
              <span className="text-ink">{p.known_for_department}</span>
              <span>{unique.length} films</span>
              {span && <span>{span}</span>}
            </p>
            <h1 className="t-display mt-4 text-balance text-[clamp(2.6rem,6.4vw,6rem)] leading-[0.95] tracking-[-0.04em]">
              {p.name}
            </h1>
            {p.biography && (
              <p className="mt-5 line-clamp-3 max-w-2xl text-[clamp(1rem,1.4vw,1.15rem)] leading-relaxed text-ink/70">
                {p.biography}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-pressed={followed}
                onClick={() =>
                  toggleFollow({
                    id: p.id,
                    name: p.name,
                    profile_path: p.profile_path,
                    department: p.known_for_department,
                  })
                }
                className={cn(followed ? 'btn btn-on' : 'btn-solid')}
              >
                {followed ? <BellRing className="h-4 w-4" aria-hidden /> : <BellPlus className="h-4 w-4" aria-hidden />}
                {followed ? 'Following' : 'Follow'}
              </button>
              <span className="text-[13px] text-dim">
                {followed ? 'Their upcoming films show on your Calendar.' : 'Get their upcoming films on your Calendar.'}
              </span>
            </div>
            {p.biography && (
              <button
                type="button"
                onClick={() => jump('bio')}
                className="group mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-dim transition-colors hover:text-ink"
              >
                <span className="border-b border-line pb-0.5 transition-colors group-hover:border-ink">Read the biography</span>
                <ArrowUpRight className="h-3.5 w-3.5 rotate-90" aria-hidden />
              </button>
            )}
            <Cells items={facts} className={cn('mt-7 max-w-3xl', facts.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4')} />
          </div>
        </div>
      </header>

      {/* ------------------------------------------------ Section bar */}
      <SectionBar>
        <Chapters
        value={section}
        onChange={jump}
        options={[
          { value: 'start', label: 'Start here' },
          { value: 'known', label: 'Known for' },
          { value: 'films', label: 'Filmography', count: unique.length },
          { value: 'bio', label: 'Biography' },
        ]}
      />
      </SectionBar>

      <div className="mx-auto max-w-[1400px] space-y-20 px-5 pb-24 pt-6 sm:px-8 lg:px-12">
        <Sec id="start" label="Start here" title="The quickest way in" aside="five best-rated">
          {startHere.length ? (
            <ol className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
              {startHere.map((m, i) => (
                <li key={m.id}>
                  <PosterTile movie={m} rank={i + 1} priority />
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-dim">Not enough rated films yet — try the filmography.</p>
          )}
        </Sec>

        <Sec id="known" label="Known for" title="The ones everyone saw">
          <PosterReel movies={knownFor} />
        </Sec>

        <Sec id="films" label="Filmography" title="Every credit">
          <Filmography credits={credits} />
        </Sec>

        <Sec id="bio" label="Biography" title="The story so far">
          {p.biography ? (
            <p className="max-w-3xl whitespace-pre-line text-[17px] leading-relaxed text-ink/85 first-letter:float-left first-letter:mr-3 first-letter:font-[family-name:var(--font-display)] first-letter:text-6xl first-letter:font-semibold first-letter:leading-[0.85]">
              {p.biography}
            </p>
          ) : (
            <p className="text-dim">No biography has been written yet.</p>
          )}
        </Sec>
      </div>
    </div>
  );
}

function Filmography({ credits }: { credits: Credit[] }) {
  const [role, setRole] = useState<Role>('All');
  const [sort, setSort] = useState<'year' | 'popularity'>('year');
  const roles = (['All', 'Acting', 'Directing', 'Writing'] as Role[]).filter(
    (r) => r === 'All' || credits.some((c) => c.role === r),
  );

  const rows = useMemo(() => {
    const merged = new Map<number, Credit & { details: string[] }>();
    for (const c of credits.filter((c) => role === 'All' || c.role === role)) {
      const cur = merged.get(c.id);
      if (cur) cur.details.push(c.detail || c.role);
      else merged.set(c.id, { ...c, details: [c.detail || c.role] });
    }
    return Array.from(merged.values()).sort((a, b) =>
      sort === 'year'
        ? (b.release_date || '9999').localeCompare(a.release_date || '9999')
        : b.popularity - a.popularity,
    );
  }, [credits, role, sort]);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Seg
          label="Filter by role"
          value={role}
          onChange={setRole}
          options={roles.map((r) => ({ value: r, label: r }))}
        />
        <Seg
          label="Sort filmography"
          value={sort}
          onChange={setSort}
          options={[
            { value: 'year', label: 'By year' },
            { value: 'popularity', label: 'By popularity' },
          ]}
        />
        <span className="t-mono ml-auto text-dim">{rows.length} credits</span>
      </div>
      <ul className="overflow-hidden rounded-2xl border border-line">
        {rows.map((c) => (
          <li key={c.id}>
            <Go
              href={`/movie/${c.id}`}
              className="group grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-4 border-b border-line bg-island px-4 py-3 transition-colors last:border-0 hover:bg-island-2 sm:grid-cols-[4rem_1fr_1fr_auto] sm:px-5"
            >
              <span className="font-mono text-[13px] tabular-nums text-dim group-hover:text-ink">
                {yearOf(c.release_date) ?? 'TBA'}
              </span>
              <span className="truncate text-[16px] font-medium transition-transform duration-300 ease-expo group-hover:translate-x-1.5">
                {c.title}
              </span>
              <span className="t-place hidden truncate text-[16px] text-dim sm:block">
                {c.details.filter(Boolean).join(' · ')}
              </span>
              <span className="flex items-center gap-2 font-mono text-[12px] tabular-nums text-dim">
                {c.vote_count > 0 && `★ ${c.vote_average.toFixed(1)}`}
                <ArrowUpRight
                  className="h-3.5 w-3.5 opacity-0 transition group-hover:opacity-100"
                  aria-hidden
                />
              </span>
            </Go>
          </li>
        ))}
      </ul>
    </>
  );
}
