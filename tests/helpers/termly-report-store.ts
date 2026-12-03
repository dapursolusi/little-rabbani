import {
  TERMLY_REPORT_STATUS,
  TermlyReportStatus,
} from '@/features/report/kid/termly/constants';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';

/**
 * In-memory stand-in for the `termly_kid_report` repository. Mirrors the
 * contract the SQL enforces, so repository tests can exercise replace /
 * revive / immutability without a database:
 *
 * - `(kidId, termId)` is unique — including soft-deleted rows (the real unique
 *   index has no partial predicate).
 * - Sent rows are immutable: every write path refuses them and returns null.
 * - `insertTermlyReportIfMissing` never overwrites a live row; it revives a
 *   soft-deleted one.
 * - `aggregation` is mandatory on every create path.
 * - Reads exclude soft-deleted rows.
 *
 * If the SQL contract changes, update both this fake and the repo tests — a
 * fake that drifts from the constraint it models silently greens the suite.
 */
export interface TermlyReportRow {
  id: string;
  kidId: string;
  termId: string;
  narrative: string | null;
  reportStatus: TermlyReportStatus;
  isEdited: boolean;
  aggregation: TermlyReportSnapshot;
  reviewedAt: Date | null;
  sentAt: Date | null;
  sentBy: string | null;
  deletedAt: Date | null;
}

export interface TermlyReportParams {
  kidId: string;
  termId: string;
}

export function createTermlyReportStore() {
  const rows: TermlyReportRow[] = [];
  let nextId = 1;

  // The SQL unique index covers (kid_id, term_id) with no partial predicate —
  // a soft-deleted row still occupies the slot.
  const key = (kidId: string, termId: string) => `${kidId}|${termId}`;

  function slotRow(kidId: string, termId: string) {
    const slot = key(kidId, termId);
    return rows.find((row) => key(row.kidId, row.termId) === slot);
  }

  function project(row: TermlyReportRow) {
    return {
      id: row.id,
      narrative: row.narrative,
      reportStatus: row.reportStatus,
      isEdited: row.isEdited,
      aggregation: row.aggregation,
      reviewedAt: row.reviewedAt,
      sentAt: row.sentAt,
      sentBy: row.sentBy,
    };
  }

  function write(
    params: TermlyReportParams,
    values: {
      narrative: string;
      aggregation: TermlyReportSnapshot;
      isEdited: boolean;
      reviveOnly: boolean;
    }
  ) {
    const row = slotRow(params.kidId, params.termId);
    if (row) {
      // `setWhere: ne(status, 'sent')` / `isNotNull(deletedAt)`.
      if (row.reportStatus === TERMLY_REPORT_STATUS.SENT) return null;
      if (values.reviveOnly && row.deletedAt === null) return null;
      Object.assign(row, {
        narrative: values.narrative,
        aggregation: values.aggregation,
        reportStatus: TERMLY_REPORT_STATUS.DRAFT as TermlyReportStatus,
        isEdited: values.isEdited,
        reviewedAt: null,
        sentAt: null,
        sentBy: null,
        deletedAt: null,
      });
      return project(row);
    }
    const created: TermlyReportRow = {
      id: `termly-report-${nextId++}`,
      kidId: params.kidId,
      termId: params.termId,
      narrative: values.narrative,
      reportStatus: TERMLY_REPORT_STATUS.DRAFT,
      isEdited: values.isEdited,
      aggregation: values.aggregation,
      reviewedAt: null,
      sentAt: null,
      sentBy: null,
      deletedAt: null,
    };
    rows.push(created);
    return project(created);
  }

  return {
    rows,
    findTermlyReportRow: async (params: TermlyReportParams) => {
      const row = slotRow(params.kidId, params.termId);
      return row && row.deletedAt === null ? project(row) : undefined;
    },

    insertTermlyReportIfMissing: async (
      params: TermlyReportParams & {
        narrative: string;
        aggregation: TermlyReportSnapshot;
      }
    ) =>
      write(params, {
        narrative: params.narrative,
        aggregation: params.aggregation,
        isEdited: false,
        reviveOnly: true,
      }),

    upsertTermlyReport: async (
      params: TermlyReportParams & {
        narrative: string;
        aggregation: TermlyReportSnapshot;
        isEdited?: boolean;
      }
    ) =>
      write(params, {
        narrative: params.narrative,
        aggregation: params.aggregation,
        isEdited: params.isEdited ?? false,
        reviveOnly: false,
      }),

    updateTermlyReport: async ({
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
      expectedStatus?: TermlyReportStatus;
    }) => {
      const row = rows.find((candidate) => candidate.id === reportId);
      if (!row) return null;
      // `where: ne(status, 'sent')` — sent rows refuse every write.
      if (row.reportStatus === TERMLY_REPORT_STATUS.SENT) return null;
      // `where: eq(status, expectedStatus)` — compare-and-set.
      if (expectedStatus && row.reportStatus !== expectedStatus) return null;
      Object.assign(row, values);
      return project(row);
    },
  };
}

export type TermlyReportStore = ReturnType<typeof createTermlyReportStore>;
