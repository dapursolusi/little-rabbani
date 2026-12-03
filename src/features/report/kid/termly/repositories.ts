// Find
import { db } from '@/db';
import { termlyKidReport } from '@/db/schema';
import {
  TERMLY_REPORT_STATUS,
  TermlyReportStatus,
} from '@/features/report/kid/termly/constants';
import type {
  TermlyReportParams,
  TermlyReportSnapshot,
} from '@/features/report/kid/termly/types';
import { and, eq, inArray, isNotNull, isNull, ne } from 'drizzle-orm';

const termlyReportColumns = {
  id: true,
  narrative: true,
  reportStatus: true,
  isEdited: true,
  aggregation: true,
  reviewedAt: true,
  sentAt: true,
  sentBy: true,
} as const;

// `returning()` needs column refs, not booleans — derive them from the same
// key set so the two selections cannot drift.
const termlyReportReturning = {
  id: termlyKidReport.id,
  narrative: termlyKidReport.narrative,
  reportStatus: termlyKidReport.reportStatus,
  isEdited: termlyKidReport.isEdited,
  aggregation: termlyKidReport.aggregation,
  reviewedAt: termlyKidReport.reviewedAt,
  sentAt: termlyKidReport.sentAt,
  sentBy: termlyKidReport.sentBy,
} satisfies Record<keyof typeof termlyReportColumns, unknown>;

export async function findTermlyReportRow({
  kidId,
  termId,
}: TermlyReportParams) {
  return db.query.termlyKidReport.findFirst({
    where: and(
      eq(termlyKidReport.kidId, kidId),
      eq(termlyKidReport.termId, termId),
      isNull(termlyKidReport.deletedAt)
    ),
    columns: termlyReportColumns,
  });
}

// Create

/**
 * The class overview's bulk read: every live report in one term for the given
 * (already authorization-scoped) kid ids. One query for the whole list —
 * never one findFirst per child.
 */
export async function findManyByTerm({
  termId,
  kidIds,
}: {
  termId: string;
  kidIds: string[];
}) {
  if (kidIds.length === 0) return [];

  return db.query.termlyKidReport.findMany({
    where: and(
      eq(termlyKidReport.termId, termId),
      inArray(termlyKidReport.kidId, kidIds),
      isNull(termlyKidReport.deletedAt)
    ),
    columns: {
      kidId: true,
      reportStatus: true,
      isEdited: true,
      aggregation: true,
    },
  });
}

/**
 * Insert-only creation for batch generation. If a live row already occupies
 * the kid/term slot — including one written concurrently — nothing is changed
 * and null is returned. A soft-deleted row is revived (reads treat it as
 * absent, so refusing would strand the child). Never overwrites content.
 *
 * The snapshot is mandatory: a zero-observation aggregation is well-defined,
 * so there is no create path without one.
 */
export async function insertTermlyReportIfMissing({
  kidId,
  termId,
  narrative,
  aggregation,
}: TermlyReportParams & {
  narrative: string;
  aggregation: TermlyReportSnapshot;
}) {
  const [report] = await db
    .insert(termlyKidReport)
    .values({
      kidId,
      termId,
      narrative,
      aggregation,
      reportStatus: TERMLY_REPORT_STATUS.DRAFT,
      isEdited: false,
    })
    .onConflictDoUpdate({
      target: [termlyKidReport.kidId, termlyKidReport.termId],
      // Revive only: a live row fails this predicate, so the write is a no-op
      // and the upsert returns nothing.
      setWhere: isNotNull(termlyKidReport.deletedAt),
      set: {
        narrative,
        aggregation,
        reportStatus: TERMLY_REPORT_STATUS.DRAFT,
        isEdited: false,
        reviewedAt: null,
        sentAt: null,
        sentBy: null,
        deletedAt: null,
      },
    })
    .returning(termlyReportReturning);

  return report ?? null;
}

/**
 * Upsert a fresh draft — generation and regeneration both land here, the
 * narrative and its snapshot replaced together in one statement. Refuses to
 * touch a sent report at the DB level: those rows are immutable, so
 * regeneration cannot overwrite one even if the service guard is bypassed.
 */
export async function upsertTermlyReport({
  kidId,
  termId,
  narrative,
  aggregation,
  isEdited = false,
}: TermlyReportParams & {
  narrative: string;
  aggregation: TermlyReportSnapshot;
  isEdited?: boolean;
}) {
  const [report] = await db
    .insert(termlyKidReport)
    .values({
      kidId,
      termId,
      narrative,
      aggregation,
      reportStatus: TERMLY_REPORT_STATUS.DRAFT,
      isEdited,
    })
    .onConflictDoUpdate({
      target: [termlyKidReport.kidId, termlyKidReport.termId],
      setWhere: ne(termlyKidReport.reportStatus, TERMLY_REPORT_STATUS.SENT),
      set: {
        narrative,
        aggregation,
        reportStatus: TERMLY_REPORT_STATUS.DRAFT,
        // Same flag as the insert path — a concurrent create must not drop a
        // manual-edit save into an unflagged AI-draft row.
        isEdited,
        reviewedAt: null,
        sentAt: null,
        sentBy: null,
        deletedAt: null,
      },
    })
    .returning(termlyReportReturning);

  return report ?? null;
}

// Update

/**
 * Field update. Narrative edits do not pass `aggregation` — an edit records
 * the evidence behind the draft, not the latest data (§7.1). Only the
 * post-term evidence refresh (TR-09D) replaces it, preserving the narrative.
 */
export async function updateTermlyReport({
  reportId,
  values,
  expectedStatus,
}: {
  reportId: string;
  values: Partial<{
    narrative: string;
    aggregation: TermlyReportSnapshot;
    reportStatus: TermlyReportStatus;
    isEdited: boolean;
    reviewedAt: Date | null;
    sentAt: Date | null;
    sentBy: string | null;
  }>;
  /**
   * Compare-and-set: only update while the row still holds this status. Send
   * passes `reviewed` so a concurrent narrative save (which reverts to draft,
   * D3) cannot be overtaken by a stale read.
   */
  expectedStatus?: TermlyReportStatus;
}) {
  const [report] = await db
    .update(termlyKidReport)
    .set(values)
    // Sent rows are immutable — enforce it in the write itself, not only in
    // the caller's earlier read (which a concurrent send can invalidate).
    .where(
      and(
        eq(termlyKidReport.id, reportId),
        ne(termlyKidReport.reportStatus, TERMLY_REPORT_STATUS.SENT),
        expectedStatus
          ? eq(termlyKidReport.reportStatus, expectedStatus)
          : undefined
      )
    )
    .returning(termlyReportReturning);

  return report ?? null;
}
