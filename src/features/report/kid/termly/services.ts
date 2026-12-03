import { dcrService } from '@/features/daily-class-report/services';
import * as kidEnrollmentService from '@/features/kid-enrollment/services';
import * as kidService from '@/features/kid/services';
import { formatTermlyDraft } from '@/features/report/utils/format';
import * as termService from '@/features/term/services';
import { getLocalDateString } from '@/utils/date';

import {
  AppError,
  FutureTermReportError,
  KidNoEligibleMonthsError,
  KidNotEnrolledError,
  NoDcrsError,
  NoKidFoundError,
  ReportAlreadyExistsError,
  ReportAlreadySentError,
  ReportEmptyError,
  ReportNotFoundError,
  ReportNotReviewedError,
  TermNotEndedError,
  TermlyGenerationNotOpenError,
  TermlyInsufficientCoverageError,
  TermlyRegenerateRequiredError,
  TermlyReviewRequiresEditError,
  TermlySnapshotInvalidError,
  TermlySnapshotStaleError,
} from '@/lib/errors';

import {
  aggregateTermlyReport,
  buildTermlyReportSnapshot,
  generationOpensOn,
  termWindow,
} from './aggregation';
import { generateTermlyReportDraft } from './ai/generate';
import { TERMLY_ELIGIBILITY_TIER, TERMLY_REPORT_STATUS } from './constants';
import * as reportRepo from './repositories';
import { TermlyReportEvidence, TermlyReportParams } from './types';
import { parseTermlyReportSnapshot } from './validation';

// ============================================
// SERVER COMPONENT QUERIES
// ============================================

/**
 * The kid termly workspace's single read (TR-10A). Resolves the requested
 * term against the kid's enrollments — an unknown term falls back to the term
 * containing today, else the latest enrolled term — then loads everything the
 * workspace renders in one pass: live aggregation over the term window, the
 * persisted report row, and the parsed snapshot. A read only: it never writes
 * or refreshes anything.
 */
export async function getKidTermlyReportPage({
  kidId,
  termId,
}: {
  kidId: string;
  termId?: string;
}) {
  const today = getLocalDateString();
  const enrolledTerms = await kidEnrollmentService.getKidEnrolledTerms(kidId);
  if (enrolledTerms.length === 0) throw new KidNoEligibleMonthsError();

  // Requested term → term containing today → latest ended/ongoing term (a
  // future term is never picked by default; it only opens when requested).
  const startedTerms = enrolledTerms.filter((term) => term.startDate <= today);
  const selectedTerm =
    enrolledTerms.find((term) => term.id === termId) ??
    startedTerms.find((term) => today <= term.endDate) ??
    startedTerms[startedTerms.length - 1] ??
    enrolledTerms[enrolledTerms.length - 1];

  const kid = await kidService.getKidBasicInfo(kidId);
  if (!kid) throw new NoKidFoundError();

  const report = await reportRepo.findTermlyReportRow({
    kidId,
    termId: selectedTerm.id,
  });
  // The parser never throws: an invalid stored snapshot renders the
  // unavailable state, and the page does not crash.
  const parsedSnapshot = report
    ? parseTermlyReportSnapshot(report.aggregation)
    : null;

  // The window is clipped to today (`termWindow`), so the DCR read never asks
  // for the future. Null only before term start — there is nothing to show.
  const window = termWindow(selectedTerm, today);
  const dcrs = window
    ? await dcrService.getDcrsWithObservationsByKidAndMonth({
        kidId,
        // The live enrollment is checked by the DCR read itself; a removed
        // enrollment has no live evidence to show.
        termId: selectedTerm.id,
        startDate: window.start,
        endDate: window.end,
      })
    : [];

  return {
    enrolledTerms,
    selectedTerm,
    kid,
    aggregation: aggregateTermlyReport({ dcrs, term: selectedTerm, today }),
    report,
    parsedSnapshot,
    snapshotInvalid: parsedSnapshot !== null && !parsedSnapshot.ok,
    generationOpensOn: generationOpensOn(selectedTerm),
    isTermEnded: today > selectedTerm.endDate,
  };
}

// ============================================
// SERVER ACTION USE CASES
// ============================================

/**
 * Generate (first time) or regenerate (replace) one child's termly report.
 * The draft is the formatted AI narrative and this call's aggregation
 * snapshot, written together in one statement. Guard order follows spec §3.2
 * with the D1 window inserted after the term-start guard.
 */
export async function generateTermlyReport({
  kidId,
  termId,
}: TermlyReportParams) {
  const today = getLocalDateString();
  const term = await termService.getTermById(termId);

  // Nothing to report before the term exists or starts.
  if (!term || today < term.startDate) throw new FutureTermReportError();

  // D1: AI generation opens in the term's final month, not at term start.
  const opensOn = generationOpensOn(term);
  if (today < opensOn) throw new TermlyGenerationNotOpenError(opensOn);

  // Sent reports are immutable — refuse before spending a provider call.
  // The repo upsert refuses sent rows too, so a concurrent send cannot land.
  const existing = await reportRepo.findTermlyReportRow({ kidId, termId });
  if (existing?.reportStatus === TERMLY_REPORT_STATUS.SENT) {
    throw new ReportAlreadySentError();
  }

  // The window is clipped to today, so the DCR read never asks for the future.
  // Non-null: `termWindow` is null only before term start, refused above.
  const window = termWindow(term, today)!;

  // Resolves the live enrollment itself; throws `KidNotEnrolledError`.
  const dcrs = await dcrService.getDcrsWithObservationsByKidAndMonth({
    kidId,
    termId,
    startDate: window.start,
    endDate: window.end,
  });

  // No recorded opportunities means there is nothing to aggregate.
  if (dcrs.length === 0) throw new NoDcrsError({ term: true });

  const kid = await kidService.getKidBasicInfo(kidId);
  if (!kid) throw new NoKidFoundError();

  const aggregation = aggregateTermlyReport({ dcrs, term, today });

  // Tier is judged on this call's snapshot, before any provider call.
  if (aggregation.coverage.tier === TERMLY_ELIGIBILITY_TIER.MANUAL) {
    throw new TermlyInsufficientCoverageError();
  }

  // One instant for the evidence `asOf` and the snapshot `aggregatedAt`.
  const aggregatedAt = new Date().toISOString();
  const evidence: TermlyReportEvidence = {
    child: { name: kid.name, nickName: kid.nickName },
    period: {
      termName: term.name,
      start: aggregation.window.start,
      end: aggregation.window.end,
      asOf: aggregatedAt,
    },
    coverage: aggregation.coverage,
    attendance: aggregation.attendance,
    mood: aggregation.mood,
    appetite: aggregation.appetite,
    coOccurrence: aggregation.coOccurrence,
    patterns: aggregation.patterns,
    notes: aggregation.notes,
    themes: aggregation.themes,
  };

  // Generate and format before touching persisted content — a provider
  // failure leaves any existing draft exactly as it was.
  const aiDraft = await generateTermlyReportDraft(evidence);
  if (!aiDraft) {
    throw new AppError(
      'Failed to generate text from LLM',
      'Gagal membuat draft'
    );
  }

  const report = await reportRepo.upsertTermlyReport({
    kidId,
    termId,
    narrative: formatTermlyDraft(aiDraft),
    aggregation: buildTermlyReportSnapshot({
      aggregation,
      term,
      aggregatedAt,
    }),
    isEdited: false,
  });
  // The upsert returns nothing only for a sent row — a concurrent send.
  if (!report) throw new ReportAlreadySentError();

  return report;
}

/**
 * Batch generation entry point: create a termly report only when none exists.
 * Same guard pipeline as `generateTermlyReport` (TR-08 steps 1–6), but
 * insert-only persistence — an existing row, even one written concurrently
 * between the read and the provider call, is never regenerated or overwritten.
 */
export async function generateTermlyReportIfMissing({
  kidId,
  termId,
}: TermlyReportParams) {
  const today = getLocalDateString();
  const term = await termService.getTermById(termId);

  if (!term || today < term.startDate) throw new FutureTermReportError();

  const opensOn = generationOpensOn(term);
  if (today < opensOn) throw new TermlyGenerationNotOpenError(opensOn);

  // Cheap skip: any live row means the child is done — never regenerate.
  const existing = await reportRepo.findTermlyReportRow({ kidId, termId });
  if (existing) throw new ReportAlreadyExistsError();

  // Non-null: `termWindow` is null only before term start, refused above.
  const window = termWindow(term, today)!;
  const dcrs = await dcrService.getDcrsWithObservationsByKidAndMonth({
    kidId,
    termId,
    startDate: window.start,
    endDate: window.end,
  });
  if (dcrs.length === 0) throw new NoDcrsError({ term: true });

  const kid = await kidService.getKidBasicInfo(kidId);
  if (!kid) throw new NoKidFoundError();

  const aggregation = aggregateTermlyReport({ dcrs, term, today });
  if (aggregation.coverage.tier === TERMLY_ELIGIBILITY_TIER.MANUAL) {
    throw new TermlyInsufficientCoverageError();
  }

  const aggregatedAt = new Date().toISOString();
  const evidence: TermlyReportEvidence = {
    child: { name: kid.name, nickName: kid.nickName },
    period: {
      termName: term.name,
      start: aggregation.window.start,
      end: aggregation.window.end,
      asOf: aggregatedAt,
    },
    coverage: aggregation.coverage,
    attendance: aggregation.attendance,
    mood: aggregation.mood,
    appetite: aggregation.appetite,
    coOccurrence: aggregation.coOccurrence,
    patterns: aggregation.patterns,
    notes: aggregation.notes,
    themes: aggregation.themes,
  };

  const aiDraft = await generateTermlyReportDraft(evidence);
  if (!aiDraft) {
    throw new AppError(
      'Failed to generate text from LLM',
      'Gagal membuat draft'
    );
  }

  const report = await reportRepo.insertTermlyReportIfMissing({
    kidId,
    termId,
    narrative: formatTermlyDraft(aiDraft),
    aggregation: buildTermlyReportSnapshot({
      aggregation,
      term,
      aggregatedAt,
    }),
  });
  // The insert is conflict-safe: an empty result means a concurrent request
  // won the slot, so report it as an existing report.
  if (!report) throw new ReportAlreadyExistsError();

  return report;
}

/**
 * Save a teacher-authored narrative. D5: allowed from term start and not gated
 * by D1 — only AI generation is. Skips the DCR-count/coverage guards (§3.2
 * steps 3–4): a child with no observations (long absence) still gets a report,
 * with a zeroed snapshot on first save. Step 2 (live enrollment) still applies.
 *
 * `changed` is false for an unchanged save — `isEdited` alone cannot signal
 * that, since a prior manual save leaves it true forever.
 */
export async function saveTermlyReportNarrative({
  kidId,
  termId,
  narrative,
}: TermlyReportParams & { narrative: string }) {
  const today = getLocalDateString();
  const term = await termService.getTermById(termId);

  if (!term || today < term.startDate) throw new FutureTermReportError();

  const existing = await reportRepo.findTermlyReportRow({ kidId, termId });
  if (existing?.reportStatus === TERMLY_REPORT_STATUS.SENT) {
    throw new ReportAlreadySentError();
  }

  // Saving unchanged content is a no-op — it must not flag manual edits or
  // invalidate a review.
  if (existing?.narrative === narrative) {
    return { report: existing, changed: false };
  }

  if (existing) {
    // The create path gets this from the DCR read; an edit must check it
    // itself (§3.2 step 2 is retained for manual save).
    const enrollment = await kidEnrollmentService.verifyKidEnrollment({
      kidId,
      termId,
    });
    if (!enrollment) throw new KidNotEnrolledError();

    const updated = await reportRepo.updateTermlyReport({
      reportId: existing.id,
      values: {
        narrative,
        isEdited: true,
        // Editing invalidates a prior review: back to draft for re-review (D3).
        reportStatus: TERMLY_REPORT_STATUS.DRAFT,
        reviewedAt: null,
      },
    });
    if (!updated) throw new ReportAlreadySentError();

    return { report: updated, changed: true };
  }

  // First manual save: the snapshot is mandatory on every create path. The
  // read also enforces live enrollment; zero DCRs aggregate to zeros.
  // Non-null: `termWindow` is null only before term start, refused above.
  const window = termWindow(term, today)!;
  const dcrs = await dcrService.getDcrsWithObservationsByKidAndMonth({
    kidId,
    termId,
    startDate: window.start,
    endDate: window.end,
  });
  const aggregation = aggregateTermlyReport({ dcrs, term, today });

  const report = await reportRepo.upsertTermlyReport({
    kidId,
    termId,
    narrative,
    aggregation: buildTermlyReportSnapshot({ aggregation, term }),
    isEdited: true,
  });
  if (!report) throw new ReportAlreadySentError();

  return { report, changed: true };
}

/**
 * Post-term evidence refresh (TR-09D, D3): recompute the snapshot over the
 * complete term while preserving the teacher-authored narrative. Only an
 * `isEdited` report qualifies — its narrative is the teacher's text, so it no
 * longer depends on the old evidence. An unedited AI draft must be
 * regenerated instead, because its narrative was derived from that evidence.
 * Refresh invalidates a prior review.
 */
export async function refreshTermlyReportEvidence({
  kidId,
  termId,
}: TermlyReportParams) {
  const today = getLocalDateString();
  const term = await termService.getTermById(termId);

  // Refresh exists to catch the numbers up after the window closes.
  if (!term || today <= term.endDate) throw new TermNotEndedError();

  const existing = await reportRepo.findTermlyReportRow({ kidId, termId });
  if (!existing) throw new ReportNotFoundError();
  if (existing.reportStatus === TERMLY_REPORT_STATUS.SENT) {
    throw new ReportAlreadySentError();
  }

  // Manual (`isEdited`) narratives qualify; unedited AI drafts do not.
  if (!existing.isEdited) throw new TermlyRegenerateRequiredError();

  // Post-term the window is the full term; zero DCRs aggregate to zeros.
  const window = termWindow(term, today)!;
  const dcrs = await dcrService.getDcrsWithObservationsByKidAndMonth({
    kidId,
    termId,
    startDate: window.start,
    endDate: window.end,
  });
  const aggregation = aggregateTermlyReport({ dcrs, term, today });

  const report = await reportRepo.updateTermlyReport({
    reportId: existing.id,
    values: {
      aggregation: buildTermlyReportSnapshot({
        aggregation,
        term,
        aggregatedAt: new Date().toISOString(),
      }),
      // Refresh invalidates a prior review; the narrative is untouched.
      reportStatus: TERMLY_REPORT_STATUS.DRAFT,
      reviewedAt: null,
    },
  });
  if (!report) throw new ReportAlreadySentError();

  return report;
}

/**
 * Mark a reviewed report as sent — the terminal transition. Guard order is
 * fixed by TR-09C and mirrored by TR-10D's disabled reasons: term ended →
 * row mutable → reviewed → snapshot valid → snapshot covers the full term →
 * narrative non-empty (defense in depth).
 * Rejecting a preliminary final-month snapshot (D2) is the reason refresh
 * (TR-09D) and regeneration (TR-08) exist.
 */
export async function markTermlyReportSent({
  kidId,
  termId,
  sentBy,
}: TermlyReportParams & { sentBy: string }) {
  const term = await termService.getTermById(termId);
  if (!term) throw new ReportNotFoundError();

  // Send is only meaningful once the term's evidence window is closed.
  if (getLocalDateString() <= term.endDate) throw new TermNotEndedError();

  const existing = await reportRepo.findTermlyReportRow({ kidId, termId });
  if (!existing) throw new ReportNotFoundError();
  if (existing.reportStatus === TERMLY_REPORT_STATUS.SENT) {
    throw new ReportAlreadySentError();
  }

  if (existing.reportStatus !== TERMLY_REPORT_STATUS.REVIEWED) {
    throw new ReportNotReviewedError();
  }

  // Parser first: an invalid snapshot has no defined period to compare.
  const parsed = parseTermlyReportSnapshot(existing.aggregation);
  if (!parsed.ok) throw new TermlySnapshotInvalidError();

  // D2: a snapshot clipped to the final month's generation day does not cover
  // the term — the teacher must refresh or regenerate before sending.
  if (parsed.snapshot.period.end !== term.endDate) {
    throw new TermlySnapshotStaleError();
  }

  // Defense in depth: review already enforces a non-empty narrative.
  if (!existing.narrative?.trim()) throw new ReportEmptyError();

  const report = await reportRepo.updateTermlyReport({
    reportId: existing.id,
    values: {
      reportStatus: TERMLY_REPORT_STATUS.SENT,
      sentAt: new Date(),
      sentBy,
    },
    // Compare-and-set: a concurrent narrative save reverts the row to draft
    // (D3); this send must then lose rather than send the new text unreviewed.
    expectedStatus: TERMLY_REPORT_STATUS.REVIEWED,
  });
  // A refused write means the row moved between the read and the write:
  // another send landed (sent) or an edit reverted the review (draft, D3).
  // Re-classify so the teacher sees the guard that actually applies.
  if (!report) {
    const current = await reportRepo.findTermlyReportRow({ kidId, termId });
    if (current?.reportStatus === TERMLY_REPORT_STATUS.SENT) {
      throw new ReportAlreadySentError();
    }
    throw new ReportNotReviewedError();
  }

  return report;
}

/**
 * Mark a draft as reviewed. Eligibility comes from the persisted snapshot
 * (D4): tier is never recomputed from current data, so the report is judged
 * on the evidence the teacher actually saw. A manual-tier report reviews
 * freely — the manual tier blocks AI generation only.
 */
export async function markTermlyReportReviewed({
  kidId,
  termId,
}: TermlyReportParams) {
  const existing = await reportRepo.findTermlyReportRow({ kidId, termId });
  if (!existing) throw new ReportNotFoundError();
  if (existing.reportStatus === TERMLY_REPORT_STATUS.SENT) {
    throw new ReportAlreadySentError();
  }

  if (!existing.narrative?.trim()) throw new ReportEmptyError();

  const parsed = parseTermlyReportSnapshot(existing.aggregation);
  if (!parsed.ok) throw new TermlySnapshotInvalidError();

  const tier = parsed.snapshot.coverage.tier;
  if (tier === TERMLY_ELIGIBILITY_TIER.ASSISTED && !existing.isEdited) {
    throw new TermlyReviewRequiresEditError();
  }

  const report = await reportRepo.updateTermlyReport({
    reportId: existing.id,
    values: {
      reportStatus: TERMLY_REPORT_STATUS.REVIEWED,
      reviewedAt: new Date(),
    },
  });
  // Null only when a concurrent send tripped the repo's sent-row guard.
  if (!report) throw new ReportAlreadySentError();

  return report;
}
