import DailyClassReportPage from '@/app/(auth)/dashboard/daily/page';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getClassSessions: vi.fn(),
  getThemes: vi.fn(),
  getCurrentTermEnrolledKidsByClassSession: vi.fn(),
  getDCRs: vi.fn(),
  getDefaultTemplate: vi.fn(),
  client: vi.fn(() => null),
}));

vi.mock('@/features/class-session/services', () => ({
  getClassSessions: mocks.getClassSessions,
}));
vi.mock('@/features/theme/services', () => ({
  getThemes: mocks.getThemes,
}));
vi.mock('@/features/kid-enrollment/services', () => ({
  getCurrentTermEnrolledKidsByClassSession:
    mocks.getCurrentTermEnrolledKidsByClassSession,
}));
vi.mock('@/features/daily-class-report/services', () => ({
  dcrService: { getDCRs: mocks.getDCRs },
}));
vi.mock('@/features/daily-class-report/actions', () => ({
  reportTemplateAction: { getDefaultTemplate: mocks.getDefaultTemplate },
}));
vi.mock('@/features/daily-class-report/components/client', () => ({
  default: mocks.client,
}));

const CLASS = {
  id: 'b3c1d2e4-0000-4000-8000-000000000002',
  name: 'Kelas Pagi',
  startTime: '08:00',
  endTime: '10:00',
};

async function renderPage(searchParams: Record<string, string> = {}) {
  const element = await DailyClassReportPage({
    searchParams: Promise.resolve(searchParams),
  });
  // The page returns <DailyClassReportClient {...} />; its props are the
  // observable output, the component itself never runs server-side.
  return (element as { props: Record<string, unknown> }).props;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getClassSessions.mockResolvedValue([CLASS]);
  mocks.getThemes.mockResolvedValue({ items: [] });
  mocks.getCurrentTermEnrolledKidsByClassSession.mockResolvedValue([]);
  mocks.getDCRs.mockResolvedValue([]);
  mocks.getDefaultTemplate.mockResolvedValue({ content: '' });
});

describe('DailyClassReportPage initial state', () => {
  it('renders without a class id instead of querying with an empty string', async () => {
    const props = await renderPage();

    expect(
      mocks.getCurrentTermEnrolledKidsByClassSession
    ).not.toHaveBeenCalled();
    expect(props).toMatchObject({
      enrolledKids: [],
      defaultClassSessionId: undefined,
    });
  });

  it('drops a class id that belongs to no known class session', async () => {
    const props = await renderPage({
      classSessionId: 'b3c1d2e4-0000-4000-8000-0000000000ff',
    });

    expect(
      mocks.getCurrentTermEnrolledKidsByClassSession
    ).not.toHaveBeenCalled();
    expect(mocks.getDCRs).toHaveBeenCalledWith({
      date: expect.any(Object),
      classSessionId: undefined,
    });
    expect(props).toMatchObject({ defaultClassSessionId: undefined });
  });

  it('loads enrolled kids when a valid class is selected', async () => {
    mocks.getCurrentTermEnrolledKidsByClassSession.mockResolvedValue([
      { id: 'kid-1', name: 'Aisyah', nickName: 'Aya' },
    ]);

    const props = await renderPage({ classSessionId: CLASS.id });

    expect(mocks.getCurrentTermEnrolledKidsByClassSession).toHaveBeenCalledWith(
      CLASS.id
    );
    expect(props).toMatchObject({
      defaultClassSessionId: CLASS.id,
      enrolledKids: [{ id: 'kid-1', name: 'Aisyah', nickName: 'Aya' }],
    });
  });
});
