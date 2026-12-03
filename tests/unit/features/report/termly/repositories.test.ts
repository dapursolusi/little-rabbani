import {
  findTermlyReportRow,
  insertTermlyReportIfMissing,
  updateTermlyReport,
  upsertTermlyReport,
} from '@/features/report/kid/termly/repositories';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The repository is a thin drizzle shell, so these tests inspect the generated
 * statements rather than query results — the invariants they protect (replace
 * snapshot atomically, revive only, sent rows immutable, snapshot never
 * dropped by an edit) live in the SQL clauses themselves.
 *
 * The write contract is also modelled executably in
 * `tests/helpers/termly-report-store.ts`; that fake is exercised end to end in
 * Chunk C's lifecycle integration tests.
 */

type Recorded = {
  values?: Record<string, unknown>;
  onConflict?: {
    setWhere?: unknown;
    set?: Record<string, unknown>;
  };
  set?: Record<string, unknown>;
  where?: unknown;
};

const calls = vi.hoisted(() => ({
  insert: [] as Recorded[],
  update: [] as Recorded[],
  find: [] as { where?: unknown }[],
  returningRow: null as unknown,
}));

vi.mock('@/db', () => {
  const insertChain = (record: Recorded) => ({
    values: (values: Record<string, unknown>) => {
      record.values = values;
      return {
        onConflictDoUpdate: (onConflict: Recorded['onConflict']) => {
          record.onConflict = onConflict;
          return { returning: async () => [calls.returningRow] };
        },
        returning: async () => [calls.returningRow],
      };
    },
  });
  const updateChain = (record: Recorded) => ({
    set: (values: Record<string, unknown>) => {
      record.set = values;
      return {
        where: (where: unknown) => {
          record.where = where;
          return { returning: async () => [calls.returningRow] };
        },
      };
    },
  });
  return {
    db: {
      insert: () => {
        const record: Recorded = {};
        calls.insert.push(record);
        return insertChain(record);
      },
      update: () => {
        const record: Recorded = {};
        calls.update.push(record);
        return updateChain(record);
      },
      query: {
        termlyKidReport: {
          findFirst: async (args: { where?: unknown }) => {
            calls.find.push(args);
            return calls.returningRow;
          },
        },
      },
    },
  };
});

const dialect = new PgDialect();
const sqlOf = (clause: unknown) =>
  clause === undefined ? '' : dialect.sqlToQuery(clause as never).sql;

const SNAPSHOT = {
  version: 1,
  aggregatedAt: '2026-11-18T00:00:00.000Z',
  period: { termName: 'Batch I', start: '2026-07-01', end: '2026-09-30' },
  coverage: {
    dcrOpportunityDays: 4,
    kidObservationDays: 3,
    presentDays: 3,
    capturePercent: 75,
    moodRecordedDays: 3,
    appetiteRecordedDays: 3,
    tier: 'full',
  },
  attendance: { present: 3, absent: 1, excused: 0, sick: 0 },
  mood: { happy: 3, angry: 0, sad: 0, fear: 0, bored: 0, shy: 0 },
  appetite: { good: 3, fair: 0, small: 0, none: 0 },
  coOccurrence: {
    total: 3,
    pairs: [{ mood: 'happy', appetite: 'good', count: 3 }],
  },
  patterns: {
    dominantMood: 'happy',
    dominantAppetite: 'good',
    longestMoodRun: null,
    longestAppetiteRun: null,
  },
  themes: [],
  provenance: { dcrDays: 4, observationDays: 3, noteCount: 0 },
} as const satisfies TermlyReportSnapshot;

const PARAMS = { kidId: 'kid-1', termId: 'term-1' };

beforeEach(() => {
  calls.insert.length = 0;
  calls.update.length = 0;
  calls.find.length = 0;
  calls.returningRow = { id: 'report-1' };
});

describe('termly report repository', () => {
  it('reads exclude soft-deleted rows', async () => {
    await findTermlyReportRow(PARAMS);

    const where = sqlOf(calls.find[0].where);
    expect(where).toContain('"termly_kid_report"."deleted_at" is null');
  });

  it('upsert writes narrative and snapshot together', async () => {
    await upsertTermlyReport({
      ...PARAMS,
      narrative: 'Draft',
      aggregation: SNAPSHOT,
    });

    expect(calls.insert[0].values).toMatchObject({
      narrative: 'Draft',
      aggregation: SNAPSHOT,
      reportStatus: 'draft',
      isEdited: false,
    });
    // Regeneration replaces the snapshot atomically with the narrative.
    expect(calls.insert[0].onConflict?.set).toMatchObject({
      narrative: 'Draft',
      aggregation: SNAPSHOT,
      reportStatus: 'draft',
    });
  });

  it('upsert refuses a sent row at the SQL level', async () => {
    await upsertTermlyReport({
      ...PARAMS,
      narrative: 'Draft',
      aggregation: SNAPSHOT,
    });

    expect(sqlOf(calls.insert[0].onConflict?.setWhere)).toBe(
      '"termly_kid_report"."report_status" <> $1'
    );
    expect(
      dialect.sqlToQuery(calls.insert[0].onConflict?.setWhere as never).params
    ).toEqual(['sent']);
  });

  it('insert-if-missing revives only a soft-deleted row', async () => {
    await insertTermlyReportIfMissing({
      ...PARAMS,
      narrative: 'Draft',
      aggregation: SNAPSHOT,
    });

    expect(sqlOf(calls.insert[0].onConflict?.setWhere)).toBe(
      '"termly_kid_report"."deleted_at" is not null'
    );
    expect(calls.insert[0].onConflict?.set).toMatchObject({
      aggregation: SNAPSHOT,
      deletedAt: null,
    });
  });

  it('a narrative edit never carries the snapshot — edits do not replace it', async () => {
    await updateTermlyReport({
      reportId: 'report-1',
      values: { narrative: 'Diedit', isEdited: true, reportStatus: 'draft' },
    });

    expect(calls.update[0].set).toEqual({
      narrative: 'Diedit',
      isEdited: true,
      reportStatus: 'draft',
    });
    expect(sqlOf(calls.update[0].where)).toContain(
      '"termly_kid_report"."report_status" <> $2'
    );
  });

  it('a send compare-and-set only matches a still-reviewed row', async () => {
    await updateTermlyReport({
      reportId: 'report-1',
      values: { reportStatus: 'sent', sentAt: new Date(), sentBy: 'owner-1' },
      expectedStatus: 'reviewed',
    });

    const where = sqlOf(calls.update[0].where);
    expect(where).toContain('"termly_kid_report"."report_status" <> $2');
    expect(where).toContain('"termly_kid_report"."report_status" = $3');
  });

  it('returns null when the write is refused (sent row)', async () => {
    calls.returningRow = undefined as unknown;

    await expect(
      upsertTermlyReport({
        ...PARAMS,
        narrative: 'Draft',
        aggregation: SNAPSHOT,
      })
    ).resolves.toBeNull();
    await expect(
      updateTermlyReport({ reportId: 'report-1', values: { narrative: 'x' } })
    ).resolves.toBeNull();
  });
});
