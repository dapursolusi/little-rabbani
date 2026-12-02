import {
  KID_APPETITE,
  KID_ATTENDANCE,
  KID_MOOD,
} from '@/features/daily-class-report/constants';
import { aggregateTermlyReport } from '@/features/report/kid/termly/aggregation';
import { TermlyKidReportClient } from '@/features/report/kid/termly/components/client';
import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import type { TermlyDcrInput } from '@/features/report/kid/termly/types';
import { Term } from '@/features/term/types';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/features/report/kid/termly/actions', () => ({
  generateTermlyReport: vi.fn(),
  saveTermlyReportNarrative: vi.fn(),
}));
vi.mock('@/contexts/ongoing-term', () => ({
  useOngoingTerm: () => ({ ongoingTerm: null, isLoading: false }),
}));
// Pin "today" so the D1 helper's visibility is deterministic.
vi.mock('@/utils/date', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/date')>();
  return { ...actual, getLocalDateString: () => '2026-08-15' };
});

const TERM: Term = {
  id: 't1',
  name: 'Batch I 2026',
  startDate: '2026-07-01',
  endDate: '2026-09-30',
  isAutoCreated: false,
};

const KID = { id: 'k1', name: 'Aisyah Putri', nickName: 'Aya' };

/** 11 present days → clears the 10-present-day floor; all captured → full. */
const PRESENT_DCRS: TermlyDcrInput[] = Array.from({ length: 11 }, (_, i) => ({
  date: `2026-07-${String(i + 1).padStart(2, '0')}`,
  observations: [
    {
      attendance: KID_ATTENDANCE.PRESENT,
      mood: i < 4 ? KID_MOOD.HAPPY : KID_MOOD.SAD,
      appetite: KID_APPETITE.GOOD,
      notes: null,
    },
  ],
  subTheme: { name: 'Warna', theme: { name: 'Diri Sendiri' } },
}));

const SPARSE_DCRS: TermlyDcrInput[] = PRESENT_DCRS.slice(0, 3).map((dcr) => ({
  ...dcr,
  observations: [
    {
      attendance: KID_ATTENDANCE.PRESENT,
      mood: KID_MOOD.HAPPY,
      appetite: KID_APPETITE.GOOD,
      notes: null,
    },
  ],
}));

function aggregationOf(dcrs: TermlyDcrInput[]) {
  return aggregateTermlyReport({ dcrs, term: TERM, today: '2026-07-20' });
}

function renderClient(
  props: Partial<Parameters<typeof TermlyKidReportClient>[0]> = {}
) {
  return render(
    <TermlyKidReportClient
      kid={KID}
      selectedTerm={TERM}
      enrolledTerms={[TERM]}
      aggregation={aggregationOf(PRESENT_DCRS)}
      report={null}
      snapshotInvalid={false}
      parsedSnapshot={null}
      generationOpensOn="2026-09-01"
      isTermEnded={false}
      {...props}
    />
  );
}

describe('TermlyKidReportClient live summary', () => {
  it('shows coverage numerator/denominator and the recorded-opportunities caveat', () => {
    renderClient();

    expect(
      screen.getByText(/11\/11 hari laporan kelas tercatat \(100%\)/)
    ).toBeDefined();
    expect(
      screen.getByText(
        'Dihitung dari hari laporan kelas yang tercatat, bukan seluruh hari batch.'
      )
    ).toBeDefined();
  });

  it('always renders every count group, with an empty label when no data', () => {
    renderClient({ aggregation: aggregationOf([]) });

    expect(screen.getByText(/Kehadiran/)).toBeDefined();
    expect(screen.getByText(/Perasaan/)).toBeDefined();
    expect(screen.getByText(/Nafsu makan/)).toBeDefined();
    expect(screen.getAllByText(/Belum ada data\./).length).toBeGreaterThan(0);
  });

  it('lists every nonzero co-occurrence pair, not a top-N', () => {
    const dcrs: TermlyDcrInput[] = [
      ...PRESENT_DCRS.slice(0, 4).map((dcr) => ({
        ...dcr,
        observations: [
          {
            attendance: KID_ATTENDANCE.PRESENT,
            mood: KID_MOOD.HAPPY,
            appetite: KID_APPETITE.GOOD,
            notes: null,
          },
        ],
      })),
      ...PRESENT_DCRS.slice(4, 8).map((dcr) => ({
        ...dcr,
        observations: [
          {
            attendance: KID_ATTENDANCE.PRESENT,
            mood: KID_MOOD.SAD,
            appetite: KID_APPETITE.SMALL,
            notes: null,
          },
        ],
      })),
    ];
    renderClient({ aggregation: aggregationOf(dcrs) });

    expect(screen.getByText(/😄 Senang \+ 🍱 Banyak 4/)).toBeDefined();
    expect(screen.getByText(/😢 Sedih \+ 🥄 Sedikit 4/)).toBeDefined();
  });

  it('renders a qualifying run as prose without observation dates', () => {
    renderClient();

    // Days 5–11 are the same mood — the longest run.
    expect(screen.getByText(/7 hari berturut-turut/)).toBeDefined();
  });

  it('shows distinct themes', () => {
    renderClient();

    expect(screen.getByText(/Diri Sendiri · Warna/)).toBeDefined();
  });
});

describe('TermlyKidReportClient tier', () => {
  it('shows the full-tier badge and no explainer at full capture', () => {
    renderClient();

    expect(screen.getByText('Data lengkap')).toBeDefined();
    expect(screen.getByText('Tingkat data saat ini')).toBeDefined();
    expect(screen.queryByText(/wajib disunting guru/)).toBeNull();
  });

  it('shows the assisted message and keeps generation enabled at 50–74% capture', () => {
    // 11 present days (clears the 10-day floor) over 15 opportunity days →
    // 73%, in the assisted band.
    const emptyDays: TermlyDcrInput[] = ['12', '13', '14', '15'].map((day) => ({
      date: `2026-07-${day}`,
      observations: [],
      subTheme: null,
    }));
    renderClient({
      aggregation: aggregationOf([...PRESENT_DCRS, ...emptyDays]),
      generationOpensOn: '2026-07-01',
    });

    expect(screen.getByText('Berbantuan')).toBeDefined();
    expect(screen.getByText(/wajib disunting guru/)).toBeDefined();
    expect(
      screen.getByRole('button', { name: /Regenerate|Buat Draft dengan AI/ })
    ).not.toHaveAttribute('disabled');
  });

  it('shows the manual message when the present-day floor is not met', () => {
    // 3 present observations but 5 opportunity days → 60%, under the floor.
    const dcrs: TermlyDcrInput[] = [
      ...SPARSE_DCRS,
      {
        date: '2026-07-10',
        observations: [],
        subTheme: null,
      },
      {
        date: '2026-07-11',
        observations: [],
        subTheme: null,
      },
    ];
    // Window open — the manual tier is then the blocking reason.
    renderClient({
      aggregation: aggregationOf(dcrs),
      generationOpensOn: '2026-07-01',
    });

    expect(screen.getByText('Manual')).toBeDefined();
    // Tier explainer (live) and the panel's disabled-generation reason.
    expect(
      screen.getByText(
        'Data observasi belum cukup untuk draft AI. Laporan ditulis manual.'
      )
    ).toBeDefined();
    expect(
      screen.getByText(
        'Data observasi belum cukup untuk draft AI. Tulis laporan secara manual.'
      )
    ).toBeDefined();
  });

  it('shows the D1 generation date before the window opens', () => {
    renderClient();

    expect(
      screen.getByText(/Laporan AI dapat dibuat mulai 1 September 2026\./)
    ).toBeDefined();
  });
});

describe('TermlyKidReportClient report panel', () => {
  it('renders the persisted status, edited badge and sent date', () => {
    renderClient({
      report: {
        id: 'r1',
        narrative: 'Ringkasan Perkembangan\nAnak berkembang baik.',
        reportStatus: TERMLY_REPORT_STATUS.DRAFT,
        isEdited: true,
        sentAt: null,
      },
    });

    expect(screen.getByText('Draft')).toBeDefined();
    expect(screen.getByText('Diedit manual')).toBeDefined();
    expect(screen.getByText('Ringkasan Perkembangan')).toBeDefined();
  });

  it('renders the sent state as terminal', () => {
    renderClient({
      report: {
        id: 'r1',
        narrative: 'Laporan',
        reportStatus: TERMLY_REPORT_STATUS.SENT,
        isEdited: true,
        sentAt: new Date('2026-09-30T00:00:00Z'),
      },
    });

    expect(screen.getByText('Terkirim')).toBeDefined();
    expect(screen.getByText(/Dikirim 30 September 2026/)).toBeDefined();
    expect(
      screen.getByText('Laporan sudah dikirim dan tidak dapat diubah lagi.')
    ).toBeDefined();
    // The edited badge is suppressed once sent.
    expect(screen.queryByText('Diedit manual')).toBeNull();
  });

  it('renders the snapshot-unavailable state instead of crashing', () => {
    renderClient({ report: null, snapshotInvalid: true });

    expect(screen.getByText('Ringkasan data tidak tersedia')).toBeDefined();
    expect(
      screen.getByText(
        'Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.'
      )
    ).toBeDefined();
  });

  it('renders the empty report state for a kid with no report yet', () => {
    renderClient({ report: null });

    expect(
      screen.getByText('Belum ada laporan triwulanan untuk batch ini.')
    ).toBeDefined();
  });
});
