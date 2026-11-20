import { describe, expect, it } from 'vitest';

import { termlyReportOutputSchema } from '@/features/report/kid/termly/ai/output.schema';

// Spec §4.2: four required top-level keys. Missing keys must fail — the
// provider's structured output relies on the JSON schema marking them required.
const VALID_OUTPUT = {
  overall: 'Ananda berkembang baik sepanjang triwulan ini.',
  progress: ['Semakin percaya diri saat tampil di depan kelas.'],
  needsAttention: ['Nafsu makan menurun pada beberapa hari terakhir.'],
  recommendations: {
    school: ['Berikan kesempatan memimpin kegiatan kelompok kecil.'],
    home: ['Ajak bercerita tentang kegiatan sekolah saat makan malam.'],
  },
};

describe('termlyReportOutputSchema', () => {
  it('accepts the four-section shape from spec §4.2', () => {
    expect(termlyReportOutputSchema.parse(VALID_OUTPUT)).toEqual(VALID_OUTPUT);
  });

  it('accepts empty arrays — sections with no evidence are omitted at format time', () => {
    const spaced = {
      overall: '',
      progress: [],
      needsAttention: [],
      recommendations: { school: [], home: [] },
    };
    expect(termlyReportOutputSchema.parse(spaced)).toEqual(spaced);
  });

  it('rejects a missing top-level key', () => {
    const missing = { ...VALID_OUTPUT } as Partial<typeof VALID_OUTPUT>;
    delete missing.needsAttention;
    expect(termlyReportOutputSchema.safeParse(missing).success).toBe(false);
  });

  it('rejects a missing recommendation subsection', () => {
    const missingHome = {
      ...VALID_OUTPUT,
      recommendations: { school: VALID_OUTPUT.recommendations.school },
    };
    expect(termlyReportOutputSchema.safeParse(missingHome).success).toBe(false);
  });
});
