import { TERMLY_REPORT_STATUS } from '@/features/report/kid/termly/constants';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { describe, expect, it } from 'vitest';

import { createTermlyReportStore } from '../../../../helpers/termly-report-store';

/**
 * Executable model of the termly report write contract: every create path
 * carries a snapshot, regeneration replaces it together with the narrative,
 * soft-deleted rows revive, and sent rows refuse every write. The same
 * contract is enforced by `repositories.ts` (SQL clauses, asserted in
 * `tests/unit/features/report/termly/repositories.test.ts`).
 */

const PARAMS = { kidId: 'kid-1', termId: 'term-1' };

function snapshot(aggregatedAt: string, capturePercent = 80) {
  return {
    version: 1,
    aggregatedAt,
    period: { termName: 'Batch I', start: '2026-07-01', end: '2026-09-30' },
    coverage: {
      dcrOpportunityDays: 10,
      kidObservationDays: 8,
      presentDays: 8,
      capturePercent,
      moodRecordedDays: 8,
      appetiteRecordedDays: 8,
      tier: 'full',
    },
    attendance: { present: 8, absent: 2, excused: 0, sick: 0 },
    mood: { happy: 8, angry: 0, sad: 0, fear: 0, bored: 0, shy: 0 },
    appetite: { good: 8, fair: 0, small: 0, none: 0 },
    coOccurrence: { total: 8, pairs: [] },
    patterns: {
      dominantMood: 'happy',
      dominantAppetite: 'good',
      longestMoodRun: null,
      longestAppetiteRun: null,
    },
    themes: [],
    provenance: { dcrDays: 10, observationDays: 8, noteCount: 0 },
  } satisfies TermlyReportSnapshot;
}

describe('termly report write contract', () => {
  it('every create path persists a snapshot', async () => {
    const store = createTermlyReportStore();
    const created = await store.upsertTermlyReport({
      ...PARAMS,
      narrative: 'Draft manual',
      aggregation: snapshot('2026-11-18T00:00:00.000Z'),
      isEdited: true,
    });

    expect(created?.aggregation.version).toBe(1);
    expect(store.rows[0].aggregation.aggregatedAt).toBe(
      '2026-11-18T00:00:00.000Z'
    );
  });

  it('regeneration replaces narrative and snapshot together', async () => {
    const store = createTermlyReportStore();
    await store.upsertTermlyReport({
      ...PARAMS,
      narrative: 'Versi lama',
      aggregation: snapshot('2026-11-01T00:00:00.000Z'),
    });

    await store.upsertTermlyReport({
      ...PARAMS,
      narrative: 'Versi baru',
      aggregation: snapshot('2026-12-01T00:00:00.000Z', 95),
    });

    expect(store.rows).toHaveLength(1);
    expect(store.rows[0].narrative).toBe('Versi baru');
    expect(store.rows[0].aggregation.aggregatedAt).toBe(
      '2026-12-01T00:00:00.000Z'
    );
    expect(store.rows[0].aggregation.coverage.capturePercent).toBe(95);
  });

  it('a narrative edit does not replace the snapshot', async () => {
    const store = createTermlyReportStore();
    const created = await store.upsertTermlyReport({
      ...PARAMS,
      narrative: 'Draft',
      aggregation: snapshot('2026-11-18T00:00:00.000Z'),
    });
    if (!created) throw new Error('expected a created row');

    await store.updateTermlyReport({
      reportId: created.id,
      values: { narrative: 'Diedit guru', isEdited: true },
    });

    expect(store.rows[0].narrative).toBe('Diedit guru');
    expect(store.rows[0].aggregation.aggregatedAt).toBe(
      '2026-11-18T00:00:00.000Z'
    );
  });

  it('insert-if-missing revives a soft-deleted row but never overwrites a live one', async () => {
    const store = createTermlyReportStore();
    const created = await store.upsertTermlyReport({
      ...PARAMS,
      narrative: 'Laporan lama',
      aggregation: snapshot('2026-10-01T00:00:00.000Z'),
    });
    if (!created) throw new Error('expected a created row');

    // Live row: insert-only refuses.
    await expect(
      store.insertTermlyReportIfMissing({
        ...PARAMS,
        narrative: 'Batch',
        aggregation: snapshot('2026-11-18T00:00:00.000Z'),
      })
    ).resolves.toBeNull();
    expect(store.rows[0].narrative).toBe('Laporan lama');

    // Soft-delete, then revive by the same slot.
    store.rows[0].deletedAt = new Date();
    await expect(store.findTermlyReportRow(PARAMS)).resolves.toBeUndefined();

    const revived = await store.insertTermlyReportIfMissing({
      ...PARAMS,
      narrative: 'Laporan baru',
      aggregation: snapshot('2026-11-18T00:00:00.000Z'),
    });
    expect(revived?.narrative).toBe('Laporan baru');
    expect(store.rows).toHaveLength(1);
    expect(store.rows[0].deletedAt).toBeNull();
  });

  it('sent reports refuse regeneration and edits', async () => {
    const store = createTermlyReportStore();
    await store.upsertTermlyReport({
      ...PARAMS,
      narrative: 'Final',
      aggregation: snapshot('2026-11-18T00:00:00.000Z'),
    });
    store.rows[0].reportStatus = TERMLY_REPORT_STATUS.SENT;

    await expect(
      store.upsertTermlyReport({
        ...PARAMS,
        narrative: 'Regenerasi',
        aggregation: snapshot('2026-12-01T00:00:00.000Z'),
      })
    ).resolves.toBeNull();
    await expect(
      store.updateTermlyReport({
        reportId: store.rows[0].id,
        values: { narrative: 'Edit' },
      })
    ).resolves.toBeNull();
    expect(store.rows[0].narrative).toBe('Final');
  });
});
