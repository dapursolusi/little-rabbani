import { reviewTermlyReport } from '@/features/report/kid/termly/actions';
import {
  TERMLY_REPORT_STATUS,
  TermlyReportStatus,
} from '@/features/report/kid/termly/constants';
import type {
  TermlyEligibilityTier,
  TermlyReportSnapshot,
} from '@/features/report/kid/termly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TermlyReportStore } from '../../../helpers/termly-report-store';

/**
 * Lifecycle integration for review: real server action → real termly service
 * → in-memory store. Review eligibility must come from the persisted snapshot
 * (D4), never a live recomputation — the DCR read is asserted to stay uncalled.
 */
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  store: undefined as unknown as TermlyReportStore,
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

const { createTermlyReportStore } =
  await import('../../../helpers/termly-report-store');

const KID_ID = 'b3c1d2e4-0000-4000-8000-000000000001';
const TERM_ID = 'b3c1d2e4-0000-4000-8000-000000000002';
const PARAMS = { kidId: KID_ID, termId: TERM_ID };

const TERM = {
  id: TERM_ID,
  name: 'Batch IV 2026',
  startDate: '2026-08-01',
  endDate: '2026-12-15',
};

function snapshot(tier: TermlyEligibilityTier = 'full') {
  const value: TermlyReportSnapshot = {
    version: 1,
    aggregatedAt: '2026-11-01T00:00:00.000Z',
    period: { termName: TERM.name, start: '2026-08-01', end: '2026-12-15' },
    coverage: {
      dcrOpportunityDays: 10,
      kidObservationDays: 8,
      presentDays: 8,
      capturePercent: 80,
      moodRecordedDays: 8,
      appetiteRecordedDays: 8,
      tier,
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

  return value;
}

async function seedReport({
  narrative = 'Draft AI',
  status = TERMLY_REPORT_STATUS.DRAFT,
  tier = 'full' as TermlyEligibilityTier,
  isEdited = false,
}: {
  narrative?: string;
  status?: TermlyReportStatus;
  tier?: TermlyEligibilityTier;
  isEdited?: boolean;
} = {}) {
  await mocks.store.upsertTermlyReport({
    ...PARAMS,
    narrative,
    aggregation: snapshot(tier),
    isEdited,
  });
  mocks.store.rows[0].reportStatus = status;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store = createTermlyReportStore();
  mocks.getSession.mockResolvedValue({
    user: { id: 'owner-1', role: 'owner' },
  });
  mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue([]);
});

describe('reviewTermlyReport', () => {
  it('reviews a full-tier draft and records the review time', async () => {
    await seedReport({ tier: 'full' });

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toMatchObject({
      success: true,
      message: 'Laporan ditandai sudah direview',
    });
    const row = mocks.store.rows[0];
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.REVIEWED);
    expect(row.reviewedAt).toBeInstanceOf(Date);
    // Nothing else changes — no narrative or edit flag rewrite.
    expect(row.narrative).toBe('Draft AI');
    expect(row.isEdited).toBe(false);
  });

  it('reviews a manual-tier draft', async () => {
    await seedReport({ tier: 'manual', isEdited: true });

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toMatchObject({ success: true });
    expect(mocks.store.rows[0].reportStatus).toBe(
      TERMLY_REPORT_STATUS.REVIEWED
    );
  });

  it('refuses an unedited assisted-tier draft and writes nothing', async () => {
    await seedReport({ tier: 'assisted', isEdited: false });

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan ini perlu diedit guru terlebih dahulu sebelum direview',
    });
    const row = mocks.store.rows[0];
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    expect(row.reviewedAt).toBeNull();
  });

  it('reviews an edited assisted-tier draft', async () => {
    await seedReport({ tier: 'assisted', isEdited: true });

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toMatchObject({ success: true });
    expect(mocks.store.rows[0].reportStatus).toBe(
      TERMLY_REPORT_STATUS.REVIEWED
    );
  });

  it('reads the tier from the persisted snapshot, never a live aggregation', async () => {
    // Any live read would explode — the stored snapshot is the only source.
    await seedReport({ tier: 'full', isEdited: false });
    mocks.getDcrsWithObservationsByKidAndMonth.mockRejectedValue(
      new Error('review must not recompute coverage')
    );

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toMatchObject({ success: true });
    expect(mocks.getDcrsWithObservationsByKidAndMonth).not.toHaveBeenCalled();
  });

  it('refuses an empty narrative', async () => {
    await seedReport({ narrative: '   ' });

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan masih kosong. Isi narasi sebelum direview',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
  });

  it('refuses a sent report', async () => {
    await seedReport({ status: TERMLY_REPORT_STATUS.SENT });

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan sudah terkirim dan tidak dapat diubah',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(TERMLY_REPORT_STATUS.SENT);
  });

  it('refuses a missing report', async () => {
    const result = await reviewTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan tidak ditemukan',
    });
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('refuses an invalid persisted snapshot without writing', async () => {
    await seedReport({ tier: 'full' });
    mocks.store.rows[0].aggregation = {
      version: 1,
    } as unknown as TermlyReportSnapshot;

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message:
        'Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.',
    });
    const row = mocks.store.rows[0];
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    expect(row.reviewedAt).toBeNull();
  });

  it('rejects a non-owner session', async () => {
    await seedReport({ tier: 'full' });
    mocks.getSession.mockResolvedValue({
      user: { id: 'teacher-1', role: 'teacher' },
    });

    const result = await reviewTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Akses ditolak. Hanya Owner yang dapat mengubah laporan.',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
  });

  it('rejects malformed input before touching the store', async () => {
    const result = await reviewTermlyReport({ kidId: 'nope', termId: TERM_ID });

    expect(result).toEqual({ success: false, message: 'Data tidak valid' });
    expect(mocks.store.rows).toHaveLength(0);
  });
});
