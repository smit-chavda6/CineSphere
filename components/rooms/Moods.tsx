'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MOODS, type MoodConfig } from '@/config/moods';
import { PINNED_LANGUAGES } from '@/config/languages';
import { SORT_OPTIONS } from '@/lib/tmdb/discover';
import { api } from '@/lib/tmdb/browser';
import { parseDuration } from '@/lib/recommend/time';
import { fetchDiscover } from '@/lib/recommend/pipeline';
import { excludedIds, useLibrary } from '@/store/library';
import { go, useRoomActive } from '@/components/shell/nav';
import { Sparkles } from 'lucide-react';
import { EmptyNote, ErrorNote, GridSkeleton, Pic, Picker, Room } from '@/components/ui/kit';
import { MOOD_ICON, MoodStack, moodVars } from '@/components/ui/mood';
import { useMoodFilms } from '@/lib/mood-films';
import { PosterGrid } from '@/components/ui/Poster';
import { cn } from '@/lib/utils';
import { useFocus } from '@/lib/hooks';
import { blend, localize, pinned, type Focus } from '@/lib/focus';
import type { Keyword, MovieSummary, Paginated } from '@/types/tmdb';
import { KindSwitch, MoodSeries, type Kind } from './series-tools';

/** Resolves keyword names to TMDB ids (exact match preferred). */
async function resolveKeywords(names: string[]): Promise<number[]> {
  const ids = await Promise.all(
    names.map(async (name) => {
      try {
        const r = await api<Paginated<Keyword>>('search/keyword', { query: name });
        return (
          (r.results.find((k) => k.name.toLowerCase() === name.toLowerCase()) ?? r.results[0])
            ?.id ?? null
        );
      } catch {
        return null;
      }
    }),
  );
  return ids.filter((x): x is number => x !== null);
}

function moodParams(m: MoodConfig, minutes: number | null, lang: string): Record<string, string> {
  const p: Record<string, string> = {
    with_genres: m.withGenres.join('|'),
    'vote_average.gte': String(m.minRating),
    'vote_count.gte': String(m.minVotes),
    sort_by: SORT_OPTIONS.find((s) => s.key === m.sort)?.tmdb ?? 'popularity.desc',
  };
  if (m.withoutGenres?.length) p.without_genres = m.withoutGenres.join(',');
  if (minutes) {
    p['with_runtime.lte'] = String(minutes);
    p['with_runtime.gte'] = '40';
  }
  if (lang) {
    p.with_original_language = lang;
    p['vote_count.gte'] = String(Math.min(m.minVotes, 50));
  }
  return p;
}

const fromUrl = () => {
  if (typeof window === 'undefined') return null;
  const id = new URLSearchParams(window.location.search).get('m');
  return MOODS.some((m) => m.id === id) ? id : null;
};

export function Moods() {
  const active = useRoomActive();
  const qc = useQueryClient();
  const [moodId, setMoodId] = useState<string | null>(null);
  const [time, setTime] = useState('');
  const [lang, setLang] = useState('');
  const [kind, setKind] = useState<Kind>('film');
  const lib = useLibrary();
  const mood = MOODS.find((m) => m.id === moodId) ?? null;
  const minutes = parseDuration(time);

  // Arriving by a link such as /recommend/mood?m=scary selects that mood.
  useEffect(() => {
    const linked = active ? fromUrl() : null;
    if (linked) setMoodId(linked);
  }, [active]);

  // The chosen mood lives in the URL so it can be shared.
  useEffect(() => {
    if (active) go(`/recommend/mood${moodId ? `?m=${moodId}` : ''}`, { replace: true });
  }, [active, moodId]);

  const keywords = useQuery({
    queryKey: ['mood-keywords', mood?.id],
    enabled: Boolean(mood?.keywords?.length),
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: () => resolveKeywords(mood!.keywords!),
  });
  const base = useMemo(
    () => (mood ? moodParams(mood, minutes, lang) : null),
    [mood, minutes, lang],
  );
  const ready = Boolean(base) && (!mood?.keywords?.length || !keywords.isLoading);

  // A language picked here wins; otherwise films from the viewer's region are blended in.
  const { region, focus: chosen } = useFocus();
  const focus: Focus = base && pinned(base) ? 'world' : chosen;

  const results = useQuery({
    queryKey: ['mood-results', base, keywords.data, focus, region],
    enabled: ready && kind === 'film',
    queryFn: async () => {
      const kw = keywords.data ?? [];
      const gather = async (p: Record<string, string | number>) => {
        const [withKw, plain, plain2] = await Promise.all([
          kw.length
            ? fetchDiscover(qc, { ...p, with_keywords: kw.join('|') }).catch(() => null)
            : null,
          fetchDiscover(qc, p),
          fetchDiscover(qc, { ...p, page: 2 }).catch(() => null),
        ]);
        const merged = [...(withKw?.results ?? []), ...plain.results, ...(plain2?.results ?? [])];
        return Array.from(new Map(merged.map((m) => [m.id, m])).values());
      };
      const [world, local] = await Promise.all([
        focus === 'local' ? [] : gather(base!),
        focus === 'world' ? [] : gather(localize(base!, region, 0.1)).catch(() => []),
      ]);
      return blend(local, world, focus);
    },
  });
  const MoodIcon = (mood && MOOD_ICON[mood.id]) || Sparkles;
  const films = useMoodFilms(active, 5);
  const exclude = excludedIds(lib);
  const movies = (results.data ?? []).filter((m: MovieSummary) => !exclude.has(m.id)).slice(0, 36);

  return (
    <Room
      mark="Moods · pick a feeling"
      title="What’s the mood?"
      lede="Each mood is a recipe of genres, themes and a quality bar. Add the time you have and a language if you like."
    >
      {/* Twelve feelings, each in its own colours. */}
      <ul aria-label="Moods" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {MOODS.map((m) => {
          const on = moodId === m.id;
          const Icon = MOOD_ICON[m.id] ?? Sparkles;
          return (
            <li key={m.id} style={moodVars(m)}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setMoodId(on ? null : m.id)}
                className={cn(
                  'mood-wash group relative flex h-full min-h-[150px] w-full flex-col justify-between overflow-hidden rounded-2xl border border-line p-4 text-left transition duration-300 ease-expo hover:-translate-y-1',
                  on ? 'mood-ring' : mood && 'opacity-60 hover:opacity-100',
                )}
              >
                <span className="flex items-center justify-between">
                  <span
                    className={cn(
                      'grid h-10 w-10 place-items-center rounded-xl transition',
                      on ? 'mood-solid' : 'bg-ink/[0.08] text-ink group-hover:bg-ink/[0.14]',
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <MoodStack films={films[m.id] ?? []} />
                </span>
                <span className="mt-4 block">
                  <span className={cn('t-display block text-xl', on && 'mood-text pb-0.5')}>{m.label}</span>
                  <span className="mt-1 block text-[12.5px] leading-snug text-dim">{m.blurb}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-8">
        <p className="t-mono mb-2 text-dim">Show me</p>
        <KindSwitch value={kind} onChange={setKind} />
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:max-w-2xl">
        <label className={cn('block', kind === 'tv' && 'hidden')}>
          <span className="t-mono text-dim">Time you have (optional)</span>
          <input
            className="field"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            placeholder="e.g. 1h 45m"
          />
        </label>
        <Picker
          label="Language (optional)"
          value={lang}
          onChange={setLang}
          any="Any language"
          options={PINNED_LANGUAGES.map((l) => [l.code, l.name])}
        />
      </div>

      <div className="mt-10" aria-live="polite">
        {!mood ? (
          <EmptyNote title="Choose a mood">
            Twelve feelings above. Pick one and the {kind === 'tv' ? 'series' : 'films'} arrive here.
          </EmptyNote>
        ) : (
          <>
            <div
              style={moodVars(mood)}
              className="mood-wash relative mb-6 flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl border border-line p-5 sm:p-7"
            >
              <span className="mood-solid grid h-14 w-14 shrink-0 place-items-center rounded-2xl">
                <MoodIcon className="h-7 w-7" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="t-display mood-text pb-1 text-3xl sm:text-5xl">{mood.label}</h2>
                <p className="mt-1 text-sm text-ink/80">
                  {kind === 'film' && movies.length > 0 ? `${movies.length} picks · ` : ''}
                  {kind === 'tv' ? 'Series · ' : ''}
                  {mood.blurb}
                </p>
              </div>
              <ul className="hidden items-center -space-x-5 pr-2 md:flex" aria-hidden>
                {(films[mood.id] ?? []).map((f, k) => (
                  <li
                    key={f.id}
                    className="relative aspect-[2/3] w-[68px] overflow-hidden rounded-xl shadow-[0_18px_40px_-16px_rgba(0,0,0,0.95)] ring-1 ring-white/15 transition-transform duration-300 hover:z-10 hover:-translate-y-1.5"
                    style={{ transform: `rotate(${(k - 2) * 4}deg)` }}
                  >
                    <Pic path={f.poster_path} kind="poster" alt="" sizes="70px" title={f.title} />
                  </li>
                ))}
              </ul>
              <button type="button" className="btn btn-sm" onClick={() => setMoodId(null)}>
                Change mood
              </button>
            </div>
            {kind === 'tv' ? (
              !ready ? <GridSkeleton /> : <MoodSeries mood={mood} keywords={keywords.data ?? []} lang={lang} />
            ) : results.isLoading || !ready ? (
              <GridSkeleton />
            ) : results.isError ? (
              <ErrorNote error={results.error} onRetry={() => results.refetch()} />
            ) : movies.length === 0 ? (
              <EmptyNote title="Nothing fits">Drop the time limit or language and try again.</EmptyNote>
            ) : (
              <PosterGrid movies={movies} />
            )}
          </>
        )}
      </div>
    </Room>
  );
}
