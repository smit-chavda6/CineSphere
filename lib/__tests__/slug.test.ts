import { describe, expect, it } from 'vitest';
import { entityPath, slugify } from '../slug';
import { parseRoute } from '@/components/shell/nav';

describe('slugify', () => {
  it('makes lower-case words joined by hyphens', () => {
    expect(slugify('Inception (2010)')).toBe('inception-2010');
    expect(slugify("Schindler's List")).toBe('schindlers-list');
    expect(slugify('  Spider-Man: No Way Home!  ')).toBe('spider-man-no-way-home');
  });

  it('drops accents and keeps other scripts', () => {
    expect(slugify('Amélie')).toBe('amelie');
    expect(slugify('दृश्यम 2')).toBe('दृश्यम-2');
  });

  it('is empty for a name with no letters or digits', () => {
    expect(slugify('???')).toBe('');
  });
});

describe('entityPath', () => {
  it('puts the id first, then the words', () => {
    expect(entityPath('movie', 27205, 'Inception (2010)')).toBe('/movie/27205-inception-2010');
    expect(entityPath('tv', 1396, 'Breaking Bad')).toBe('/tv/1396-breaking-bad');
  });

  it('falls back to the id alone', () => {
    expect(entityPath('person', 17419)).toBe('/person/17419');
    expect(entityPath('movie', 5, '???')).toBe('/movie/5');
  });

  it('gives addresses the router reads back to the same id', () => {
    for (const path of ['/movie/27205-inception-2010', '/movie/27205', '/movie/27205-wrong-words', '/tv/1396-breaking-bad']) {
      const { entity } = parseRoute(path);
      expect(entity?.id).toBe(path.startsWith('/tv') ? 1396 : 27205);
    }
    // A title that starts with a number must not change the id.
    expect(parseRoute(entityPath('movie', 62, '2001: A Space Odyssey')).entity).toEqual({ kind: 'movie', id: 62 });
  });
});
