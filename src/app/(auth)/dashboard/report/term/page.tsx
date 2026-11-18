import { SelectTermMessage } from '@/features/report/components/select-term-message';
import { TermlyReportListClient } from '@/features/report/term/components/client';

import { resolveReportPageContext } from '../loaders/page-context';

export default async function TermlyReportListPage({
  searchParams,
}: {
  searchParams: Promise<{
    termId: string;
    classSessionId: string;
  }>;
}) {
  const { termId, classSessionId } = await searchParams;
  const { terms, classSessions, term } = await resolveReportPageContext({
    termId,
    classSessionId,
    redirectPath: '/dashboard/report/term',
  });
  if (!term) return <SelectTermMessage />;
  return (
    <TermlyReportListClient
      terms={terms}
      currentTermId={termId}
      classSessions={classSessions}
      currentClassSessionId={classSessionId}
    />
  );
}
