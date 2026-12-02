import { dcrService } from '@/features/daily-class-report/services';
import * as kidEnrollmentService from '@/features/kid-enrollment/services';
import * as termService from '@/features/term/services';
import { getLocalDateString } from '@/utils/date';
import z from 'zod';

import { parseInput } from '@/lib/action/parse-input';
import {
  AppError,
  ReportNotReviewedError,
  TermNotEndedError,
  TermlySnapshotInvalidError,
  TermlySnapshotStaleError,
} from '@/lib/errors';
import { uuidSchema } from '@/lib/validation/common.schema';

import { generationOpensOn, termWindow } from '../kid/termly/aggregation';
import {
  TERMLY_REPORT_STATUS,
  TermlyReportStatus,
} from '../kid/termly/constants';
import * as termlyReportRepo from '../kid/termly/repositories';
import type { TermlySnapshotParseResult } from '../kid/termly/validation';
import { parseTermlyReportSnapshot } from '../kid/termly/validation';
import {
  TermlyOverview,
  TermlyOverviewKid,
  TermlyOverviewParams,
} from '../types';

const termOverviewSchema = z.object({
  termId: uuidSchema,
  // '' and 'all' both mean "every class in the term" (blank select values).
  classSessionId: z
    .union([uuidSchema, z.literal('all'), z.literal('')])
    .optional(),
});

const EMPTY_SUMMARY = {
  totalKids: 0,
  withReport: 0,
  hasEvidenceWithoutReport: 0,
  noEvidenceWithoutReport: 0,
};

/**
 * The send-blocking reason in the TR-09C server guard order: term not ended →
 * not reviewed → invalid snapshot → snapshot not full-term. Messages come from
 * the guard errors themselves so the overview cannot drift from the server.
 */
function blockedSendReason({
  termEnded,
  reportStatus,
  parsedSnapshot,
  termEndDate,
}: {
  termEnded: boolean;
  reportStatus: TermlyReportStatus;
  parsedSnapshot: TermlySnapshotParseResult;
  termEndDate: string;
}): string | null {
  if (!termEnded) return new TermNotEndedError().publicMessage;
  if (reportStatus !== TERMLY_REPORT_STATUS.REVIEWED) {
    return new ReportNotReviewedError().publicMessage;
  }
  if (!parsedSnapshot.ok) return new TermlySnapshotInvalidError().publicMessage;
  if (parsedSnapshot.snapshot.period.end !== termEndDate) {
    return new TermlySnapshotStaleError().publicMessage;
  }

  return null;
}

interface EnrollmentRow {
  kidId: string;
  classSessionId: string;
  kid: { name: string; nickName: string | null };
}

interface ReportRow {
  kidId: string;
  reportStatus: TermlyReportStatus;
  isEdited: boolean;
  aggregation: unknown;
}

/** A snapshot counts as complete only when valid and full-term (D2). */
function isSnapshotComplete(
  parsed: TermlySnapshotParseResult | null,
  termEndDate: string
): boolean {
  return parsed?.ok === true && parsed.snapshot.period.end === termEndDate;
}

/** One child's facts, derived only from the bulk-read rows. */
function deriveKid({
  enrollment,
  report,
  observationCount,
  term,
  termEnded,
}: {
  enrollment: EnrollmentRow;
  report: ReportRow | undefined;
  observationCount: number;
  term: { endDate: string };
  termEnded: boolean;
}): TermlyOverviewKid {
  const parsedSnapshot = report
    ? parseTermlyReportSnapshot(report.aggregation)
    : null;

  return {
    kidId: enrollment.kidId,
    name: enrollment.kid.name,
    nickName: enrollment.kid.nickName,
    classSessionId: enrollment.classSessionId,
    reportStatus: report?.reportStatus ?? null,
    isEdited: report?.isEdited ?? false,
    snapshotInvalid: parsedSnapshot !== null && !parsedSnapshot.ok,
    snapshotComplete: isSnapshotComplete(parsedSnapshot, term.endDate),
    hasEvidence: observationCount > 0,
    // Only existing, unsent reports can carry a reason; sent reports have none.
    sendBlockedReason:
      report &&
      parsedSnapshot &&
      report.reportStatus !== TERMLY_REPORT_STATUS.SENT
        ? blockedSendReason({
            termEnded,
            reportStatus: report.reportStatus,
            parsedSnapshot,
            termEndDate: term.endDate,
          })
        : null,
  };
}

/**
 * The term class overview: every enrolled child in the term (and class), each
 * child's report lifecycle, validated snapshot state and evidence presence.
 *
 * Deliberately truthful (TR-00A correction 5): it never projects a tier or an
 * eligibility claim for a report-less child. Actual eligibility is decided by
 * the server generation guard (TR-08), which re-reads source data.
 *
 * Bulk reads only — one enrollment query, one report query and one counts
 * read (two SQL statements) regardless of child or class count.
 */
export async function getTermlyReportOverview(
  input: TermlyOverviewParams
): Promise<TermlyOverview> {
  // 1. Input validation
  const parsed = parseInput({
    input,
    schema: termOverviewSchema,
    fallbackError: 'Pilihan batch atau kelas tidak valid',
  });
  if (!parsed.success) throw new AppError(parsed.message, parsed.message);
  const { termId } = parsed.data;
  // `''` (an empty select value) means the same as `'all'`: no class filter.
  const classSessionId =
    parsed.data.classSessionId && parsed.data.classSessionId !== 'all'
      ? parsed.data.classSessionId
      : undefined;

  // 2. Term-level flags
  const today = getLocalDateString();
  const term = await termService.getTermById(termId);
  if (!term) throw new AppError('Batch tidak ditemukan');

  const opensOn = generationOpensOn(term);
  const termFlags = {
    generationWindowOpen: today >= opensOn,
    generationOpensOn: opensOn,
    isTermEnded: today > term.endDate,
  };

  // 3. Enrolled children — the authorization scope, exactly like monthly.
  const enrollments = await kidEnrollmentService.getKidsEnrollments({
    termId,
    classSessionId,
  });
  const kidIds = enrollments.map((enrollment) => enrollment.kidId);
  if (kidIds.length === 0) {
    return {
      kids: [],
      summary: { ...EMPTY_SUMMARY },
      ...termFlags,
    };
  }

  // 4. Bulk reads: one report query for the whole term, and one counts read
  //    for every class session in scope — never one query per child/class.
  const window = termWindow(term, today);
  const classSessionIds = [
    ...new Set(enrollments.map((enrollment) => enrollment.classSessionId)),
  ];
  const [reports, counts] = await Promise.all([
    termlyReportRepo.findManyByTerm({ termId, kidIds }),
    window
      ? dcrService.getObservationCountsByKidSessions({
          classSessionIds,
          startDate: window.start,
          endDate: window.end,
        })
      : Promise.resolve({
          observationCountByKidId: {} as Record<string, number>,
        }),
  ]);
  const reportByKidId = new Map(
    reports.map((report) => [report.kidId, report] as const)
  );

  // 5. Derive each child's facts from the same rows, so the summary and the
  //    child list cannot disagree.
  const kids: TermlyOverviewKid[] = enrollments.map((enrollment) =>
    deriveKid({
      enrollment,
      report: reportByKidId.get(enrollment.kidId),
      observationCount: counts.observationCountByKidId[enrollment.kidId] ?? 0,
      term,
      termEnded: termFlags.isTermEnded,
    })
  );

  const summary = kids.reduce(
    (acc, kid) => {
      acc.totalKids += 1;
      if (kid.reportStatus) {
        acc.withReport += 1;
      } else if (kid.hasEvidence) {
        acc.hasEvidenceWithoutReport += 1;
      } else {
        acc.noEvidenceWithoutReport += 1;
      }
      return acc;
    },
    { ...EMPTY_SUMMARY }
  );

  return { kids, summary, ...termFlags };
}
