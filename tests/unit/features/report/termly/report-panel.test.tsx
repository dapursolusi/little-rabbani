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
