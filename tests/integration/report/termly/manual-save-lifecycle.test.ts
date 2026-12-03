import {
  KID_APPETITE,
  KID_ATTENDANCE,
  KID_MOOD,
} from '@/features/daily-class-report/constants';
import { saveTermlyReportNarrative } from '@/features/report/kid/termly/actions';
import {
  TERMLY_REPORT_STATUS,
  TermlyReportStatus,
} from '@/features/report/kid/termly/constants';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TermlyReportStore } from '../../../helpers/termly-report-store';

/**
 * Lifecycle integration for the manual path: real server action → real termly
 * service → in-memory store that mirrors the SQL constraints. Only the
 * out-of-module collaborators are faked. A disabled button is not proof of a
 * guard, so every scenario asserts the server-side outcome.
 */
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  store: undefined as unknown as TermlyReportStore,
  today: '2026-12-05',
  getTermById: vi.fn(),
  verifyKidEnrollment: vi.fn(),
  getDcrsWithObservationsByKidAndMonth: vi.fn(),
}));

vi.mock('next/headers', () => ({ headers: () => new Headers() }));
vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: mocks.getSession } },
}));
vi.mock('@/features/report/kid/termly/repositories', () => ({
  findTermlyReportRow: (
    input: Parameters<TermlyReportStore['findTermlyReportRow']>[0]
  ) => mocks.store.findTermlyReportRow(input),
  insertTermlyReportIfMissing: (
    input: Parameters<TermlyReportStore['insertTermlyReportIfMissing']>[0]
  ) => mocks.store.insertTermlyReportIfMissing(input),
  upsertTermlyReport: (
    input: Parameters<TermlyReportStore['upsertTermlyReport']>[0]
  ) => mocks.store.upsertTermlyReport(input),
  updateTermlyReport: (
    input: Parameters<TermlyReportStore['updateTermlyReport']>[0]
  ) => mocks.store.updateTermlyReport(input),
}));
vi.mock('@/features/term/services', () => ({
  getTermById: mocks.getTermById,
}));
vi.mock('@/features/kid/services', () => ({
  getKidBasicInfo: vi.fn(),
}));
vi.mock('@/features/kid-enrollment/services', () => ({
  verifyKidEnrollment: mocks.verifyKidEnrollment,
}));
vi.mock('@/features/daily-class-report/services', () => ({
  dcrService: {
    getDcrsWithObservationsByKidAndMonth:
      mocks.getDcrsWithObservationsByKidAndMonth,
  },
}));
vi.mock('@/features/report/kid/termly/ai/generate', () => ({
  generateTermlyReportDraft: vi.fn(),
}));
// Pin "today" so the clipped window is deterministic.
vi.mock('@/utils/date', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/date')>();
  return { ...actual, getLocalDateString: () => mocks.today };
});

const { createTermlyReportStore } =
  await import('../../../helpers/termly-report-store');

const KID_ID = 'b3c1d2e4-0000-4000-8000-000000000001';
const TERM_ID = 'b3c1d2e4-0000-4000-8000-000000000002';
const PARAMS = { kidId: KID_ID, termId: TERM_ID };

// Ends 2026-12-15 → D1 opens 2026-12-01; today (2026-12-05) is inside the
// final month, so the window is clipped to today.
const TERM = {
  id: TERM_ID,
  name: 'Batch IV 2026',
  startDate: '2026-08-01',
  endDate: '2026-12-15',
};

/** A stored snapshot, as a prior AI generation would have written it. */
function snapshot(aggregatedAt: string): TermlyReportSnapshot {
  return {
    version: 1,
    aggregatedAt,
    period: { termName: TERM.name, start: '2026-08-01', end: '2026-12-15' },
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

async function seedReport({
  narrative = 'Draft AI',
  status = TERMLY_REPORT_STATUS.DRAFT,
  aggregatedAt = '2026-11-01T00:00:00.000Z',
}: {
  narrative?: string;
  status?: TermlyReportStatus;
  aggregatedAt?: string;
} = {}) {
  await mocks.store.upsertTermlyReport({
    ...PARAMS,
    narrative,
    aggregation: snapshot(aggregatedAt),
  });
  mocks.store.rows[0].reportStatus = status;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store = createTermlyReportStore();
  mocks.today = '2026-12-05';
  mocks.getSession.mockResolvedValue({
    user: { id: 'owner-1', role: 'owner' },
  });
  mocks.getTermById.mockResolvedValue({ ...TERM });
  mocks.verifyKidEnrollment.mockResolvedValue({
    classSessionId: 'class-1',
  });
  mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue([]);
});

describe('saveTermlyReportNarrative', () => {
  it('creates the first report with a zeroed snapshot when there are no DCRs', async () => {
    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: 'Laporan manual',
    });

    expect(result).toMatchObject({
      success: true,
      message: 'Laporan berhasil disimpan',
    });
    expect(mocks.store.rows).toHaveLength(1);

    const row = mocks.store.rows[0];
    expect(row.narrative).toBe('Laporan manual');
    expect(row.isEdited).toBe(true);
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    // Zero observations are well-defined: 0/0 → 0%, zero counts.
    expect(row.aggregation.coverage).toMatchObject({
      dcrOpportunityDays: 0,
      kidObservationDays: 0,
      presentDays: 0,
      capturePercent: 0,
      tier: 'manual',
    });
    expect(row.aggregation.period).toMatchObject({
      termName: TERM.name,
      start: '2026-08-01',
      // The clipped window end, not the term end.
      end: '2026-12-05',
    });
  });

  it('snapshots the evidence that does exist', async () => {
    mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue(
      ['2026-08-01', '2026-08-02', '2026-08-03'].map((date) => ({
        date,
        observations: [
          {
            attendance: KID_ATTENDANCE.PRESENT,
            mood: KID_MOOD.HAPPY,
            appetite: KID_APPETITE.GOOD,
            notes: null,
          },
        ],
        subTheme: null,
      }))
    );

    await saveTermlyReportNarrative({ ...PARAMS, narrative: 'Laporan manual' });

    expect(mocks.store.rows[0].aggregation.coverage).toMatchObject({
      dcrOpportunityDays: 3,
      presentDays: 3,
      capturePercent: 100,
      // 100% capture but below the volume floor — still manual.
      tier: 'manual',
    });
  });

  it('replaces the narrative on an existing report and keeps the stored snapshot', async () => {
    await seedReport({ status: TERMLY_REPORT_STATUS.REVIEWED });
    mocks.store.rows[0].reviewedAt = new Date();

    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: 'Narasi guru',
    });

    expect(result).toMatchObject({
      success: true,
      message: 'Laporan berhasil disimpan',
    });
    // The snapshot records the evidence behind the draft, not the latest data.
    expect(mocks.getDcrsWithObservationsByKidAndMonth).not.toHaveBeenCalled();

    const row = mocks.store.rows[0];
    expect(row.narrative).toBe('Narasi guru');
    expect(row.aggregation.aggregatedAt).toBe('2026-11-01T00:00:00.000Z');
    expect(row.isEdited).toBe(true);
    // Editing invalidates a prior review (D3).
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    expect(row.reviewedAt).toBeNull();
  });

  it('treats identical content as a no-op that keeps the review', async () => {
    await seedReport({
      narrative: 'Sama persis',
      status: TERMLY_REPORT_STATUS.REVIEWED,
    });
    const reviewedAt = new Date();
    mocks.store.rows[0].reviewedAt = reviewedAt;
    // A prior manual save leaves `isEdited` true — the no-op must not key off it.
    mocks.store.rows[0].isEdited = true;

    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: 'Sama persis',
    });

    expect(result).toMatchObject({
      success: true,
      message: 'Tidak ada perubahan untuk disimpan',
    });
    const row = mocks.store.rows[0];
    expect(row.isEdited).toBe(true);
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.REVIEWED);
    expect(row.reviewedAt).toBe(reviewedAt);
  });

  it('refuses an edit when the kid is no longer enrolled', async () => {
    await seedReport({ narrative: 'Draft AI' });
    mocks.verifyKidEnrollment.mockResolvedValue(undefined);

    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: 'Narasi guru',
    });

    expect(result).toEqual({
      success: false,
      message: 'Anak tidak terdaftar dalam batch ini',
    });
    expect(mocks.store.rows[0].narrative).toBe('Draft AI');
  });

  it('refuses a sent report', async () => {
    await seedReport({ narrative: 'Final', status: TERMLY_REPORT_STATUS.SENT });

    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: 'Tidak boleh masuk',
    });

    expect(result).toEqual({
      success: false,
      message: 'Laporan sudah terkirim dan tidak dapat diubah',
    });
    expect(mocks.store.rows[0].narrative).toBe('Final');
  });

  it('refuses a term that has not started', async () => {
    mocks.getTermById.mockResolvedValue({
      ...TERM,
      startDate: '2027-01-05',
      endDate: '2027-03-31',
    });

    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: 'Laporan manual',
    });

    expect(result).toEqual({
      success: false,
      message: 'Laporan belum bisa dibuat untuk batch yang belum berjalan',
    });
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('allows a manual save before the D1 window opens (D5)', async () => {
    // The term has started (2026-08-01), but AI generation opens 2026-12-01.
    mocks.today = '2026-11-30';

    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: 'Laporan manual',
    });

    expect(result).toMatchObject({ success: true });
    expect(mocks.store.rows).toHaveLength(1);
  });

  it('rejects a non-owner session', async () => {
    mocks.getSession.mockResolvedValue({
      user: { id: 'teacher-1', role: 'teacher' },
    });

    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: 'Laporan manual',
    });

    expect(result).toEqual({
      success: false,
      message: 'Akses ditolak. Hanya Owner yang dapat mengubah laporan.',
    });
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('rejects an empty narrative', async () => {
    const result = await saveTermlyReportNarrative({
      ...PARAMS,
      narrative: '',
    });

    expect(result).toEqual({ success: false, message: 'Data tidak valid' });
    expect(mocks.store.rows).toHaveLength(0);
    expect(mocks.getDcrsWithObservationsByKidAndMonth).not.toHaveBeenCalled();
  });
});
