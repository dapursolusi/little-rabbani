import {
  GuardianSummary,
  buildGuardianSummaryText,
  guardianSummarySections,
} from '@/features/report/kid/termly/components/guardian-summary';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

/**
 * Hand-fixed snapshot: exact numbers make the share/percentage assertions
 * meaningful. The parser and aggregation are covered by their own suites.
 */
const SNAPSHOT: TermlyReportSnapshot = {
  version: 1,
  aggregatedAt: '2026-12-18T10:00:00.000Z',
  period: {
    termName: 'Batch I 2026',
    start: '2026-07-01',
    end: '2026-12-20',
  },
  coverage: {
    dcrOpportunityDays: 48,
    kidObservationDays: 42,
    presentDays: 38,
    capturePercent: 88,
    moodRecordedDays: 38,
    appetiteRecordedDays: 38,
    tier: 'full',
  },
  attendance: { present: 38, absent: 1, excused: 2, sick: 1 },
  mood: { happy: 20, angry: 0, sad: 4, fear: 0, bored: 14, shy: 0 },
  appetite: { good: 18, fair: 12, small: 8, none: 0 },
  coOccurrence: {
    total: 38,
    pairs: [
      { mood: 'happy', appetite: 'good', count: 12 },
      { mood: 'sad', appetite: 'small', count: 2 },
      { mood: 'bored', appetite: 'fair', count: 10 },
      { mood: 'happy', appetite: 'fair', count: 8 },
      { mood: 'angry', appetite: 'none', count: 6 },
    ],
  },
  patterns: {
    dominantMood: 'happy',
    dominantAppetite: 'good',
    longestMoodRun: {
      value: 'happy',
      days: 4,
      from: '2026-08-01',
      to: '2026-08-04',
    },
    longestAppetiteRun: {
      value: 'good',
      days: 3,
      from: '2026-09-01',
      to: '2026-09-03',
    },
  },
  themes: ['Kegiatan Alam'],
  provenance: { dcrDays: 48, observationDays: 42, noteCount: 5 },
};

const NARRATIVE =
  'Ringkasan Perkembangan\nAnak berkembang baik.\n\nKemajuan dan Pencapaian\n- Bercerita.';

const writeText = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
});

function renderBlock(snapshot: TermlyReportSnapshot = SNAPSHOT) {
  return render(
    <GuardianSummary
      snapshot={snapshot}
      kidName="Aisyah Putri (Aya)"
      narrative={NARRATIVE}
    />
  );
}

describe('GuardianSummary block', () => {
  it('renders the as-of date, period and coverage numerator/denominator with the caveat', () => {
    renderBlock();

    expect(screen.getByText(/Data per 18 Desember 2026/)).toBeDefined();
    expect(
      screen.getByText(/Batch I 2026 · 1 Juli 2026 – 20 Desember 2026/)
    ).toBeDefined();
    expect(
      screen.getByText('42/48 hari laporan kelas tercatat (88%)')
    ).toBeDefined();
    expect(
      screen.getByText(
        'Dihitung dari hari laporan kelas yang tercatat, bukan seluruh hari batch.'
      )
    ).toBeDefined();
  });

  it('renders shares with the spec denominators', () => {
    renderBlock();

    // Attendance share over observation days; mood/appetite over present days.
    expect(screen.getByText(/hadir pada 90% hari/)).toBeDefined();
    expect(screen.getAllByText(/dari 38 hari hadir/).length).toBe(2);
    expect(screen.getByText(/dari 38 hari dengan keduanya/)).toBeDefined();
  });

  it('renders every nonzero co-occurrence pair, not a top-N', () => {
    renderBlock();

    // The second and third pairs prove the list is not truncated.
    expect(screen.getByText(/😄 Senang \+ 🍱 Banyak 12/)).toBeDefined();
    expect(screen.getByText(/😢 Sedih \+ 🥄 Sedikit 2/)).toBeDefined();
    expect(screen.getByText(/😒 Bosan \+ 🥣 Cukup 10/)).toBeDefined();
  });

  it('renders runs as prose without observation dates (R-5)', () => {
    renderBlock();

    const runs = screen.getByText(/Senang 4 hari berturut-turut/);
    expect(runs).toBeDefined();
    expect(runs.textContent).not.toMatch(/2026-08/);
  });

  it('renders "Belum ada data." for empty groups and omits an absent run group', () => {
    const empty: TermlyReportSnapshot = {
      ...SNAPSHOT,
      attendance: { present: 0, absent: 0, excused: 0, sick: 0 },
      mood: { happy: 0, angry: 0, sad: 0, fear: 0, bored: 0, shy: 0 },
      appetite: { good: 0, fair: 0, small: 0, none: 0 },
      coOccurrence: { total: 0, pairs: [] },
      patterns: {
        dominantMood: null,
        dominantAppetite: null,
        longestMoodRun: null,
        longestAppetiteRun: null,
      },
    };
    renderBlock(empty);

    // Attendance, mood, appetite, co-occurrence — runs are absent by design.
    expect(screen.getAllByText('Belum ada data.').length).toBe(4);
    expect(screen.queryByText('Rentetan')).toBeNull();
  });
});

describe('buildGuardianSummaryText', () => {
  it('projects the narrative, every section, the as-of date and the caveat', () => {
    const text = buildGuardianSummaryText({
      kidName: 'Aisyah Putri (Aya)',
      narrative: NARRATIVE,
      snapshot: SNAPSHOT,
    });

    expect(text).toContain('Laporan Triwulanan · Aisyah Putri (Aya)');
    expect(text).toContain('Batch I 2026 · 1 Juli 2026 – 20 Desember 2026');
    expect(text).toContain('Data per 18 Desember 2026');
    expect(text).toContain('Anak berkembang baik.');
    expect(text).toContain('Ringkasan Data Perkembangan');
    for (const section of guardianSummarySections(SNAPSHOT)) {
      expect(text).toContain(`${section.label}: ${section.value}`);
    }
    expect(text).toContain(
      'Cakupan observasi: 42/48 hari laporan kelas tercatat (88%)'
    );
    expect(text).toContain(
      'Catatan: dihitung dari hari laporan kelas yang tercatat, bukan seluruh hari batch.'
    );
  });

  it('copies the built text and confirms with a toast', async () => {
    writeText.mockResolvedValue(undefined);
    renderBlock();

    fireEvent.click(
      screen.getByRole('button', { name: /Salin untuk Orang Tua/ })
    );

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        buildGuardianSummaryText({
          kidName: 'Aisyah Putri (Aya)',
          narrative: NARRATIVE,
          snapshot: SNAPSHOT,
        })
      );
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Laporan Aisyah Putri (Aya) disalin ke clipboard.'
    );
  });

  it('shows an error toast when the clipboard write fails', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    renderBlock();

    fireEvent.click(
      screen.getByRole('button', { name: /Salin untuk Orang Tua/ })
    );

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Gagal menyalin. Silakan salin manual.'
      );
    });
    expect(toast.success).not.toHaveBeenCalled();
  });
});
