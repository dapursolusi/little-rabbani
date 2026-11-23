import {
  KID_APPETITE,
  KID_ATTENDANCE,
  KID_MOOD,
} from '@/features/daily-class-report/constants';
import {
  aggregateTermlyReport,
  buildTermlyReportSnapshot,
  eligibilityTier,
  generationOpensOn,
  termWindow,
} from '@/features/report/kid/termly/aggregation';
import type {
  TermlyDcrInput,
  TermlyObservationInput,
  TermlyTermInput,
} from '@/features/report/kid/termly/types';
import { describe, expect, it } from 'vitest';

const TERM: TermlyTermInput = {
  name: 'Batch I 2026',
  startDate: '2026-07-01',
  endDate: '2026-09-30',
};

// Fixed "today" inside the term — every window assertion is deterministic.
const TODAY = '2026-08-15';

function observation(
  overrides: Partial<TermlyObservationInput> = {}
): TermlyObservationInput {
  return {
    attendance: KID_ATTENDANCE.PRESENT,
    mood: KID_MOOD.HAPPY,
    appetite: KID_APPETITE.GOOD,
    notes: null,
    ...overrides,
  };
}

function dcr(
  date: string,
  observations: TermlyObservationInput[] = [observation()],
  theme: { theme: string; subTheme: string } | null = null
): TermlyDcrInput {
  return {
    date,
    observations,
    subTheme: theme
      ? { name: theme.subTheme, theme: { name: theme.theme } }
      : null,
  };
}

function aggregate(
  dcrs: TermlyDcrInput[],
  term: TermlyTermInput = TERM,
  today = TODAY
) {
  return aggregateTermlyReport({ dcrs, term, today });
}

describe('termWindow', () => {
  it('clips the end to today while the term is in progress', () => {
    expect(termWindow(TERM, TODAY)).toEqual({
      start: '2026-07-01',
      end: '2026-08-15',
    });
  });

  it('uses the term end once the term has ended', () => {
    expect(termWindow(TERM, '2026-10-05')).toEqual({
      start: '2026-07-01',
      end: '2026-09-30',
    });
  });

  it('returns null before the term starts', () => {
    expect(termWindow(TERM, '2026-06-30')).toBeNull();
  });
});

describe('generationOpensOn (D1)', () => {
  it('opens on the first of the month containing the term end', () => {
    expect(
      generationOpensOn({
        name: 'Batch I 2026',
        startDate: '2026-07-01',
        endDate: '2026-09-30',
      })
    ).toBe('2026-09-01');
  });

  it('opens on the term start when the term starts inside the final month', () => {
    expect(
      generationOpensOn({
        name: 'Batch II 2026',
        startDate: '2026-09-15',
        endDate: '2026-09-30',
      })
    ).toBe('2026-09-15');
  });

  it('is a fixed date for an already-ended term', () => {
    expect(
      generationOpensOn({
        name: 'Batch 2025',
        startDate: '2025-01-10',
        endDate: '2025-04-30',
      })
    ).toBe('2025-04-01');
  });
});

describe('capture coverage', () => {
  it('is kid observation days over recorded DCR days, rounded', () => {
    const result = aggregate([
      dcr('2026-07-01'),
      dcr('2026-07-02'),
      dcr('2026-07-03', []),
    ]);

    expect(result.coverage).toMatchObject({
      dcrOpportunityDays: 3,
      kidObservationDays: 2,
      capturePercent: 67,
    });
  });

  it('counts absent-only observations as recorded evidence, not as present days', () => {
    const result = aggregate([
      dcr('2026-07-01', [
        observation({
          attendance: KID_ATTENDANCE.ABSENT,
          mood: null,
          appetite: null,
        }),
      ]),
      dcr('2026-07-02', [
        observation({
          attendance: KID_ATTENDANCE.SICK,
          mood: null,
          appetite: null,
        }),
      ]),
    ]);

    expect(result.coverage).toMatchObject({
      dcrOpportunityDays: 2,
      kidObservationDays: 2,
      presentDays: 0,
      capturePercent: 100,
      moodRecordedDays: 0,
      appetiteRecordedDays: 0,
    });
    // Absent days are in the attendance distribution…
    expect(result.attendance[KID_ATTENDANCE.ABSENT]).toBe(1);
    expect(result.attendance[KID_ATTENDANCE.SICK]).toBe(1);
    // …but never in the mood/appetite denominators.
    expect(Object.values(result.mood).reduce((a, b) => a + b, 0)).toBe(0);
    expect(result.coOccurrence).toEqual({ total: 0, pairs: [] });
  });

  it('is 0% with zero DCRs and stays well-defined', () => {
    const result = aggregate([]);

    expect(result.coverage).toMatchObject({
      dcrOpportunityDays: 0,
      kidObservationDays: 0,
      presentDays: 0,
      capturePercent: 0,
      tier: 'manual',
    });
    expect(result.notes).toEqual([]);
    expect(result.themes).toEqual([]);
  });

  it('is 0% when DCRs exist but the child has no observations', () => {
    const result = aggregate([dcr('2026-07-01', []), dcr('2026-07-02', [])]);

    expect(result.coverage).toMatchObject({
      dcrOpportunityDays: 2,
      kidObservationDays: 0,
      capturePercent: 0,
      tier: 'manual',
    });
  });

  it('aggregates a not-yet-started term to zeros', () => {
    const result = aggregate([dcr('2026-07-01')], TERM, '2026-06-15');

    expect(result.coverage.dcrOpportunityDays).toBe(0);
    expect(result.attendance[KID_ATTENDANCE.PRESENT]).toBe(0);
  });

  it('excludes observations outside the clipped in-progress window', () => {
    const result = aggregate([
      dcr('2026-06-30'), // before the term
      dcr('2026-07-10'),
      dcr('2026-08-20'), // after "today"
    ]);

    expect(result.coverage).toMatchObject({
      dcrOpportunityDays: 1,
      kidObservationDays: 1,
    });
    expect(result.window.end).toBe(TODAY);
  });
});

describe('eligibilityTier', () => {
  it('is full at or above the full threshold', () => {
    expect(eligibilityTier({ capturePercent: 75, presentDays: 10 })).toBe(
      'full'
    );
    expect(eligibilityTier({ capturePercent: 100, presentDays: 10 })).toBe(
      'full'
    );
  });

  it('is assisted between the assisted and full thresholds', () => {
    expect(eligibilityTier({ capturePercent: 74, presentDays: 10 })).toBe(
      'assisted'
    );
    expect(eligibilityTier({ capturePercent: 50, presentDays: 10 })).toBe(
      'assisted'
    );
  });

  it('is manual below the assisted threshold or with no evidence', () => {
    expect(eligibilityTier({ capturePercent: 49, presentDays: 10 })).toBe(
      'manual'
    );
    expect(eligibilityTier({ capturePercent: 0, presentDays: 0 })).toBe(
      'manual'
    );
  });

  it('is manual below the approved volume floor even at full capture', () => {
    expect(eligibilityTier({ capturePercent: 100, presentDays: 9 })).toBe(
      'manual'
    );
    expect(eligibilityTier({ capturePercent: 100, presentDays: 10 })).toBe(
      'full'
    );
  });
});

describe('distributions', () => {
  it('counts attendance, mood and appetite over enum values', () => {
    const result = aggregate([
      dcr('2026-07-01', [observation()]),
      dcr('2026-07-02', [
        observation({ mood: KID_MOOD.SAD, appetite: KID_APPETITE.SMALL }),
      ]),
      dcr('2026-07-03', [
        observation({
          attendance: KID_ATTENDANCE.EXCUSED,
          mood: null,
          appetite: null,
        }),
      ]),
    ]);

    expect(result.attendance).toEqual({
      present: 2,
      absent: 0,
      excused: 1,
      sick: 0,
    });
    expect(result.mood).toEqual({
      happy: 1,
      angry: 0,
      sad: 1,
      fear: 0,
      bored: 0,
      shy: 0,
    });
    expect(result.appetite).toEqual({
      good: 1,
      fair: 0,
      small: 1,
      none: 0,
    });
  });
});

describe('dominant values', () => {
  it('picks the highest count', () => {
    const result = aggregate([
      dcr('2026-07-01'),
      dcr('2026-07-02'),
      dcr('2026-07-03', [observation({ mood: KID_MOOD.SHY })]),
    ]);

    expect(result.patterns.dominantMood).toBe(KID_MOOD.HAPPY);
    expect(result.patterns.dominantAppetite).toBe(KID_APPETITE.GOOD);
  });

  it('returns null on a tie — a tie is not evidence', () => {
    const result = aggregate([
      dcr('2026-07-01', [observation({ appetite: KID_APPETITE.SMALL })]),
      dcr('2026-07-02', [
        observation({ mood: KID_MOOD.SAD, appetite: KID_APPETITE.SMALL }),
      ]),
    ]);

    expect(result.patterns.dominantMood).toBeNull();
    // Appetite is unanimous, so it is still dominant.
    expect(result.patterns.dominantAppetite).toBe(KID_APPETITE.SMALL);
  });

  it('returns null when there are no values at all', () => {
    const result = aggregate([
      dcr('2026-07-01', [
        observation({
          attendance: KID_ATTENDANCE.ABSENT,
          mood: null,
          appetite: null,
        }),
      ]),
    ]);

    expect(result.patterns.dominantMood).toBeNull();
    expect(result.patterns.dominantAppetite).toBeNull();
  });
});

describe('mood × appetite co-occurrence', () => {
  it('counts pairs and keeps the denominator consistent with the counts', () => {
    const result = aggregate([
      dcr('2026-07-01'),
      dcr('2026-07-02'),
      dcr('2026-07-03', [
        observation({ mood: KID_MOOD.SAD, appetite: KID_APPETITE.NONE }),
      ]),
      // Absent day: no mood/appetite, so it never enters the denominator.
      dcr('2026-07-04', [
        observation({
          attendance: KID_ATTENDANCE.ABSENT,
          mood: null,
          appetite: null,
        }),
      ]),
    ]);

    expect(result.coOccurrence.total).toBe(3);
    expect(result.coOccurrence.pairs).toEqual([
      { mood: KID_MOOD.HAPPY, appetite: KID_APPETITE.GOOD, count: 2 },
      { mood: KID_MOOD.SAD, appetite: KID_APPETITE.NONE, count: 1 },
    ]);
    expect(
      result.coOccurrence.pairs.reduce((sum, pair) => sum + pair.count, 0)
    ).toBe(result.coOccurrence.total);
  });

  it('orders pairs by mood then appetite enum order', () => {
    const result = aggregate([
      dcr('2026-07-01', [
        observation({ mood: KID_MOOD.SHY, appetite: KID_APPETITE.GOOD }),
      ]),
      dcr('2026-07-02', [
        observation({ mood: KID_MOOD.HAPPY, appetite: KID_APPETITE.NONE }),
      ]),
      dcr('2026-07-03', [
        observation({ mood: KID_MOOD.HAPPY, appetite: KID_APPETITE.GOOD }),
      ]),
    ]);

    expect(result.coOccurrence.pairs.map((pair) => pair.mood)).toEqual([
      KID_MOOD.HAPPY,
      KID_MOOD.HAPPY,
      KID_MOOD.SHY,
    ]);
  });
});

describe('recurring runs', () => {
  it('reports a run of at least three consecutive present days', () => {
    const result = aggregate([
      dcr('2026-07-01', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-02', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-03', [observation({ mood: KID_MOOD.SHY })]),
    ]);

    expect(result.patterns.longestMoodRun).toEqual({
      value: KID_MOOD.SHY,
      days: 3,
      from: '2026-07-01',
      to: '2026-07-03',
    });
  });

  it('does not report a run shorter than three days', () => {
    const result = aggregate([dcr('2026-07-01'), dcr('2026-07-02')]);

    expect(result.patterns.longestMoodRun).toBeNull();
    expect(result.patterns.longestAppetiteRun).toBeNull();
  });

  it('a different value interrupts the run', () => {
    const result = aggregate([
      dcr('2026-07-01', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-02', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-03', [observation({ mood: KID_MOOD.HAPPY })]),
      dcr('2026-07-04', [observation({ mood: KID_MOOD.SHY })]),
    ]);

    expect(result.patterns.longestMoodRun).toBeNull();
  });

  it('runs span consecutive present observation dates, so an absent day does not interrupt', () => {
    const result = aggregate([
      dcr('2026-07-01', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-02', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-03', [
        observation({
          attendance: KID_ATTENDANCE.ABSENT,
          mood: null,
          appetite: null,
        }),
      ]),
      dcr('2026-07-04', [observation({ mood: KID_MOOD.SHY })]),
    ]);

    // Spec §2.6: consecutive *present* dates — not calendar days.
    expect(result.patterns.longestMoodRun).toEqual({
      value: KID_MOOD.SHY,
      days: 3,
      from: '2026-07-01',
      to: '2026-07-04',
    });
  });

  it('keeps the earliest of two equal-length runs', () => {
    const result = aggregate([
      dcr('2026-07-01', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-02', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-03', [observation({ mood: KID_MOOD.SHY })]),
      dcr('2026-07-04', [observation({ mood: KID_MOOD.ANGRY })]),
      dcr('2026-07-05', [observation({ mood: KID_MOOD.ANGRY })]),
      dcr('2026-07-06', [observation({ mood: KID_MOOD.ANGRY })]),
    ]);

    expect(result.patterns.longestMoodRun?.from).toBe('2026-07-01');
  });
});

describe('qualitative evidence', () => {
  it('collects non-blank notes chronologically with their dates', () => {
    const result = aggregate([
      dcr('2026-07-01', [observation({ notes: '  ' })]),
      dcr('2026-07-02', [observation({ notes: 'Makan sendiri' })]),
      dcr('2026-07-03', [observation({ notes: 'Berbagi mainan' })]),
    ]);

    expect(result.notes).toEqual([
      { date: '2026-07-02', note: 'Makan sendiri' },
      { date: '2026-07-03', note: 'Berbagi mainan' },
    ]);
  });

  it('lists distinct theme and sub-theme names by first appearance', () => {
    const result = aggregate([
      dcr('2026-07-01', [observation()], {
        theme: 'Tumbuhan',
        subTheme: 'Daun',
      }),
      dcr('2026-07-02', [observation()], {
        theme: 'Tumbuhan',
        subTheme: 'Bunga',
      }),
      dcr('2026-07-03', [observation()], { theme: 'Hewan', subTheme: 'Daun' }),
    ]);

    expect(result.themes).toEqual(['Tumbuhan', 'Daun', 'Bunga', 'Hewan']);
  });
});

describe('buildTermlyReportSnapshot', () => {
  it('captures the aggregation, period and provenance without duplicating notes', () => {
    const aggregation = aggregate([
      dcr('2026-07-01', [observation({ notes: 'Percaya diri' })]),
      dcr('2026-07-02'),
    ]);
    const snapshot = buildTermlyReportSnapshot({
      aggregation,
      term: TERM,
      aggregatedAt: '2026-08-15T10:00:00.000Z',
    });

    expect(snapshot).toMatchObject({
      version: 1,
      aggregatedAt: '2026-08-15T10:00:00.000Z',
      period: {
        termName: 'Batch I 2026',
        start: '2026-07-01',
        end: TODAY,
      },
      coverage: aggregation.coverage,
      provenance: { dcrDays: 2, observationDays: 2, noteCount: 1 },
    });
    expect(snapshot).not.toHaveProperty('notes');
    expect(JSON.stringify(snapshot)).not.toContain('Percaya diri');
  });

  it('is valid for a zero-observation snapshot', () => {
    const snapshot = buildTermlyReportSnapshot({
      aggregation: aggregate([]),
      term: TERM,
      aggregatedAt: '2026-08-15T10:00:00.000Z',
    });

    expect(snapshot.coverage.capturePercent).toBe(0);
    expect(snapshot.provenance).toEqual({
      dcrDays: 0,
      observationDays: 0,
      noteCount: 0,
    });
  });
});
