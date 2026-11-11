'use client';

import Link from 'next/link';

export function TermlyReportListClient() {
  return (
    <div>
      <Link href={`/dashboard/report/kid/whatever/termly`}>
        To Kid Term Report Page
      </Link>
    </div>
  );
}
