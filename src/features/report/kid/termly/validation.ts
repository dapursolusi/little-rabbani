import {
  KID_APPETITE_VALUES,
  KID_ATTENDANCE_VALUES,
  KID_MOOD_VALUES,
} from '@/features/daily-class-report/constants';
import { TERMLY_ELIGIBILITY_TIER_VALUES } from '@/features/report/kid/termly/constants';
import { z } from 'zod';

import { logger } from '@/lib/logger';
import { isoDateSchema } from '@/lib/validation/common.schema';

import type { TermlyReportSnapshot } from './types';

/** One key per enum value, each counting days — `Record<KidMood, number>` etc. */
const countsRecord = <K extends string>(values: readonly K[]) =>
  z.object(
    Object.fromEntries(
      values.map((value) => [value, z.number().int()])
    ) as Record<K, z.ZodNumber>
  );

/** A same-value run: at least `TERMLY_MIN_RUN_DAYS` days by construction. */
const valueRunSchema = <V extends z.ZodType>(value: V) =>
  z.object({
    value,
    days: z.number().int(),
    from: isoDateSchema,
    to: isoDateSchema,
  });

/**
 * Runtime mirror of `TermlyReportSnapshot` (types.ts:115). The DB column is
 * jsonb with a compile-time-only `$type`, so this is the only guard between
 * malformed stored JSON and the snapshot consumers.
 */
export const termlyReportSnapshotSchema = z.object({
  version: z.literal(1),
  aggregatedAt: z.string(),
  period: z.object({
    termName: z.string(),
    start: isoDateSchema,
    end: isoDateSchema,
  }),
  coverage: z.object({
    dcrOpportunityDays: z.number().int(),
    kidObservationDays: z.number().int(),
    presentDays: z.number().int(),
    capturePercent: z.number().int(),
    moodRecordedDays: z.number().int(),
    appetiteRecordedDays: z.number().int(),
    tier: z.enum(TERMLY_ELIGIBILITY_TIER_VALUES),
  }),
  attendance: countsRecord(KID_ATTENDANCE_VALUES),
  mood: countsRecord(KID_MOOD_VALUES),
  appetite: countsRecord(KID_APPETITE_VALUES),
  coOccurrence: z.object({
    total: z.number().int(),
    pairs: z.array(
      z.object({
        mood: z.enum(KID_MOOD_VALUES),
        appetite: z.enum(KID_APPETITE_VALUES),
        count: z.number().int(),
      })
    ),
  }),
  patterns: z.object({
    dominantMood: z.enum(KID_MOOD_VALUES).nullable(),
    dominantAppetite: z.enum(KID_APPETITE_VALUES).nullable(),
    longestMoodRun: valueRunSchema(z.enum(KID_MOOD_VALUES)).nullable(),
    longestAppetiteRun: valueRunSchema(z.enum(KID_APPETITE_VALUES)).nullable(),
  }),
  themes: z.array(z.string()),
  provenance: z.object({
    dcrDays: z.number().int(),
    observationDays: z.number().int(),
    noteCount: z.number().int(),
  }),
}) satisfies z.ZodType<TermlyReportSnapshot>;

export type TermlySnapshotParseResult =
  { ok: true; snapshot: TermlyReportSnapshot } | { ok: false };

/**
 * Never throws. Invalid snapshots have no repair path at read time — the
 * report must be regenerated; this only classifies and logs the failing
 * schema path (never the stored payload).
 */
export function parseTermlyReportSnapshot(
  value: unknown
): TermlySnapshotParseResult {
  const parsed = termlyReportSnapshotSchema.safeParse(value);

  if (parsed.success) {
    return { ok: true, snapshot: parsed.data };
  }

  logger.warn(
    { path: parsed.error.issues[0]?.path.join('.') || '_root' },
    'parseTermlyReportSnapshot'
  );

  return { ok: false };
}
