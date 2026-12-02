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

/**
 * Termly report card: status, narrative editor/preview, the manual save
 * (TR-10B) and the AI generation control (TR-10C). Later slices add
 * review/send (TR-10D), refresh (TR-10E) and undo (TR-10F) here.
 */
export default function TermlyReportPanel({
  kidId,
  termId,
  termName,
  report,
  snapshotInvalid,
  tier,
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
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [tab, setTab] = useState(report ? 'preview' : 'editor');

  const generateBlock = blockedReason({
    tier,
    generationOpen,
    generationOpensOn,
  });

  const isSent = reportStatus === TERMLY_REPORT_STATUS.SENT;
  const isReviewed = reportStatus === TERMLY_REPORT_STATUS.REVIEWED;
  const isDirty = narrative !== savedNarrative;
  const isBusy = isGenerating || isSaving;

  // Regeneration protection (monthly precedence): unsaved edits, saved
  // manual edits and a completed review are all destroyed by a replacement.
  const regenNeedsConfirm = isDirty || (hasReport && (isEdited || isReviewed));

  async function handleGenerate() {
    setShowRegenConfirm(false);
    setIsGenerating(true);
    try {
      const result = await termlyReportAction.generateTermlyReport({
        kidId,
        termId,
      });
      if (result.success) {
        // Server persisted the draft — adopt it locally only on success.
        setHasReport(true);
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
              <Tabs value={tab} onValueChange={handleTabChange}>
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

              {/* Save appears only while dirty; empty text cannot be saved.
                  Blocked while any mutation runs: a save landing during an
                  in-flight generate would be overwritten by the generation
                  upsert (it has no compare-and-set). */}
              {isDirty && (
                <div className="flex items-center gap-2">
                  <Button
                    onClick={handleSave}
                    disabled={isBusy || !narrative.trim()}
                    variant="secondary"
                    className="max-sm:w-full"
                  >
                    <HugeiconsIcon icon={FloppyDiskIcon} />
                    {isSaving ? 'Menyimpan...' : 'Simpan'}
                  </Button>
                </div>
              )}
              {isDirty && (
                <p className="text-xs text-muted-foreground">
                  Simpan perubahan terlebih dahulu untuk menandai laporan
                  direview atau mengirimnya.
                </p>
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
            </>
          )}
          {isSent && (
            <p className="text-xs text-muted-foreground">
              Laporan sudah dikirim dan tidak dapat diubah lagi.
            </p>
          )}
        </CardContent>
      </Card>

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
    </>
  );
}
