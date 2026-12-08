import { describe, expect, it } from 'vitest';
import { bestMatch, parseCsv, readExport } from '../import-csv';

describe('parseCsv', () => {
  it('handles quotes, commas inside quotes, doubled quotes and a BOM', () => {
    const rows = parseCsv('﻿Name,Year\r\n"Crouching Tiger, Hidden Dragon",2000\n"He said ""hi""",1999\n\n');
    expect(rows).toEqual([
      ['Name', 'Year'],
      ['Crouching Tiger, Hidden Dragon', '2000'],
      ['He said "hi"', '1999'],
    ]);
  });
});

describe('readExport', () => {
  it('reads Letterboxd ratings, rounding half stars up', () => {
    const res = readExport('Date,Name,Year,Letterboxd URI,Rating\n2024-01-02,Heat,1995,https://boxd.it/x,4.5\n', 'ratings.csv');
    expect(res).toEqual({
      source: 'letterboxd',
      rows: [{ title: 'Heat', year: 1995, at: Date.parse('2024-01-02'), kind: 'rated', stars: 5 }],
    });
  });

  it('tells Letterboxd watched from watchlist by the file name', () => {
    const csv = 'Date,Name,Year,Letterboxd URI\n2024-01-02,Heat,1995,https://boxd.it/x\n';
    const kind = (file: string) => {
      const res = readExport(csv, file);
      return 'rows' in res ? res.rows[0].kind : res.error;
    };
    expect(kind('watched.csv')).toBe('seen');
    expect(kind('watchlist.csv')).toBe('watchlist');
  });

  it('reads IMDb ratings out of ten and unrated rows as watchlist', () => {
    const res = readExport(
      'Const,Your Rating,Date Rated,Title,Title Type,Year\ntt0111161,9,2023-05-01,The Shawshank Redemption,Movie,1994\ntt0903747,,,Breaking Bad,TV Series,2008\nbad,1,,x,Movie,2000\n',
    );
    expect('rows' in res && res.rows.map((r) => [r.imdbId, r.kind, r.stars])).toEqual([
      ['tt0111161', 'rated', 5],
      ['tt0903747', 'watchlist', undefined],
    ]);
  });

  it('rejects other files', () => {
    expect(readExport('a,b\n1,2\n')).toHaveProperty('error');
    expect(readExport('')).toHaveProperty('error');
  });
});

describe('bestMatch', () => {
  const results = [
    { title: 'Heat', release_date: '1986-01-01' },
    { title: 'The Heat', release_date: '2013-06-27' },
    { title: 'Heat', release_date: '1995-12-15' },
  ];
  it('prefers the same name and year over the first result', () => {
    expect(bestMatch(results, 'Heat', 1995)).toBe(results[2]);
  });
  it('drops results from the wrong year', () => {
    expect(bestMatch(results, 'Heat', 1960)).toBeUndefined();
  });
});
