import { z } from 'zod';

// Spec §4.2 — four top-level keys, all required by the provider's JSON
// schema. School and home recommendations are subsections of the fourth.
// Empty values (not omitted keys) signal a section without evidence; the
// formatter omits those sections from the narrative.
export const termlyReportOutputSchema = z.object({
  overall: z.string(),
  progress: z.array(z.string()),
  needsAttention: z.array(z.string()),
  recommendations: z.object({
    school: z.array(z.string()),
    home: z.array(z.string()),
  }),
});

export type TermlyReportOutput = z.infer<typeof termlyReportOutputSchema>;
