// —————————— Termly Report Status ——————————

export const TERMLY_REPORT_STATUS = {
  DRAFT: 'draft',
  REVIEWED: 'reviewed',
  SENT: 'sent',
} as const;
export type TermlyReportStatus =
  (typeof TERMLY_REPORT_STATUS)[keyof typeof TERMLY_REPORT_STATUS];
export const TERMLY_REPORT_STATUS_VALUES = Object.values(
  TERMLY_REPORT_STATUS
) as [TermlyReportStatus, ...TermlyReportStatus[]];
export const TERMLY_REPORT_STATUS_LABELS: Record<TermlyReportStatus, string> = {
  [TERMLY_REPORT_STATUS.DRAFT]: 'Draft',
  [TERMLY_REPORT_STATUS.REVIEWED]: 'Direview',
  [TERMLY_REPORT_STATUS.SENT]: 'Terkirim',
};

// —————————— Eligibility ——————————

export const TERMLY_ELIGIBILITY_TIER = {
  FULL: 'full',
  ASSISTED: 'assisted',
  MANUAL: 'manual',
} as const;
export type TermlyEligibilityTier =
  (typeof TERMLY_ELIGIBILITY_TIER)[keyof typeof TERMLY_ELIGIBILITY_TIER];
export const TERMLY_ELIGIBILITY_TIER_VALUES = Object.values(
  TERMLY_ELIGIBILITY_TIER
) as [TermlyEligibilityTier, ...TermlyEligibilityTier[]];

/** Percentage gates (spec §3). The absolute volume gate is separate below. */
export const TERMLY_COVERAGE = {
  FULL_MIN: 75,
  ASSISTED_MIN: 50,
} as const;

/**
 * Absolute present-day floor for eligibility (spec §3, decision pending).
 * `null` disables the volume gate — only the percentage gates apply, which is
 * an explicit known gap, not a silent omission.
 *
 * Chunk B measured the dev database (2026-11-18): 9 kid-terms, present days
 * 1/2/2/4/6/7/7/8/9 (median 6), but only 4–11 recorded opportunity days per
 * term — too thin to calibrate a full-term floor. The owner sets this value
 * after a full term of data; recommended provisional value is in spec §10.
 */
export const MIN_PRESENT_OBSERVATIONS: number | null = null;

// —————————— Deterministic patterns (spec §2.6–2.7) ——————————

/** A same-value run is only reported when it spans at least this many days. */
export const TERMLY_MIN_RUN_DAYS = 3;

/** Guards malformed data; a ~60-day term with daily notes fits. */
export const TERMLY_NOTES_CAP = 200;
