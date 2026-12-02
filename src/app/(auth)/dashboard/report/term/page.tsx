import { SelectTermMessage } from '@/features/report/components/select-term-message';
import { TermlyReportListClient } from '@/features/report/term/components/client';
import { getTermlyReportOverview } from '@/features/report/term/services';

import { baseMetadata } from '@/lib/metadata';

import { resolveReportPageContext } from '../loaders/page-context';

export const metadata = { ...baseMetadata, title: 'Laporan Triwulanan' };

export default async function TermlyReportListPage({
  searchParams,
}: {
  searchParams: Promise<{
    termId?: string;
    classSessionId?: string;
  }>;
}) {
  const { termId, classSessionId } = await searchParams;
  const { terms, classSessions, selectedClassSessionId, term } =
    await resolveReportPageContext({
      termId,
      classSessionId,
      redirectPath: '/dashboard/report/term',
    });
  if (!term) return <SelectTermMessage />;

  const overview = await getTermlyReportOverview({
    termId: term.id,
    classSessionId: selectedClassSessionId,
  });

  return (
    <TermlyReportListClient
      terms={terms ?? []}
      currentTermId={term.id}
      classSessions={classSessions ?? []}
      currentClassSessionId={selectedClassSessionId ?? ''}
      overview={overview}
    />
  );
}
