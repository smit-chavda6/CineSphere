'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { filmLiteQuery, tvQuery } from '@/lib/queries';
import { go, useRoomActive } from '@/components/shell/nav';
import { motion } from 'motion/react';
import { BarChart3, Bookmark, Download, Eye, ListVideo, Pencil, Plus, Search, Share2, Star, FileUp, ThumbsDown, Trash2, Upload, UserRound, X } from 'lucide-react';
import { nextEpisode, progressTotals, useLibrary } from '@/store/library';
import { GENRES, GENRE_NAMES } from '@/config/genres';
import { featureQuery } from '@/lib/recommend/pipeline';
import { formatRuntime } from '@/lib/recommend/time';
import { EmptyNote, GRID, GridSkeleton, Room } from '@/components/ui/kit';
import { PosterGrid, PosterTile } from '@/components/ui/Poster';
import { TvTile } from '@/components/ui/TvTile';
import { describeImport, runImport } from '@/lib/import-run';
import { syncAvailable } from '@/lib/supabase';
import { useAccount } from '@/store/account';
import type { TvDetails } from '@/types/tmdb';
import { cn, mapLimit, yearOf } from '@/lib/utils';
import type { CardMovie, MovieSnapshot } from '@/types/app';

type TabKey = 'watchlist' | 'seen' | 'rated' | 'not' | 'stats' | `list:${string}`;
const SHELF_ICON = {
  watchlist: Bookmark,
  seen: Eye,
  rated: Star,
  not: ThumbsDown,
  stats: BarChart3,
};

type SortKey = 'added' | 'title' | 'year' | 'rating' | 'runtime';
interface Entry {
  movie: MovieSnapshot;
  at: number;
  extra?: string;
}

export function Shelf() {
  const lib = useLibrary();
  const [tab, setTab] = useState<TabKey>('watchlist');
  const [sort, setSort] = useState<SortKey>('added');
  const [genre, setGenre] = useState<number | ''>('');
  const [decade, setDecade] = useState<number | ''>('');
  const [newList, setNewList] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEnrichSeen();

  // A shared list arrives in the address: /library?list=Weekend&ids=27205.157336
  const active = useRoomActive();
  const sp = useSearchParams();
  const idsParam = active ? (sp?.get('ids') ?? '') : '';
  const sharedName = (sp?.get('list') ?? 'Shared list').slice(0, 60);
  const sharedIds = useMemo(
    () =>
      Array.from(new Set(idsParam.split('.').map(Number).filter((n) => Number.isInteger(n) && n > 0))).slice(0, 120),
    [idsParam],
  );

  const entries = useMemo<Entry[]>(() => {
    const m = lib.movies;
    const from = (
      rec: Record<number, { at?: number; addedAt?: number }>,
      extra?: (id: number) => string | undefined,
    ): Entry[] =>
      Object.entries(rec)
        .map(([id, v]) => ({
          movie: m[Number(id)],
          at: v.at ?? v.addedAt ?? 0,
          extra: extra?.(Number(id)),
        }))
        .filter((x) => Boolean(x.movie));
    if (tab === 'watchlist')
      return from(lib.watchlist, (id) => lib.watchlist[id]?.tags.join(', ') || undefined);
    if (tab === 'seen') return from(lib.seen);
    if (tab === 'not') return from(lib.notInterested);
    if (tab === 'rated') return from(lib.ratings, (id) => '★'.repeat(lib.ratings[id]?.stars ?? 0));
    if (tab.startsWith('list:')) {
      const list = lib.lists.find((l) => l.id === tab.slice(5));
      return (list?.movieIds ?? [])
        .map((id, i) => ({ movie: m[id], at: i }))
        .filter((x) => Boolean(x.movie));
    }
    return [];
  }, [tab, lib.movies, lib.watchlist, lib.seen, lib.notInterested, lib.ratings, lib.lists]);

  const shown = useMemo(() => {
    let list = entries;
    if (genre !== '') list = list.filter((e) => e.movie.genre_ids.includes(genre));
    if (decade !== '')
      list = list.filter(
        (e) => Math.floor((yearOf(e.movie.release_date) ?? 0) / 10) * 10 === decade,
      );
    const by: Record<SortKey, (a: Entry, b: Entry) => number> = {
      added: (a, b) => b.at - a.at,
      title: (a, b) => a.movie.title.localeCompare(b.movie.title),
      year: (a, b) => (b.movie.release_date ?? '').localeCompare(a.movie.release_date ?? ''),
      rating: (a, b) => (b.movie.vote_average ?? 0) - (a.movie.vote_average ?? 0),
      runtime: (a, b) => (a.movie.runtime ?? 999) - (b.movie.runtime ?? 999),
    };
    return list.slice().sort(by[sort]);
  }, [entries, genre, decade, sort]);

  const [find, setFind] = useState('');
  const shownF = useMemo(() => {
    const f = find.trim().toLowerCase();
    return f ? shown.filter((e) => e.movie.title.toLowerCase().includes(f)) : shown;
  }, [shown, find]);

  const decades = useMemo(
    () =>
      Array.from(
        new Set(
          entries
            .map((e) => Math.floor((yearOf(e.movie.release_date) ?? 0) / 10) * 10)
            .filter(Boolean),
        ),
      ).sort(),
    [entries],
  );

  const tvParam = sp?.get('tv') ?? '';
  const sharedTv = useMemo(
    () => Array.from(new Set(tvParam.split('.').map(Number).filter((n) => Number.isInteger(n) && n > 0))).slice(0, 60),
    [tvParam],
  );
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(lib.exportData(), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cinesphere-library-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const account = useAccount((s) => s.user);
  const accountReady = useAccount((s) => s.ready);
  const openAccount = useAccount((s) => s.setOpen);
  const csvRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  /** Letterboxd / IMDb export files: each title is looked up, then added to what is here. */
  const importCsv = async (files: File[]) => {
    setImporting({ done: 0, total: 0 });
    setMessage(null);
    try {
      const res = await runImport(files, (done, total) => setImporting({ done, total }));
      setMessage(res.ok ? describeImport(res.summary) : res.error);
    } catch {
      setMessage('The import stopped. Check your connection and try again.');
    } finally {
      setImporting(null);
    }
  };
  const importJson = async (file: File) => {
    try {
      const res = lib.importData(JSON.parse(await file.text()));
      setMessage(res.ok ? 'Imported — your lists were merged.' : res.error);
    } catch {
      setMessage('That file could not be read as JSON.');
    }
  };

  /** Copies a link to this shelf: just its name and film ids, nothing else about you. */
  const share = async (label: string) => {
    const ids = entries.map((e) => e.movie.id).slice(0, 120);
    const tv = Object.keys(tvRec ?? {}).map(Number).filter((id) => lib.series[id]).slice(0, 60);
    const url = `${window.location.origin}/library?list=${encodeURIComponent(label)}${ids.length ? `&ids=${ids.join('.')}` : ''}${tv.length ? `&tv=${tv.join('.')}` : ''}`;
    const what = [ids.length && `${ids.length} film${ids.length === 1 ? '' : 's'}`, tv.length && `${tv.length} series`]
      .filter(Boolean)
      .join(' and ');
    try {
      // The phone share sheet where there is one; otherwise the clipboard.
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: `${label} — CineSphere`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage(`Link copied. Anyone who opens it sees “${label}” (${what}).`);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') setMessage('Could not copy the link. Your browser blocked it.');
    }
  };

  const tabs: { value: TabKey; label: string; count?: number }[] = [
    { value: 'watchlist', label: 'Watchlist', count: Object.keys(lib.watchlist).length + Object.keys(lib.tvWatchlist).length },
    { value: 'seen', label: 'Seen', count: Object.keys(lib.seen).length + Object.keys(lib.tvSeen).length },
    { value: 'rated', label: 'Rated', count: Object.keys(lib.ratings).length + Object.keys(lib.tvRatings).length },
    { value: 'not', label: 'Not for me', count: Object.keys(lib.notInterested).length },
    ...lib.lists.map((l) => ({
      value: `list:${l.id}` as TabKey,
      label: l.name,
      count: l.movieIds.length + (l.tvIds?.length ?? 0),
    })),
    { value: 'stats', label: 'Stats' },
  ];
  // Series sit on the same three shelves as films: Watchlist, Watched and Rated.
  const listTv = useMemo(() => {
    const ids = tab.startsWith('list:') ? (lib.lists.find((l) => l.id === tab.slice(5))?.tvIds ?? []) : [];
    // Kept in the order they were added; "recently added" shows the newest first.
    return Object.fromEntries(ids.map((id, i) => [id, { at: i }])) as Record<number, { at: number }>;
  }, [tab, lib.lists]);
  const tvRec: Record<number, { addedAt?: number; at?: number }> | null =
    tab === 'watchlist'
      ? lib.tvWatchlist
      : tab === 'seen'
        ? lib.tvSeen
        : tab === 'rated'
          ? lib.tvRatings
          : tab.startsWith('list:')
            ? listTv
            : null;
  const tvTotal = tvRec ? Object.keys(tvRec).length : 0;
  const tvEntries = useMemo(() => {
    if (!tvRec) return [];
    const f = find.trim().toLowerCase();
    const list = Object.entries(tvRec)
      .map(([id, v]) => ({ show: lib.series[Number(id)], at: v.addedAt ?? v.at ?? 0 }))
      .filter(
        (e) =>
          Boolean(e.show) &&
          (!f || e.show.name.toLowerCase().includes(f)) &&
          (genre === '' || e.show.genre_ids.includes(genre)) &&
          (decade === '' || Math.floor((yearOf(e.show.first_air_date) ?? 0) / 10) * 10 === decade),
      );
    const by: Record<SortKey, (a: (typeof list)[number], b: (typeof list)[number]) => number> = {
      added: (a, b) => b.at - a.at,
      title: (a, b) => a.show.name.localeCompare(b.show.name),
      year: (a, b) => (b.show.first_air_date ?? '').localeCompare(a.show.first_air_date ?? ''),
      rating: (a, b) => (b.show.vote_average ?? 0) - (a.show.vote_average ?? 0),
      runtime: (a, b) => b.at - a.at,
    };
    return list.sort(by[sort]);
  }, [tvRec, find, genre, decade, sort, lib.series]);
  const total = entries.length + tvTotal;
  const countLine = (films: number, series: number) =>
    [films || !series ? `${films} film${films === 1 ? '' : 's'}` : '', series ? `${series} series` : '']
      .filter(Boolean)
      .join(' · ');
  const activeList = tab.startsWith('list:')
    ? lib.lists.find((l) => l.id === tab.slice(5))
    : undefined;
  const pickTab = (t: TabKey) => {
    setTab(t);
    setFind('');
    setConfirmDelete(false);
    setRenaming(null);
  };

  return (
    <Room
      mark={account ? 'Library · saved to your account' : 'Library · saved in this browser'}
      title="Your library"
      lede={
        account
          ? 'Everything you save is kept in your account. Sign in on another device and it is there too.'
          : syncAvailable
            ? 'Everything you save lives in this browser. Sign in to keep it on every device, or export a copy.'
            : 'Everything you save lives in this browser. Export it to keep a copy or move it to another device.'
      }
      actions={
        <>
          {syncAvailable && accountReady && !account && (
            <button type="button" className="btn-solid btn-sm" onClick={() => openAccount(true)}>
              <UserRound className="h-3.5 w-3.5" aria-hidden /> Sign in to sync
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={exportJson}>
            <Download className="h-3.5 w-3.5" aria-hidden /> Export
          </button>
          <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" aria-hidden /> Import
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={importing !== null}
            title="Bring in your watched films, ratings and watchlist from a Letterboxd or IMDb export (.csv files)"
            onClick={() => csvRef.current?.click()}
          >
            <FileUp className="h-3.5 w-3.5" aria-hidden />
            {importing ? `Matching ${importing.done} of ${importing.total}…` : 'From Letterboxd / IMDb'}
          </button>
          <input
            ref={csvRef}
            type="file"
            accept=".csv,text/csv"
            multiple
            className="sr-only"
            aria-label="Import Letterboxd or IMDb CSV files"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length) void importCsv(files);
              e.target.value = '';
            }}
          />
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label="Import library JSON"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importJson(f);
              e.target.value = '';
            }}
          />
        </>
      }
    >
      {!lib.hydrated ? (
        <GridSkeleton />
      ) : (
        <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-10">
          {/* Shelves: a rail on desktop, a row to swipe on a phone. */}
          <nav aria-label="Library sections" className="mb-6 lg:mb-0">
            <div className="lg:sticky lg:top-0">
              <ul className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:block lg:space-y-1 lg:overflow-visible lg:px-0">
                {tabs.map((t) => {
                  const on = tab === t.value;
                  const Icon = t.value.startsWith('list:') ? ListVideo : SHELF_ICON[t.value as keyof typeof SHELF_ICON];
                  return (
                    <li key={t.value} className="shrink-0">
                      {t.value === 'stats' && <span className="my-3 hidden h-px bg-line lg:block" aria-hidden />}
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => pickTab(t.value)}
                        className={cn(
                          'group relative flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium transition-colors',
                          on ? 'text-paper' : 'text-dim hover:bg-ink/[0.06] hover:text-ink',
                        )}
                      >
                        {on && (
                          <motion.span
                            layoutId="shelf-here"
                            className="absolute inset-0 rounded-xl bg-ink"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          />
                        )}
                        <Icon className="relative h-4 w-4 shrink-0" aria-hidden />
                        <span className="relative max-w-[10rem] truncate lg:flex-1">{t.label}</span>
                        {t.count !== undefined && (
                          <span className={cn('relative font-mono text-[11px] tabular-nums', on ? 'text-paper/60' : 'text-dim')}>
                            {String(t.count).padStart(2, '0')}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>

              <form
                className="mt-4 flex items-center gap-2 lg:mt-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newList.trim()) return;
                  const id = lib.createList(newList);
                  setNewList('');
                  pickTab(`list:${id}`);
                }}
              >
                <label className="min-w-0 flex-1">
                  <span className="sr-only">New list name</span>
                  <input
                    className="field min-h-[42px]"
                    placeholder="New list, e.g. Weekend"
                    value={newList}
                    onChange={(e) => setNewList(e.target.value)}
                  />
                </label>
                <button type="submit" className="icon-btn h-[42px] w-[42px]" aria-label="Create list" disabled={!newList.trim()}>
                  <Plus className="h-4 w-4" />
                </button>
              </form>
            </div>
          </nav>

          <div className="min-w-0">
          {(sharedIds.length > 0 || sharedTv.length > 0) && (
            <SharedList
              name={sharedName}
              ids={sharedIds}
              tvIds={sharedTv}
              onSave={(films, shows) => {
                const id = lib.createList(sharedName);
                films.forEach((f) => lib.toggleInList(id, f));
                shows.forEach((x) => lib.toggleTvInList(id, x));
                go('/library', { replace: true });
                pickTab(`list:${id}`);
                setMessage(`Saved “${sharedName}” to your lists.`);
              }}
              onDismiss={() => go('/library', { replace: true })}
            />
          )}
          {message && (
            <p role="status" className="navbar-panel fade-in mb-5 flex items-center justify-between gap-4 rounded-2xl px-4 py-3 text-sm">
              {message}
              <button type="button" className="icon-btn h-7 w-7" aria-label="Dismiss" onClick={() => setMessage(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </p>
          )}

          {/* What this shelf is, and how to narrow it. */}
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <div>
              <h2 className="t-display text-[clamp(1.9rem,3.6vw,3rem)] tracking-[-0.04em]">
                {tabs.find((t) => t.value === tab)?.label}
              </h2>
              {tab !== 'stats' && (
                <p className="mt-1.5 text-[15px] text-dim">
                  {shownF.length + tvEntries.length === total
                    ? countLine(entries.length, tvTotal)
                    : `${shownF.length + tvEntries.length} of ${total} shown`}
                </p>
              )}
            </div>
            {tab !== 'stats' && total > 0 && (
              <div className="flex w-full items-center gap-2 sm:w-auto">
              {<button
                type="button"
                className="btn shrink-0"
                onClick={() => share(tabs.find((t) => t.value === tab)?.label ?? 'My list')}
              >
                <Share2 className="h-4 w-4" aria-hidden /> Share
              </button>}
              <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                <span className="sr-only">Find in this shelf</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" aria-hidden />
                <input
                  className="field min-h-[42px] pl-10"
                  placeholder="Find a title…"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                />
              </label>
              </div>
            )}
          </div>

          {activeList && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {renaming === activeList.id ? (
                <form
                  className="flex items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    lib.renameList(
                      activeList.id,
                      String(new FormData(e.currentTarget).get('name') ?? ''),
                    );
                    setRenaming(null);
                  }}
                >
                  <label>
                    <span className="sr-only">List name</span>
                    <input
                      name="name"
                      defaultValue={activeList.name}
                      className="field min-h-[36px]"
                      autoFocus
                    />
                  </label>
                  <button type="submit" className="btn-solid btn-sm">
                    Save
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setRenaming(activeList.id)}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> Rename
                </button>
              )}
              {confirmDelete ? (
                <>
                  <span className="text-sm text-dim">
                    Delete “{activeList.name}”? The films stay in your library.
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm border-danger text-danger hover:bg-danger hover:text-white"
                    onClick={() => {
                      lib.deleteList(activeList.id);
                      pickTab('watchlist');
                    }}
                  >
                    Yes, delete
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Keep
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(true)}>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete list
                </button>
              )}
            </div>
          )}

          <div className="mt-7">
            {tab === 'stats' ? (
              <Stats />
            ) : (
              <>
                <div className="mb-6 flex flex-wrap gap-x-5 gap-y-3 border-y border-line py-3">
                  <Select label="Sort" value={sort} onChange={(v) => setSort(v as SortKey)}>
                    <option value="added">Recently added</option>
                    <option value="title">Title</option>
                    <option value="year">Release year</option>
                    <option value="rating">Rating</option>
                    <option value="runtime">Shortest first</option>
                  </Select>
                  <Select
                    label="Genre"
                    value={String(genre)}
                    onChange={(v) => setGenre(v ? Number(v) : '')}
                  >
                    <option value="">All genres</option>
                    {GENRES.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    label="Decade"
                    value={String(decade)}
                    onChange={(v) => setDecade(v ? Number(v) : '')}
                  >
                    <option value="">All decades</option>
                    {decades.map((d) => (
                      <option key={d} value={d}>
                        {d}s
                      </option>
                    ))}
                  </Select>
                </div>
                {shownF.length + tvEntries.length === 0 ? (
                  <EmptyNote title={total ? 'No match' : 'Nothing here yet'}>
                    {total
                      ? 'Nothing on this shelf matches that. Clear the search or the filters.'
                      : 'Save films and series from any poster or page and they land here.'}
                  </EmptyNote>
                ) : (
                  <>
                  {shownF.length > 0 && tvEntries.length > 0 && <h3 className="t-mono mb-4 text-dim">Films · {shownF.length}</h3>}
                  {shownF.length > 0 && (
                  <ul className={GRID}>
                    {shownF.map(({ movie, extra }) => (
                      <li key={movie.id}>
                        <PosterTile
                          movie={movie}
                          note={
                            (movie.runtime || extra) && (
                              <span className="flex gap-3 font-mono text-[10.5px]">
                                {movie.runtime ? <span>{formatRuntime(movie.runtime)}</span> : null}
                                {extra && <span className="text-gold">{extra}</span>}
                              </span>
                            )
                          }
                        >
                          <RemoveButton
                            tab={tab}
                            id={movie.id}
                            title={movie.title}
                            listId={activeList?.id}
                          />
                        </PosterTile>
                      </li>
                    ))}
                  </ul>
                  )}
                  {tvEntries.length > 0 && (
                    <>
                      <h3 className={cn('t-mono mb-4 text-dim', shownF.length > 0 && 'mt-10')}>Series · {tvEntries.length}</h3>
                      <ul className={GRID}>
                        {tvEntries.map(({ show }) => (
                          <li key={show.id}>
                            <TvTile
                              show={show}
                              note={<SeriesNote id={show.id} />}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  tab === 'watchlist'
                                    ? lib.toggleTvWatchlist(show)
                                    : tab === 'seen'
                                      ? lib.toggleTvSeen(show)
                                      : tab === 'rated'
                                        ? lib.rateTv(show, 0)
                                        : lib.toggleTvInList(tab.slice(5), show)
                                }
                                className="t-mono mt-1.5 text-[10px] text-dim underline-offset-4 hover:text-danger hover:underline"
                                aria-label={`Remove ${show.name}`}
                              >
                                Remove
                              </button>
                            </TvTile>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  </>
                )}
              </>
            )}
          </div>
          </div>
        </div>
      )}
    </Room>
  );
}

function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-2">
      <span className="t-mono text-dim">{label}</span>
      <select
        className="field min-h-[34px] w-auto text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </label>
  );
}

function RemoveButton({
  tab,
  id,
  title,
  listId,
}: {
  tab: TabKey;
  id: number;
  title: string;
  listId?: string;
}) {
  const lib = useLibrary();
  const movie = lib.movies[id];
  const remove = () => {
    if (tab === 'watchlist') lib.removeFromWatchlist(id);
    else if (tab === 'seen') lib.setSeen(movie, false);
    else if (tab === 'rated') lib.rate(movie, 0);
    else if (tab === 'not') lib.clearNotInterested(id);
    else if (listId) lib.toggleInList(listId, movie);
  };
  return (
    <button
      type="button"
      onClick={remove}
      className="t-mono mt-1.5 text-[10px] text-dim underline-offset-4 hover:text-danger hover:underline"
      aria-label={`Remove ${title}`}
    >
      Remove
    </button>
  );
}

const countTop = <K extends string | number>(values: K[], n = 5) => {
  const m = new Map<K, number>();
  values.forEach((v) => m.set(v, (m.get(v) ?? 0) + 1));
  return Array.from(m.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
};

function Stats() {
  const lib = useLibrary();
  const seen = Object.keys(lib.seen)
    .map((id) => lib.movies[Number(id)])
    .filter(Boolean);
  const minutes = seen.reduce((s, m) => s + (m.runtime ?? 0), 0);
  const known = seen.filter((m) => m.runtime).length;
  if (!seen.length)
    return (
      <EmptyNote title="No stats yet">Mark films as seen to unlock your viewing stats.</EmptyNote>
    );

  const hours = Math.round(minutes / 60);
  const rated = Object.values(lib.ratings);
  const avg = rated.length ? rated.reduce((n, r) => n + r.stars, 0) / rated.length : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line lg:grid-cols-4">
        {[
          [String(seen.length), 'Films seen'],
          [String(hours), `Hours watched${known < seen.length ? ` · known for ${known}/${seen.length}` : ''}`],
          [String(Object.keys(lib.tvSeen).length), 'Series watched'],
          [avg ? avg.toFixed(1) : '—', `Average of ${rated.length} rating${rated.length === 1 ? '' : 's'}`],
        ].map(([v, l]) => (
          <div key={l} className="bg-island p-6">
            <p className="t-display text-[clamp(2.4rem,5vw,4.2rem)] leading-none tracking-[-0.04em]">{v}</p>
            <p className="t-mono mt-3 text-dim">{l}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <BarList
          title="Top genres"
          items={countTop(seen.flatMap((m) => m.genre_ids)).map(([g, c]) => [
            GENRE_NAMES[g] ?? `#${g}`,
            c,
          ])}
        />
        <BarList
          title="Top decades"
          items={countTop(
            seen.map((m) => Math.floor((yearOf(m.release_date) ?? 0) / 10) * 10).filter(Boolean),
          ).map(([d, c]) => [`${d}s`, c])}
        />
        <BarList
          title="Top directors"
          items={countTop(seen.flatMap((m) => (m.directors ?? []).map((d) => d.name)))}
        />
      </div>
    </div>
  );
}

function BarList({ title, items }: { title: string; items: [string, number][] }) {
  const max = Math.max(1, ...items.map(([, c]) => c));
  return (
    <div className="panel rounded-3xl p-5 sm:p-6">
      <p className="t-mono mb-4 text-dim">{title}</p>
      {items.length === 0 ? (
        <p className="text-sm text-dim">Not enough data yet.</p>
      ) : (
        <ul className="space-y-4">
          {items.map(([label, count], i) => (
            <li key={label}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[15px]">
                  <span className="mr-2 font-mono text-[11px] text-dim">{String(i + 1).padStart(2, '0')}</span>
                  {label}
                </span>
                <span className="font-mono text-sm tabular-nums">{count}</span>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-ink/10">
                <div
                  className="h-full origin-left rounded-full bg-ink"
                  style={{ width: `${(count / max) * 100}%`, animation: 'draw-in 1s var(--ease-expo) both' }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Fills in runtime + directors for seen films saved from posters (which lack them). */
function useEnrichSeen() {
  const qc = useQueryClient();
  const hydrated = useLibrary((s) => s.hydrated);
  const ran = useRef(false);
  useEffect(() => {
    if (!hydrated || ran.current) return;
    ran.current = true;
    const { seen, movies, patchMovie } = useLibrary.getState();
    const missing = Object.keys(seen)
      .map(Number)
      .filter((id) => movies[id] && (movies[id].runtime == null || !movies[id].directors))
      .slice(0, 40);
    void mapLimit(missing, 4, async (id) => {
      const d = await qc.fetchQuery(featureQuery(id));
      patchMovie(id, {
        runtime: d.runtime,
        genre_ids: d.genres.map((g) => g.id),
        directors: (d.credits?.crew ?? [])
          .filter((c) => c.job === 'Director')
          .map((c) => ({ id: c.id, name: c.name })),
      });
    });
  }, [hydrated, qc]);
}

/** A list someone sent you: its films, and a button to keep it. */
/** Under a series in the Library: your stars, and the next episode if you have started it. */
function SeriesNote({ id }: { id: number }) {
  const stars = useLibrary((s) => s.tvRatings[id]?.stars ?? 0);
  const progress = useLibrary((s) => s.tvProgress[id]);
  const next = nextEpisode(progress);
  const { done, total } = progressTotals(progress);
  if (!stars && !progress) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[10.5px]">
      {stars > 0 && <span className="text-gold">{'★'.repeat(stars)}</span>}
      {progress &&
        (next ? (
          <span className="text-ink">
            Next: S{next.season} E{next.episode}
            <span className="text-dim"> · {done}/{total}</span>
          </span>
        ) : (
          <span className="text-dim">All {total} watched</span>
        ))}
    </span>
  );
}

function SharedList({
  name,
  ids,
  tvIds,
  onSave,
  onDismiss,
}: {
  name: string;
  ids: number[];
  tvIds: number[];
  onSave: (films: CardMovie[], shows: TvDetails[]) => void;
  onDismiss: () => void;
}) {
  const tvResults = useQueries({ queries: tvIds.map((id) => tvQuery(id)) });
  const shows = tvResults.map((r) => r.data).filter((d): d is TvDetails => Boolean(d));
  const results = useQueries({ queries: ids.map((id) => filmLiteQuery(id)) });
  const films: CardMovie[] = results
    .map((r) => r.data)
    .filter((d): d is NonNullable<typeof d> => Boolean(d))
    .map((d) => ({
      id: d.id,
      title: d.title,
      poster_path: d.poster_path,
      backdrop_path: d.backdrop_path,
      release_date: d.release_date,
      vote_average: d.vote_average,
      vote_count: d.vote_count,
      original_language: d.original_language,
      genre_ids: d.genres.map((g) => g.id),
    }));
  const loading = results.some((r) => r.isLoading) || tvResults.some((r) => r.isLoading);

  return (
    <section aria-label="Shared list" className="mb-10 rounded-3xl border border-ink/25 bg-island p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="t-mono flex items-center gap-2.5 text-dim">
            <span className="h-px w-7 bg-ink/40" aria-hidden />
            Shared with you
          </p>
          <h2 className="t-display mt-2 truncate text-[clamp(1.6rem,3vw,2.4rem)] tracking-[-0.03em]">{name}</h2>
          <p className="mt-1 text-[14.5px] text-dim">
            {loading
              ? 'Loading…'
              : [films.length && `${films.length} film${films.length === 1 ? '' : 's'}`, shows.length && `${shows.length} series`]
                  .filter(Boolean)
                  .join(' · ') || 'Nothing in this list could be found.'}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-solid" disabled={(!films.length && !shows.length) || loading} onClick={() => onSave(films, shows)}>
            <Plus className="h-4 w-4" aria-hidden /> Save to my lists
          </button>
          <button type="button" className="btn" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      </div>
      <div className="mt-6">
        {loading && !films.length && !shows.length ? (
          <GridSkeleton count={6} />
        ) : (
          <>
            {films.length > 0 && <PosterGrid movies={films} />}
            {shows.length > 0 && (
              <ul className={cn(GRID, films.length > 0 && 'mt-8')}>
                {shows.map((x) => (
                  <li key={x.id}>
                    <TvTile show={x} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
