import {
  KID_APPETITE_VALUES,
  KID_ATTENDANCE,
  KID_ATTENDANCE_VALUES,
  KID_MOOD_VALUES,
} from '@/features/daily-class-report/constants';
import { observationAggregator } from '@/utils/aggregate';
import { getLocalDateString } from '@/utils/date';

import {
  MIN_PRESENT_OBSERVATIONS,
  TERMLY_COVERAGE,
  TERMLY_MIN_RUN_DAYS,
  TERMLY_NOTES_CAP,
  TermlyEligibilityTier,
} from './constants';
import {
  TermlyAggregation,
  TermlyCoOccurrence,
  TermlyCoverage,
  TermlyDcrInput,
  TermlyObservationInput,
  TermlyPatterns,
  TermlyReportSnapshot,
  TermlyTermInput,
  TermlyValueRun,
  TermlyWindow,
} from './types';

/**
 * The aggregation window (spec §2.1): term start to `min(term end, today)`.
 * Null when the term has not started — there is nothing to report yet.
 * Pure: `today` is injected so callers and tests agree on the date.
 */
export function termWindow(
  term: TermlyTermInput,
  today: string = getLocalDateString()
): TermlyWindow | null {
  if (today < term.startDate) return null;

  return {
    start: term.startDate,
    end: term.endDate < today ? term.endDate : today,
  };
}

/**
 * D1 generation window: AI generation/regeneration opens on the later of the
 * term start and the first day of the calendar month containing the term end,
 * with no upper bound.
 */
export function generationOpensOn(term: TermlyTermInput): string {
  const finalMonthStart = `${term.endDate.slice(0, 7)}-01`;

  return term.startDate > finalMonthStart ? term.startDate : finalMonthStart;
}

/**
 * Dual eligibility gate (spec §3): capture percentage **and** the
 * owner-approved absolute present-day floor (10, provisional — TR-01).
 */
export function eligibilityTier({
  capturePercent,
  presentDays,
}: {
  capturePercent: number;
  presentDays: number;
}): TermlyEligibilityTier {
  if (presentDays < MIN_PRESENT_OBSERVATIONS) return 'manual';

  if (capturePercent >= TERMLY_COVERAGE.FULL_MIN) return 'full';
  if (capturePercent >= TERMLY_COVERAGE.ASSISTED_MIN) return 'assisted';

  return 'manual';
}

/** Rounded int, 0 when there are no recorded opportunities (spec §2.3). */
function capturePercentOf(
  kidObservationDays: number,
  dcrOpportunityDays: number
) {
  if (dcrOpportunityDays === 0) return 0;

  return Math.round((kidObservationDays / dcrOpportunityDays) * 100);
}

/**
 * Deterministic counts only (spec §2.5): no expected counts, no ranking by
 * significance, sparse cells stay sparse. Ordered by mood then appetite enum
 * order so the output is stable; counts always sum to `total`.
 */
function buildCoOccurrence(
  presentObservations: TermlyObservationInput[]
): TermlyCoOccurrence {
  const counts = new Map<string, number>();
  let total = 0;

  for (const observation of presentObservations) {
    if (observation.mood == null || observation.appetite == null) continue;
    const key = `${observation.mood}|${observation.appetite}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    total += 1;
  }

  const pairs: TermlyCoOccurrence['pairs'] = [];
  for (const mood of KID_MOOD_VALUES) {
    for (const appetite of KID_APPETITE_VALUES) {
      const count = counts.get(`${mood}|${appetite}`) ?? 0;
      if (count > 0) pairs.push({ mood, appetite, count });
    }
  }

  return { total, pairs };
}

/**
 * Highest count, or null on a tie — a tie is not evidence of a dominant value
 * (spec §2.6).
 */
function dominantValue<T extends string>(
  counts: Record<T, number>,
  values: readonly T[]
): T | null {
  let best: T | null = null;
  let bestCount = 0;
  let tie = false;

  for (const value of values) {
    const count = counts[value];
    if (count > bestCount) {
      best = value;
      bestCount = count;
      tie = false;
    } else if (count === bestCount && count > 0) {
      tie = true;
    }
  }

  return tie ? null : best;
}

/**
 * Longest run of the same value over consecutive present observation dates
 * (spec §2.6). Exact-value repeats only — no judgement about "negative" moods.
 * A missing value breaks the run; reported only at `TERMLY_MIN_RUN_DAYS`+.
 * Ties keep the earliest run (input is chronological).
 */
function longestRun<T extends string>(
  days: { date: string; value: T | null }[]
): TermlyValueRun<T> | null {
  let longest: TermlyValueRun<T> | null = null;
  let current: TermlyValueRun<T> | null = null;

  for (const day of days) {
    if (day.value === null) {
      current = null;
      continue;
    }
    if (current !== null && current.value === day.value) {
      current.days += 1;
      current.to = day.date;
    } else {
      current = { value: day.value, days: 1, from: day.date, to: day.date };
    }
    if (longest === null || current.days > longest.days) {
      longest = { ...current };
    }
  }

  return longest && longest.days >= TERMLY_MIN_RUN_DAYS ? longest : null;
}

const EMPTY_AGGREGATION: Omit<TermlyAggregation, 'window' | 'coverage'> = {
  attendance: Object.fromEntries(
    KID_ATTENDANCE_VALUES.map((value) => [value, 0])
  ) as TermlyAggregation['attendance'],
  mood: Object.fromEntries(
    KID_MOOD_VALUES.map((value) => [value, 0])
  ) as TermlyAggregation['mood'],
  appetite: Object.fromEntries(
    KID_APPETITE_VALUES.map((value) => [value, 0])
  ) as TermlyAggregation['appetite'],
  coOccurrence: { total: 0, pairs: [] },
  patterns: {
    dominantMood: null,
    dominantAppetite: null,
    longestMoodRun: null,
    longestAppetiteRun: null,
  },
  notes: [],
  themes: [],
};

/** Distinct theme then sub-theme names, ordered by first appearance. */
function collectThemes(dcrs: TermlyDcrInput[]): string[] {
  const themes: string[] = [];
  for (const dcr of dcrs) {
    for (const name of [dcr.subTheme?.theme?.name, dcr.subTheme?.name]) {
      if (name && !themes.includes(name)) themes.push(name);
    }
  }

  return themes;
}

/**
 * Term-level aggregation (spec §2). Pure and deterministic — every input is
 * passed in; no queries, no AI, no statistical inference.
 *
 * `dcrs` must already be scoped to the kid's live-enrollment class and the
 * term window (`getDcrsWithObservationsByKidAndMonth`), each with the kid's
 * own observations attached.
 *
 * A not-started term aggregates to zeros rather than throwing: manual first
 * save must still produce a valid snapshot, and the lifecycle guards refuse a
 * not-started term before any write happens.
 */
export function aggregateTermlyReport({
  dcrs,
  term,
  today = getLocalDateString(),
}: {
  dcrs: TermlyDcrInput[];
  term: TermlyTermInput;
  today?: string;
}): TermlyAggregation {
  const window = termWindow(term, today);

  const windowedDcrs = window
    ? dcrs.filter((dcr) => dcr.date >= window.start && dcr.date <= window.end)
    : [];

  const dayRows = windowedDcrs.map((dcr) => ({
    date: dcr.date,
    observation: dcr.observations[0] ?? null,
  }));

  const observations = dayRows.flatMap((row) =>
    row.observation ? [row.observation] : []
  );
  const presentObservations = observations.filter(
    (observation) => observation.attendance === KID_ATTENDANCE.PRESENT
  );

  // Spec §2.2: a *day* with an observation, not an observation row — the
  // numerator can never exceed the denominator.
  const kidObservationDays = dayRows.filter((row) => row.observation).length;

  const coverage: TermlyCoverage = {
    dcrOpportunityDays: dayRows.length,
    kidObservationDays,
    presentDays: presentObservations.length,
    capturePercent: capturePercentOf(kidObservationDays, dayRows.length),
    moodRecordedDays: presentObservations.filter((obs) => obs.mood != null)
      .length,
    appetiteRecordedDays: presentObservations.filter(
      (obs) => obs.appetite != null
    ).length,
    // Filled below — the tier depends on the coverage above, not vice versa.
    tier: 'manual',
  };
  coverage.tier = eligibilityTier(coverage);

  if (!window) {
    return {
      window: { start: term.startDate, end: term.startDate },
      coverage,
      ...EMPTY_AGGREGATION,
    };
  }

  const { attendance, mood, appetite } = observationAggregator({
    observations,
  });

  const presentDays = dayRows.filter(
    (row) => row.observation?.attendance === KID_ATTENDANCE.PRESENT
  );

  const patterns: TermlyPatterns = {
    dominantMood: dominantValue(mood, KID_MOOD_VALUES),
    dominantAppetite: dominantValue(appetite, KID_APPETITE_VALUES),
    longestMoodRun: longestRun(
      presentDays.map((row) => ({
        date: row.date,
        value: row.observation?.mood ?? null,
      }))
    ),
    longestAppetiteRun: longestRun(
      presentDays.map((row) => ({
        date: row.date,
        value: row.observation?.appetite ?? null,
      }))
    ),
  };

  return {
    window,
    coverage,
    attendance,
    mood,
    appetite,
    coOccurrence: buildCoOccurrence(presentObservations),
    patterns,
    notes: dayRows
      .flatMap((row) => {
        const note = row.observation?.notes?.trim() ?? '';

        return note ? [{ date: row.date, note }] : [];
      })
      .slice(0, TERMLY_NOTES_CAP),
    themes: collectThemes(windowedDcrs),
  };
}

/**
 * The persisted snapshot (spec §7.1): the deterministic evidence behind a
 * report, including the guardian block. Written on every create path and
 * replaced only by generation/regeneration — never by a narrative edit.
 *
 * `notes` are deliberately not duplicated — only `provenance.noteCount`
 * records that they were used; they stay in `dcr_observation`.
 */
export function buildTermlyReportSnapshot({
  aggregation,
  term,
  aggregatedAt = new Date().toISOString(),
}: {
  aggregation: TermlyAggregation;
  term: TermlyTermInput;
  aggregatedAt?: string;
}): TermlyReportSnapshot {
  return {
    version: 1,
    aggregatedAt,
    period: {
      termName: term.name,
      start: aggregation.window.start,
      end: aggregation.window.end,
    },
    coverage: aggregation.coverage,
    attendance: aggregation.attendance,
    mood: aggregation.mood,
    appetite: aggregation.appetite,
    coOccurrence: aggregation.coOccurrence,
    patterns: aggregation.patterns,
    themes: aggregation.themes,
    provenance: {
      dcrDays: aggregation.coverage.dcrOpportunityDays,
      observationDays: aggregation.coverage.kidObservationDays,
      noteCount: aggregation.notes.length,
    },
  };
}
