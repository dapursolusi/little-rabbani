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
 * Absolute present-day floor for eligibility (spec §3). Approved as `10` on
 * 2026-11-20 (TR-01, `docs/specs/termly-volume-analysis.md`): a **provisional
 * operational minimum**, not a calibrated threshold and not proof of
 * full-term evidence completeness. Revisit in January 2027, after Batch II
 * 2026 completes, against the complete-term distribution.
 */
export const MIN_PRESENT_OBSERVATIONS = 10;

// —————————— Deterministic patterns (spec §2.6–2.7) ——————————

/** A same-value run is only reported when it spans at least this many days. */
export const TERMLY_MIN_RUN_DAYS = 3;

/** Guards malformed data; a ~60-day term with daily notes fits. */
export const TERMLY_NOTES_CAP = 200;
