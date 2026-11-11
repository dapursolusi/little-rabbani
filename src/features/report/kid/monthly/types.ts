import { MonthlyReportOutput } from '@/features/report/kid/monthly/ai/output.schema';
import * as kidReportRepo from '@/features/report/kid/monthly/repositories';
import type * as kidReportService from '@/features/report/kid/monthly/services';

export type MonthlyKidReportDetail = Awaited<
  ReturnType<typeof kidReportRepo.findMonthlyReport>
>;

/** The page read's editor evidence — DCRs in the month plus the final-month flag. */
export type MonthlyAcademicDetails = Awaited<
  ReturnType<typeof kidReportService.getKidMonthlyReportPage>
>['academicDetails'];

export type { MonthlyReportOutput };

export interface MonthlyKidReportParams {
  termId: string;
  kidId: string;
  yearMonth: string;
}
