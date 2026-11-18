import { redirect } from 'next/navigation';

import * as classSessionService from '@/features/class-session/services';
import * as termService from '@/features/term/services';

interface ResolveReportPageContextParams {
  termId?: string;
  classSessionId?: string;
  redirectPath: string;
}

export async function resolveReportPageContext({
  termId,
  classSessionId,
  redirectPath,
}: ResolveReportPageContextParams) {
  const [terms, classSessions, currentTerm] = await Promise.all([
    termService.getTerms(),
    classSessionService.getClassSessions(),
    termService.checkCurrentTerm(),
  ]);

  // A class id that is not one of this school's sessions is treated as absent;
  // it must never reach the DB as a filter or throw past the page.
  const selectedClassSessionId =
    classSessionId && classSessions?.some((cs) => cs.id === classSessionId)
      ? classSessionId
      : undefined;

  // Missing required param → canonicalize the URL (never render half-scoped).
  if (!termId && currentTerm) {
    const params = new URLSearchParams({ termId: currentTerm.id });
    if (selectedClassSessionId) {
      params.set('classSessionId', selectedClassSessionId);
    }
    redirect(`${redirectPath}?${params.toString()}`);
  }
  const term = terms?.find((t) => t.id === termId);

  return {
    terms,
    classSessions,
    selectedClassSessionId,
    term,
  };
}
