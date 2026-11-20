import {
  KID_APPETITE,
  KID_ATTENDANCE,
  KID_MOOD,
} from '@/features/daily-class-report/constants';
import {
  aggregateTermlyReport,
  buildTermlyReportSnapshot,
} from '@/features/report/kid/termly/aggregation';
import { parseTermlyReportSnapshot } from '@/features/report/kid/termly/validation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/lib/logger';

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn() },
}));

const TERM = {
  name: 'Batch I 2026',
  startDate: '2026-07-01',
  endDate: '2026-09-30',
};

const TODAY = '2026-08-15';

/** A real snapshot, produced by the actual write-path builder. */
function realSnapshot() {
  const aggregation = aggregateTermlyReport({
    dcrs: [
      {
        date: '2026-07-01',
        observations: [
          {
            attendance: KID_ATTENDANCE.PRESENT,
            mood: KID_MOOD.HAPPY,
            appetite: KID_APPETITE.GOOD,
            notes: 'Percaya diri',
          },
        ],
        subTheme: { name: 'Warna', theme: { name: 'Diri Sendiri' } },
      },
      {
        date: '2026-07-02',
        observations: [
          {
            attendance: KID_ATTENDANCE.PRESENT,
            mood: KID_MOOD.HAPPY,
            appetite: KID_APPETITE.GOOD,
            notes: null,
          },
        ],
        subTheme: { name: 'Warna', theme: { name: 'Diri Sendiri' } },
      },
      {
        date: '2026-07-03',
        observations: [
          {
            attendance: KID_ATTENDANCE.PRESENT,
            mood: KID_MOOD.HAPPY,
            appetite: KID_APPETITE.GOOD,
            notes: null,
          },
        ],
        subTheme: { name: 'Warna', theme: { name: 'Diri Sendiri' } },
      },
    ],
    term: TERM,
    today: TODAY,
  });

  return buildTermlyReportSnapshot({
    aggregation,
    term: TERM,
    aggregatedAt: '2026-08-15T10:00:00.000Z',
  });
}

describe('parseTermlyReportSnapshot', () => {
  beforeEach(() => {
    vi.mocked(logger.warn).mockClear();
  });

  it('accepts a snapshot with populated runs and co-occurrence pairs', () => {
    const snapshot = realSnapshot();

    // The fixture must exercise the nullable-branch schemas, not just nulls.
    expect(snapshot.patterns.longestMoodRun).not.toBeNull();
    expect(snapshot.coOccurrence.pairs.length).toBeGreaterThan(0);
    expect(parseTermlyReportSnapshot(snapshot).ok).toBe(true);
  });

  it('accepts a snapshot produced by buildTermlyReportSnapshot', () => {
    const snapshot = realSnapshot();

    expect(parseTermlyReportSnapshot(snapshot)).toEqual({
      ok: true,
      snapshot,
    });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('returns { ok: false } for null without throwing', () => {
    expect(parseTermlyReportSnapshot(null)).toEqual({ ok: false });
  });

  it('rejects a missing required block', () => {
    const withoutPatterns: Record<string, unknown> = { ...realSnapshot() };
    delete withoutPatterns.patterns;

    expect(parseTermlyReportSnapshot(withoutPatterns)).toEqual({ ok: false });
  });

  it('rejects an extra-typed field', () => {
    const snapshot = realSnapshot();

    expect(
      parseTermlyReportSnapshot({
        ...snapshot,
        themes: [...snapshot.themes, 42],
      })
    ).toEqual({ ok: false });
  });

  it('rejects a wrong version', () => {
    expect(
      parseTermlyReportSnapshot({ ...realSnapshot(), version: 2 })
    ).toEqual({ ok: false });
  });

  it('rejects an array where an object belongs', () => {
    const snapshot = realSnapshot();

    expect(parseTermlyReportSnapshot({ ...snapshot, coverage: [] })).toEqual({
      ok: false,
    });
    expect(parseTermlyReportSnapshot({ ...snapshot, attendance: [] })).toEqual({
      ok: false,
    });
  });

  it('logs the failing schema path without the stored payload', () => {
    parseTermlyReportSnapshot({ ...realSnapshot(), version: 2 });

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      { path: 'version' },
      'parseTermlyReportSnapshot'
    );
  });
});
