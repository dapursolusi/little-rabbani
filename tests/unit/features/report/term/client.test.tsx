import * as termlyReportAction from '@/features/report/kid/termly/actions';
import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import { TermlyReportListClient } from '@/features/report/term/components/client';
import {
  TermlyOverview,
  TermlyOverviewKid,
  TermlyOverviewSummary,
} from '@/features/report/types';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh }),
}));
vi.mock('@/contexts/ongoing-term', () => ({
  useOngoingTerm: () => ({ ongoingTerm: null, isLoading: false }),
}));
vi.mock('@/features/report/kid/termly/actions', () => ({
  generateTermlyReportForBatch: vi.fn(),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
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

    expect(screen.getByText(/Laporan AI dapat dibuat mulai/)).toBeDefined();
  });

  it('shows the term-ended state after the term ends', () => {
    renderClient({
      overview: overview({ isTermEnded: true }),
    });

    expect(screen.getByText(/Batch sudah berakhir\./)).toBeDefined();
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
    sendBlockedReason:
      'Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.',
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
    expect(screen.getByText(WITH_REPORT.sendBlockedReason!)).toBeDefined();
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

const AI_ROW = {
  id: 'r1',
  narrative: 'draft',
  reportStatus: TERMLY_REPORT_STATUS.DRAFT,
  isEdited: false,
  aggregation: {} as never,
  reviewedAt: null,
  sentAt: null,
  sentBy: null,
};
const OK = { success: true as const, data: AI_ROW, message: 'ok' };
const CONFLICT = {
  success: false as const,
  message: 'Laporan sudah ada dan tidak dibuat ulang',
  error: { type: 'conflict' as const },
};
const INSUFFICIENT = {
  success: false as const,
  message:
    'Data observasi belum cukup untuk draft AI. Tulis laporan secara manual.',
  error: { type: 'insufficient' as const },
};
const FAIL = {
  success: false as const,
  message: 'Gagal membuat laporan',
  error: { type: 'internal' as const },
};

const READY = kid('k-ready', 'Bima');
const WITH_REPORT = kid('k-report', 'Aisyah', {
  reportStatus: TERMLY_REPORT_STATUS.DRAFT,
});
const NO_EVIDENCE = kid('k-empty', 'Citra', { hasEvidence: false });

function batchOverview(overrides: Partial<TermlyOverview> = {}) {
  return overview({
    kids: [READY, WITH_REPORT, NO_EVIDENCE],
    summary: {
      totalKids: 3,
      withReport: 1,
      hasEvidenceWithoutReport: 1,
      noEvidenceWithoutReport: 1,
    },
    ...overrides,
  });
}

function batchButton() {
  return screen.queryByText(
    (_, el) =>
      el?.tagName === 'BUTTON' &&
      (el.textContent ?? '').startsWith('Buat laporan tersisa')
  );
}

function confirmButton() {
  return screen.getByText(
    (_, el) =>
      el?.tagName === 'BUTTON' && (el.textContent ?? '').startsWith('Ya, Buat')
  );
}

async function runBatchOnce(result: unknown = OK) {
  vi.mocked(termlyReportAction.generateTermlyReportForBatch).mockResolvedValue(
    result as never
  );
  renderClient({ overview: batchOverview() });
  fireEvent.click(batchButton()!);
  fireEvent.click(confirmButton());
  await waitFor(() => expect(screen.getByText(/Selesai:/)).toBeDefined());
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TermlyReportListClient batch candidates', () => {
  it('shows the button and the skipped/manual line for eligible children only', () => {
    renderClient({ overview: batchOverview() });

    expect(batchButton()?.textContent).toBe('Buat laporan tersisa (1)');
    expect(
      screen.getByText(/1 dilewati karena laporannya sudah ada/)
    ).toBeDefined();
    expect(screen.getByText(/1 tanpa data perlu ditulis manual/)).toBeDefined();
  });

  it('hides the batch control before the generation window opens', () => {
    renderClient({
      overview: batchOverview({ generationWindowOpen: false }),
    });

    expect(batchButton()).toBeNull();
  });

  it('hides the batch control when no child qualifies', () => {
    renderClient({
      overview: overview({
        kids: [WITH_REPORT, NO_EVIDENCE],
        summary: {
          totalKids: 2,
          withReport: 1,
          hasEvidenceWithoutReport: 0,
          noEvidenceWithoutReport: 1,
        },
      }),
    });

    expect(batchButton()).toBeNull();
  });

  it('asks for confirmation naming the count and the scope-change consequence', () => {
    renderClient({ overview: batchOverview() });

    fireEvent.click(batchButton()!);

    expect(
      screen.getByText(/AI akan membuat draft untuk 1 anak/)
    ).toBeDefined();
    expect(screen.getByText(/mengubah batch atau kelas/)).toBeDefined();
    expect(confirmButton().textContent).toBe('Ya, Buat 1 Laporan');
    expect(
      termlyReportAction.generateTermlyReportForBatch
    ).not.toHaveBeenCalled();
  });

  it('runs one request per candidate with the current termId', async () => {
    await runBatchOnce();

    expect(
      termlyReportAction.generateTermlyReportForBatch
    ).toHaveBeenCalledTimes(1);
    expect(
      termlyReportAction.generateTermlyReportForBatch
    ).toHaveBeenCalledWith({ kidId: READY.kidId, termId: TERM.id });
    expect(refresh).toHaveBeenCalled();
  });
});

describe('TermlyReportListClient batch outcomes', () => {
  it('renders a generated child as Dibuat with an open action', async () => {
    await runBatchOnce(OK);

    expect(screen.getByText('Dibuat')).toBeDefined();
    expect(screen.getAllByText('Buka laporan').length).toBeGreaterThan(0);
    expect(screen.getByText(/1 dibuat/)).toBeDefined();
    expect(screen.getByText(/0 gagal/)).toBeDefined();
    expect(toast.success).toHaveBeenCalled();
  });

  it('renders a conflict as Dilewati, not failed', async () => {
    await runBatchOnce(CONFLICT);

    expect(screen.getByText('Dilewati')).toBeDefined();
    expect(screen.getByText('Laporan sudah ada.')).toBeDefined();
    expect(screen.queryByText('Gagal')).toBeNull();
    expect(
      screen.getByText(
        'Selesai: 0 dibuat · 1 dilewati · 0 perlu manual · 0 gagal.'
      )
    ).toBeDefined();
    expect(screen.queryByText('Coba lagi')).toBeNull();
  });

  it('renders insufficient coverage as manual required, never as failure, with no retry', async () => {
    await runBatchOnce(INSUFFICIENT);

    expect(screen.getByText('Perlu dibuat manual')).toBeDefined();
    // The server message is shown verbatim.
    expect(screen.getByText(INSUFFICIENT.message)).toBeDefined();
    // A direct hand-written path, not a generic failure. The evidence-less
    // row also offers "Tulis manual", so match the manual-outcome row's link.
    const manualLinks = screen
      .getAllByText('Tulis manual')
      .map((label) => label.closest('a')?.getAttribute('href'));
    expect(manualLinks).toContain(
      `/dashboard/report/kid/${READY.kidId}/termly?termId=${TERM.id}`
    );
    expect(screen.queryByText('Gagal')).toBeNull();
    expect(screen.queryByText('Coba lagi')).toBeNull();
    expect(
      screen.getByText(
        'Selesai: 0 dibuat · 0 dilewati · 1 perlu manual · 0 gagal.'
      )
    ).toBeDefined();
  });

  it('renders any other error as failed with a retry', async () => {
    await runBatchOnce(FAIL);

    expect(screen.getByText('Gagal')).toBeDefined();
    expect(screen.getByText(FAIL.message)).toBeDefined();
    expect(screen.getByText('Coba lagi')).toBeDefined();
    expect(screen.getByText(/1 gagal/)).toBeDefined();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('treats a thrown request as failed and keeps going', async () => {
    const SECOND = kid('k-second', 'Dimas');
    vi.mocked(termlyReportAction.generateTermlyReportForBatch)
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(OK as never);

    renderClient({
      overview: overview({
        kids: [READY, SECOND],
        summary: {
          totalKids: 2,
          withReport: 0,
          hasEvidenceWithoutReport: 2,
          noEvidenceWithoutReport: 0,
        },
      }),
    });

    fireEvent.click(batchButton()!);
    fireEvent.click(confirmButton());

    await waitFor(() => expect(screen.getByText(/Selesai:/)).toBeDefined());
    expect(
      termlyReportAction.generateTermlyReportForBatch
    ).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Gagal')).toBeDefined();
    expect(screen.getByText('Dibuat')).toBeDefined();
    expect(screen.getByText(/1 dibuat/)).toBeDefined();
    expect(screen.getByText(/1 gagal/)).toBeDefined();
  });

  it('collects all four outcome counts in the completion summary', async () => {
    const SKIPPED = kid('k-skip', 'Eka');
    const MANUAL = kid('k-manual', 'Fajar');
    const FAILED = kid('k-fail', 'Gita');
    vi.mocked(termlyReportAction.generateTermlyReportForBatch)
      .mockResolvedValueOnce(OK as never)
      .mockResolvedValueOnce(CONFLICT as never)
      .mockResolvedValueOnce(INSUFFICIENT as never)
      .mockResolvedValueOnce(FAIL as never);

    renderClient({
      overview: overview({
        kids: [READY, SKIPPED, MANUAL, FAILED],
        summary: {
          totalKids: 4,
          withReport: 0,
          hasEvidenceWithoutReport: 4,
          noEvidenceWithoutReport: 0,
        },
      }),
    });

    fireEvent.click(batchButton()!);
    fireEvent.click(confirmButton());

    await waitFor(() =>
      expect(
        screen.getByText(
          'Selesai: 1 dibuat · 1 dilewati · 1 perlu manual · 1 gagal.'
        )
      ).toBeDefined()
    );
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining(
        '1 dibuat · 1 dilewati · 1 perlu manual · 1 gagal'
      )
    );
  });
});

describe('TermlyReportListClient batch run control', () => {
  it('retries only the failed child', async () => {
    vi.mocked(termlyReportAction.generateTermlyReportForBatch)
      .mockResolvedValueOnce(FAIL as never)
      .mockResolvedValueOnce(OK as never);

    renderClient({ overview: batchOverview() });
    fireEvent.click(batchButton()!);
    fireEvent.click(confirmButton());

    await waitFor(() => expect(screen.getByText('Coba lagi')).toBeDefined());
    fireEvent.click(screen.getByText('Coba lagi'));

    await waitFor(() =>
      expect(
        termlyReportAction.generateTermlyReportForBatch
      ).toHaveBeenCalledTimes(2)
    );
    expect(
      vi.mocked(termlyReportAction.generateTermlyReportForBatch).mock.calls
    ).toEqual([
      [{ kidId: READY.kidId, termId: TERM.id }],
      [{ kidId: READY.kidId, termId: TERM.id }],
    ]);
  });

  it('resets batch state when the class scope changes', async () => {
    const OTHER_CLASS = {
      id: 'b3c1d2e4-0000-4000-8000-000000000003',
      name: 'Kelas Siang',
      startTime: '13:00',
      endTime: '15:00',
    };
    vi.mocked(
      termlyReportAction.generateTermlyReportForBatch
    ).mockResolvedValue(OK as never);
    const { rerender } = renderClient({ overview: batchOverview() });
    fireEvent.click(batchButton()!);
    fireEvent.click(confirmButton());
    await waitFor(() => expect(screen.getByText(/Selesai:/)).toBeDefined());

    rerender(
      <TermlyReportListClient
        terms={[TERM]}
        currentTermId={TERM.id}
        classSessions={[CLASS, OTHER_CLASS]}
        currentClassSessionId={OTHER_CLASS.id}
        overview={batchOverview()}
      />
    );

    // Same component instance, new scope: the previous run's summary is gone
    // and the batch button returns for the new class's candidates.
    expect(screen.queryByText(/Selesai:/)).toBeNull();
    expect(batchButton()).not.toBeNull();
  });

  it('does not offer a manual-required child a retry', async () => {
    await runBatchOnce(INSUFFICIENT);

    expect(screen.getByText('Perlu dibuat manual')).toBeDefined();
    expect(screen.queryByText('Coba lagi')).toBeNull();
    expect(screen.getAllByText('Tulis manual').length).toBeGreaterThan(0);
  });

  it('does not re-run a child already produced in this run', async () => {
    await runBatchOnce(OK);

    expect(batchButton()).toBeNull();
    expect(
      termlyReportAction.generateTermlyReportForBatch
    ).toHaveBeenCalledTimes(1);
  });
});

describe('TermlyReportListClient batch stale-run guard', () => {
  it('stops writing results into a new scope mid-run', async () => {
    const OTHER_TERM = { ...TERM, id: 'b3c1d2e4-0000-4000-8000-000000000009' };
    let resolve: (value: unknown) => void = () => {};
    vi.mocked(
      termlyReportAction.generateTermlyReportForBatch
    ).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }) as never
    );

    const { rerender } = renderClient({ overview: batchOverview() });
    fireEvent.click(batchButton()!);
    fireEvent.click(confirmButton());

    await waitFor(() =>
      expect(
        termlyReportAction.generateTermlyReportForBatch
      ).toHaveBeenCalledTimes(1)
    );

    // The teacher switches term while the request is in flight.
    rerender(
      <TermlyReportListClient
        terms={[TERM, OTHER_TERM]}
        currentTermId={OTHER_TERM.id}
        classSessions={[CLASS]}
        currentClassSessionId={CLASS.id}
        overview={overview({
          kids: [READY],
          summary: {
            totalKids: 1,
            withReport: 0,
            hasEvidenceWithoutReport: 1,
            noEvidenceWithoutReport: 0,
          },
        })}
      />
    );
    await act(async () => resolve(OK));

    // The old run's outcome is discarded, not rendered under the new term.
    expect(screen.queryByText('Dibuat')).toBeNull();
    expect(screen.queryByText(/Selesai:/)).toBeNull();
  });
});
