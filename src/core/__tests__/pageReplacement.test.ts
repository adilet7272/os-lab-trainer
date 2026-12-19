import { describe, expect, it } from 'vitest';

import {
  checkBeladyAnomaly,
  clockPageReplacement,
  fifoPageReplacement,
  lruPageReplacement,
  optimalPageReplacement,
  simulatePageReplacement,
} from '../pageReplacement';

const classic = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];

describe('Page Replacement core', () => {
  it('runs FIFO on a typical sequence', () => {
    const result = fifoPageReplacement([1, 2, 3, 1, 4, 2], 3);

    expect(result.pageFaults).toBe(4);
    expect(result.pageHits).toBe(2);
    expect(result.trace[3].hit).toBe(true);
    expect(result.trace[4].evictedPage).toBe(1);
  });

  it('runs LRU and evicts the least recently used page', () => {
    const result = lruPageReplacement([7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1], 3);

    expect(result.pageFaults).toBe(10);
    expect(result.pageHits).toBe(4);
    expect(result.trace.find((step) => step.evictedPage)?.evictedPage).toBe(7);
  });

  it('runs Optimal and evicts the page used farthest in the future', () => {
    const result = optimalPageReplacement([7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3], 3);

    expect(result.pageFaults).toBe(7);
    expect(result.trace[3].evictedPage).toBe(7);
  });

  it('runs Clock and follows reference bits', () => {
    const result = clockPageReplacement([1, 2, 3, 1, 4, 2], 3);

    expect(result.pageFaults).toBe(4);
    expect(result.pageHits).toBe(2);
    expect(result.trace[4]).toMatchObject({
      frames: [4, 2, 3],
      hit: false,
      fault: true,
      evictedPage: 1,
      pointerIndex: 1,
    });
    expect(result.trace[4].reason).toContain('обнулил биты');
  });

  it('detects the classic Belady anomaly', () => {
    const sequence = [3, 2, 1, 0, 3, 2, 4, 3, 2, 1, 0, 4];
    const result = checkBeladyAnomaly(sequence, 3);

    expect(result.faultsAtFrameCount).toBe(9);
    expect(result.faultsAtNextFrameCount).toBe(10);
    expect(result.anomalyDetected).toBe(true);
  });

  it('compares all replacement algorithms on the Belady sequence', () => {
    const sequence = [3, 2, 1, 0, 3, 2, 4, 3, 2, 1, 0, 4];
    const cases = [
      { algorithm: 'FIFO', pageFaults: 9 },
      { algorithm: 'LRU', pageFaults: 10 },
      { algorithm: 'Optimal', pageFaults: 7 },
      { algorithm: 'Clock', pageFaults: 9 },
    ] as const;

    for (const { algorithm, pageFaults } of cases) {
      const result = simulatePageReplacement({
        referenceString: sequence,
        frameCount: 3,
        algorithm,
      });

      expect(result.pageFaults).toBe(pageFaults);
      expect(result.pageHits).toBe(sequence.length - pageFaults);
    }
  });

  it('returns zero metrics for an empty reference string', () => {
    const result = simulatePageReplacement([], 3, 'FIFO');

    expect(result).toEqual({
      trace: [],
      totalRequests: 0,
      pageFaults: 0,
      pageHits: 0,
      hitRatio: 0,
      faultRate: 0,
    });
  });

  it('rejects frameCount less than or equal to zero', () => {
    expect(() => fifoPageReplacement([1, 2], 0)).toThrow(
      'Frame count must be a positive integer',
    );
    expect(() => fifoPageReplacement([1, 2], 1.5)).toThrow(
      'Frame count must be a positive integer',
    );
  });

  it('counts repeated accesses as hits', () => {
    const result = lruPageReplacement([1, 1, 1], 2);

    expect(result.pageFaults).toBe(1);
    expect(result.pageHits).toBe(2);
    expect(result.hitRatio).toBe(2 / 3);
    expect(result.faultRate).toBe(1 / 3);
  });

  it('validates negative page numbers', () => {
    expect(() => optimalPageReplacement([-1, 0], 2)).toThrow(
      'Page numbers must be non-negative integers',
    );
  });

  it('supports the unified config API', () => {
    const result = simulatePageReplacement({
      referenceString: classic,
      frameCount: 3,
      algorithm: 'LRU',
    });

    expect(result.totalRequests).toBe(classic.length);
  });
});
