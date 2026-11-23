import { sendTermlyReport } from '@/features/report/kid/termly/actions';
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
 * Lifecycle integration for send: real server action → real termly service →
 * in-memory store. Send is the terminal transition; its guard order is fixed
 * by TR-09C and mirrored by TR-10D's disabled reasons, so every refusal is
 * asserted by its message and by the row staying untouched.
 */
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  store: undefined as unknown as TermlyReportStore,
  today: '2026-12-16',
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
// Pin "today" so the term-end guard is deterministic.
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

/** A complete-term snapshot: `period.end` equals the term's end date. */
function snapshot({
  tier = 'full' as TermlyEligibilityTier,
  periodEnd = TERM.endDate,
}: { tier?: TermlyEligibilityTier; periodEnd?: string } = {}) {
  const value: TermlyReportSnapshot = {
    version: 1,
    aggregatedAt: '2026-11-01T00:00:00.000Z',
    period: { termName: TERM.name, start: TERM.startDate, end: periodEnd },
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
  narrative = 'Laporan triwulanan Aisyah.',
  status = TERMLY_REPORT_STATUS.REVIEWED,
  periodEnd = TERM.endDate,
}: {
  narrative?: string;
  status?: TermlyReportStatus;
  periodEnd?: string;
} = {}) {
  await mocks.store.upsertTermlyReport({
    ...PARAMS,
    narrative,
    aggregation: snapshot({ periodEnd }),
  });
  mocks.store.rows[0].reportStatus = status;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store = createTermlyReportStore();
  mocks.today = '2026-12-16';
  mocks.getTermById.mockResolvedValue(TERM);
  mocks.getSession.mockResolvedValue({
    user: { id: 'owner-1', role: 'owner' },
  });
});

describe('sendTermlyReport', () => {
  it('sends a reviewed report with a complete-term snapshot after the term ends', async () => {
    await seedReport();

    const result = await sendTermlyReport(PARAMS);

    expect(result).toMatchObject({
      success: true,
      message: 'Laporan berhasil dikirim',
    });
    const row = mocks.store.rows[0];
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.SENT);
    expect(row.sentAt).toBeInstanceOf(Date);
    expect(row.sentBy).toBe('owner-1');
    // Send judges the persisted snapshot — never a live recomputation.
    expect(mocks.getDcrsWithObservationsByKidAndMonth).not.toHaveBeenCalled();
  });

  it('refuses a reviewed row whose narrative is empty', async () => {
    // Defense in depth: review already refuses this, but a corrupted row must
    // not be sent.
    await seedReport({ narrative: '   ' });

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan masih kosong. Isi narasi sebelum direview',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(
      TERMLY_REPORT_STATUS.REVIEWED
    );
  });

  it('records the session user as sentBy, ignoring a spoofed input', async () => {
    await seedReport();

    const result = await sendTermlyReport({
      ...PARAMS,
      sentBy: 'attacker-9',
    });

    expect(result).toMatchObject({ success: true });
    expect(mocks.store.rows[0].sentBy).toBe('owner-1');
  });

  it('refuses before the term has ended and writes nothing', async () => {
    await seedReport();
    mocks.today = '2026-12-15';

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message:
        'Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.',
    });
    const row = mocks.store.rows[0];
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.REVIEWED);
    expect(row.sentAt).toBeNull();
    expect(row.sentBy).toBeNull();
  });

  it('refuses when a concurrent edit invalidated the review before the write', async () => {
    await seedReport();
    // The service reads the row, then a teacher's save reverts it to draft
    // (D3) before the send write lands. The compare-and-set must refuse.
    const originalUpdate = mocks.store.updateTermlyReport;
    mocks.store.updateTermlyReport = async (input) => {
      mocks.store.rows[0].reportStatus = TERMLY_REPORT_STATUS.DRAFT;
      return originalUpdate(input);
    };

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan harus direview terlebih dahulu sebelum dikirim',
    });
    const row = mocks.store.rows[0];
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    expect(row.sentAt).toBeNull();
    expect(row.sentBy).toBeNull();
  });

  it('refuses a preliminary snapshot that does not cover the full term', async () => {
    await seedReport({ periodEnd: '2026-12-05' });

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message:
        'Data laporan belum mencakup seluruh periode batch. Perbarui atau buat ulang laporan sebelum mengirim.',
    });
    const row = mocks.store.rows[0];
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.REVIEWED);
    expect(row.sentAt).toBeNull();
  });

  it('refuses an invalid persisted snapshot before the period comparison', async () => {
    await seedReport();
    mocks.store.rows[0].aggregation = {
      version: 1,
    } as unknown as TermlyReportSnapshot;

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message:
        'Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(
      TERMLY_REPORT_STATUS.REVIEWED
    );
  });

  it('refuses an unreviewed report', async () => {
    await seedReport({ status: TERMLY_REPORT_STATUS.DRAFT });

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan harus direview terlebih dahulu sebelum dikirim',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
  });

  it('refuses an already sent report', async () => {
    await seedReport({ status: TERMLY_REPORT_STATUS.SENT });

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan sudah terkirim dan tidak dapat diubah',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(TERMLY_REPORT_STATUS.SENT);
  });

  it('refuses a missing report', async () => {
    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan tidak ditemukan',
    });
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('refuses an unknown term', async () => {
    await seedReport();
    mocks.getTermById.mockResolvedValue(undefined);

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan tidak ditemukan',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(
      TERMLY_REPORT_STATUS.REVIEWED
    );
  });

  it('rejects a non-owner session', async () => {
    await seedReport();
    mocks.getSession.mockResolvedValue({
      user: { id: 'teacher-1', role: 'teacher' },
    });

    const result = await sendTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Akses ditolak. Hanya Owner yang dapat mengubah laporan.',
    });
    expect(mocks.store.rows[0].reportStatus).toBe(
      TERMLY_REPORT_STATUS.REVIEWED
    );
  });

  it('rejects malformed input before touching the store', async () => {
    const result = await sendTermlyReport({ kidId: 'nope', termId: TERM_ID });

    expect(result).toEqual({ success: false, message: 'Data tidak valid' });
    expect(mocks.store.rows).toHaveLength(0);
  });
});
