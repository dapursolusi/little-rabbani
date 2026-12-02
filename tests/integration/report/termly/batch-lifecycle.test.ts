import {
  KID_APPETITE,
  KID_ATTENDANCE,
  KID_MOOD,
} from '@/features/daily-class-report/constants';
import { generateTermlyReportForBatch } from '@/features/report/kid/termly/actions';
import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import type {
  TermlyObservationInput,
  TermlyReportSnapshot,
} from '@/features/report/kid/termly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KidNotEnrolledError } from '@/lib/errors';

import type { TermlyReportStore } from '../../../helpers/termly-report-store';

/**
 * Batch lifecycle (TR-13A): real server action → real termly service →
 * in-memory store. The four-outcome contract is asserted per error class:
 * generated (success), skipped (conflict), manual required (insufficient) and
 * failed (no type). Collaborators are faked exactly as in
 * `generation-lifecycle.test.ts`.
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
function dcrs(count = 10) {
  return Array.from({ length: count }, (_, index) => ({
    date: `2026-08-${String(index + 1).padStart(2, '0')}`,
    observations: [{ ...OBSERVATION }],
    subTheme: null,
  }));
}

/** Minimal valid snapshot for the concurrent-winner row. */
function snapshot(): TermlyReportSnapshot {
  return {
    version: 1,
    aggregatedAt: '2026-11-01T00:00:00.000Z',
    period: { termName: TERM.name, start: '2026-08-01', end: '2026-11-01' },
    coverage: {
      dcrOpportunityDays: 10,
      kidObservationDays: 10,
      presentDays: 10,
      capturePercent: 100,
      moodRecordedDays: 10,
      appetiteRecordedDays: 10,
      tier: 'full',
    },
    attendance: { present: 10, absent: 0, excused: 0, sick: 0 },
    mood: { happy: 10, angry: 0, sad: 0, fear: 0, bored: 0, shy: 0 },
    appetite: { good: 10, fair: 0, small: 0, none: 0 },
    coOccurrence: { total: 10, pairs: [] },
    patterns: {
      dominantMood: 'happy',
      dominantAppetite: 'good',
      longestMoodRun: null,
      longestAppetiteRun: null,
    },
    themes: [],
    provenance: { dcrDays: 10, observationDays: 10, noteCount: 0 },
  };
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

describe('generateTermlyReportForBatch — generated', () => {
  it('inserts narrative and snapshot together as an unedited draft', async () => {
    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result.success).toBe(true);
    expect(mocks.store.rows).toHaveLength(1);

    const row = mocks.store.rows[0];
    expect(row.narrative).toContain('Ringkasan Perkembangan');
    expect(row.narrative).toContain('Ajak bermain warna di rumah');
    expect(row.reportStatus).toBe(TERMLY_REPORT_STATUS.DRAFT);
    expect(row.isEdited).toBe(false);
    expect(row.aggregation.coverage).toMatchObject({
      presentDays: 10,
      tier: 'full',
    });
    // The clipped window end, not the term end.
    expect(row.aggregation.period.end).toBe('2026-12-05');
  });
});

describe('generateTermlyReportForBatch — skipped (conflict)', () => {
  it('refuses an existing report without calling the provider', async () => {
    await mocks.store.insertTermlyReportIfMissing({
      ...PARAMS,
      narrative: 'Laporan lama',
      aggregation: snapshot(),
    });
    mocks.generateTermlyReportDraft.mockClear();

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan sudah ada dan tidak dibuat ulang',
      error: { type: 'conflict' },
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
    // Never overwritten.
    expect(mocks.store.rows).toHaveLength(1);
    expect(mocks.store.rows[0].narrative).toBe('Laporan lama');
  });

  it('reports the loser of a concurrent insert as a conflict', async () => {
    // Read says "no report" — another request inserts one during the AI call.
    mocks.generateTermlyReportDraft.mockImplementation(async () => {
      await mocks.store.insertTermlyReportIfMissing({
        ...PARAMS,
        narrative: 'Pemenang race',
        aggregation: snapshot(),
      });
      return { ...AI_DRAFT };
    });

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan sudah ada dan tidak dibuat ulang',
      error: { type: 'conflict' },
    });
    expect(mocks.store.rows).toHaveLength(1);
    expect(mocks.store.rows[0].narrative).toBe('Pemenang race');
  });
});

describe('generateTermlyReportForBatch — manual required (insufficient)', () => {
  it('maps a manual-coverage tier to insufficient', async () => {
    // 100% capture but 9 present days — below MIN_PRESENT_OBSERVATIONS = 10.
    mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue(dcrs(9));

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message:
        'Data observasi belum cukup untuk draft AI. Tulis laporan secara manual.',
      error: { type: 'insufficient' },
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('maps zero recorded DCRs to insufficient', async () => {
    mocks.getDcrsWithObservationsByKidAndMonth.mockResolvedValue([]);

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Tidak ada data laporan kelas harian di batch ini',
      error: { type: 'insufficient' },
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
  });

  it('maps a closed generation window to insufficient', async () => {
    // The term has started (2026-08-01), but generation opens 2026-12-01.
    mocks.today = '2026-11-30';

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan AI dapat dibuat mulai 1 Desember 2026.',
      error: { type: 'insufficient' },
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
  });
});

describe('generateTermlyReportForBatch — failed', () => {
  it('leaves a provider failure untyped (rendered as failed)', async () => {
    mocks.generateTermlyReportDraft.mockRejectedValue(
      new Error('provider timeout')
    );

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Terjadi kesalahan. Silahkan coba lagi',
    });
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('keeps a not-started term a guard failure, not manual required', async () => {
    // Manual creation cannot bypass a not-started term either (TR-09A).
    mocks.getTermById.mockResolvedValue({
      ...TERM,
      startDate: '2027-01-05',
      endDate: '2027-03-31',
    });

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Laporan belum bisa dibuat untuk batch yang belum berjalan',
    });
  });
});

describe('generateTermlyReportForBatch — shared guards and authorization', () => {
  it('refuses a kid not enrolled in the term', async () => {
    mocks.getDcrsWithObservationsByKidAndMonth.mockRejectedValue(
      new KidNotEnrolledError()
    );

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Anak tidak terdaftar dalam batch ini',
    });
    expect(mocks.generateTermlyReportDraft).not.toHaveBeenCalled();
  });

  it('rejects without a session before reaching the service', async () => {
    mocks.getSession.mockResolvedValue(null);

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Anda harus masuk untuk mengubah laporan',
    });
    expect(mocks.getTermById).not.toHaveBeenCalled();
  });

  it('rejects a non-owner session', async () => {
    mocks.getSession.mockResolvedValue({
      user: { id: 'teacher-1', role: 'teacher' },
    });

    const result = await generateTermlyReportForBatch(PARAMS);

    expect(result).toEqual({
      success: false,
      message: 'Akses ditolak. Hanya Owner yang dapat mengubah laporan.',
    });
    expect(mocks.store.rows).toHaveLength(0);
  });

  it('rejects malformed input before reaching the service', async () => {
    const result = await generateTermlyReportForBatch({
      kidId: 'not-a-uuid',
      termId: TERM_ID,
    });

    expect(result).toEqual({ success: false, message: 'Data tidak valid' });
    expect(mocks.getTermById).not.toHaveBeenCalled();
  });
});
