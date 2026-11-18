'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { ClassSession } from '@/features/class-session/types';
import { Term } from '@/features/term/types';

import { TermAndClassSessionSelector } from '../../components/term-class-selector';

interface TermlyReportListClientProps {
  terms: Term[];
  currentTermId: string;
  classSessions: ClassSession[];
  currentClassSessionId: string;
}

export function TermlyReportListClient({
  terms,
  currentTermId,
  classSessions,
  currentClassSessionId,
}: TermlyReportListClientProps) {
  const router = useRouter();
  return (
    <div>
      <TermAndClassSessionSelector
        termProps={{
          terms,
          value: currentTermId,
        }}
        csProps={{
          classSessions,
          value: currentClassSessionId,
        }}
        router={router}
      />
      <Link href={`/dashboard/report/kid/whatever/termly`}>
        To Kid Term Report Page
      </Link>
    </div>
  );
}
