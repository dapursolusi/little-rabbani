import type { TermlyReportEvidence } from '@/features/report/kid/termly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Same seam as the monthly adapter test: the provider boundary proves the
// runtime contract that keeps one generation inside the function budget.
const mocks = vi.hoisted(() => ({
  generateText: vi.fn(),
}));

vi.mock('ai', () => ({
  generateText: mocks.generateText,
  Output: { object: (config: unknown) => config },
}));
vi.mock('@/features/report/ai/model', () => ({
  generateReportModel: { modelId: 'test-model' },
}));

const AI_DRAFT = {
  overall: 'Ananda berkembang baik.',
  progress: ['Makin mandiri.'],
  needsAttention: [],
  recommendations: { school: [], home: ['Ajak bercerita.'] },
};

const EVIDENCE: TermlyReportEvidence = {
  child: { name: 'Aisyah', nickName: 'Aisy' },
  period: {
    termName: 'Batch I 2026',
    start: '2026-07-01',
    end: '2026-09-30',
    asOf: '2026-09-20',
  },
  coverage: {
    dcrOpportunityDays: 10,
    kidObservationDays: 8,
    presentDays: 8,
    capturePercent: 80,
    moodRecordedDays: 8,
    appetiteRecordedDays: 8,
    tier: 'full',
  },
  attendance: { present: 8, absent: 1, excused: 1, sick: 0 },
  mood: { happy: 6, angry: 0, sad: 1, fear: 0, bored: 1, shy: 0 },
  appetite: { good: 5, fair: 2, small: 1, none: 0 },
  coOccurrence: { total: 8, pairs: [] },
  patterns: {
    dominantMood: 'happy',
    dominantAppetite: 'good',
    longestMoodRun: null,
    longestAppetiteRun: null,
  },
  notes: [],
  themes: ['Tema: Keluarga'],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.generateText.mockResolvedValue({ output: AI_DRAFT });
});

describe('generateTermlyReportDraft — bounded provider call', () => {
  it('passes the evidence as the prompt and returns the structured output', async () => {
    const { generateTermlyReportDraft } =
      await import('@/features/report/kid/termly/ai/generate');

    const result = await generateTermlyReportDraft(EVIDENCE);

    expect(result).toEqual(AI_DRAFT);
    expect(mocks.generateText).toHaveBeenCalledWith(
      expect.objectContaining({ prompt: JSON.stringify(EVIDENCE) })
    );
  });

  it('requests the termly output schema', async () => {
    const { generateTermlyReportDraft } =
      await import('@/features/report/kid/termly/ai/generate');
    const { termlyReportOutputSchema } =
      await import('@/features/report/kid/termly/ai/output.schema');

    await generateTermlyReportDraft(EVIDENCE);

    const options = mocks.generateText.mock.calls[0][0];
    expect(options.output.schema).toBe(termlyReportOutputSchema);
  });

  it('bounds the provider call with the exported total timeout', async () => {
    const { generateTermlyReportDraft, TERMLY_PROVIDER_TIMEOUT_MS } =
      await import('@/features/report/kid/termly/ai/generate');

    await generateTermlyReportDraft(EVIDENCE);

    const options = mocks.generateText.mock.calls[0][0];
    expect(TERMLY_PROVIDER_TIMEOUT_MS).toBe(90_000);
    expect(options.timeout.totalMs).toBe(TERMLY_PROVIDER_TIMEOUT_MS);
  });

  it('caps retries so a failing provider cannot multiply the request time', async () => {
    const { generateTermlyReportDraft } =
      await import('@/features/report/kid/termly/ai/generate');

    await generateTermlyReportDraft(EVIDENCE);

    expect(mocks.generateText.mock.calls[0][0].maxRetries).toBe(1);
  });
});
