import { redirect } from 'next/navigation';

import { SelectTermMessage } from '@/features/report/components/select-term-message';
import MonthlyReportListClient from '@/features/report/month/components/client';
import * as monthlyReportService from '@/features/report/month/services';
import { buildReportableMonths } from '@/features/report/utils';

import { baseMetadata } from '@/lib/metadata';

import { resolveReportPageContext } from '../loaders/page-context';

export const metadata = { ...baseMetadata, title: 'Laporan Bulanan' };

// Batch generation is one Server Action request per child; each carries the
// same bounded generation budget as the individual page.
export const maxDuration = 120;

export default async function MonthlyReportListPage({
  searchParams,
}: {
  searchParams: Promise<{
    termId?: string;
    classSessionId?: string;
    month?: string;
  }>;
}) {
  const { termId, classSessionId, month } = await searchParams;

  const { terms, classSessions, selectedClassSessionId, term } =
    await resolveReportPageContext({
      termId,
      classSessionId,
      redirectPath: '/dashboard/report/month',
    });
  if (!term) return <SelectTermMessage />;

  // Month: only reportable (already started) months of the selected term. An
  // invalid or future month falls back to the latest reportable one.
  const reportableMonths = buildReportableMonths([term]);
  const selectedMonth =
    month && reportableMonths.includes(month)
      ? month
      : reportableMonths[reportableMonths.length - 1];

  if (!selectedMonth) {
    return (
      <div className="mx-auto max-w-300">
        <p className="text-center font-semibold">
          Belum ada bulan laporan yang bisa dilihat.
        </p>
      </div>
    );
  }

  if (month !== selectedMonth) {
    const params = new URLSearchParams({
      termId: term.id,
      month: selectedMonth,
    });
    if (selectedClassSessionId) {
      params.set('classSessionId', selectedClassSessionId);
    }
    redirect(`/dashboard/report/month?${params.toString()}`);
  }

  // Unauthorized/unrelated classes are excluded by server-side scoping: the
  // enrollment query only returns children of this term (and this class).
  const overview = await monthlyReportService.getClassMonthlyReportOverview({
    termId: term.id,
    classSessionId: selectedClassSessionId,
    yearMonth: selectedMonth,
  });

  return (
    <div className="mx-auto max-w-300">
      <p className="pb-4 text-center font-semibold">
        Laporan Bulanan Orang Tua
      </p>
      <MonthlyReportListClient
        terms={terms ?? []}
        classSessions={classSessions ?? []}
        currentTermId={term.id}
        currentClassSessionId={selectedClassSessionId ?? ''}
        currentMonth={selectedMonth}
        overview={overview}
      />
    </div>
  );
}
