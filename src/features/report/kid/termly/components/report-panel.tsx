'use client';

import { useState } from 'react';

import { useRouter } from 'next/navigation';

import {
  TERMLY_REPORT_STATUS,
  TermlyReportStatus,
} from '@/features/report/kid/termly/constants';
import {
  FloppyDiskIcon,
  NoteEditIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { toast } from 'sonner';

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
}

/**
 * Termly report card: status, narrative editor/preview and the manual save
 * (TR-10B). Later slices add generation (TR-10C), review/send (TR-10D),
 * refresh (TR-10E) and undo (TR-10F) here.
 */
export default function TermlyReportPanel({
  kidId,
  termId,
  termName,
  report,
  snapshotInvalid,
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
  const [isSaving, setIsSaving] = useState(false);
  const [tab, setTab] = useState(report ? 'preview' : 'editor');

  const isSent = reportStatus === TERMLY_REPORT_STATUS.SENT;
  const isDirty = narrative !== savedNarrative;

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

            {/* Save appears only while dirty; empty text cannot be saved. */}
            {isDirty && (
              <div className="flex items-center gap-2">
                <Button
                  onClick={handleSave}
                  disabled={isSaving || !narrative.trim()}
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
                Simpan perubahan terlebih dahulu untuk menandai laporan direview
                atau mengirimnya.
              </p>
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
  );
}
