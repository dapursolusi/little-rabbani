import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import { TermlyReportListClient } from '@/features/report/term/components/client';
import {
  TermlyOverview,
  TermlyOverviewKid,
  TermlyOverviewSummary,
} from '@/features/report/types';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/contexts/ongoing-term', () => ({
  useOngoingTerm: () => ({ ongoingTerm: null, isLoading: false }),
}));

const TERM = {
  id: 'b3c1d2e4-0000-4000-8000-000000000001',
  name: 'Batch I 2026',
  startDate: '2026-07-01',
  endDate: '2026-12-15',
  isAutoCreated: false,
};
const CLASS = {
  id: 'b3c1d2e4-0000-4000-8000-000000000002',
  name: 'Kelas Pagi',
  startTime: '08:00',
  endTime: '10:00',
};

function kid(
  kidId: string,
  name: string,
  overrides: Partial<TermlyOverviewKid> = {}
): TermlyOverviewKid {
  return {
    kidId,
    name,
    nickName: null,
    classSessionId: CLASS.id,
    reportStatus: null,
    isEdited: false,
    snapshotInvalid: false,
    snapshotComplete: false,
    hasEvidence: true,
    sendBlockedReason: null,
    ...overrides,
  };
}

const SUMMARY: TermlyOverviewSummary = {
  totalKids: 4,
  withReport: 2,
  hasEvidenceWithoutReport: 1,
  noEvidenceWithoutReport: 1,
};

const ROW = kid('k-row', 'Aisyah');

function overview(overrides: Partial<TermlyOverview> = {}): TermlyOverview {
  return {
    kids: [ROW],
    summary: { ...SUMMARY },
    generationWindowOpen: true,
    generationOpensOn: '2026-12-01',
    isTermEnded: false,
    ...overrides,
  };
}

function renderClient(
  props: Partial<Parameters<typeof TermlyReportListClient>[0]> = {}
) {
  return render(
    <TermlyReportListClient
      terms={[TERM]}
      currentTermId={TERM.id}
      classSessions={[CLASS]}
      currentClassSessionId={CLASS.id}
      overview={overview()}
      {...props}
    />
  );
}

describe('TermlyReportListClient empty state', () => {
  it('shows the empty class state when there are no children', () => {
    renderClient({
      overview: overview({
        kids: [],
        summary: {
          totalKids: 0,
          withReport: 0,
          hasEvidenceWithoutReport: 0,
          noEvidenceWithoutReport: 0,
        },
      }),
    });

    expect(screen.getByText('Belum ada anak di kelas ini')).toBeDefined();
  });
});

describe('TermlyReportListClient summary', () => {
  it('renders the four truthful tiles and never claims eligibility', () => {
    renderClient();

    for (const [label, value] of [
      ['Total anak', '4'],
      ['Laporan ada', '2'],
      ['Berdata tanpa laporan', '1'],
      ['Tanpa data', '1'],
    ] as const) {
      const tile = screen.getByText(label).parentElement;
      expect(tile?.textContent).toContain(value);
    }
    expect(screen.queryByText(/siap dibuat/i)).toBeNull();
  });
});

describe('TermlyReportListClient generation-window notice', () => {
  it('shows the D1 date before the window opens', () => {
    renderClient({
      overview: overview({ generationWindowOpen: false }),
    });

    expect(
      screen.getByText(/Laporan AI dapat dibuat mulai/)
    ).toBeDefined();
  });

  it('shows the term-ended state after the term ends', () => {
    renderClient({
      overview: overview({ isTermEnded: true }),
    });

    expect(
      screen.getByText(/Batch sudah berakhir\./)
    ).toBeDefined();
    expect(screen.queryByText(/Laporan AI dapat dibuat mulai/)).toBeNull();
  });

  it('shows no notice while the window is open and the term is running', () => {
    renderClient();

    expect(screen.queryByText(/Laporan AI dapat dibuat mulai/)).toBeNull();
    expect(screen.queryByText(/Batch sudah berakhir/)).toBeNull();
  });
});

describe('TermlyReportListClient rows', () => {
  const WITH_REPORT = kid('k-a', 'Aisyah', {
    reportStatus: TERMLY_REPORT_STATUS.REVIEWED,
    isEdited: true,
    sendBlockedReason: 'Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.',
  });
  const EVIDENCE_ONLY = kid('k-b', 'Bima');
  const NO_EVIDENCE = kid('k-c', 'Citra', { hasEvidence: false });
  const INVALID = kid('k-d', 'Dimas', {
    reportStatus: TERMLY_REPORT_STATUS.DRAFT,
    snapshotInvalid: true,
    sendBlockedReason:
      'Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.',
  });

  it('renders status, edited badge, snapshot-invalid badge and blocked reason per row', () => {
    renderClient({
      overview: overview({ kids: [WITH_REPORT, INVALID] }),
    });

    expect(screen.getByText('Direview')).toBeDefined();
    expect(screen.getByText('Diedit manual')).toBeDefined();
    expect(screen.getByText('Data ringkasan tidak valid')).toBeDefined();
    // The read model's reason is rendered verbatim, not recomputed.
    expect(
      screen.getByText(WITH_REPORT.sendBlockedReason!)
    ).toBeDefined();
    expect(screen.getByText(INVALID.sendBlockedReason!)).toBeDefined();
  });

  it('labels children without a report and shows the evidence state', () => {
    renderClient({
      overview: overview({ kids: [EVIDENCE_ONLY, NO_EVIDENCE] }),
      currentTermId: TERM.id,
    });

    // Two report-less rows — the explicit "no report" label, once per row.
    expect(screen.getAllByText('Belum ada laporan')).toHaveLength(2);
    // Only the evidence-less child gets the manual-writing action.
    expect(screen.getAllByText('Tulis manual')).toHaveLength(1);
  });

  it('links every row to the kid workspace with the current termId', () => {
    renderClient({
      overview: overview({ kids: [WITH_REPORT, EVIDENCE_ONLY, NO_EVIDENCE] }),
    });

    const links = screen
      .getAllByText(/Buka laporan|Tulis manual/)
      .map((label) => label.closest('a')?.getAttribute('href'))
      .filter((href) => href?.includes('/termly'));

    expect(links).toEqual(
      [WITH_REPORT, EVIDENCE_ONLY, NO_EVIDENCE].map(
        (row) => `/dashboard/report/kid/${row.kidId}/termly?termId=${TERM.id}`
      )
    );
  });
});
