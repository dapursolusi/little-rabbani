import {
  TERMLY_REPORT_STATUS,
  TermlyReportStatus,
} from '@/features/report/kid/termly/constants';

import { getStatusBadge } from '@/components/get-status-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import { NarrativePreview } from '../../../components/narrative-preview';

export interface TermlyInitialReport {
  id: string;
  narrative: string | null;
  reportStatus: TermlyReportStatus;
  isEdited: boolean;
  sentAt: Date | null;
}

interface TermlyReportPanelProps {
  termName: string;
  report: TermlyInitialReport | null;
  /** The persisted snapshot did not parse — render the unavailable state. */
  snapshotInvalid: boolean;
}

/**
 * Termly report card. Read-only in this slice (TR-10A): status, narrative
 * preview and the snapshot-unavailable state. Later slices add the editor
 * (TR-10B), generation (TR-10C), review/send (TR-10D), refresh (TR-10E) and
 * undo (TR-10F) here.
 */
export default function TermlyReportPanel({
  termName,
  report,
  snapshotInvalid,
}: TermlyReportPanelProps) {
  const isSent = report?.reportStatus === TERMLY_REPORT_STATUS.SENT;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Laporan Triwulanan · {termName}</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          {report && getStatusBadge(report.reportStatus)}
          {report?.isEdited && !isSent && (
            <Badge variant="secondary">Diedit manual</Badge>
          )}
          {isSent && report.sentAt && (
            <span className="text-xs text-muted-foreground">
              Dikirim{' '}
              {Intl.DateTimeFormat('id-ID', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              }).format(report.sentAt)}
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
        {report ? (
          <NarrativePreview narrative={report.narrative ?? ''} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Belum ada laporan triwulanan untuk batch ini.
          </p>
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
