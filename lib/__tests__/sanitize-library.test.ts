import { describe, expect, it } from 'vitest';
import { EMPTY_LIBRARY, sanitizeLibrary } from '../sanitize-library';

const base = { app: 'cinesphere', movies: {}, watchlist: {}, seen: {} };
const film = { id: 5, title: 'Heat', poster_path: '/a.jpg', release_date: '1995-12-15', vote_average: 8.2, vote_count: 10, genre_ids: [28] };

describe('sanitizeLibrary', () => {
  it('rejects things that are not a CineSphere library', () => {
    expect(sanitizeLibrary(null)).toBeNull();
    expect(sanitizeLibrary('x')).toBeNull();
    expect(sanitizeLibrary({ ...base, app: 'other' })).toBeNull();
    expect(sanitizeLibrary({ app: 'cinesphere', movies: [], watchlist: {}, seen: {} })).toBeNull();
    expect(sanitizeLibrary({ app: 'cinesphere', movies: {} })).toBeNull();
  });

  it('accepts an empty library', () => {
    const clean = sanitizeLibrary(EMPTY_LIBRARY)!;
    expect(clean.movies).toEqual({});
    expect(clean.lists).toEqual([]);
    expect(clean.tvProgress).toEqual({});
  });

  it('drops null and wrongly typed entries that used to break the app on load', () => {
    const clean = sanitizeLibrary({
      ...base,
      movies: { 5: film, 6: null, 7: 'x', 8: { id: 8 }, abc: film },
      watchlist: { 1: null, 2: null, 5: { addedAt: 10, tags: ['a', 3] }, 9: 'x' },
      seen: { 5: { at: 'yesterday' }, 6: null },
      ratings: { 5: { stars: 4, at: 1 }, 6: { stars: 9 }, 7: { stars: 'x' }, 8: { stars: 2.5 } },
    })!;
    expect(Object.keys(clean.movies)).toEqual(['5']);
    expect(clean.watchlist).toEqual({ 5: { addedAt: 10, tags: ['a'] } });
    expect(clean.seen).toEqual({ 5: { at: 0 } });
    expect(clean.ratings).toEqual({ 5: { stars: 4, at: 1 } });
  });

  it('ignores inherited and special keys', () => {
    const raw = JSON.parse('{"app":"cinesphere","movies":{},"watchlist":{"__proto__":{"polluted":true},"constructor":{"x":1}},"seen":{}}');
    const clean = sanitizeLibrary(raw)!;
    expect(clean.watchlist).toEqual({});
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('keeps only image paths that are plain TMDB file paths', () => {
    const clean = sanitizeLibrary({
      ...base,
      movies: { 5: { ...film, poster_path: '/../../evil?x=1', backdrop_path: 'https://example.com/a.jpg' } },
    })!;
    expect(clean.movies[5].poster_path).toBeNull();
    expect(clean.movies[5].backdrop_path).toBeNull();
  });

  it('cleans lists, saved filters and series progress', () => {
    const clean = sanitizeLibrary({
      ...base,
      lists: [null, { id: 'a', name: 'Mine', movieIds: [1, 'x', 2, 2, -3], tvIds: 'nope' }, { name: 'no id' }],
      savedFilters: [{ id: 'f', name: 'F', query: 'g=28', at: 1 }, { id: 'g', query: 5 }],
      swipes: [{ id: 1, action: 'like', at: 1 }, { id: 2, action: 'steal', at: 1 }],
      tvProgress: { 9: { counts: { 1: 3, 2: 1e9, x: 4 }, watched: { 1: [1, 2, 7, 'a'], 2: [1] }, at: 1 }, 10: { counts: null } },
    })!;
    expect(clean.lists).toEqual([{ id: 'a', name: 'Mine', movieIds: [1, 2], tvIds: [], createdAt: 0 }]);
    expect(clean.savedFilters.map((f) => f.id)).toEqual(['f']);
    expect(clean.swipes.map((s) => s.id)).toEqual([1]);
    // An episode count far beyond any real season is dropped: it is used as a loop bound.
    expect(clean.tvProgress).toEqual({ 9: { counts: { 1: 3 }, watched: { 1: [1, 2] }, at: 1 } });
  });
});
