import * as termlyReportAction from '@/features/report/kid/termly/actions';
import TermlyReportPanel, {
  TermlyInitialReport,
} from '@/features/report/kid/termly/components/report-panel';
import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh }),
}));
vi.mock('@/features/report/kid/termly/actions', () => ({
  saveTermlyReportNarrative: vi.fn(),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const PLACEHOLDER = 'Tulis laporan untuk orang tua di sini';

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

function renderPanel(initialReport: TermlyInitialReport | null = DRAFT) {
  return render(
    <TermlyReportPanel
      kidId="k1"
      termId="t1"
      termName="Batch I 2026"
      report={initialReport}
      snapshotInvalid={false}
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
