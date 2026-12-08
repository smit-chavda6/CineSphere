import { describe, expect, it } from 'vitest';
import { nextEpisode, progressTotals, type SeriesProgress } from '@/store/library';

const p = (watched: Record<number, number[]>): SeriesProgress => ({ counts: { 1: 3, 2: 2 }, watched, at: 0 });

describe('series progress', () => {
  it('finds the first episode not watched, in season order', () => {
    expect(nextEpisode(p({}))).toEqual({ season: 1, episode: 1 });
    expect(nextEpisode(p({ 1: [1, 2] }))).toEqual({ season: 1, episode: 3 });
    expect(nextEpisode(p({ 1: [1, 2, 3] }))).toEqual({ season: 2, episode: 1 });
    // A gap is next, even when later episodes are ticked.
    expect(nextEpisode(p({ 1: [1, 3], 2: [1] }))).toEqual({ season: 1, episode: 2 });
  });

  it('is null when everything is watched, or nothing is tracked', () => {
    expect(nextEpisode(p({ 1: [1, 2, 3], 2: [1, 2] }))).toBeNull();
    expect(nextEpisode(undefined)).toBeNull();
  });

  it('counts watched episodes, ignoring ones a season no longer has', () => {
    expect(progressTotals(p({ 1: [1, 2], 2: [1, 9] }))).toEqual({ done: 3, total: 5 });
    expect(progressTotals(undefined)).toEqual({ done: 0, total: 0 });
  });
});
