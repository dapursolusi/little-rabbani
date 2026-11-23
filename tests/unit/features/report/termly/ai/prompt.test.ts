import { termlyReportInstructions } from '@/features/report/kid/termly/ai/prompt';
import { describe, expect, it } from 'vitest';

/**
 * The prompt is the only guardrail between raw evidence and guardian-facing
 * text, so its mandatory prohibitions (spec §1, §4.3) are asserted here.
 * Assertions check prohibition phrasing, not just keyword presence: a prompt
 * inverted to require scores must fail.
 */
describe('termlyReportInstructions — mandatory prohibitions', () => {
  it('forbids narrating scores, percentiles, stages or age norms', () => {
    expect(termlyReportInstructions).toMatch(
      /do not narrate scores, percentiles/i
    );
    expect(termlyReportInstructions).toMatch(/age norms/i);
  });

  it('forbids diagnosis and mastery claims', () => {
    expect(termlyReportInstructions).toMatch(
      /do not make medical or psychological diagnoses/i
    );
    expect(termlyReportInstructions).toMatch(
      /never claim a skill was mastered/i
    );
  });

  it('forbids causal claims from sequence', () => {
    expect(termlyReportInstructions).toMatch(/do not make causal claims/i);
  });

  it('forbids certainty words', () => {
    expect(termlyReportInstructions).toMatch(/never use certainty words/i);
    expect(termlyReportInstructions).toContain('selalu');
    expect(termlyReportInstructions).toContain('tidak pernah');
  });

  it('does not infer ability from attendance alone', () => {
    expect(termlyReportInstructions).toMatch(
      /do not infer ability from attendance/i
    );
  });

  it('allows co-occurrence only as observed repetition, never correlation', () => {
    expect(termlyReportInstructions).toMatch(
      /co-occurrence only as observed repetition/i
    );
    expect(termlyReportInstructions).toMatch(/never as correlation/i);
  });

  it('requires empty values, not omitted keys, when evidence is thin', () => {
    // The schema marks all four keys required: dropping a key fails provider
    // validation and burns the retry. Omission happens in the formatter.
    expect(termlyReportInstructions).toMatch(/return an empty string/i);
    expect(termlyReportInstructions).toMatch(
      /never leave a section out of the json/i
    );
  });

  it('forbids parenting blame, medical advice and discipline instructions', () => {
    expect(termlyReportInstructions).toMatch(/never blame parenting/i);
    expect(termlyReportInstructions).toMatch(
      /medical advice, feeding or sleep prescriptions, or discipline instructions/i
    );
  });

  it('requires warm Indonesian suitable for guardians', () => {
    expect(termlyReportInstructions).toMatch(
      /warm, clear Indonesian suitable for guardians/i
    );
  });

  it('asks for practical classroom and home recommendations', () => {
    expect(termlyReportInstructions).toMatch(
      /practical classroom adjustments and home suggestions/i
    );
    expect(termlyReportInstructions).toMatch(
      /based only on the observed patterns/i
    );
  });
});
