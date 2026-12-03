import { generateReportModel } from '@/features/report/ai/model';
import type { TermlyReportEvidence } from '@/features/report/kid/termly/types';
import { Output, generateText } from 'ai';

import { termlyReportOutputSchema } from './output.schema';
import { termlyReportInstructions } from './prompt';

// Bounded so the page's 120s `maxDuration` (spec §4.3) keeps room for the
// aggregation before and the persistence after the provider call.
export const TERMLY_PROVIDER_TIMEOUT_MS = 90_000;

export async function generateTermlyReportDraft(
  evidence: TermlyReportEvidence
) {
  const { output } = await generateText({
    model: generateReportModel,
    instructions: termlyReportInstructions,
    prompt: JSON.stringify(evidence),
    output: Output.object({
      schema: termlyReportOutputSchema,
    }),
    // Attempt + one retry, all bounded by the total timeout above.
    maxRetries: 1,
    timeout: { totalMs: TERMLY_PROVIDER_TIMEOUT_MS },
  });

  return output;
}
