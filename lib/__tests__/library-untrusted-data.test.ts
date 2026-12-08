import { describe, expect, it } from 'vitest';
import { useLibrary } from '@/store/library';

// A file like the one the security audit described: it passes the old three checks, and its
// null entries used to be saved and then throw on every load.
const hostile = {
  app: 'cinesphere',
  movies: { 5: { id: 5, title: 'Heat', poster_path: '/a.jpg', genre_ids: [28] }, 6: null },
  watchlist: { 1: null, 2: null, 5: { addedAt: 1, tags: [] } },
  seen: { 9: null },
  ratings: { 5: { stars: 'x' } },
  lists: [null, { id: 'l', name: 'L', movieIds: [5, null] }],
  tvProgress: { 7: { counts: { 1: 1e12 }, watched: {}, at: 1 } },
};

const noNulls = (rec: Record<string, unknown>) => Object.values(rec).every((v) => v !== null && typeof v === 'object');

describe('library state from outside data', () => {
  it('importData keeps only well-formed entries', () => {
    expect(useLibrary.getState().importData(hostile)).toEqual({ ok: true });
    const s = useLibrary.getState();
    expect(Object.keys(s.watchlist)).toEqual(['5']);
    expect(noNulls(s.watchlist) && noNulls(s.seen) && noNulls(s.movies)).toBe(true);
    expect(s.ratings).toEqual({});
    expect(s.lists).toEqual([{ id: 'l', name: 'L', movieIds: [5], tvIds: [], createdAt: 0 }]);
    expect(s.tvProgress[7].counts).toEqual({});
  });

  it('replaceData does the same, and refuses something that is not a library', () => {
    expect(useLibrary.getState().replaceData({ nope: true }).ok).toBe(false);
    expect(useLibrary.getState().replaceData(hostile)).toEqual({ ok: true });
    expect(Object.keys(useLibrary.getState().watchlist)).toEqual(['5']);
  });

  it('cleans what was saved in the browser before it becomes state', () => {
    const merge = useLibrary.persist.getOptions().merge!;
    const current = useLibrary.getState();
    const { app: _app, ...stored } = hostile;
    const next = merge({ ...stored, region: '<script>' }, current);
    expect(Object.keys(next.watchlist)).toEqual(['5']);
    expect(next.seen).toEqual({});
    // A region that is not a two-letter code is not trusted either.
    expect(next.region).toBe(current.region);
    // Nothing usable in storage: the app starts from its current state instead of failing.
    expect(merge({ movies: 'x' }, current)).toBe(current);
    expect(merge(undefined, current)).toBe(current);
  });
});
