'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import {
  TERMLY_ELIGIBILITY_TIER,
  TERMLY_REPORT_STATUS,
  TermlyEligibilityTier,
  TermlyReportStatus,
} from '@/features/report/kid/termly/constants';
import { formatDate } from '@/utils/date';
import {
  AiBrain01Icon,
  FloppyDiskIcon,
  NoteEditIcon,
  Refresh01Icon,
  SendIcon,
  TickDouble03Icon,
  UndoIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { toast } from 'sonner';

import { ConfirmationDialog } from '@/components/confirmation-dialog';
import { getStatusBadge } from '@/components/get-status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

import { NarrativePreview } from '../../../components/narrative-preview';
import * as termlyReportAction from '../actions';

export interface TermlyInitialReport {
  id: string;
  narrative: string | null;
  reportStatus: TermlyReportStatus;
  isEdited: boolean;
  sentAt: Date | null;
}

interface TermlyReportPanelProps {
  kidId: string;
  termId: string;
  termName: string;
  report: TermlyInitialReport | null;
  /** The persisted snapshot did not parse — render the unavailable state. */
  snapshotInvalid: boolean;
  /** Live tier: manual disables AI generation (§2.4 A7). */
  tier: TermlyEligibilityTier;
  /**
   * Tier from the persisted snapshot (D4/R-7). The review gate follows this,
   * not the live tier; null when there is no valid snapshot.
   */
  persistedTier: TermlyEligibilityTier | null;
  /** Parsed snapshot covers the full term (`period.end === term.endDate`). */
  snapshotFullTerm: boolean;
  /** Persisted snapshot's as-of timestamp — A18 helper date. */
  aggregatedAt: string | null;
  /** Server guard 1: `today > term.endDate`. */
  termEnded: boolean;
  /** D1: AI generation opens in the term's final month. */
  generationOpen: boolean;
  /** D1: date generation opens, for the disabled explanation. */
  generationOpensOn: string;
}

/** The single reason the generate control is disabled, in TR-08 guard order. */
function blockedReason({
  tier,
  generationOpen,
  generationOpensOn,
}: {
  tier: TermlyEligibilityTier;
  generationOpen: boolean;
  generationOpensOn: string;
}): string | null {
  // D1 first: the server would refuse with this message before reaching the
  // tier check, so the UI must not promise coverage a closed window blocks.
  if (!generationOpen) {
    return `Laporan AI dapat dibuat mulai ${formatDate(generationOpensOn)}.`;
  }
  if (tier === TERMLY_ELIGIBILITY_TIER.MANUAL) {
    return 'Data observasi belum cukup untuk draft AI. Tulis laporan secara manual.';
  }
  return null;
}

/** The single reason review is disabled, in TR-09B guard order. */
function reviewBlockedReason({
  narrative,
  snapshotInvalid,
  persistedTier,
  isEdited,
}: {
  narrative: string;
  snapshotInvalid: boolean;
  persistedTier: TermlyEligibilityTier | null;
  isEdited: boolean;
}): string | null {
  // TR-09B refuses an empty narrative before it parses the snapshot.
  if (!narrative.trim()) {
    return 'Laporan masih kosong. Isi narasi sebelum direview';
  }
  // TR-09B parses the snapshot before it reads the tier.
  if (snapshotInvalid) {
    return 'Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.';
  }
  // D4/R-7: the persisted tier gates review, not the live one.
  if (persistedTier === TERMLY_ELIGIBILITY_TIER.ASSISTED && !isEdited) {
    return 'Laporan ini perlu diedit guru terlebih dahulu sebelum direview.';
  }
  return null;
}

/**
 * The single send-disabled reason, in TR-09C server guard order (TR-04 R-1):
 * term ended → reviewed → snapshot valid → snapshot full-term → narrative
 * non-empty (defense in depth) → unsaved edits (UI-only). The server stays
 * authoritative.
 */
function sendBlockedReason({
  termEnded,
  isReviewed,
  snapshotInvalid,
  snapshotFullTerm,
  narrative,
  isDirty,
}: {
  termEnded: boolean;
  isReviewed: boolean;
  snapshotInvalid: boolean;
  snapshotFullTerm: boolean;
  narrative: string;
  isDirty: boolean;
}): string | null {
  if (!termEnded) {
    return 'Batch belum berakhir. Laporan dapat dikirim setelah batch selesai.';
  }
  if (!isReviewed) {
    return 'Tandai laporan sudah direview terlebih dahulu sebelum mengirim.';
  }
  if (snapshotInvalid) {
    return 'Data ringkasan laporan tidak valid. Buat ulang laporan untuk memperbaikinya.';
  }
  if (!snapshotFullTerm) {
    return 'Data laporan belum mencakup seluruh periode batch. Perbarui atau buat ulang laporan sebelum mengirim.';
  }
  if (!narrative.trim()) {
    return 'Laporan masih kosong. Isi narasi sebelum direview';
  }
  if (isDirty) {
    return 'Simpan perubahan terlebih dahulu sebelum mengirim.';
  }
  return null;
}

/**
 * Termly report card: status, narrative editor/preview, manual save (TR-10B),
 * AI generation (TR-10C), review/send (TR-10D), post-term evidence refresh
 * (TR-10E) and the single-level editor undo (TR-10F). The sent state is
 * terminal — no lifecycle control renders for it.
 */
export default function TermlyReportPanel({
  kidId,
  termId,
  termName,
  report,
  snapshotInvalid,
  tier,
  persistedTier,
  snapshotFullTerm,
  aggregatedAt,
  termEnded,
  generationOpen,
  generationOpensOn,
}: TermlyReportPanelProps) {
  const router = useRouter();
  const [hasReport, setHasReport] = useState(!!report);
  const [reportStatus, setReportStatus] = useState<TermlyReportStatus | null>(
    report?.reportStatus ?? null
  );
  const [isEdited, setIsEdited] = useState(report?.isEdited ?? false);
  const [sentAt, setSentAt] = useState<Date | null>(report?.sentAt ?? null);
  // What the DB holds right now — baseline for the dirty check.
  const [savedNarrative, setSavedNarrative] = useState(report?.narrative ?? '');
  const [narrative, setNarrative] = useState(report?.narrative ?? '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Locally adopted post-refresh snapshot — the loader can lag one render.
  const [localFullTerm, setLocalFullTerm] = useState<boolean | null>(null);
  const [localAggregatedAt, setLocalAggregatedAt] = useState<string | null>(
    null
  );
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [showRefreshConfirm, setShowRefreshConfirm] = useState(false);
  const [showUndoConfirm, setShowUndoConfirm] = useState(false);
  // Content before the latest regeneration — the single-level undo baseline.
  const [undoNarrative, setUndoNarrative] = useState<string | null>(null);
  const [tab, setTab] = useState(report ? 'preview' : 'editor');

  const generateBlock = blockedReason({
    tier,
    generationOpen,
    generationOpensOn,
  });

  const isSent = reportStatus === TERMLY_REPORT_STATUS.SENT;
  const isReviewed = reportStatus === TERMLY_REPORT_STATUS.REVIEWED;
  const isDirty = narrative !== savedNarrative;
  const isBusy =
    isGenerating || isSaving || isReviewing || isSending || isRefreshing;

  // Post-term controls read the live values, falling back to what a local
  // refresh adopted (the loader can lag behind the mutation).
  const effectiveFullTerm = localFullTerm ?? snapshotFullTerm;
  const effectiveAggregatedAt = localAggregatedAt ?? aggregatedAt;

  // The guards read the *saved* text — the server never sees unsaved edits.
  const reviewBlock = reviewBlockedReason({
    narrative: savedNarrative,
    snapshotInvalid,
    persistedTier,
    isEdited,
  });

  const sendBlock = sendBlockedReason({
    termEnded,
    isReviewed,
    snapshotInvalid,
    snapshotFullTerm,
    narrative: savedNarrative,
    isDirty,
  });

  // Regeneration protection (monthly precedence): unsaved edits, saved
  // manual edits and a completed review are all destroyed by a replacement.
  const regenNeedsConfirm = isDirty || (hasReport && (isEdited || isReviewed));

  // Undo restores the most recent baseline: the persisted content when there
  // are unsaved edits, otherwise the pre-regeneration content.
  const undoRestores = isDirty ? savedNarrative : undoNarrative;
  const canUndo = !isSent && undoRestores !== null;

  // A16: an unedited AI draft cannot be refreshed (TR-09D refuses it), so an
  // incomplete post-term snapshot points to regeneration instead. An edited
  // report always gets the refresh control (R-4 override, A17/A18).
  const showRegenerateBanner =
    hasReport && termEnded && !isSent && !isEdited && !effectiveFullTerm;
  // R-4: any unsent report after term end, regardless of completeness.
  const showRefresh = hasReport && termEnded && !isSent && isEdited;

  async function handleGenerate() {
    setShowRegenConfirm(false);
    // Keep what the editor showed for a single-step undo — including a typed
    // first draft that has no report row yet. An empty editor has nothing to
    // restore.
    const previousNarrative = narrative.trim() ? narrative : null;
    setIsGenerating(true);
    try {
      const result = await termlyReportAction.generateTermlyReport({
        kidId,
        termId,
      });
      if (result.success) {
        // Server persisted the draft — adopt it locally only on success.
        setHasReport(true);
        setUndoNarrative(previousNarrative);
        setNarrative(result.data.narrative ?? '');
        setSavedNarrative(result.data.narrative ?? '');
        setReportStatus(result.data.reportStatus);
        setIsEdited(result.data.isEdited);
        setSentAt(null);
        toast.success(result.message ?? 'Draft laporan berhasil dibuat');
        router.refresh();
      } else {
        toast.error(result.message ?? 'Gagal membuat draft');
      }
    } catch {
      toast.error('Terjadi kesalahan. Silahkan coba lagi');
    } finally {
      setIsGenerating(false);
    }
  }

  function handleRegenerateClick() {
    if (regenNeedsConfirm) {
      setShowRegenConfirm(true);
      return;
    }
    handleGenerate();
  }

  // Single-level undo: restore the last baseline as an unsaved edit. Saving
  // it persists; there is no deeper history and no server call.
  function handleUndo() {
    setShowUndoConfirm(false);
    if (undoRestores === null) return;
    setNarrative(undoRestores);
    setUndoNarrative(null);
    setTab('editor');
    toast.success('Perubahan dibatalkan. Simpan untuk menyimpan.');
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      const result = await termlyReportAction.saveTermlyReportNarrative({
        kidId,
        termId,
        narrative,
      });
      if (result.success) {
        // Server persisted the row — adopt it as the new baseline only now.
        setHasReport(true);
        setSavedNarrative(result.data.narrative ?? '');
        setReportStatus(result.data.reportStatus);
        setIsEdited(result.data.isEdited);
        setSentAt(result.data.sentAt);
        // The saved content is the new baseline — an old undo would silently
        // discard it.
        setUndoNarrative(null);
        // The action's message distinguishes a real save from a no-op.
        toast.success(result.message ?? 'Laporan berhasil disimpan');
        router.refresh();
      } else {
        toast.error(result.message ?? 'Gagal menyimpan laporan');
      }
    } catch {
      toast.error('Terjadi kesalahan. Silahkan coba lagi');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRefresh() {
    setShowRefreshConfirm(false);
    setIsRefreshing(true);
    try {
      const result = await termlyReportAction.refreshTermlyReportEvidence({
        kidId,
        termId,
      });
      if (result.success) {
        // The server kept the narrative and reset review; adopt its row. It
        // never writes the narrative, so the local editor text (including
        // unsaved edits) is left untouched.
        setReportStatus(result.data.reportStatus);
        setIsEdited(result.data.isEdited);
        // Refresh is post-term only, so its window is always the full term.
        setLocalFullTerm(true);
        setLocalAggregatedAt(result.data.aggregation.aggregatedAt);
        toast.success(
          result.message ?? 'Data pendukung laporan berhasil diperbarui'
        );
        router.refresh();
      } else {
        toast.error(result.message ?? 'Gagal memperbarui data pendukung');
      }
    } catch {
      toast.error('Terjadi kesalahan. Silahkan coba lagi');
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleReview() {
    setIsReviewing(true);
    try {
      const result = await termlyReportAction.reviewTermlyReport({
        kidId,
        termId,
      });
      if (result.success) {
        setReportStatus(result.data.reportStatus);
        toast.success(result.message ?? 'Laporan ditandai sudah direview');
        router.refresh();
      } else {
        toast.error(result.message ?? 'Gagal menandai laporan direview');
      }
    } catch {
      toast.error('Terjadi kesalahan. Silahkan coba lagi');
    } finally {
      setIsReviewing(false);
    }
  }

  async function handleSend() {
    setShowSendConfirm(false);
    setIsSending(true);
    try {
      const result = await termlyReportAction.sendTermlyReport({
        kidId,
        termId,
      });
      if (result.success) {
        // Terminal state: adopt the returned row, never a local guess. The
        // sent narrative replaces whatever was typed during the in-flight
        // send — the terminal preview must show what was actually sent.
        const sentNarrative = result.data.narrative ?? '';
        setNarrative(sentNarrative);
        setSavedNarrative(sentNarrative);
        setReportStatus(result.data.reportStatus);
        setIsEdited(result.data.isEdited);
        setSentAt(result.data.sentAt);
        toast.success(result.message ?? 'Laporan berhasil dikirim');
        router.refresh();
      } else {
        toast.error(result.message ?? 'Gagal mengirim laporan');
      }
    } catch {
      toast.error('Terjadi kesalahan. Silahkan coba lagi');
    } finally {
      setIsSending(false);
    }
  }

  function handleTabChange(value: unknown) {
    if (typeof value === 'string') setTab(value);
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Laporan Triwulanan · {termName}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {reportStatus && getStatusBadge(reportStatus)}
            {isEdited && !isSent && (
              <Badge variant="secondary">Diedit manual</Badge>
            )}
            {isSent && sentAt && (
              <span className="text-xs text-muted-foreground">
                Dikirim{' '}
                {Intl.DateTimeFormat('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }).format(sentAt)}
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {snapshotInvalid && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3">
              <p className="font-semibold">Ringkasan data tidak tersedia</p>
              <p className="text-sm text-muted-foreground">
                Data ringkasan laporan tidak valid. Buat ulang laporan untuk
                memperbaikinya.
              </p>
            </div>
          )}
          {!hasReport && !isSent && (
            <p className="text-sm text-muted-foreground">
              Belum ada laporan triwulanan untuk batch ini.
            </p>
          )}
          {isSent ? (
            // Terminal state: no editor, no save — the sent report is readable
            // only.
            <div className="rounded-xl border p-4">
              <NarrativePreview narrative={narrative} />
            </div>
          ) : (
            <>
              {/* A16: an unedited AI draft cannot be refreshed — regeneration
                  is the only path that keeps narrative and data coherent. */}
              {showRegenerateBanner && (
                <div className="rounded-lg border border-warning/30 bg-warning/10 p-3">
                  <p className="text-sm">
                    Batch sudah berakhir. Data laporan ini belum mencakup
                    seluruh periode batch. Buat ulang laporan sebelum dikirim.
                  </p>
                </div>
              )}
              <Tabs value={tab} onValueChange={handleTabChange}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <TabsList>
                    <TabsTrigger value="editor">
                      <HugeiconsIcon icon={NoteEditIcon} />
                      Editor
                    </TabsTrigger>
                    <TabsTrigger value="preview">
                      <HugeiconsIcon icon={ViewIcon} />
                      Pratinjau
                    </TabsTrigger>
                  </TabsList>
                  {/* Single-level undo of unsaved editor content (A12) —
                      restored into the editor, never sent to the server. */}
                  {canUndo && (
                    <Button
                      onClick={() => setShowUndoConfirm(true)}
                      disabled={isBusy}
                      variant="ghost"
                      size="sm"
                      className="max-sm:w-full"
                    >
                      <HugeiconsIcon icon={UndoIcon} />
                      Undo
                    </Button>
                  )}
                </div>
                <TabsContent value="editor">
                  <Textarea
                    value={narrative}
                    onChange={(e) => setNarrative(e.target.value)}
                    // Typing during an in-flight generate would be silently
                    // overwritten by the adopted draft on success.
                    readOnly={isGenerating}
                    className="min-h-70"
                    placeholder="Tulis laporan untuk orang tua di sini"
                  />
                </TabsContent>
                <TabsContent value="preview">
                  <div className="rounded-xl border p-4">
                    <NarrativePreview narrative={narrative} />
                  </div>
                </TabsContent>
              </Tabs>

              {/* Action cluster (§2.2): save (when dirty) → review, send pinned
                  right, generation below because it replaces the draft. */}
              <div className="flex flex-wrap items-center gap-2">
                {isDirty && (
                  <Button
                    onClick={handleSave}
                    disabled={isBusy || !narrative.trim()}
                    variant="secondary"
                    className="max-sm:w-full"
                  >
                    <HugeiconsIcon icon={FloppyDiskIcon} />
                    {isSaving ? 'Menyimpan...' : 'Simpan'}
                  </Button>
                )}
                {/* Review is shown only for a saved, clean, unsent draft —
                    while dirty, save is the only lifecycle action (A9b). */}
                {hasReport &&
                  !isDirty &&
                  (isReviewed ? (
                    <p className="text-sm text-muted-foreground">
                      Laporan sudah direview.
                    </p>
                  ) : (
                    <Button
                      onClick={handleReview}
                      disabled={isBusy || reviewBlock !== null}
                      variant="secondary"
                      className="max-sm:w-full"
                    >
                      <HugeiconsIcon icon={TickDouble03Icon} />
                      {isReviewing ? 'Menandai...' : 'Tandai Direview'}
                    </Button>
                  ))}
                {hasReport && (
                  <Button
                    className="ml-auto max-sm:ml-0 max-sm:w-full"
                    onClick={() => setShowSendConfirm(true)}
                    disabled={isBusy || sendBlock !== null}
                  >
                    <HugeiconsIcon icon={SendIcon} />
                    {isSending ? 'Mengirim...' : 'Kirim Laporan'}
                  </Button>
                )}
              </div>
              {/* One reason line per control, first failing guard only — the
                  dirty guard is last, so its save-first note appears only when
                  every earlier guard passes (§2.5 order). */}
              {hasReport && !isReviewed && reviewBlock && (
                <p className="text-xs text-muted-foreground">{reviewBlock}</p>
              )}
              {hasReport && sendBlock && (
                <p className="text-xs text-muted-foreground">{sendBlock}</p>
              )}

              {/* AI generation: disabled with its one reason before the D1
                window or in the manual tier (A4/A7). */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={handleRegenerateClick}
                  disabled={isBusy || generateBlock !== null}
                  variant="outline"
                  size="sm"
                  className="max-sm:w-full"
                >
                  <HugeiconsIcon icon={AiBrain01Icon} />
                  {isGenerating
                    ? 'Membuat draft...'
                    : hasReport
                      ? 'Regenerate'
                      : 'Buat Draft dengan AI'}
                </Button>
                {generateBlock && (
                  <p className="w-full text-xs text-muted-foreground">
                    {generateBlock}
                  </p>
                )}
              </div>

              {/* A17/A18: refresh any unsent edited report after term end
                  (R-4 override). */}
              {showRefresh && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      onClick={() => setShowRefreshConfirm(true)}
                      disabled={isBusy}
                      variant="outline"
                      size="sm"
                      className="max-sm:w-full"
                    >
                      <HugeiconsIcon icon={Refresh01Icon} />
                      {isRefreshing ? 'Memperbarui...' : 'Perbarui bukti'}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {effectiveFullTerm
                      ? `Data sudah mencakup seluruh periode batch${
                          effectiveAggregatedAt
                            ? ` · data per ${formatDate(effectiveAggregatedAt)}`
                            : ''
                        }.`
                      : 'Perbarui bukti untuk menghitung ulang ringkasan dari seluruh periode batch.'}
                  </p>
                </>
              )}
            </>
          )}
          {isSent && (
            <p className="text-xs text-muted-foreground">
              Laporan sudah dikirim dan tidak dapat diubah lagi.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Destructive confirmation before undo discards the current edits
          (§2.6, monthly copy). */}
      <ConfirmationDialog
        open={showUndoConfirm}
        onOpenChange={setShowUndoConfirm}
        title="Batalkan perubahan?"
        description={`Editor akan kembali ke konten terakhir yang ${isDirty ? 'tersimpan' : 'diganti oleh regenerate'}. Perubahan yang sedang Anda tulis akan hilang.`}
        confirmLabel="Ya, Batalkan Perubahan"
        onConfirm={handleUndo}
      />

      {/* Destructive confirmation before regeneration replaces saved content
          (dirty / edited / reviewed — monthly precedence). */}
      <ConfirmationDialog
        open={showRegenConfirm}
        onOpenChange={setShowRegenConfirm}
        title="Ganti laporan dengan draft AI baru?"
        description={
          isDirty
            ? 'Perubahan yang belum disimpan di editor akan hilang dan diganti sepenuhnya oleh draft AI baru.'
            : `Laporan yang tersimpan saat ini — termasuk ${
                isReviewed ? 'hasil review' : 'perubahan manual Anda'
              } — akan diganti sepenuhnya oleh draft AI baru dan statusnya kembali menjadi Draft.`
        }
        confirmLabel="Ya, Ganti Laporan"
        onConfirm={handleGenerate}
      />

      {/* Evidence refresh: narrative kept, review reset (D3, §2.6 copy). */}
      <ConfirmationDialog
        open={showRefreshConfirm}
        onOpenChange={setShowRefreshConfirm}
        title="Perbarui bukti laporan?"
        description="Ringkasan data akan dihitung ulang untuk seluruh periode batch. Narasi yang Anda tulis tetap dipertahankan, tetapi status laporan kembali menjadi Draft dan perlu direview ulang. Tanggal data akan diperbarui menjadi hari ini."
        confirmLabel="Ya, Perbarui Bukti"
        onConfirm={handleRefresh}
      />

      {/* Explicit confirmation before the terminal transition (monthly copy). */}
      <ConfirmationDialog
        open={showSendConfirm}
        onOpenChange={setShowSendConfirm}
        title="Kirim laporan ini?"
        description="Setelah ditandai terkirim, laporan tidak dapat diedit, diregenerate, atau dihapus lagi. Pastikan isi laporan dan ringkasan data sudah sesuai — laporan yang dikirim tidak dapat ditarik kembali."
        confirmLabel="Ya, Kirim Laporan"
        onConfirm={handleSend}
      />
    </>
  );
}
