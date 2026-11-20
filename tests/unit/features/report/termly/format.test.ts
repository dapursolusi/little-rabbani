import { describe, expect, it } from 'vitest';

import type { TermlyReportOutput } from '@/features/report/kid/termly/ai/output.schema';
import { formatTermlyDraft } from '@/features/report/utils/format';

const FULL: TermlyReportOutput = {
  overall: 'Ananda tumbuh Percaya diri sepanjang triwulan ini.',
  progress: ['Semakin mandiri saat merapikan mainan.'],
  needsAttention: ['Nafsu makan menurun pada minggu terakhir.'],
  recommendations: {
    school: ['Berikan kesempatan memimpin kelompok kecil.'],
    home: ['Ajak bercerita tentang kegiatan sekolah.'],
  },
};

describe('formatTermlyDraft', () => {
  it('emits the four sections in spec §1 order', () => {
    expect(formatTermlyDraft(FULL)).toBe(
      [
        'Ringkasan Perkembangan',
        'Ananda tumbuh Percaya diri sepanjang triwulan ini.',
        '',
        'Kemajuan dan Pencapaian',
        '- Semakin mandiri saat merapikan mainan.',
        '',
        'Hal yang Perlu Diperhatikan',
        '- Nafsu makan menurun pada minggu terakhir.',
        '',
        'Rekomendasi untuk Sekolah dan Rumah',
        'Untuk Sekolah:',
        '- Berikan kesempatan memimpin kelompok kecil.',
        'Untuk Rumah:',
        '- Ajak bercerita tentang kegiatan sekolah.',
      ].join('\n')
    );
  });

  it('omits empty sections', () => {
    const formatted = formatTermlyDraft({
      ...FULL,
      needsAttention: [],
      recommendations: { school: [], home: [] },
    });

    expect(formatted).not.toContain('Hal yang Perlu Diperhatikan');
    expect(formatted).not.toContain('Rekomendasi untuk Sekolah dan Rumah');
    expect(formatted).toBe(
      [
        'Ringkasan Perkembangan',
        'Ananda tumbuh Percaya diri sepanjang triwulan ini.',
        '',
        'Kemajuan dan Pencapaian',
        '- Semakin mandiri saat merapikan mainan.',
      ].join('\n')
    );
  });

  it('omits an empty recommendation subsection label only', () => {
    const formatted = formatTermlyDraft({
      ...FULL,
      recommendations: { school: [], home: FULL.recommendations.home },
    });

    expect(formatted).toContain('Rekomendasi untuk Sekolah dan Rumah');
    expect(formatted).not.toContain('Untuk Sekolah:');
    expect(formatted).toContain('Untuk Rumah:');
  });

  it('omits a whitespace-only overall section', () => {
    const formatted = formatTermlyDraft({ ...FULL, overall: '  ' });
    expect(formatted).not.toContain('Ringkasan Perkembangan');
  });

  it('drops blank bullet entries instead of emitting bare dashes', () => {
    const formatted = formatTermlyDraft({
      ...FULL,
      progress: ['', '  ', 'Semakin mandiri.'],
    });
    expect(formatted).toContain('- Semakin mandiri.');
    expect(formatted).not.toContain('- \n');
  });
});
