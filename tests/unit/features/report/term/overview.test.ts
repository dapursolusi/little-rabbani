import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { getTermlyReportOverview } from '@/features/report/term/services';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AppError,
  ReportNotReviewedError,
  TermNotEndedError,
  TermlySnapshotInvalidError,
  TermlySnapshotStaleError,
} from '@/lib/errors';

// Collaborator boundaries only. Window math, the snapshot parser and the
// summary reduction stay real.
const mocks = vi.hoisted(() => ({
  today: '2026-12-05',
  getTermById: vi.fn(),
  getKidsEnrollments: vi.fn(),
  getObservationCountsByKidSessions: vi.fn(),
  findManyByTerm: vi.fn(),
}));

vi.mock('@/features/term/services', () => ({
  getTermById: mocks.getTermById,
}));
vi.mock('@/features/kid-enrollment/services', () => ({
  getKidsEnrollments: mocks.getKidsEnrollments,
}));
vi.mock('@/features/daily-class-report/services', () => ({
  dcrService: {
    getObservationCountsByKidSessions: mocks.getObservationCountsByKidSessions,
  },
}));
vi.mock('@/features/report/kid/termly/repositories', () => ({
  findManyByTerm: mocks.findManyByTerm,
}));
vi.mock('@/utils/date', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/date')>();
  return { ...actual, getLocalDateString: () => mocks.today };
});

const TERM_ID = 'b3c1d2e4-0000-4000-8000-000000000001';
const CLASS_A = 'b3c1d2e4-0000-4000-8000-000000000002';
const CLASS_B = 'b3c1d2e4-0000-4000-8000-000000000003';
const KID_A = 'b3c1d2e4-0000-4000-8000-000000000010';
const KID_B = 'b3c1d2e4-0000-4000-8000-000000000011';
const KID_C = 'b3c1d2e4-0000-4000-8000-000000000012';
const KID_D = 'b3c1d2e4-0000-4000-8000-000000000013';

// Ends 2026-12-15 → D1 opens 2026-12-01; today (2026-12-05) is inside the
// final month, so the window is clipped to today.
const TERM = {
  id: TERM_ID,
  name: 'Batch IV 2026',
  startDate: '2026-08-01',
  endDate: '2026-12-15',
  isAutoCreated: false,
};

function enrollment(kidId: string, name: string, classSessionId = CLASS_A) {
  return {
    id: `e-${kidId}`,
    termId: TERM_ID,
    classSessionId,
    kidId,
    status: 'enrolled',
    kid: { id: kidId, name, nickName: null },
    term: { id: TERM_ID, name: TERM.name },
    classSession: { id: classSessionId, name: 'Kelas' },
  };
}

/** A stored snapshot, as a generation would have written it. */
function snapshot(periodEnd = TERM.endDate): TermlyReportSnapshot {
  return {
    version: 1,
    aggregatedAt: '2026-12-02T00:00:00.000Z',
    period: { termName: TERM.name, start: TERM.startDate, end: periodEnd },
    coverage: {
      dcrOpportunityDays: 10,
      kidObservationDays: 8,
      presentDays: 8,
      capturePercent: 80,
      moodRecordedDays: 8,
      appetiteRecordedDays: 8,
      tier: 'full',
    },
    attendance: { present: 8, absent: 2, excused: 0, sick: 0 },
    mood: { happy: 8, angry: 0, sad: 0, fear: 0, bored: 0, shy: 0 },
    appetite: { good: 8, fair: 0, small: 0, none: 0 },
    coOccurrence: { total: 8, pairs: [] },
    patterns: {
      dominantMood: 'happy',
      dominantAppetite: 'good',
      longestMoodRun: null,
      longestAppetiteRun: null,
    },
    themes: [],
    provenance: { dcrDays: 10, observationDays: 8, noteCount: 0 },
  };
}

const INPUT = { termId: TERM_ID, classSessionId: CLASS_A };

function report(
  kidId: string,
  reportStatus: (typeof TERMLY_REPORT_STATUS)[keyof typeof TERMLY_REPORT_STATUS],
  { isEdited = false, aggregation = snapshot() as unknown } = {}
) {
  return { kidId, reportStatus, isEdited, aggregation };
}

beforeEach(() => {
  mocks.today = '2026-12-05';
  mocks.getTermById.mockResolvedValue(TERM);
  mocks.getKidsEnrollments.mockResolvedValue([
    enrollment(KID_A, 'Aisyah'),
    enrollment(KID_B, 'Budi'),
  ]);
  mocks.getObservationCountsByKidSessions.mockResolvedValue({
    observationCountByKidId: { [KID_A]: 2, [KID_B]: 1 },
    dcrCountByClassSessionId: { [CLASS_A]: 3 },
  });
  mocks.findManyByTerm.mockResolvedValue([]);
});

afterEach(() => vi.clearAllMocks());

describe('getTermlyReportOverview scoping and term flags', () => {
  it('asks enrollment for the selected term and class only', async () => {
    await getTermlyReportOverview(INPUT);

    expect(mocks.getKidsEnrollments).toHaveBeenCalledWith({
      termId: TERM_ID,
      classSessionId: CLASS_A,
    });
  });

  it.each(['all', ''])('treats %j as "all classes"', async (value) => {
    await getTermlyReportOverview({ ...INPUT, classSessionId: value });

    expect(mocks.getKidsEnrollments).toHaveBeenCalledWith({
      termId: TERM_ID,
      classSessionId: undefined,
    });
  });

  it('refuses an invalid term id before any query', async () => {
    await expect(
      getTermlyReportOverview({ termId: 'nope', classSessionId: CLASS_A })
    ).rejects.toThrow(AppError);

    expect(mocks.getTermById).not.toHaveBeenCalled();
    expect(mocks.getKidsEnrollments).not.toHaveBeenCalled();
  });

  it('refuses an unknown term', async () => {
    mocks.getTermById.mockResolvedValue(undefined);

    await expect(getTermlyReportOverview(INPUT)).rejects.toThrow(
      'Batch tidak ditemukan'
    );
    expect(mocks.getKidsEnrollments).not.toHaveBeenCalled();
  });

  it('opens generation on the first day of the term final month', async () => {
    mocks.today = '2026-11-30';
    const before = await getTermlyReportOverview(INPUT);
    expect(before.generationWindowOpen).toBe(false);
    expect(before.generationOpensOn).toBe('2026-12-01');

    mocks.today = '2026-12-01';
    const onOpen = await getTermlyReportOverview(INPUT);
    expect(onOpen.generationWindowOpen).toBe(true);
  });

  it('flags a term as ended only after its end date', async () => {
    mocks.today = TERM.endDate;
    expect((await getTermlyReportOverview(INPUT)).isTermEnded).toBe(false);

    mocks.today = '2026-12-16';
    expect((await getTermlyReportOverview(INPUT)).isTermEnded).toBe(true);
  });
});

describe('getTermlyReportOverview bulk reads', () => {
  it('reads reports and counts once regardless of child and class count', async () => {
    mocks.getKidsEnrollments.mockResolvedValue([
      enrollment(KID_A, 'Aisyah', CLASS_A),
      enrollment(KID_B, 'Budi', CLASS_B),
      enrollment(KID_C, 'Citra', CLASS_A),
      enrollment(KID_D, 'Dimas', CLASS_B),
    ]);

    await getTermlyReportOverview({ ...INPUT, classSessionId: CLASS_A });

    expect(mocks.getObservationCountsByKidSessions).toHaveBeenCalledTimes(1);
    expect(mocks.findManyByTerm).toHaveBeenCalledTimes(1);
  });

  it('counts observations over the clipped term window', async () => {
    await getTermlyReportOverview(INPUT);

    // Window = term start → min(term end, today).
    expect(mocks.getObservationCountsByKidSessions).toHaveBeenCalledWith({
      classSessionIds: [CLASS_A],
      startDate: '2026-08-01',
      endDate: '2026-12-05',
    });
  });

  it('matches reports on the exact term + enrolled kid set', async () => {
    await getTermlyReportOverview(INPUT);

    expect(mocks.findManyByTerm).toHaveBeenCalledWith({
      termId: TERM_ID,
      kidIds: [KID_A, KID_B],
    });
  });

  it('returns an empty overview plus term flags for a class with no children', async () => {
    mocks.getKidsEnrollments.mockResolvedValue([]);

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids).toEqual([]);
    expect(overview.summary).toEqual({
      totalKids: 0,
      withReport: 0,
      hasEvidenceWithoutReport: 0,
      noEvidenceWithoutReport: 0,
    });
    expect(overview.generationOpensOn).toBe('2026-12-01');
    expect(overview.generationWindowOpen).toBe(true);
    expect(mocks.findManyByTerm).not.toHaveBeenCalled();
    expect(mocks.getObservationCountsByKidSessions).not.toHaveBeenCalled();
  });
});

describe('getTermlyReportOverview child facts', () => {
  it('lists every enrolled child with no tier or eligibility claim', async () => {
    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids.map((kid) => kid.name)).toEqual(['Aisyah', 'Budi']);
    expect(overview.kids[0]).toEqual({
      kidId: KID_A,
      name: 'Aisyah',
      nickName: null,
      classSessionId: CLASS_A,
      reportStatus: null,
      isEdited: false,
      snapshotInvalid: false,
      snapshotComplete: false,
      hasEvidence: true,
      sendBlockedReason: null,
    });
    expect(overview.kids[0]).not.toHaveProperty('tier');
  });

  it('never surfaces a report for a child outside the enrollment scope', async () => {
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_D, TERMLY_REPORT_STATUS.SENT),
    ]);

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids.some((kid) => kid.kidId === KID_D)).toBe(false);
    expect(overview.summary.withReport).toBe(0);
  });

  it('marks evidence per kid from the bulk observation counts', async () => {
    mocks.getObservationCountsByKidSessions.mockResolvedValue({
      observationCountByKidId: { [KID_A]: 4 },
      dcrCountByClassSessionId: { [CLASS_A]: 5 },
    });

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids[0].hasEvidence).toBe(true);
    expect(overview.kids[1].hasEvidence).toBe(false);
  });

  it('derives the summary from the same rows the list uses', async () => {
    mocks.getKidsEnrollments.mockResolvedValue([
      enrollment(KID_A, 'Aisyah'),
      enrollment(KID_B, 'Budi'),
      enrollment(KID_C, 'Citra'),
      enrollment(KID_D, 'Dimas'),
    ]);
    mocks.getObservationCountsByKidSessions.mockResolvedValue({
      observationCountByKidId: { [KID_A]: 2, [KID_B]: 1 },
      dcrCountByClassSessionId: { [CLASS_A]: 3 },
    });
    // Aisyah: report. Budi: evidence, no report. Citra: no evidence. Dimas:
    // no evidence, but a sent report exists.
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_A, TERMLY_REPORT_STATUS.DRAFT),
      report(KID_D, TERMLY_REPORT_STATUS.SENT),
    ]);

    const { summary, kids } = await getTermlyReportOverview(INPUT);

    expect(summary).toEqual({
      totalKids: 4,
      withReport: 2,
      hasEvidenceWithoutReport: 1,
      noEvidenceWithoutReport: 1,
    });
    expect(
      summary.withReport +
        summary.hasEvidenceWithoutReport +
        summary.noEvidenceWithoutReport
    ).toBe(kids.length);
  });
});

describe('getTermlyReportOverview snapshot state', () => {
  it('flags an invalid snapshot and never claims it is complete', async () => {
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_A, TERMLY_REPORT_STATUS.DRAFT, {
        aggregation: { version: 1, broken: true },
      }),
    ]);

    const overview = await getTermlyReportOverview(INPUT);
    const kid = overview.kids.find((row) => row.kidId === KID_A)!;

    expect(kid.snapshotInvalid).toBe(true);
    expect(kid.snapshotComplete).toBe(false);
    expect(kid.sendBlockedReason).toBe(new TermNotEndedError().publicMessage);
  });

  it('requires a valid full-term snapshot to be complete', async () => {
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_A, TERMLY_REPORT_STATUS.DRAFT, {
        aggregation: snapshot('2026-12-01'),
      }),
      report(KID_B, TERMLY_REPORT_STATUS.DRAFT, { isEdited: true }),
    ]);

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids[0]).toMatchObject({
      snapshotInvalid: false,
      snapshotComplete: false,
      isEdited: false,
    });
    expect(overview.kids[1]).toMatchObject({
      snapshotComplete: true,
      isEdited: true,
    });
  });
});

describe('getTermlyReportOverview send-blocked reason precedence', () => {
  it('reports term-not-ended before every other guard', async () => {
    // Draft, invalid snapshot, clipped period — the term guard still wins.
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_A, TERMLY_REPORT_STATUS.DRAFT, {
        aggregation: { broken: true },
      }),
    ]);

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids[0].sendBlockedReason).toBe(
      new TermNotEndedError().publicMessage
    );
  });

  it('reports not-reviewed once the term has ended', async () => {
    mocks.today = '2026-12-20';
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_A, TERMLY_REPORT_STATUS.DRAFT),
      report(KID_B, TERMLY_REPORT_STATUS.REVIEWED),
    ]);

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids[0].sendBlockedReason).toBe(
      new ReportNotReviewedError().publicMessage
    );
    expect(overview.kids[1].sendBlockedReason).toBeNull();
  });

  it('reports an invalid snapshot after review', async () => {
    mocks.today = '2026-12-20';
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_A, TERMLY_REPORT_STATUS.REVIEWED, {
        aggregation: { broken: true },
      }),
    ]);

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids[0].sendBlockedReason).toBe(
      new TermlySnapshotInvalidError().publicMessage
    );
  });

  it('reports a stale snapshot after a valid review', async () => {
    mocks.today = '2026-12-20';
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_A, TERMLY_REPORT_STATUS.REVIEWED, {
        aggregation: snapshot('2026-12-01'),
      }),
    ]);

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids[0].sendBlockedReason).toBe(
      new TermlySnapshotStaleError().publicMessage
    );
  });

  it('gives sent reports no send-blocked reason', async () => {
    mocks.today = '2026-12-20';
    mocks.findManyByTerm.mockResolvedValue([
      report(KID_A, TERMLY_REPORT_STATUS.SENT, {
        aggregation: snapshot('2026-12-01'),
      }),
      report(KID_B, TERMLY_REPORT_STATUS.SENT, {
        aggregation: { broken: true },
      }),
    ]);

    const overview = await getTermlyReportOverview(INPUT);

    expect(overview.kids.map((kid) => kid.sendBlockedReason)).toEqual([
      null,
      null,
    ]);
  });
});
