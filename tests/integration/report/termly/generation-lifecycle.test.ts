import {
  KID_APPETITE,
  KID_ATTENDANCE,
  KID_MOOD,
} from '@/features/daily-class-report/constants';
import { generateTermlyReport } from '@/features/report/kid/termly/actions';
import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import type { TermlyObservationInput } from '@/features/report/kid/termly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KidNotEnrolledError } from '@/lib/errors';

import type { TermlyReportStore } from '../../../helpers/termly-report-store';

/**
 * Lifecycle integration: real server action → real termly service → in-memory
 * store that mirrors the SQL constraints. Only the out-of-module collaborators
 * are faked: session, term/kid reads, the DCR read (which owns the enrollment
 * guard) and the AI provider. A disabled button is not proof of a guard, so
 * every scenario asserts the server-side outcome.
 */
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  store: undefined as unknown as TermlyReportStore,
  today: '2026-12-05',
  getTermById: vi.fn(),
  getKidBasicInfo: vi.fn(),
  getDcrsWithObservationsByKidAndMonth: vi.fn(),
  generateTermlyReportDraft: vi.fn(),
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
  getKidBasicInfo: mocks.getKidBasicInfo,
}));
vi.mock('@/features/daily-class-report/services', () => ({
  dcrService: {
    getDcrsWithObservationsByKidAndMonth:
      mocks.getDcrsWithObservationsByKidAndMonth,
  },
}));
vi.mock('@/features/report/kid/termly/ai/generate', () => ({
  generateTermlyReportDraft: mocks.generateTermlyReportDraft,
}));
// Pin "today" so the D1 window and clipping are deterministic.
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

const KID = { id: KID_ID, name: 'Aisyah Putri', nickName: 'Aya' };

const OBSERVATION: TermlyObservationInput = {
  attendance: KID_ATTENDANCE.PRESENT,
  mood: KID_MOOD.HAPPY,
  appetite: KID_APPETITE.GOOD,
  notes: 'Bermain warna',
};

/** Ten present days — the approved volume floor for a full tier. */
function dcrs(count = 10, observation = OBSERVATION) {
  return Array.from({ length: count }, (_, index) => ({
    date: `2026-08-${String(index + 1).padStart(2, '0')}`,
    observations: [{ ...observation }],
    subTheme: null,
  }));
}

const AI_DRAFT = {
  overall: 'Aisyah menunjukkan perkembangan yang baik.',
  progress: ['Mengenal warna'],
  needsAttention: [],
  recommendations: {
    school: ['Berikan alat warna'],
    home: ['Ajak bermain warna di rumah'],
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.store = createTermlyReportStore();
  mocks.today = '2026-12-05';
  mocks.getSession.mockResolvedValue({
    user: { id: 'owner-1', role: 'owner' },
  });
  mocks.getTermById.mockResolvedValue({ ...TERM });
  mocks.getKidBasicInfo.mockResolvedValue({ ...KID });
  mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue(dcrs());
  mocks.generateTermlyReportDraft.mockResolvedValue({ ...AI_DRAFT });
});

describe('generateTermlyReport', () => {
  it('creates the first draft with formatted narrative and a matching snapshot', async () => {
    const result = await generateTermlyReport(PARAMS);

    expect(result.success).toBe(true);
    expect(mocks.store.rows).toHaveLength(1);

    const row = mocks.store.rows[0];
    expect(row.narrative).toContain('Ringkasan Perkembangan');
    expect(row.narrative).toContain('Ajak bermain warna di rumah');
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    expect(row.isEdited).toBe(false);
    expect(row.aggregation.period).toMatchObject({
      termName: TERM.name,
      start: '2026-08-01',
      // The clipped window end, not the term end.
      end: '2026-12-05',
    });
    expect(row.aggregation.coverage).toMatchObject({
      presentDays: 10,
      tier: 'full',
    });
  });

  it('regeneration replaces narrative and snapshot together, returning to draft', async () => {
    await generateTermlyReport(PARAMS);
    // A reviewed report must come back to draft with its review timestamp cleared (D3).
    mocks.store.rows[0].reportStatus = TERMLY_REPORT_STATUS.REVIEWED;
    mocks.store.rows[0].reviewedAt = new Date();

    mocks.generateTermlyReportDraft.mockResolvedValue({
      ...AI_DRAFT,
      overall: 'Versi kedua dengan pola baru.',
    });
    mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue(
      dcrs(10, { ...OBSERVATION, mood: KID_MOOD.SHY })
    );

    const result = await generateTermlyReport(PARAMS);

    expect(result.success).toBe(true);
    expect(mocks.store.rows).toHaveLength(1);
    expect(mocks.store.rows[0].narrative).toContain(
      'Versi kedua dengan pola baru.'
    );
    expect(mocks.store.rows[0].aggregation.mood.shy).toBe(10);
    expect(mocks.store.rows[0].reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    expect(mocks.store.rows[0].reviewedAt).toBeNull();
    expect(mocks.store.rows[0].isEdited).toBe(false);
  });

  it('refuses a sent report before calling the provider', async () => {
    await generateTermlyReport(PARAMS);
    mocks.store.rows[0].reportStatus = TERMLY_REPORT_STATUS.SENT;
    mocks.generateTermlyReportDraft.mockClear();

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan sudah terkirim dan tidak dapat diubah',
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
  });

  it('reports a concurrent send instead of overwriting', async () => {
    await generateTermlyReport(PARAMS);
    mocks.generateTermlyReportDraft.mockImplementation(async () => {
      mocks.store.rows[0].reportStatus = TERMLY_REPORT_STATUS.SENT;
      return { ...AI_DRAFT, overall: 'Tidak boleh masuk' };
    });

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan sudah terkirim dan tidak dapat diubah',
    });
    expect(mocks.store.rows[0].narrative).not.toContain('Tidak boleh masuk');
  });

  it('refuses before the D1 window with the dated message', async () => {
    // The term has started (2026-08-01), but generation opens 2026-12-01.
    mocks.today = '2026-11-30';

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan AI dapat dibuat mulai 1 Desember 2026.',
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
  });

  it('refuses a term that has not started', async () => {
    mocks.getTermById.mockResolvedValue({
      ...TERM,
      startDate: '2027-01-05',
      endDate: '2027-03-31',
    });

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan belum bisa dibuat untuk batch yang belum berjalan',
    });
  });

  it('refuses a manual tier below the volume floor', async () => {
    // 100% capture but 9 present days — below MIN_PRESENT_OBSERVATIONS = 10.
    mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue(dcrs(9));

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message:
        'Data observasi belum cukup untuk draft AI. Tulis laporan secara manual.',
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('refuses when the term has no recorded class reports', async () => {
    mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue([]);

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Tidak ada data laporan kelas harian di batch ini',
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
  });

  it('refuses a kid not enrolled in the term', async () => {
    mocks.getDcrsWithObservationsByKidAndMonth.mockRejectedValue(
      new KidNotEnrolledError()
    );

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Anak tidak terdaftar dalam batch ini',
    });
  });

  it('leaves the existing draft intact when the provider fails', async () => {
    await generateTermlyReport(PARAMS);
    const before = { ...mocks.store.rows[0] };

    mocks.generateTermlyReportDraft.mockRejectedValue(
      new Error('provider timeout')
    );

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Terjadi kesalahan. Silahkan coba lagi',
    });
    expect(mocks.store.rows).toHaveLength(1);
    expect(mocks.store.rows[0].narrative).toBe(before.narrative);
    expect(mocks.store.rows[0].aggregation).toEqual(before.aggregation);
  });

  it('rejects without a session', async () => {
    mocks.getSession.mockResolvedValue(null);

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Anda harus masuk untuk mengubah laporan',
    });
  });

  it('rejects a non-owner session', async () => {
    mocks.getSession.mockResolvedValue({
      user: { id: 'teacher-1', role: 'teacher' },
    });

    const result = await generateTermlyReport(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Akses ditolak. Hanya Owner yang dapat mengubah laporan.',
    });
    expect(mocks.store.rows).toHaveLength(0);
  });
});
