import { redirect } from 'next/navigation';

import TermlyReportListPage, {
  metadata,
} from '@/app/(auth)/dashboard/report/term/page';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getTerms: vi.fn(),
  getClassSessions: vi.fn(),
  checkCurrentTerm: vi.fn(),
  getTermlyReportOverview: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  }),
}));
vi.mock('@/features/term/services', () => ({
  getTerms: mocks.getTerms,
  checkCurrentTerm: mocks.checkCurrentTerm,
}));
vi.mock('@/features/class-session/services', () => ({
  getClassSessions: mocks.getClassSessions,
}));
vi.mock('@/features/report/term/services', () => ({
  getTermlyReportOverview: mocks.getTermlyReportOverview,
}));
vi.mock('@/features/report/term/components/client', () => ({
  TermlyReportListClient: () => null,
}));

const TERM = {
  id: 'b3c1d2e4-0000-4000-8000-000000000001',
  name: 'Batch I',
  startDate: '2026-08-01',
  endDate: '2026-12-15',
  isAutoCreated: false,
};
const CLASS = {
  id: 'b3c1d2e4-0000-4000-8000-000000000002',
  name: 'Kelas Pagi',
  startTime: '08:00',
  endTime: '10:00',
};

const EMPTY_OVERVIEW = {
  kids: [],
  summary: {
    totalKids: 0,
    withReport: 0,
    hasEvidenceWithoutReport: 0,
    noEvidenceWithoutReport: 0,
  },
  generationWindowOpen: true,
  generationOpensOn: '2026-12-01',
  isTermEnded: false,
};

async function renderPage(searchParams: Record<string, string> = {}) {
  return TermlyReportListPage({ searchParams: Promise.resolve(searchParams) });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getTerms.mockResolvedValue([TERM]);
  mocks.getClassSessions.mockResolvedValue([CLASS]);
  mocks.checkCurrentTerm.mockResolvedValue(TERM);
  mocks.getTermlyReportOverview.mockResolvedValue(EMPTY_OVERVIEW);
});

describe('TermlyReportListPage', () => {
  it('exports page metadata', () => {
    expect(metadata.title).toBe('Laporan Triwulanan');
  });

  it('scopes the overview to the selected term and class', async () => {
    await renderPage({ termId: TERM.id, classSessionId: CLASS.id });

    expect(mocks.getTermlyReportOverview).toHaveBeenCalledWith({
      termId: TERM.id,
      classSessionId: CLASS.id,
    });
  });

  it('redirects to the ongoing term when no term is selected', async () => {
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT');

    expect(vi.mocked(redirect)).toHaveBeenCalledWith(
      `/dashboard/report/term?termId=${TERM.id}`
    );
    expect(mocks.getTermlyReportOverview).not.toHaveBeenCalled();
  });
});
