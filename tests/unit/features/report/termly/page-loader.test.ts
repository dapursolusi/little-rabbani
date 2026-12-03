import {
  KID_APPETITE,
  KID_ATTENDANCE,
  KID_MOOD,
} from '@/features/daily-class-report/constants';
import {
  aggregateTermlyReport,
  buildTermlyReportSnapshot,
} from '@/features/report/kid/termly/aggregation';
import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import { getKidTermlyReportPage } from '@/features/report/kid/termly/services';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KidNoEligibleMonthsError, NoKidFoundError } from '@/lib/errors';

const mocks = vi.hoisted(() => ({
  today: '2026-12-05',
  getKidEnrolledTerms: vi.fn(),
  getKidBasicInfo: vi.fn(),
  findTermlyReportRow: vi.fn(),
  upsertTermlyReport: vi.fn(),
  updateTermlyReport: vi.fn(),
  getDcrsWithObservationsByKidAndMonth: vi.fn(),
}));

vi.mock('@/features/kid-enrollment/services', () => ({
  getKidEnrolledTerms: mocks.getKidEnrolledTerms,
}));
vi.mock('@/features/kid/services', () => ({
  getKidBasicInfo: mocks.getKidBasicInfo,
}));
vi.mock('@/features/report/kid/termly/repositories', () => ({
  findTermlyReportRow: mocks.findTermlyReportRow,
  upsertTermlyReport: mocks.upsertTermlyReport,
  updateTermlyReport: mocks.updateTermlyReport,
}));
vi.mock('@/features/daily-class-report/services', () => ({
  dcrService: {
    getDcrsWithObservationsByKidAndMonth:
      mocks.getDcrsWithObservationsByKidAndMonth,
  },
}));
vi.mock('@/utils/date', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/date')>();
  return { ...actual, getLocalDateString: () => mocks.today };
});

const KID = { id: 'kid-1', name: 'Aisyah Putri', nickName: 'Aya' };

// Two terms; today (2026-12-05) falls inside the second, D1 opens 2026-12-01.
const EARLIER_TERM = {
  id: 'term-1',
  name: 'Batch III 2026',
  startDate: '2026-03-01',
  endDate: '2026-06-30',
  isAutoCreated: false,
};
const TERM = {
  id: 'term-2',
  name: 'Batch IV 2026',
  startDate: '2026-08-01',
  endDate: '2026-12-15',
  isAutoCreated: false,
};
const FUTURE_TERM = {
  id: 'term-3',
  name: 'Batch V 2027',
  startDate: '2027-01-05',
  endDate: '2027-04-30',
  isAutoCreated: false,
};

const DCRS = [
  {
    date: '2026-08-03',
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
    date: '2026-08-04',
    observations: [
      {
        attendance: KID_ATTENDANCE.SICK,
        mood: null,
        appetite: null,
        notes: null,
      },
    ],
    subTheme: null,
  },
];

function persistedRow(overrides: Record<string, unknown> = {}) {
  const snapshot = buildTermlyReportSnapshot({
    aggregation: aggregateTermlyReport({
      dcrs: DCRS,
      term: TERM,
      today: mocks.today,
    }),
    term: TERM,
    aggregatedAt: '2026-12-01T00:00:00.000Z',
  });

  return {
    id: 'report-1',
    narrative: 'Laporan triwulanan',
    reportStatus: TERMLY_REPORT_STATUS.DRAFT,
    isEdited: false,
    aggregation: snapshot,
    reviewedAt: null,
    sentAt: null,
    sentBy: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  // Pin "today" per test — a test that moves it must not leak into the next.
  mocks.today = '2026-12-05';
  mocks.getKidEnrolledTerms.mockResolvedValue([EARLIER_TERM, TERM]);
  mocks.getKidBasicInfo.mockResolvedValue(KID);
  mocks.findTermlyReportRow.mockResolvedValue(undefined);
  mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue(DCRS);
});

describe('getKidTermlyReportPage term resolution', () => {
  it('uses the requested term when the kid is enrolled in it', async () => {
    const page = await getKidTermlyReportPage({
      kidId: KID.id,
      termId: EARLIER_TERM.id,
    });

    expect(page.selectedTerm).toEqual(EARLIER_TERM);
  });

  it('falls back to the term containing today for an unknown termId', async () => {
    const page = await getKidTermlyReportPage({
      kidId: KID.id,
      termId: 'nope',
    });

    expect(page.selectedTerm).toEqual(TERM);
  });

  it('falls back to the latest ended/ongoing term, never a future one', async () => {
    mocks.today = '2026-07-15';
    mocks.getKidEnrolledTerms.mockResolvedValue([
      EARLIER_TERM,
      TERM,
      FUTURE_TERM,
    ]);

    const page = await getKidTermlyReportPage({ kidId: KID.id });

    // TERM has not started yet, so the latest *ended* term wins.
    expect(page.selectedTerm).toEqual(EARLIER_TERM);
  });

  it('opens a future term only when it is requested explicitly', async () => {
    mocks.getKidEnrolledTerms.mockResolvedValue([
      EARLIER_TERM,
      TERM,
      FUTURE_TERM,
    ]);

    const page = await getKidTermlyReportPage({
      kidId: KID.id,
      termId: FUTURE_TERM.id,
    });

    expect(page.selectedTerm).toEqual(FUTURE_TERM);
  });

  it('throws the no-batch error when the kid has no enrollments', async () => {
    mocks.getKidEnrolledTerms.mockResolvedValue([]);

    await expect(
      getKidTermlyReportPage({ kidId: KID.id })
    ).rejects.toBeInstanceOf(KidNoEligibleMonthsError);
  });

  it('throws when the kid does not exist', async () => {
    mocks.getKidBasicInfo.mockResolvedValue(undefined);

    await expect(
      getKidTermlyReportPage({ kidId: KID.id })
    ).rejects.toBeInstanceOf(NoKidFoundError);
  });
});

describe('getKidTermlyReportPage evidence', () => {
  it('aggregates live over term start → min(term end, today)', async () => {
    const page = await getKidTermlyReportPage({ kidId: KID.id });

    expect(mocks.getDcrsWithObservationsByKidAndMonth).toHaveBeenCalledWith({
      kidId: KID.id,
      termId: TERM.id,
      startDate: TERM.startDate,
      endDate: mocks.today,
    });
    expect(page.aggregation.coverage.dcrOpportunityDays).toBe(2);
    expect(page.aggregation.coverage.kidObservationDays).toBe(2);
    expect(page.aggregation.coverage.presentDays).toBe(1);
  });

  it('skips the DCR read before the term starts', async () => {
    mocks.getKidEnrolledTerms.mockResolvedValue([
      EARLIER_TERM,
      TERM,
      FUTURE_TERM,
    ]);

    const page = await getKidTermlyReportPage({
      kidId: KID.id,
      termId: FUTURE_TERM.id,
    });

    expect(page.selectedTerm).toEqual(FUTURE_TERM);
    expect(mocks.getDcrsWithObservationsByKidAndMonth).not.toHaveBeenCalled();
    expect(page.aggregation.coverage.dcrOpportunityDays).toBe(0);
  });

  it('returns the persisted snapshot parsed, and flags an invalid one', async () => {
    mocks.findTermlyReportRow.mockResolvedValue(persistedRow());
    const valid = await getKidTermlyReportPage({ kidId: KID.id });
    expect(valid.parsedSnapshot).toMatchObject({ ok: true });
    expect(valid.snapshotInvalid).toBe(false);

    mocks.findTermlyReportRow.mockResolvedValue(
      persistedRow({ aggregation: { version: 999 } })
    );
    const invalid = await getKidTermlyReportPage({ kidId: KID.id });
    expect(invalid.parsedSnapshot).toEqual({ ok: false });
    expect(invalid.snapshotInvalid).toBe(true);
  });

  it('reports generation availability and term end state', async () => {
    const page = await getKidTermlyReportPage({ kidId: KID.id });

    // D1: the final month of the term, not term start.
    expect(page.generationOpensOn).toBe('2026-12-01');
    expect(page.isTermEnded).toBe(false);
  });

  it('is a read: no repository write is ever called', async () => {
    mocks.findTermlyReportRow.mockResolvedValue(persistedRow());
    await getKidTermlyReportPage({ kidId: KID.id });

    expect(mocks.upsertTermlyReport).not.toHaveBeenCalled();
    expect(mocks.updateTermlyReport).not.toHaveBeenCalled();
  });
});
