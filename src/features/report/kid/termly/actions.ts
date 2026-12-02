'use server';

import { headers } from 'next/headers';

import * as termlyReportService from '@/features/report/kid/termly/services';
import { ActionResult } from '@/types';
import { z } from 'zod';

import { handleActionError } from '@/lib/action/action-error';
import { parseInput } from '@/lib/action/parse-input';
import { auth } from '@/lib/auth';
import {
  NoDcrsError,
  ReportAlreadyExistsError,
  TermlyGenerationNotOpenError,
  TermlyInsufficientCoverageError,
} from '@/lib/errors';
import { uuidSchema } from '@/lib/validation/common.schema';

const generateInputSchema = z.object({
  kidId: uuidSchema,
  termId: uuidSchema,
});

const saveInputSchema = generateInputSchema.extend({
  narrative: z.string().min(1, 'Narasi tidak boleh kosong'),
});

/**
 * Server-side authorization for every termly-report mutation. Server Actions
 * are directly callable, so the proxy's route guard is not enough on its own.
 * Reports are owner-only (mirrors ROLE_ROUTES in proxy.ts). The session's user
 * id is also the trusted source for `sentBy`.
 */
async function requireReportEditor(): Promise<ActionResult<string>> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    return {
      success: false as const,
      message: 'Anda harus masuk untuk mengubah laporan',
    };
  }

  if (session.user.role !== 'owner') {
    return {
      success: false as const,
      message: 'Akses ditolak. Hanya Owner yang dapat mengubah laporan.',
    };
  }

  return { success: true as const, data: session.user.id };
}

export async function generateTermlyReport(input: unknown) {
  const session = await requireReportEditor();
  if (!session.success) return session;

  try {
    const parsed = parseInput({ input, schema: generateInputSchema });
    if (!parsed.success) return parsed;

    const report = await termlyReportService.generateTermlyReport(parsed.data);
    return {
      success: true as const,
      data: report,
      message: 'Berhasil membuat laporan dengan AI',
    };
  } catch (error) {
    return handleActionError(error);
  }
}

/**
 * Batch generation for one child. Insert-only: refuses to regenerate or
 * overwrite an existing report. The batch client calls this once per child so
 * each child is its own server request. The four-outcome mapping lives here:
 * skip → `conflict`; not AI-generatable → `insufficient` (the teacher can
 * still write it by hand, so the client must not offer a retry); everything
 * else is a real failure.
 */
export async function generateTermlyReportForBatch(input: unknown) {
  const session = await requireReportEditor();
  if (!session.success) return session;

  try {
    const parsed = parseInput({ input, schema: generateInputSchema });
    if (!parsed.success) return parsed;

    const report = await termlyReportService.generateTermlyReportIfMissing(
      parsed.data
    );
    return {
      success: true as const,
      data: report,
      message: 'Berhasil membuat laporan dengan AI',
    };
  } catch (error) {
    // A row exists (or won the race): a skip, not a failure — the batch
    // client must not count it as an error nor retry it.
    if (error instanceof ReportAlreadyExistsError) {
      return {
        success: false as const,
        message: error.publicMessage,
        error: { type: 'conflict' as const },
      };
    }

    // AI generation is impossible, but the report is still writable by hand.
    // A retry would fail identically, so this is not rendered as a failure.
    if (
      error instanceof TermlyInsufficientCoverageError ||
      error instanceof NoDcrsError ||
      error instanceof TermlyGenerationNotOpenError
    ) {
      return {
        success: false as const,
        message: error.publicMessage,
        error: { type: 'insufficient' as const },
      };
    }

    return handleActionError(error);
  }
}

export async function reviewTermlyReport(input: unknown) {
  const session = await requireReportEditor();
  if (!session.success) return session;

  try {
    const parsed = parseInput({ input, schema: generateInputSchema });
    if (!parsed.success) return parsed;

    const report = await termlyReportService.markTermlyReportReviewed(
      parsed.data
    );
    return {
      success: true as const,
      data: report,
      message: 'Laporan ditandai sudah direview',
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function saveTermlyReportNarrative(input: unknown) {
  const session = await requireReportEditor();
  if (!session.success) return session;

  try {
    const parsed = parseInput({ input, schema: saveInputSchema });
    if (!parsed.success) return parsed;

    const { report, changed } =
      await termlyReportService.saveTermlyReportNarrative(parsed.data);
    return {
      success: true as const,
      data: report,
      // A no-op save (content unchanged) must not claim a save happened.
      message: changed
        ? 'Laporan berhasil disimpan'
        : 'Tidak ada perubahan untuk disimpan',
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function refreshTermlyReportEvidence(input: unknown) {
  const session = await requireReportEditor();
  if (!session.success) return session;

  try {
    const parsed = parseInput({ input, schema: generateInputSchema });
    if (!parsed.success) return parsed;

    const report = await termlyReportService.refreshTermlyReportEvidence(
      parsed.data
    );
    return {
      success: true as const,
      data: report,
      message: 'Data pendukung laporan berhasil diperbarui',
    };
  } catch (error) {
    return handleActionError(error);
  }
}

export async function sendTermlyReport(input: unknown) {
  const session = await requireReportEditor();
  if (!session.success) return session;

  try {
    const parsed = parseInput({ input, schema: generateInputSchema });
    if (!parsed.success) return parsed;

    const report = await termlyReportService.markTermlyReportSent({
      ...parsed.data,
      // Never trust a client-supplied sender id.
      sentBy: session.data,
    });
    return {
      success: true as const,
      data: report,
      message: 'Laporan berhasil dikirim',
    };
  } catch (error) {
    return handleActionError(error);
  }
}
