import { redirect } from 'next/navigation';

import TermlyKidReportPage from '@/app/(auth)/dashboard/report/kid/[id]/termly/page';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { KidNoEligibleMonthsError } from '@/lib/errors';

const mocks = vi.hoisted(() => ({
  getKidTermlyReportPage: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    // Next's redirect throws to stop rendering — mirror that.
    throw Object.assign(new Error('NEXT_REDIRECT'), { url });
  }),
}));
vi.mock('@/features/report/kid/termly/services', () => ({
  getKidTermlyReportPage: mocks.getKidTermlyReportPage,
}));
vi.mock('@/features/report/kid/termly/components/client', () => ({
  TermlyKidReportClient: () => null,
}));

const KID_ID = 'b3c1d2e4-0000-4000-8000-000000000001';
const TERM = {
  id: 'b3c1d2e4-0000-4000-8000-000000000002',
  name: 'Batch I 2026',
  startDate: '2026-07-01',
  endDate: '2026-09-30',
  isAutoCreated: false,
};

const PAGE = {
  enrolledTerms: [TERM],
  selectedTerm: TERM,
  kid: { id: KID_ID, name: 'Aisyah', nickName: 'Aya' },
  aggregation: {
    window: { start: TERM.startDate, end: TERM.endDate },
    coverage: {
      dcrOpportunityDays: 0,
      kidObservationDays: 0,
      presentDays: 0,
      capturePercent: 0,
      moodRecordedDays: 0,
      appetiteRecordedDays: 0,
      tier: 'manual',
    },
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
    notes: [],
    themes: [],
  },
  report: null,
  parsedSnapshot: null,
  snapshotInvalid: false,
  generationOpensOn: '2026-09-01',
  isTermEnded: false,
};

async function renderPage(
  searchParams: Record<string, string> = {}
): Promise<unknown> {
  return TermlyKidReportPage({
    params: Promise.resolve({ id: KID_ID }),
    searchParams: Promise.resolve(searchParams),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getKidTermlyReportPage.mockResolvedValue(PAGE);
});

describe('TermlyKidReportPage', () => {
  it('reads the page context once with the requested URL params', async () => {
    await renderPage({ termId: TERM.id });

    expect(mocks.getKidTermlyReportPage).toHaveBeenCalledTimes(1);
    expect(mocks.getKidTermlyReportPage).toHaveBeenCalledWith({
      kidId: KID_ID,
      termId: TERM.id,
    });
  });

  it('renders the no-batch empty state when the kid has no enrollment', async () => {
    mocks.getKidTermlyReportPage.mockRejectedValue(
      new KidNoEligibleMonthsError()
    );

    await renderPage();

    expect(vi.mocked(redirect)).not.toHaveBeenCalled();
  });

  it('canonicalises a missing or unknown termId against the resolved term', async () => {
    await expect(renderPage()).rejects.toThrow('NEXT_REDIRECT');

    expect(vi.mocked(redirect)).toHaveBeenCalledWith(
      `/dashboard/report/kid/${KID_ID}/termly?termId=${TERM.id}`
    );
  });

  it('renders without redirecting when the URL already matches', async () => {
    await renderPage({ termId: TERM.id });

    expect(vi.mocked(redirect)).not.toHaveBeenCalled();
  });

  it('rethrows errors that are not the modelled empty state', async () => {
    mocks.getKidTermlyReportPage.mockRejectedValue(
      new Error('Anak tidak ditemukan di sistem')
    );

    await expect(renderPage()).rejects.toThrow(
      'Anak tidak ditemukan di sistem'
    );
  });
});
