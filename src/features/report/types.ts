import { MonthlyReportStatus } from './kid/monthly/constants';
import { TermlyReportStatus } from './kid/termly/constants';

// ============================================
// CLASS OVERVIEW (readiness + lifecycle, side by side)
// ============================================

/** One enrolled child's reporting situation for the selected class/month. */
export interface ClassReportKid {
  kidId: string;
  name: string;
  nickName: string | null;
  classSessionId: string;
  /** Enough observations for the existing generation eligibility checks. */
  ready: boolean;
  /** Why the child is not ready — only set when `ready` is false. */
  readinessReason?: string;
  /** Persisted lifecycle status, or null when no report exists yet. */
  reportStatus: MonthlyReportStatus | null;
  /** Teacher saved manual changes — independent of the lifecycle status. */
  isEdited: boolean;
}

export interface ClassReportSummary {
  totalKids: number;
  /** Children with an existing report, whatever its lifecycle status. */
  withReport: number;
  /** Ready children with no report — what a batch generation would produce. */
  eligibleWithoutReport: number;
  /** Not-ready children with no report. */
  insufficientWithoutReport: number;
}

export interface ClassReportOverview {
  kids: ClassReportKid[];
  summary: ClassReportSummary;
  /** Term final month — monthly reports do not apply (termly does). */
  isFinalMonth: boolean;
}

export interface ClassReportOverviewParams {
  termId: string;
  /** Class session id, or 'all'/undefined for every class in the term. */
  classSessionId?: string;
  yearMonth: string;
}

// ============================================
// TERMLY CLASS OVERVIEW (truthful metrics, no projected eligibility)
// ============================================

/**
 * One enrolled child's termly situation. The overview makes no tier or
 * eligibility claim: whether generation will succeed is decided by the server
 * generation guard (TR-08) at call time, over fresh source data.
 */
export interface TermlyOverviewKid {
  kidId: string;
  name: string;
  nickName: string | null;
  classSessionId: string;
  /** Persisted lifecycle status, or null when no report exists yet. */
  reportStatus: TermlyReportStatus | null;
  /** Teacher saved manual changes — independent of the lifecycle status. */
  isEdited: boolean;
  /** The persisted snapshot did not parse. False when no report exists. */
  snapshotInvalid: boolean;
  /** Valid snapshot whose period ends on the term's end date. */
  snapshotComplete: boolean;
  /** At least one observation row inside the term window. */
  hasEvidence: boolean;
  /** Why sending would be refused now; null for sent reports or when sendable. */
  sendBlockedReason: string | null;
}

export interface TermlyOverviewSummary {
  totalKids: number;
  /** Children with an existing report, whatever its lifecycle status. */
  withReport: number;
  /** No report yet, but observation evidence exists in the term window. */
  hasEvidenceWithoutReport: number;
  /** No report and no observation evidence. */
  noEvidenceWithoutReport: number;
}

export interface TermlyOverview {
  kids: TermlyOverviewKid[];
  summary: TermlyOverviewSummary;
  /** D1: generation opens in the calendar month containing the term end. */
  generationWindowOpen: boolean;
  generationOpensOn: string;
  isTermEnded: boolean;
}

export interface TermlyOverviewParams {
  termId: string;
  /** Class session id, or 'all'/undefined for every class in the term. */
  classSessionId?: string;
}
