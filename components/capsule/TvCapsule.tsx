'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Eye, Play, Plus } from 'lucide-react';
import { tvQuery } from '@/lib/queries';
import { pickTrailer } from '@/lib/tmdb/videos';
import { languageName } from '@/config/languages';
import { useLibrary } from '@/store/library';
import { Go } from '@/components/shell/nav';
import { ErrorNote, Pic, Stars } from '@/components/ui/kit';
import { TvReel } from '@/components/ui/TvTile';
import { BorderBeam } from '@/components/ui/border-beam';
import { Cells, Chapters, PageSkeleton, Sec, SectionBar, useSections } from './parts';
import { Score, Trailer, WhereToWatch } from './FilmCapsule';
import { cn, formatDate, yearOf } from '@/lib/utils';

type Chapter = 'story' | 'seasons' | 'cast' | 'watch' | 'more';

/** A series: what it is, its seasons, who is in it, where to watch, and what to try next. */
export function TvCapsule({ id, onName }: { id: number; onName: (label: string) => void }) {
  const q = useQuery(tvQuery(id));
  const s = q.data;
  const region = useLibrary((x) => x.region);
  const { scroller, section, jump } = useSections<Chapter>('story', Boolean(q.data), id);
  const saved = useLibrary((x) => Boolean(x.tvWatchlist[id]));
  const seen = useLibrary((x) => Boolean(x.tvSeen[id]));
  const stars = useLibrary((x) => x.tvRatings[id]?.stars ?? 0);
  const toggleWatchlist = useLibrary((x) => x.toggleTvWatchlist);
  const toggleSeen = useLibrary((x) => x.toggleTvSeen);
  const rate = useLibrary((x) => x.rateTv);

  const from = s ? yearOf(s.first_air_date) : null;
  useEffect(() => {
    if (s) onName(`${s.name}${from ? ` (${from})` : ''}`);
  }, [s, from, onName]);

  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !s) {
    return (
      <div className="grid h-full place-items-center p-8">
        <ErrorNote error={q.error} onRetry={() => q.refetch()} className="max-w-xl" />
      </div>
    );
  }

  const to = s.in_production ? 'now' : (yearOf(s.last_air_date ?? '') ?? '');
  const years = from ? (to && String(to) !== String(from) ? `${from} – ${to}` : String(from)) : 'TBA';
  const trailer = pickTrailer(s.videos?.results ?? []);
  const cast = (s.credits?.cast ?? []).slice(0, 24);
  const seasons = s.seasons.filter((x) => x.season_number > 0 && x.episode_count > 0);
  const recs = (s.recommendations?.results ?? []).filter((x) => x.poster_path);
  const runtime = s.episode_run_time?.[0];

  return (
    <div ref={scroller} className="h-full overflow-y-auto overflow-x-hidden overscroll-contain">
      <header className="relative">
        <div className="absolute inset-x-0 top-0 h-[min(78vh,760px)] overflow-hidden" aria-hidden>
          <div className="film-backdrop absolute inset-0">
            <Pic path={s.backdrop_path ?? s.poster_path} kind="backdrop" alt="" sizes="100vw" priority />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-paper via-paper/70 to-paper/10" />
          <div className="absolute inset-0 bg-gradient-to-r from-paper/90 via-paper/30 to-transparent" />
        </div>

        <div className="relative mx-auto grid max-w-[1400px] gap-8 px-5 pb-8 pt-[min(22vh,200px)] sm:px-8 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-end lg:gap-14 lg:px-12">
          <div className="min-w-0">
            <p className="t-mono flex flex-wrap items-center gap-x-3 gap-y-1 text-dim">
              <span className="rounded border border-line px-1.5 py-px text-ink">Series</span>
              <span className="text-ink">{years}</span>
              <span>
                {s.number_of_seasons} season{s.number_of_seasons === 1 ? '' : 's'}
              </span>
              <span>{s.number_of_episodes} episodes</span>
              <span>{languageName(s.original_language)}</span>
            </p>
            <h1 className="t-display mt-4 text-balance text-[clamp(2.6rem,6.4vw,6rem)] leading-[0.95] tracking-[-0.04em]">
              {s.name}
            </h1>
            {s.tagline && <p className="mt-4 max-w-2xl text-[clamp(1.05rem,1.7vw,1.4rem)] text-ink/70">{s.tagline}</p>}

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Score value={s.vote_average} votes={s.vote_count} />
              <ul className="flex flex-wrap gap-1.5" aria-label="Genres">
                {s.genres.map((g) => (
                  <li key={g.id} className="chip">
                    {g.name}
                  </li>
                ))}
              </ul>
            </div>

            {trailer && (
              <button
                type="button"
                onClick={() => scroller.current?.querySelector('#tv-trailer')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                className="group mt-7 inline-flex items-center gap-3 rounded-full border border-line bg-ink/[0.04] py-1.5 pl-1.5 pr-5 text-sm font-medium transition hover:border-ink/30 hover:bg-ink/[0.08]"
              >
                <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-paper transition-transform duration-300 group-hover:scale-110">
                  <Play className="h-4 w-4 translate-x-px fill-current" aria-hidden />
                </span>
                Watch the trailer
              </button>
            )}
          </div>

          {/* Poster and your own actions */}
          <aside className="navbar-panel min-w-0 rounded-3xl p-4 lg:p-3.5">
            <figure className="relative mb-4 hidden overflow-hidden rounded-2xl ring-1 ring-line lg:block">
              <div className="relative aspect-[2/3]">
                <Pic path={s.poster_path} kind="poster" alt={`Poster of ${s.name}`} sizes="280px" priority title={s.name} />
              </div>
              <BorderBeam size={120} duration={9} colorFrom="#ffffff" colorTo="#6e6e74" borderWidth={1.5} />
            </figure>
            <div className="space-y-3 lg:px-1 lg:pb-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={saved}
                  onClick={() => toggleWatchlist(s)}
                  className={cn(saved ? 'btn btn-on' : 'btn-solid', 'flex-1 whitespace-nowrap')}
                >
                  {saved ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Plus className="h-3.5 w-3.5" aria-hidden />}
                  {saved ? 'On watchlist' : 'Watchlist'}
                </button>
                <button
                  type="button"
                  aria-pressed={seen}
                  onClick={() => toggleSeen(s)}
                  className={cn('btn flex-1 whitespace-nowrap', seen && 'btn-on')}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden /> {seen ? 'Watched' : 'Watched?'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-line pt-3 lg:justify-start">
                <span className="t-mono shrink-0 text-dim">Your rating</span>
                <Stars value={stars} onChange={(n) => rate(s, n === stars ? 0 : n)} label={`Your rating for ${s.name}`} />
              </div>
            </div>
          </aside>
        </div>
      </header>

      <SectionBar>
        <Chapters
          value={section}
          onChange={jump}
          options={[
            { value: 'story', label: 'Story' },
            { value: 'seasons', label: 'Seasons', count: seasons.length },
            { value: 'cast', label: 'Cast', count: s.credits?.cast.length },
            { value: 'watch', label: 'Watch' },
            { value: 'more', label: 'More like this' },
          ]}
        />
      </SectionBar>

      <div className="mx-auto max-w-[1400px] space-y-20 px-5 pb-24 pt-6 sm:px-8 lg:px-12">
        <Sec id="story" label="Story" title="What it is about">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14">
            <div>
              <p className="text-[clamp(1.1rem,1.6vw,1.4rem)] leading-relaxed text-ink/90">{s.overview || 'No synopsis yet.'}</p>
              <Cells
                className="mt-8 sm:grid-cols-2"
                items={[
                  [
                    'Created by',
                    s.created_by.length
                      ? s.created_by.map((c, i) => (
                          <span key={c.id}>
                            <Go href={`/person/${c.id}`} className="underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
                              {c.name}
                            </Go>
                            {i < s.created_by.length - 1 && ', '}
                          </span>
                        ))
                      : '—',
                  ],
                  ['Network', s.networks.map((n) => n.name).join(', ') || '—'],
                  ['First aired', formatDate(s.first_air_date)],
                  ['Status', s.status],
                  ...(runtime ? ([['Episode length', `${runtime} min`]] as [string, string][]) : []),
                ]}
              />
            </div>
            <div id="tv-trailer">
              {trailer ? (
                <Trailer video={trailer} title={s.name} />
              ) : (
                <div className="relative aspect-video overflow-hidden rounded-2xl border border-line">
                  <Pic path={s.backdrop_path} kind="backdrop" alt="" sizes="700px" />
                </div>
              )}
            </div>
          </div>
        </Sec>

        <Sec id="seasons" label="Seasons" title="Season by season" aside={`${s.number_of_episodes} episodes`}>
          {seasons.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {seasons.map((x) => (
                <li key={x.id} className="flex gap-4 rounded-2xl border border-line bg-island p-3">
                  <span className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-xl ring-1 ring-line">
                    <Pic path={x.poster_path ?? s.poster_path} kind="poster" alt="" sizes="80px" title={x.name} />
                  </span>
                  <span className="min-w-0 flex-1 py-1">
                    <span className="t-display block truncate text-xl">{x.name}</span>
                    <span className="t-mono mt-1.5 block text-dim">
                      {x.episode_count} episodes{x.air_date ? ` · ${yearOf(x.air_date)}` : ''}
                    </span>
                    {x.overview && <span className="mt-2 line-clamp-3 text-[13px] leading-snug text-dim">{x.overview}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-dim">No seasons are listed yet.</p>
          )}
        </Sec>

        <Sec id="cast" label="Cast" title="Who is in it">
          {cast.length ? (
            <ul className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12">
              {cast.map((c) => (
                <li key={c.id} className="w-[132px] shrink-0 snap-start">
                  <Go href={`/person/${c.id}`} className="group block">
                    <span className="relative block aspect-[3/4] overflow-hidden rounded-2xl ring-1 ring-line transition duration-300 group-hover:-translate-y-1 group-hover:ring-ink/40">
                      <Pic
                        path={c.profile_path}
                        kind="profile"
                        alt={`Photo of ${c.name}`}
                        sizes="140px"
                        title={c.name}
                        className="grayscale transition duration-500 group-hover:scale-105 group-hover:grayscale-0"
                      />
                    </span>
                    <span className="mt-2 block truncate text-[13.5px] font-semibold">{c.name}</span>
                    <span className="block truncate text-[12px] text-dim">{c.character}</span>
                  </Go>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-dim">No cast listed yet.</p>
          )}
        </Sec>

        <Sec id="watch" label="Watch" title="Stream, rent or buy">
          <div className="max-w-2xl">
            <WhereToWatch providers={s['watch/providers']?.results ?? {}} region={region} title={s.name} year={from} />
          </div>
        </Sec>

        <Sec id="more" label="More" title="Keep going">
          {recs.length ? <TvReel shows={recs} /> : <p className="text-dim">Nothing related is listed for this series yet.</p>}
        </Sec>
      </div>
    </div>
  );
}
