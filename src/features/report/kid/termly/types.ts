import type {
  KidAppetite,
  KidAttendance,
  KidMood,
} from '@/features/daily-class-report/constants';
import type { AggregatableObservation } from '@/utils/aggregate';

import type { TermlyEligibilityTier } from './constants';

export type { TermlyEligibilityTier } from './constants';

// —————————— Aggregation input (structural — keeps aggregation pure) ——————————

/** Only the fields aggregation reads; any observation row satisfies it. */
export type TermlyObservationInput = AggregatableObservation & {
  notes: string | null;
};

/** The kid's DCR rows in the window, each with that kid's observations. */
export interface TermlyDcrInput {
  date: string;
  observations: TermlyObservationInput[];
  subTheme: { name: string; theme: { name: string } | null } | null;
}

export interface TermlyTermInput {
  name: string;
  startDate: string;
  endDate: string;
}

export interface TermlyWindow {
  start: string;
  end: string;
}

// —————————— Aggregation output ——————————

export interface TermlyCoverage {
  dcrOpportunityDays: number;
  kidObservationDays: number;
  presentDays: number;
  /** Rounded int; 0 when there are no recorded opportunities. */
  capturePercent: number;
  /** Numerator only — denominator is `presentDays`. */
  moodRecordedDays: number;
  appetiteRecordedDays: number;
  tier: TermlyEligibilityTier;
}

export interface TermlyCoOccurrencePair {
  mood: KidMood;
  appetite: KidAppetite;
  count: number;
}

export interface TermlyCoOccurrence {
  /** Present observations with both values recorded; counts sum to this. */
  total: number;
  /** Only non-zero cells, ordered by mood then appetite enum order. */
  pairs: TermlyCoOccurrencePair[];
}

export interface TermlyValueRun<T extends string> {
  value: T;
  days: number;
  from: string;
  to: string;
}

export interface TermlyPatterns {
  /** Highest count, or null on a tie — no claim is made on a tie. */
  dominantMood: KidMood | null;
  dominantAppetite: KidAppetite | null;
  longestMoodRun: TermlyValueRun<KidMood> | null;
  longestAppetiteRun: TermlyValueRun<KidAppetite> | null;
}

export interface TermlyNote {
  date: string;
  note: string;
}

export interface TermlyAggregation {
  window: TermlyWindow;
  coverage: TermlyCoverage;
  attendance: Record<KidAttendance, number>;
  mood: Record<KidMood, number>;
  appetite: Record<KidAppetite, number>;
  coOccurrence: TermlyCoOccurrence;
  patterns: TermlyPatterns;
  notes: TermlyNote[];
  themes: string[];
}

// —————————— Evidence DTO (AI input, spec §4.1) ——————————

/**
 * Named-section object: a future `assessment?: { … }` block can be added
 * without reshaping this contract, the snapshot, or the table (spec §4.4).
 */
export interface TermlyReportEvidence {
  child: { name: string; nickName: string | null };
  period: { termName: string; start: string; end: string; asOf: string };
  coverage: TermlyCoverage;
  attendance: TermlyAggregation['attendance'];
  mood: TermlyAggregation['mood'];
  appetite: TermlyAggregation['appetite'];
  coOccurrence: TermlyCoOccurrence;
  patterns: TermlyPatterns;
  notes: TermlyNote[];
  themes: string[];
}

// —————————— Persisted snapshot (spec §7.1) ——————————

export interface TermlyReportSnapshot {
  version: 1;
  /** ISO timestamp — the guardian block's as-of date. */
  aggregatedAt: string;
  period: { termName: string; start: string; end: string };
  coverage: TermlyCoverage;
  attendance: TermlyAggregation['attendance'];
  mood: TermlyAggregation['mood'];
  appetite: TermlyAggregation['appetite'];
  coOccurrence: TermlyCoOccurrence;
  patterns: TermlyPatterns;
  themes: string[];
  provenance: { dcrDays: number; observationDays: number; noteCount: number };
}

export interface TermlyReportParams {
  kidId: string;
  termId: string;
}
