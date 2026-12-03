import { MonthlyReportOutput } from '@/features/report/kid/monthly/ai/output.schema';
import { TermlyReportOutput } from '@/features/report/kid/termly/ai/output.schema';

/**
 * Format a structured AI report output into the narrative text persisted in
 * `monthly_kid_report.narrative` and rendered in the editor textarea.
 */
export function formatDraft(draft: MonthlyReportOutput): string {
  return [
    draft.socialEmotional,
    '',
    draft.wellbeing,
    '',
    'Sorotan:',
    ...draft.highlights.map((h) => `- ${h}`),
    '',
    'Rekomendasi di rumah:',
    ...draft.homeRecommendations.map((r) => `- ${r}`),
  ].join('\n');
}

/**
 * Format the termly four-section output into the narrative text persisted in
 * `termly_kid_report.narrative`. Empty sections are omitted; an empty
 * recommendation subsection omits its label, and both empty omit the section.
 */
export function formatTermlyDraft(draft: TermlyReportOutput): string {
  const lines: string[] = [];
  const bullets = (items: string[]) =>
    items
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .map((item) => `- ${item}`);
  const section = (heading: string, body: string[]) => {
    if (body.length === 0) return;
    lines.push(heading, ...body, '');
  };

  const overall = draft.overall.trim();
  section('Ringkasan Perkembangan', overall ? [overall] : []);
  section('Kemajuan dan Pencapaian', bullets(draft.progress));
  section('Hal yang Perlu Diperhatikan', bullets(draft.needsAttention));

  const school = bullets(draft.recommendations.school);
  const home = bullets(draft.recommendations.home);
  const recommendationLines = [
    ...(school.length > 0 ? ['Untuk Sekolah:', ...school] : []),
    ...(home.length > 0 ? ['Untuk Rumah:', ...home] : []),
  ];
  section('Rekomendasi untuk Sekolah dan Rumah', recommendationLines);

  return lines.slice(0, -1).join('\n');
}
