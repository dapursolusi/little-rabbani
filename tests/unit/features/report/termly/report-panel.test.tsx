import * as termlyReportAction from '@/features/report/kid/termly/actions';
import TermlyReportPanel, {
  TermlyInitialReport,
} from '@/features/report/kid/termly/components/report-panel';
import {
  TERMLY_ELIGIBILITY_TIER,
  TERMLY_REPORT_STATUS,
} from '@/features/report/kid/termly/constants';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh }),
}));
vi.mock('@/features/report/kid/termly/actions', () => ({
  generateTermlyReport: vi.fn(),
  saveTermlyReportNarrative: vi.fn(),
  reviewTermlyReport: vi.fn(),
  sendTermlyReport: vi.fn(),
  refreshTermlyReportEvidence: vi.fn(),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const PLACEHOLDER = 'Tulis laporan untuk orang tua di sini';
const D1_COPY = 'Laporan AI dapat dibuat mulai 1 September 2026.';
const MANUAL_COPY =
  'Data observasi belum cukup untuk draft AI. Tulis laporan secara manual.';

/**
 * The action returns the full persisted row; the panel reads a subset. The
 * snapshot is never rendered here, so an empty stand-in keeps the fixture
 * honest about what the UI touches.
 */
const ROW = {
  id: 'r1',
  narrative: 'Ringkasan Perkembangan\nAnak berkembang baik.',
  reportStatus: TERMLY_REPORT_STATUS.DRAFT,
  isEdited: false,
  reviewedAt: null,
  sentAt: null,
  sentBy: null,
  aggregation: {} as TermlyReportSnapshot,
};

const DRAFT: TermlyInitialReport = ROW;

function renderPanel(
  initialReport: TermlyInitialReport | null = DRAFT,
  props: Partial<Parameters<typeof TermlyReportPanel>[0]> = {}
) {
  return render(
    <TermlyReportPanel
      kidId="k1"
      termId="t1"
      termName="Batch I 2026"
      report={initialReport}
      snapshotInvalid={false}
      tier={TERMLY_ELIGIBILITY_TIER.FULL}
      persistedTier={TERMLY_ELIGIBILITY_TIER.FULL}
      snapshotFullTerm
      aggregatedAt="2026-10-01T00:00:00.000Z"
      termEnded={false}
      generationOpen
      generationOpensOn="2026-09-01"
      {...props}
    />
  );
}

function typeInEditor(text: string) {
  // A saved report opens on Pratinjau — switch to the editor first.
  const editorTab = screen.queryByRole('tab', { name: /Editor/ });
  if (editorTab) fireEvent.click(editorTab);
  fireEvent.change(screen.getByPlaceholderText(PLACEHOLDER), {
    target: { value: text },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TermlyReportPanel save', () => {
  it('shows save only while dirty and saves the edited narrative', async () => {
    vi.mocked(termlyReportAction.saveTermlyReportNarrative).mockResolvedValue({
      success: true,
      data: {
        ...ROW,
        narrative: 'Teks baru',
        isEdited: true,
      },
      message: 'Laporan berhasil disimpan',
    });

    renderPanel();
    expect(screen.queryByRole('button', { name: /Simpan/ })).toBeNull();

    typeInEditor('Teks baru');
    const saveButton = screen.getByRole('button', { name: /Simpan/ });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(termlyReportAction.saveTermlyReportNarrative).toHaveBeenCalledWith(
        {
          kidId: 'k1',
          termId: 't1',
          narrative: 'Teks baru',
        }
      );
    });
    // Clean again: save disappears and the baseline is the saved content.
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Simpan/ })).toBeNull();
    });
    expect(toast.success).toHaveBeenCalledWith('Laporan berhasil disimpan');
    expect(refresh).toHaveBeenCalled();
    expect(screen.getByText('Diedit manual')).toBeDefined();
  });

  it('toasts the server message and stays dirty on failure', async () => {
    vi.mocked(termlyReportAction.saveTermlyReportNarrative).mockResolvedValue({
      success: false,
      message: 'Batch belum dimulai',
    });

    renderPanel();
    typeInEditor('Teks baru');
    fireEvent.click(screen.getByRole('button', { name: /Simpan/ }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Batch belum dimulai');
    });
    // The edit is not adopted — save stays visible (still dirty).
    expect(screen.getByRole('button', { name: /Simpan/ })).toBeDefined();
  });

  it('disables save when the narrative is empty', () => {
    renderPanel();
    typeInEditor('   ');

    expect(screen.getByRole('button', { name: /Simpan/ })).toHaveAttribute(
      'disabled'
    );
  });

  it('creates the report on first save for a child with no row', async () => {
    vi.mocked(termlyReportAction.saveTermlyReportNarrative).mockResolvedValue({
      success: true,
      data: { ...ROW, narrative: 'Teks pertama', isEdited: true },
      message: 'Laporan berhasil disimpan',
    });

    renderPanel(null);
    expect(
      screen.getByText(/Belum ada laporan triwulanan untuk batch ini/)
    ).toBeDefined();

    typeInEditor('Teks pertama');
    fireEvent.click(screen.getByRole('button', { name: /Simpan/ }));

    await waitFor(() => {
      expect(screen.queryByText(/Belum ada laporan triwulanan/)).toBeNull();
    });
    expect(screen.getByText('Draft')).toBeDefined();
    expect(screen.getByText('Diedit manual')).toBeDefined();
  });

  it('returns a reviewed report to draft after a changed save', async () => {
    vi.mocked(termlyReportAction.saveTermlyReportNarrative).mockResolvedValue({
      success: true,
      data: {
        ...ROW,
        narrative: 'Teks baru',
        reportStatus: TERMLY_REPORT_STATUS.DRAFT,
        isEdited: true,
      },
      message: 'Laporan berhasil disimpan',
    });

    renderPanel({
      ...ROW,
      reportStatus: TERMLY_REPORT_STATUS.REVIEWED,
    });
    expect(screen.getByText('Direview')).toBeDefined();

    typeInEditor('Teks baru');
    fireEvent.click(screen.getByRole('button', { name: /Simpan/ }));

    await waitFor(() => {
      expect(screen.getByText('Draft')).toBeDefined();
    });
  });

  it('shows the no-op message without claiming a status change', async () => {
    vi.mocked(termlyReportAction.saveTermlyReportNarrative).mockResolvedValue({
      success: true,
      data: ROW,
      message: 'Tidak ada perubahan untuk disimpan',
    });

    renderPanel();
    typeInEditor('Ringkasan Perkembangan\nAnak berkembang baik!');
    fireEvent.click(screen.getByRole('button', { name: /Simpan/ }));

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(
        'Tidak ada perubahan untuk disimpan'
      );
    });
    // The server row is unchanged — the panel keeps the edited text dirty.
    expect(screen.getByRole('button', { name: /Simpan/ })).toBeDefined();
  });

  it('hides the editor for a sent report', () => {
    renderPanel({
      ...ROW,
      reportStatus: TERMLY_REPORT_STATUS.SENT,
      sentAt: new Date('2026-09-30T00:00:00Z'),
    });

    expect(screen.queryByPlaceholderText(PLACEHOLDER)).toBeNull();
    expect(screen.queryByRole('button', { name: /Simpan/ })).toBeNull();
    expect(
      screen.getByText('Laporan sudah dikirim dan tidak dapat diubah lagi.')
    ).toBeDefined();
  });
});

describe('TermlyReportPanel generation', () => {
  it('disables generation with the D1 copy before the window opens', () => {
    renderPanel(null, { generationOpen: false });

    const button = screen.getByRole('button', { name: /Buat Draft dengan AI/ });
    expect(button).toHaveAttribute('disabled');
    expect(screen.getByText(D1_COPY)).toBeDefined();
  });

  it('disables generation in the manual tier with the manual copy', () => {
    // D1 is open here — the manual tier is the remaining refusal, matching
    // TR-08's guard order (D1 checked before tier).
    renderPanel(null, { tier: TERMLY_ELIGIBILITY_TIER.MANUAL });

    expect(
      screen.getByRole('button', { name: /Buat Draft dengan AI/ })
    ).toHaveAttribute('disabled');
    expect(screen.getByText(MANUAL_COPY)).toBeDefined();
    expect(screen.queryByText(D1_COPY)).toBeNull();
  });

  it('reports the D1 date, not the tier, before the window opens', () => {
    renderPanel(null, {
      generationOpen: false,
      tier: TERMLY_ELIGIBILITY_TIER.MANUAL,
    });

    // The server refuses on D1 before it ever reaches the tier check.
    expect(screen.getByText(D1_COPY)).toBeDefined();
    expect(screen.queryByText(MANUAL_COPY)).toBeNull();
  });

  it('enables generation once open and shows the regenerate label with a report', () => {
    renderPanel();

    expect(
      screen.getByRole('button', { name: /Regenerate/ })
    ).not.toHaveAttribute('disabled');
  });

  it('generates without confirmation on a clean AI draft and adopts the result', async () => {
    // The server returns a fresh draft row: assertion of status/flag adoption
    // below would fail if the panel kept its own stale state.
    vi.mocked(termlyReportAction.generateTermlyReport).mockResolvedValue({
      success: true,
      data: {
        ...ROW,
        narrative: 'Draft AI baru',
        id: 'r2',
      },
      message: 'Berhasil membuat laporan dengan AI',
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));

    await waitFor(() => {
      expect(termlyReportAction.generateTermlyReport).toHaveBeenCalledWith({
        kidId: 'k1',
        termId: 't1',
      });
    });
    expect(
      screen.queryByText('Ganti laporan dengan draft AI baru?')
    ).toBeNull();
    await waitFor(() => {
      expect(screen.getByText('Draft AI baru')).toBeDefined();
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Berhasil membuat laporan dengan AI'
    );
    expect(refresh).toHaveBeenCalled();
  });

  it('requires confirmation when the editor is dirty and cancel changes nothing', () => {
    renderPanel();
    typeInEditor('Teks yang belum disimpan');

    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));

    expect(
      screen.getByText('Ganti laporan dengan draft AI baru?')
    ).toBeDefined();
    fireEvent.click(screen.getByText('Batal'));
    expect(termlyReportAction.generateTermlyReport).not.toHaveBeenCalled();
  });

  it('requires confirmation for a saved manual edit', () => {
    renderPanel({ ...ROW, isEdited: true });
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));

    expect(screen.getByText(/perubahan manual Anda/)).toBeDefined();
  });

  it('requires confirmation for a reviewed report', () => {
    renderPanel({ ...ROW, reportStatus: TERMLY_REPORT_STATUS.REVIEWED });
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));

    expect(screen.getByText(/hasil review/)).toBeDefined();
  });

  it('confirms then regenerates and adopts the new draft', async () => {
    // A reviewed, manually edited report replaced by a fresh AI draft: the
    // server returns the draft row, so the panel must drop both badges.
    vi.mocked(termlyReportAction.generateTermlyReport).mockResolvedValue({
      success: true,
      data: {
        ...ROW,
        narrative: 'Draft AI pengganti',
        reportStatus: TERMLY_REPORT_STATUS.DRAFT,
        isEdited: false,
      },
      message: 'Berhasil membuat laporan dengan AI',
    });

    renderPanel({
      ...ROW,
      isEdited: true,
      reportStatus: TERMLY_REPORT_STATUS.REVIEWED,
    });
    expect(screen.getByText('Diedit manual')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));
    fireEvent.click(screen.getByText('Ya, Ganti Laporan'));

    await waitFor(() => {
      expect(termlyReportAction.generateTermlyReport).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(screen.getByText('Draft AI pengganti')).toBeDefined();
    });
    // Status and edited-flag adoption, not just the narrative.
    expect(screen.getByText('Draft')).toBeDefined();
    expect(screen.queryByText('Diedit manual')).toBeNull();
  });

  it('disables save while a generation is in flight', async () => {
    // A save landing during generate would be overwritten by the generation
    // upsert — the panel must block it.
    let resolveGenerate = () => {};
    vi.mocked(termlyReportAction.generateTermlyReport).mockReturnValue(
      new Promise<
        Awaited<ReturnType<typeof termlyReportAction.generateTermlyReport>>
      >((resolve) => {
        resolveGenerate = () =>
          resolve({
            success: true,
            data: { ...ROW, narrative: 'Draft AI' },
            message: 'Berhasil membuat laporan dengan AI',
          });
      })
    );

    renderPanel();
    typeInEditor('Teks yang belum disimpan');
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));
    fireEvent.click(screen.getByText('Ya, Ganti Laporan'));

    expect(screen.getByRole('button', { name: /Simpan/ })).toHaveAttribute(
      'disabled'
    );

    resolveGenerate();
    await waitFor(() => {
      expect(screen.getByText('Draft AI')).toBeDefined();
    });
  });

  it('toasts the provider failure and leaves the editor untouched', async () => {
    vi.mocked(termlyReportAction.generateTermlyReport).mockResolvedValue({
      success: false,
      message: 'Gagal membuat draft',
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Gagal membuat draft');
    });
    // Existing content survives — no optimistic replacement.
    expect(screen.getByText('Ringkasan Perkembangan')).toBeDefined();
  });

  it('shows no generation control on a sent report', () => {
    renderPanel({
      ...ROW,
      reportStatus: TERMLY_REPORT_STATUS.SENT,
      sentAt: new Date('2026-09-30T00:00:00Z'),
    });

    expect(
      screen.queryByRole('button', { name: /Buat Draft dengan AI|Regenerate/ })
    ).toBeNull();
  });
});

describe('TermlyReportPanel review', () => {
  const REVIEW_REQUIRES_EDIT =
    'Laporan ini perlu diedit guru terlebih dahulu sebelum direview.';
  const REVIEW_BLOCKED = /Tandai Direview/;

  it('disables review for an assisted-tier unedited report with the explanation', () => {
    renderPanel(
      { ...ROW, isEdited: false },
      { persistedTier: TERMLY_ELIGIBILITY_TIER.ASSISTED }
    );

    expect(
      screen.getByRole('button', { name: REVIEW_BLOCKED })
    ).toHaveAttribute('disabled');
    expect(screen.getByText(REVIEW_REQUIRES_EDIT)).toBeDefined();
  });

  it('enables review for an assisted report the teacher has edited', () => {
    renderPanel(
      { ...ROW, isEdited: true },
      { persistedTier: TERMLY_ELIGIBILITY_TIER.ASSISTED }
    );

    expect(screen.queryByText(REVIEW_REQUIRES_EDIT)).toBeNull();
    expect(
      screen.getByRole('button', { name: REVIEW_BLOCKED })
    ).not.toHaveAttribute('disabled');
  });

  it('follows the persisted tier, not the live one (R-7)', () => {
    // Live tier says assisted, the persisted snapshot says full: review is free.
    renderPanel(
      { ...ROW, isEdited: false },
      {
        tier: TERMLY_ELIGIBILITY_TIER.ASSISTED,
        persistedTier: TERMLY_ELIGIBILITY_TIER.FULL,
      }
    );

    expect(
      screen.getByRole('button', { name: REVIEW_BLOCKED })
    ).not.toHaveAttribute('disabled');
  });

  it('reviews and adopts the returned status', async () => {
    vi.mocked(termlyReportAction.reviewTermlyReport).mockResolvedValue({
      success: true,
      data: { ...ROW, reportStatus: TERMLY_REPORT_STATUS.REVIEWED },
      message: 'Laporan ditandai sudah direview',
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: REVIEW_BLOCKED }));

    await waitFor(() => {
      expect(termlyReportAction.reviewTermlyReport).toHaveBeenCalledWith({
        kidId: 'k1',
        termId: 't1',
      });
    });
    await waitFor(() => {
      expect(screen.getByText('Direview')).toBeDefined();
    });
    // A9: the review control is replaced by the muted confirmation.
    expect(screen.queryByRole('button', { name: REVIEW_BLOCKED })).toBeNull();
    expect(screen.getByText('Laporan sudah direview.')).toBeDefined();
    expect(toast.success).toHaveBeenCalledWith(
      'Laporan ditandai sudah direview'
    );
  });

  it('shows the server refusal verbatim', async () => {
    vi.mocked(termlyReportAction.reviewTermlyReport).mockResolvedValue({
      success: false,
      message: 'Laporan ini perlu diedit guru terlebih dahulu sebelum direview',
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: REVIEW_BLOCKED }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Laporan ini perlu diedit guru terlebih dahulu sebelum direview'
      );
    });
    expect(screen.getByText('Draft')).toBeDefined();
  });
});

describe('TermlyReportPanel send', () => {
  const REVIEWED: TermlyInitialReport = {
    ...ROW,
    reportStatus: TERMLY_REPORT_STATUS.REVIEWED,
  };
  const SEND_BUTTON = /Kirim Laporan/;

  const NOT_ENDED =
    'Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.';
  const NOT_REVIEWED =
    'Tandai laporan sudah direview terlebih dahulu sebelum mengirim.';
  const INVALID =
    'Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.';
  const STALE =
    'Data laporan belum mencakup seluruh periode batch. Perbarui atau buat ulang laporan sebelum mengirim.';

  // Each state produces exactly the first failing guard's message (§2.5).
  // The invalid-snapshot copy also appears in the A15 banner, so it has two
  // occurrences when it is the reason and one when it is not.
  it.each([
    ['term not ended', { termEnded: false }, DRAFT, NOT_ENDED, 1],
    ['not reviewed', { termEnded: true }, DRAFT, NOT_REVIEWED, 1],
    [
      'invalid snapshot',
      { termEnded: true, snapshotInvalid: true, persistedTier: null },
      REVIEWED,
      INVALID,
      2,
    ],
    [
      'snapshot not full-term',
      { termEnded: true, snapshotFullTerm: false },
      REVIEWED,
      STALE,
      1,
    ],
  ] as const)(
    'disables send with the %s message',
    (_name, props, report, copy, copies) => {
      renderPanel(report, props);

      expect(screen.getByRole('button', { name: SEND_BUTTON })).toHaveAttribute(
        'disabled'
      );
      expect(screen.getAllByText(copy)).toHaveLength(copies);
    }
  );

  it('follows server precedence: term not ended wins over not reviewed', () => {
    renderPanel(DRAFT, { termEnded: false });

    expect(screen.getByText(NOT_ENDED)).toBeDefined();
    expect(screen.queryByText(NOT_REVIEWED)).toBeNull();
  });

  it('follows server precedence: not reviewed wins over an invalid snapshot', () => {
    renderPanel(DRAFT, {
      termEnded: true,
      snapshotInvalid: true,
      persistedTier: null,
    });

    expect(screen.getByText(NOT_REVIEWED)).toBeDefined();
    // The A15 banner and the review-reason line — never the send reason.
    expect(screen.getAllByText(INVALID)).toHaveLength(2);
    expect(screen.queryByText(STALE)).toBeNull();
  });

  it('blocks send on unsaved edits with the save-first note and never calls the action', () => {
    renderPanel(REVIEWED, { termEnded: true });
    typeInEditor('Teks yang belum disimpan');

    // A11: dirty is the last guard — with every earlier guard passing, it is
    // the one whose message the teacher sees.
    expect(screen.getByRole('button', { name: SEND_BUTTON })).toHaveAttribute(
      'disabled'
    );
    expect(
      screen.getByText('Simpan perubahan terlebih dahulu sebelum mengirim.')
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: SEND_BUTTON }));
    expect(termlyReportAction.sendTermlyReport).not.toHaveBeenCalled();
  });

  it('reports an earlier guard, not the dirty note, while edits are unsaved', () => {
    // §2.5: the dirty guard is evaluated last, so "term not ended" wins even
    // though the editor is dirty.
    renderPanel(REVIEWED, { termEnded: false });
    typeInEditor('Teks yang belum disimpan');

    expect(screen.getByText(NOT_ENDED)).toBeDefined();
    expect(
      screen.queryByText('Simpan perubahan terlebih dahulu sebelum mengirim.')
    ).toBeNull();
  });

  it('blocks review and send for an empty saved narrative', () => {
    // `formatTermlyDraft` can persist '' from an all-empty AI output; the
    // server refuses with ReportEmptyError, so the UI must say so first.
    renderPanel({ ...ROW, narrative: '' });

    expect(
      screen.getByRole('button', { name: /Tandai Direview/ })
    ).toHaveAttribute('disabled');
    expect(
      screen.getByText('Laporan masih kosong. Isi narasi sebelum direview')
    ).toBeDefined();
  });

  it('blocks send for an empty saved narrative even when reviewed', () => {
    renderPanel(
      { ...ROW, narrative: '', reportStatus: TERMLY_REPORT_STATUS.REVIEWED },
      { termEnded: true }
    );

    expect(screen.getByRole('button', { name: SEND_BUTTON })).toHaveAttribute(
      'disabled'
    );
    expect(
      screen.getByText('Laporan masih kosong. Isi narasi sebelum direview')
    ).toBeDefined();
  });

  it('confirms, sends and adopts the terminal state', async () => {
    vi.mocked(termlyReportAction.sendTermlyReport).mockResolvedValue({
      success: true,
      data: {
        ...ROW,
        narrative: 'Teks yang benar-benar terkirim',
        reportStatus: TERMLY_REPORT_STATUS.SENT,
        sentAt: new Date('2026-10-01T00:00:00Z'),
      },
      message: 'Laporan berhasil dikirim',
    });

    renderPanel(REVIEWED, { termEnded: true });
    fireEvent.click(screen.getByRole('button', { name: SEND_BUTTON }));
    expect(screen.getByText('Kirim laporan ini?')).toBeDefined();
    fireEvent.click(screen.getByText('Ya, Kirim Laporan'));

    await waitFor(() => {
      expect(termlyReportAction.sendTermlyReport).toHaveBeenCalledWith({
        kidId: 'k1',
        termId: 't1',
      });
    });
    await waitFor(() => {
      expect(screen.getByText('Terkirim')).toBeDefined();
    });
    // The terminal preview shows the sent text, not stale local state.
    expect(screen.getByText('Teks yang benar-benar terkirim')).toBeDefined();
    // A10: every lifecycle control is gone.
    expect(screen.queryByRole('button', { name: SEND_BUTTON })).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Tandai Direview/ })
    ).toBeNull();
    expect(screen.queryByPlaceholderText(PLACEHOLDER)).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Laporan berhasil dikirim');
  });

  it('surfaces a send refusal and stays reviewed', async () => {
    vi.mocked(termlyReportAction.sendTermlyReport).mockResolvedValue({
      success: false,
      message:
        'Data laporan belum mencakup seluruh periode batch. Perbarui atau buat ulang laporan sebelum mengirim.',
    });

    renderPanel(REVIEWED, { termEnded: true });
    fireEvent.click(screen.getByRole('button', { name: SEND_BUTTON }));
    fireEvent.click(screen.getByText('Ya, Kirim Laporan'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(STALE);
    });
    expect(screen.getByText('Direview')).toBeDefined();
  });

  it('hides review/send without a report (R-6)', () => {
    renderPanel(null, { termEnded: true });

    expect(screen.queryByRole('button', { name: SEND_BUTTON })).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Tandai Direview/ })
    ).toBeNull();
  });
});

describe('TermlyReportPanel undo', () => {
  const UNDO = /^Undo$/;

  it('offers no undo when nothing has changed', () => {
    renderPanel();

    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
  });

  it('offers undo as soon as the editor becomes dirty', () => {
    renderPanel();
    typeInEditor('Teks yang belum disimpan');

    expect(screen.getByRole('button', { name: UNDO })).not.toHaveAttribute(
      'disabled'
    );
  });

  it('asks for confirmation before discarding unsaved edits', () => {
    renderPanel();
    typeInEditor('ketikan baru');
    fireEvent.click(screen.getByRole('button', { name: UNDO }));

    expect(screen.getByText('Batalkan perubahan?')).toBeDefined();
    // Nothing changes until the user confirms.
    expect(
      (screen.getByPlaceholderText(PLACEHOLDER) as HTMLTextAreaElement).value
    ).toBe('ketikan baru');
  });

  it('restores the saved content and clears dirty state', () => {
    renderPanel();
    typeInEditor('ketikan baru');
    fireEvent.click(screen.getByRole('button', { name: UNDO }));
    fireEvent.click(screen.getByText('Ya, Batalkan Perubahan'));

    expect(
      (screen.getByPlaceholderText(PLACEHOLDER) as HTMLTextAreaElement).value
    ).toBe(ROW.narrative);
    // Back to the stored content — nothing to save, nothing to undo.
    expect(screen.queryByRole('button', { name: /Simpan/ })).toBeNull();
    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
    expect(toast.success).toHaveBeenCalledWith(
      'Perubahan dibatalkan. Simpan untuk menyimpan.'
    );
  });

  it('restores the pre-regeneration content and flags it as unsaved', async () => {
    vi.mocked(termlyReportAction.generateTermlyReport).mockResolvedValue({
      success: true,
      data: { ...ROW, narrative: 'Draft AI baru.' },
      message: 'Berhasil membuat laporan dengan AI',
    });

    renderPanel();
    // Saved draft with no manual edits regenerates without confirmation.
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: UNDO })).toBeDefined()
    );
    fireEvent.click(screen.getByRole('button', { name: UNDO }));
    fireEvent.click(screen.getByText('Ya, Batalkan Perubahan'));

    expect(
      (screen.getByPlaceholderText(PLACEHOLDER) as HTMLTextAreaElement).value
    ).toBe(ROW.narrative);
    // Restored content differs from the persisted AI draft → must be saved.
    expect(screen.getByRole('button', { name: /Simpan/ })).toBeDefined();
    // Undo now toggles back to the stored AI draft, so it stays offered.
    expect(screen.getByRole('button', { name: UNDO })).not.toHaveAttribute(
      'disabled'
    );
  });

  it('keeps a typed first draft (no row) as the undo baseline', async () => {
    vi.mocked(termlyReportAction.generateTermlyReport).mockResolvedValue({
      success: true,
      data: { ...ROW, narrative: 'Draft AI.' },
      message: 'Berhasil membuat laporan dengan AI',
    });

    renderPanel(null);
    typeInEditor('Draft pertama saya');
    // Dirty first draft requires the regeneration confirmation.
    fireEvent.click(
      screen.getByRole('button', { name: /Buat Draft dengan AI/ })
    );
    fireEvent.click(screen.getByText('Ya, Ganti Laporan'));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: UNDO })).toBeDefined()
    );
    fireEvent.click(screen.getByRole('button', { name: UNDO }));
    fireEvent.click(screen.getByText('Ya, Batalkan Perubahan'));

    expect(
      (screen.getByPlaceholderText(PLACEHOLDER) as HTMLTextAreaElement).value
    ).toBe('Draft pertama saya');
  });

  it('clears the undo baseline after a successful save', async () => {
    // Regenerate, undo, then save: the saved content becomes the baseline, so
    // the old pre-regeneration undo must be gone (it would discard the save).
    vi.mocked(termlyReportAction.generateTermlyReport).mockResolvedValue({
      success: true,
      data: { ...ROW, narrative: 'Draft AI baru.' },
      message: 'Berhasil membuat laporan dengan AI',
    });
    vi.mocked(termlyReportAction.saveTermlyReportNarrative).mockResolvedValue({
      success: true,
      data: { ...ROW, narrative: ROW.narrative, isEdited: true },
      message: 'Laporan berhasil disimpan',
    });

    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: UNDO })).toBeDefined()
    );
    fireEvent.click(screen.getByRole('button', { name: UNDO }));
    fireEvent.click(screen.getByText('Ya, Batalkan Perubahan'));
    fireEvent.click(screen.getByRole('button', { name: /Simpan/ }));

    await waitFor(() =>
      expect(termlyReportAction.saveTermlyReportNarrative).toHaveBeenCalled()
    );
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: UNDO })).toBeNull()
    );
  });

  it('never calls a server action on undo', () => {
    renderPanel();
    typeInEditor('ketikan baru');
    fireEvent.click(screen.getByRole('button', { name: UNDO }));
    fireEvent.click(screen.getByText('Ya, Batalkan Perubahan'));

    expect(termlyReportAction.saveTermlyReportNarrative).not.toHaveBeenCalled();
    expect(termlyReportAction.generateTermlyReport).not.toHaveBeenCalled();
    expect(termlyReportAction.reviewTermlyReport).not.toHaveBeenCalled();
    expect(termlyReportAction.sendTermlyReport).not.toHaveBeenCalled();
    expect(
      termlyReportAction.refreshTermlyReportEvidence
    ).not.toHaveBeenCalled();
  });

  it('shows no undo on a sent report', () => {
    renderPanel({
      ...ROW,
      reportStatus: TERMLY_REPORT_STATUS.SENT,
      sentAt: new Date('2026-09-30T00:00:00Z'),
    });

    expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
  });
});

describe('TermlyReportPanel sent terminal state', () => {
  const SENT: TermlyInitialReport = {
    ...ROW,
    reportStatus: TERMLY_REPORT_STATUS.SENT,
    sentAt: new Date('2026-09-30T00:00:00Z'),
  };

  it('shows the sent date and terminal copy with no lifecycle controls', () => {
    renderPanel(SENT);

    expect(screen.getByText('Dikirim 30 September 2026')).toBeDefined();
    expect(
      screen.getByText('Laporan sudah dikirim dan tidak dapat diubah lagi.')
    ).toBeDefined();
    // A10: no editor, no generate/review/send/refresh/undo controls.
    expect(screen.queryByRole('tab', { name: /Editor/ })).toBeNull();
    expect(screen.queryByPlaceholderText(PLACEHOLDER)).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Buat Draft dengan AI|Regenerate/ })
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: /Tandai Direview/ })
    ).toBeNull();
    expect(screen.queryByRole('button', { name: /Kirim Laporan/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Perbarui bukti/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Undo$/ })).toBeNull();
  });

  it('renders the sent narrative read-only', () => {
    renderPanel(SENT);

    expect(screen.getByText('Ringkasan Perkembangan')).toBeDefined();
  });
});

describe('TermlyReportPanel refresh', () => {
  const REFRESH = /Perbarui bukti/;
  const REGENERATE_BANNER =
    'Batch sudah berakhir. Data laporan ini belum mencakup seluruh periode batch. Buat ulang laporan sebelum dikirim.';
  const EDITED: TermlyInitialReport = { ...ROW, isEdited: true };
  const EDITED_REVIEWED: TermlyInitialReport = {
    ...EDITED,
    reportStatus: TERMLY_REPORT_STATUS.REVIEWED,
  };

  // Visibility matrix: edited × term ended × sent × snapshot completeness.
  it.each([
    [
      'edited, unsent, term ended, complete (R-4)',
      EDITED,
      { termEnded: true },
      true,
    ],
    [
      'edited, unsent, term ended, incomplete',
      EDITED,
      { termEnded: true, snapshotFullTerm: false },
      true,
    ],
    ['edited, unsent, term not ended', EDITED, { termEnded: false }, false],
    [
      'edited, sent, term ended',
      {
        ...EDITED,
        reportStatus: TERMLY_REPORT_STATUS.SENT,
        sentAt: new Date(),
      },
      { termEnded: true },
      false,
    ],
    ['unedited, term ended', DRAFT, { termEnded: true }, false],
    ['no report, term ended', null, { termEnded: true }, false],
  ] as const)('refresh visibility — %s', (_name, report, props, visible) => {
    renderPanel(report, props);

    if (visible) {
      expect(screen.getByRole('button', { name: REFRESH })).toBeDefined();
    } else {
      expect(screen.queryByRole('button', { name: REFRESH })).toBeNull();
    }
  });

  it('shows the regenerate banner for an unedited AI draft after term end', () => {
    // A16: refresh would be refused by TR-09D, so regeneration is the path.
    renderPanel(DRAFT, { termEnded: true, snapshotFullTerm: false });

    expect(screen.getByText(REGENERATE_BANNER)).toBeDefined();
    expect(screen.queryByRole('button', { name: REFRESH })).toBeNull();
  });

  it('hides the regenerate banner once the snapshot is complete', () => {
    renderPanel(DRAFT, { termEnded: true, snapshotFullTerm: true });

    expect(screen.queryByText(REGENERATE_BANNER)).toBeNull();
    expect(screen.queryByRole('button', { name: REFRESH })).toBeNull();
  });

  it('A17 helper explains refresh while the snapshot is incomplete', () => {
    renderPanel(EDITED, { termEnded: true, snapshotFullTerm: false });

    expect(
      screen.getByText(
        'Perbarui bukti untuk menghitung ulang ringkasan dari seluruh periode batch.'
      )
    ).toBeDefined();
  });

  it('A18 shows the as-of date on a complete snapshot and still offers refresh', () => {
    renderPanel(EDITED, {
      termEnded: true,
      aggregatedAt: '2026-09-30T12:00:00.000Z',
    });

    expect(
      screen.getByText(
        'Data sudah mencakup seluruh periode batch · data per 30 September 2026.'
      )
    ).toBeDefined();
    expect(screen.getByRole('button', { name: REFRESH })).toBeDefined();
  });

  it('requires confirmation and explains the review reset (D3)', () => {
    renderPanel(EDITED_REVIEWED, { termEnded: true });

    fireEvent.click(screen.getByRole('button', { name: REFRESH }));
    expect(screen.getByText('Perbarui bukti laporan?')).toBeDefined();
    expect(
      screen.getByText(/Narasi yang Anda tulis tetap dipertahankan/)
    ).toBeDefined();
    // Nothing happens until the dialog is confirmed.
    expect(
      termlyReportAction.refreshTermlyReportEvidence
    ).not.toHaveBeenCalled();
  });

  it('refreshes, adopts draft and the new as-of date, keeping the narrative', async () => {
    vi.mocked(termlyReportAction.refreshTermlyReportEvidence).mockResolvedValue(
      {
        success: true,
        data: {
          ...EDITED_REVIEWED,
          reportStatus: TERMLY_REPORT_STATUS.DRAFT,
          reviewedAt: null,
          sentBy: null,
          aggregation: {
            ...(ROW.aggregation as TermlyReportSnapshot),
            aggregatedAt: '2026-10-02T03:00:00.000Z',
          } as TermlyReportSnapshot,
        },
        message: 'Data pendukung laporan berhasil diperbarui',
      }
    );

    renderPanel(EDITED_REVIEWED, {
      termEnded: true,
      aggregatedAt: '2026-09-01T00:00:00.000Z',
    });
    fireEvent.click(screen.getByRole('button', { name: REFRESH }));
    fireEvent.click(screen.getByText('Ya, Perbarui Bukti'));

    await waitFor(() => {
      expect(
        termlyReportAction.refreshTermlyReportEvidence
      ).toHaveBeenCalledWith({ kidId: 'k1', termId: 't1' });
    });
    await waitFor(() => {
      expect(screen.getByText('Draft')).toBeDefined();
    });
    expect(toast.success).toHaveBeenCalledWith(
      'Data pendukung laporan berhasil diperbarui'
    );
    // The narrative survives and the as-of date follows the refreshed snapshot.
    expect(screen.getByText('Ringkasan Perkembangan')).toBeDefined();
    expect(
      screen.getByText(
        'Data sudah mencakup seluruh periode batch · data per 2 Oktober 2026.'
      )
    ).toBeDefined();
    expect(refresh).toHaveBeenCalled();
  });

  it('surfaces a refresh refusal without changing the report', async () => {
    vi.mocked(termlyReportAction.refreshTermlyReportEvidence).mockResolvedValue(
      {
        success: false,
        message:
          'Laporan hasil AI perlu dibuat ulang, bukan diperbarui, agar narasi sesuai data terbaru.',
      }
    );

    renderPanel(EDITED_REVIEWED, { termEnded: true });
    fireEvent.click(screen.getByRole('button', { name: REFRESH }));
    fireEvent.click(screen.getByText('Ya, Perbarui Bukti'));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Laporan hasil AI perlu dibuat ulang, bukan diperbarui, agar narasi sesuai data terbaru.'
      );
    });
    // A refusal is surfaced, never pre-empted: the review state stays.
    expect(screen.getByText('Direview')).toBeDefined();
  });
});
