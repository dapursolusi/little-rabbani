import * as classSessionService from '@/features/class-session/services';
import { reportTemplateAction } from '@/features/daily-class-report/actions';
import DailyClassReportClient from '@/features/daily-class-report/components/client';
import { dcrService } from '@/features/daily-class-report/services';
import * as kidEnrollmentService from '@/features/kid-enrollment/services';
import * as themeService from '@/features/theme/services';
import { getLocalDateString } from '@/utils/date';

export default async function DailyClassReportPage({
  searchParams,
}: {
  searchParams: Promise<{ classSessionId?: string }>;
}) {
  const { classSessionId } = await searchParams;
  const todayDate = getLocalDateString();

  const classSessions = await classSessionService.getClassSessions();

  // A missing or unknown class id is the page's initial state, not an error:
  // it must never reach a service (which throws) or the DB as a filter.
  const selectedClassSessionId =
    classSessionId && classSessions.some((cs) => cs.id === classSessionId)
      ? classSessionId
      : undefined;

  const [themes, enrolledKids, existingDCRs, defaultReportTemplate] =
    await Promise.all([
      themeService.getThemes(),
      selectedClassSessionId
        ? kidEnrollmentService.getCurrentTermEnrolledKidsByClassSession(
            selectedClassSessionId
          )
        : [],
      dcrService.getDCRs({
        date: { year: Number(todayDate.slice(0, 4)) },
        classSessionId: selectedClassSessionId,
      }),
      reportTemplateAction.getDefaultTemplate(),
    ]);

  return (
    <DailyClassReportClient
      classSessions={classSessions}
      themes={themes.items}
      enrolledKids={enrolledKids}
      defaultClassSessionId={selectedClassSessionId}
      existingDCRs={existingDCRs}
      defaultReportTemplate={defaultReportTemplate.content ?? ''}
    />
  );
}
