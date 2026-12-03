import { redirect } from 'next/navigation';

import { TermlyKidReportClient } from '@/features/report/kid/termly/components/client';
import * as termlyReportService from '@/features/report/kid/termly/services';
import { Metadata } from 'next';

import { EmptyState } from '@/components/empty-state';

import { KidNoEligibleMonthsError } from '@/lib/errors';
import { baseMetadata } from '@/lib/metadata';

export const metadata: Metadata = {
  ...baseMetadata,
  title: 'Laporan Triwulanan Anak',
};

// Server Actions inherit this page's function budget. Generation bounds the
// provider call at 90s; 120s leaves room for the DB reads and the write.
// Keep in sync with `TERMLY_PROVIDER_TIMEOUT_MS` in termly/ai/generate.
export const maxDuration = 120;

export default async function TermlyKidReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ termId?: string }>;
}) {
  const { id: kidId } = await params;
  const { termId } = await searchParams;

  // An unknown or missing term falls back to the term containing today, else
  // the latest enrolled term — the final month must still open its workspace.
  const page = await termlyReportService
    .getKidTermlyReportPage({ kidId, termId })
    .catch((error: unknown) => {
      if (error instanceof KidNoEligibleMonthsError) return error;
      throw error;
    });

  if (page instanceof KidNoEligibleMonthsError) {
    return (
      <EmptyState
        title="Belum ada batch"
        description="Anak ini belum terdaftar pada batch mana pun."
        action={{
          type: 'href',
          label: 'Daftarkan anak',
          href: '/dashboard/registration',
        }}
      />
    );
  }

  // Canonicalise the URL so the client always navigates against resolved state.
  if (termId !== page.selectedTerm.id) {
    redirect(
      `/dashboard/report/kid/${kidId}/termly?termId=${page.selectedTerm.id}`
    );
  }

  return (
    <TermlyKidReportClient
      key={`${kidId}-${page.selectedTerm.id}`}
      kid={page.kid}
      selectedTerm={page.selectedTerm}
      enrolledTerms={page.enrolledTerms}
      aggregation={page.aggregation}
      report={page.report ?? null}
      snapshotInvalid={page.snapshotInvalid}
      parsedSnapshot={page.parsedSnapshot}
      generationOpensOn={page.generationOpensOn}
      isTermEnded={page.isTermEnded}
    />
  );
}
