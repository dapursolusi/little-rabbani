import {
  KID_APPETITE,
  KID_ATTENDANCE,
  KID_MOOD,
} from '@/features/daily-class-report/constants';
import { refreshTermlyReportEvidence } from '@/features/report/kid/termly/actions';
import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TermlyReportStore } from '../../../helpers/termly-report-store';

/**
 * Lifecycle integration for TR-09D evidence refresh: real server action →
 * real termly service → in-memory store. Refresh replaces the snapshot and
 * lifecycle only; the narrative must come through byte-identical.
 */
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  store: undefined as unknown as TermlyReportStore,
  today: '2026-12-20',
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
vi.mock('@/utils/date', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/date')>();
  return { ...actual, getLocalDateString: () => mocks.today };
});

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

/** A preliminary snapshot, clipped to the generation day before term end. */
function snapshot(): TermlyReportSnapshot {
  return {
    version: 1,
    aggregatedAt: '2026-12-01T00:00:00.000Z',
    period: { termName: TERM.name, start: '2026-08-01', end: '2026-12-01' },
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

const NARRATIVE = 'Narasi guru — tidak boleh berubah.\n\nParagraf kedua.';

async function seedReport({
  isEdited = true,
  status = TERMLY_REPORT_STATUS.DRAFT,
}: {
  isEdited?: boolean;
  status?: (typeof TERMLY_REPORT_STATUS)[keyof typeof TERMLY_REPORT_STATUS];
} = {}) {
  await mocks.store.upsertTermlyReport({
    ...PARAMS,
    narrative: NARRATIVE,
    aggregation: snapshot(),
    isEdited,
  });
  mocks.store.rows[0].reportStatus = status;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store = createTermlyReportStore();
  mocks.today = '2026-12-20';
  mocks.getSession.mockResolvedValue({
    user: { id: 'owner-1', role: 'owner' },
  });
  mocks.getTermById.mockResolvedValue({ ...TERM });
  mocks.verifyKidEnrollment.mockResolvedValue({ classSessionId: 'class-1' });
  mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue([]);
});

describe('refreshTermlyReportEvidence', () => {
  it('recomputes the snapshot over the full term and preserves the narrative', async () => {
    await seedReport();

    const result = await refreshTermlyReportEvidence(PARAMS);

    expect(result).toMatchObject({
      success: true,
      message: 'Data pendukung laporan berhasil diperbarui',
    });
    const row = mocks.store.rows[0];
    expect(row.narrative).toBe(NARRATIVE);
    expect(row.isEdited).toBe(true);
    // Full-term window post-end, not clipped to the generation day.
    expect(row.aggregation.period.end).toBe(TERM.endDate);
    expect(row.aggregation.aggregatedAt).not.toBe('2026-12-01T00:00:00.000Z');
  });

  it('invalidates a prior review', async () => {
    await seedReport({ status: TERMLY_REPORT_STATUS.REVIEWED });
    mocks.store.rows[0].reviewedAt = new Date();

    const result = await refreshTermlyReportEvidence(PARAMS);

    expect(result).toMatchObject({ success: true });
    const row = mocks.store.rows[0];
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    expect(row.reviewedAt).toBeNull();
  });

  it('aggregates the evidence that does exist after term end', async () => {
    await seedReport();
    mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue(
      ['2026-12-10', '2026-12-11'].map((date) => ({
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

    await refreshTermlyReportEvidence(PARAMS);

    expect(mocks.getDcrsWithObservationsByKidAndMonth).toHaveBeenCalledWith({
      kidId: KID_ID,
      termId: TERM_ID,
      startDate: TERM.startDate,
      endDate: TERM.endDate,
    });
    expect(mocks.store.rows[0].aggregation.coverage).toMatchObject({
      dcrOpportunityDays: 2,
      presentDays: 2,
    });
  });

  it('refuses an unedited AI draft with the regeneration message', async () => {
    await seedReport({ isEdited: false });

    const result = await refreshTermlyReportEvidence(PARAMS);

    expect(result).toEqual({
      success: false,
      message:
        'Laporan hasil AI perlu dibuat ulang, bukan diperbarui, agar narasi sesuai data terbaru.',
    });
    expect(mocks.store.rows[0].aggregation.aggregatedAt).toBe(
      '2026-12-01T00:00:00.000Z'
    );
    expect(mocks.getDcrsWithObservationsByKidAndMonth).not.toHaveBeenCalled();
  });

  it('refuses before the term has ended', async () => {
    await seedReport();
    mocks.today = TERM.endDate;

    const result = await refreshTermlyReportEvidence(PARAMS);

    expect(result).toEqual({
      success: false,
      message:
        'Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.',
    });
    expect(mocks.getDcrsWithObservationsByKidAndMonth).not.toHaveBeenCalled();
  });

  it('refuses a sent report', async () => {
    await seedReport({ status: TERMLY_REPORT_STATUS.SENT });

    const result = await refreshTermlyReportEvidence(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan sudah terkirim dan tidak dapat diubah',
    });
  });

  it('refuses when the report does not exist', async () => {
    const result = await refreshTermlyReportEvidence(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan tidak ditemukan',
    });
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('rejects a non-owner session', async () => {
    await seedReport();
    mocks.getSession.mockResolvedValue({
      user: { id: 'teacher-1', role: 'teacher' },
    });

    const result = await refreshTermlyReportEvidence(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Akses ditolak. Hanya Owner yang dapat mengubah laporan.',
    });
    expect(mocks.getDcrsWithObservationsByKidAndMonth).not.toHaveBeenCalled();
  });
});
