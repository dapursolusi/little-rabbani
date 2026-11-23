import { dcrService } from '@/features/daily-class-report/services';
import * as kidService from '@/features/kid/services';
import { formatTermlyDraft } from '@/features/report/utils/format';
import * as termService from '@/features/term/services';
import { getLocalDateString } from '@/utils/date';

import {
  AppError,
  FutureTermReportError,
  NoDcrsError,
  NoKidFoundError,
  ReportAlreadySentError,
  TermlyGenerationNotOpenError,
  TermlyInsufficientCoverageError,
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
