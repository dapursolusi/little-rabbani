'use client';

import { useEffect, useRef, useState } from 'react';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { ClassSession } from '@/features/class-session/types';
import * as termlyReportAction from '@/features/report/kid/termly/actions';
import { TermlyOverview, TermlyOverviewKid } from '@/features/report/types';
import { Term } from '@/features/term/types';
import { formatDate } from '@/utils/date';
import {
  Alert01Icon,
  CheckmarkCircle01Icon,
  Loading03Icon,
  PencilEdit01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { toast } from 'sonner';

import { EmptyState } from '@/components/empty-state';
import { getStatusBadge } from '@/components/get-status-badge';
import { ConfirmDialog } from '@/components/sections/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@/components/ui/item';

import { cn } from '@/lib/utils';

import { TermAndClassSessionSelector } from '../../components/term-class-selector';

interface TermlyReportListClientProps {
  terms: Term[];
  currentTermId: string;
  classSessions: ClassSession[];
  currentClassSessionId: string;
  overview: TermlyOverview;
}

function SummaryStat({ label, value }: { label: string; value: number }) {
  return (
    <Card size="sm">
      <CardContent>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}

/**
 * The priority send-blocked reason the read model provides — never recomputed
 * here. Null for sent reports or when send would currently be allowed.
 */

// Batch-operation states — not persisted report lifecycle statuses. Four
// outcomes: a child that cannot be AI-generated is "manual", never "failed".
type BatchStatus =
  'waiting' | 'generating' | 'success' | 'skipped' | 'manual' | 'failed';

interface BatchEntry {
  status: BatchStatus;
  /** Safe, server-provided message (never a raw provider error). */
  message?: string;
}

function BatchBadge({ entry }: { entry: BatchEntry }) {
  if (entry.status === 'generating' || entry.status === 'waiting') {
    return (
      <Badge variant="secondary">
        <HugeiconsIcon
          icon={Loading03Icon}
          data-icon="inline-start"
          className={cn(entry.status === 'generating' && 'animate-spin')}
        />
        {entry.status === 'generating' ? 'Membuat...' : 'Menunggu'}
      </Badge>
    );
  }

  if (entry.status === 'success') {
    return (
      <Badge variant="outline" className="border-success/30 text-success">
        <HugeiconsIcon icon={CheckmarkCircle01Icon} data-icon="inline-start" />
        Dibuat
      </Badge>
    );
  }

  if (entry.status === 'skipped') {
    return (
      <Badge variant="secondary">
        <HugeiconsIcon icon={CheckmarkCircle01Icon} data-icon="inline-start" />
        Dilewati
      </Badge>
    );
  }

  if (entry.status === 'manual') {
    return (
      <Badge variant="outline" className="border-warning/30 text-warning">
        <HugeiconsIcon icon={PencilEdit01Icon} data-icon="inline-start" />
        Perlu dibuat manual
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="border-destructive/30 text-destructive">
      <HugeiconsIcon icon={Alert01Icon} data-icon="inline-start" />
      Gagal
    </Badge>
  );
}

function ChildItem({
  kid,
  termId,
  batchEntry,
  onRetry,
  retryDisabled,
}: {
  kid: TermlyOverviewKid;
  termId: string;
  batchEntry?: BatchEntry;
  onRetry?: () => void;
  retryDisabled?: boolean;
}) {
  const href = `/dashboard/report/kid/${kid.kidId}/termly?termId=${termId}`;
  // "Tulis manual" only points a report-less, evidence-less child at hand
  // writing; no row action promises AI generation. A manual-required batch
  // outcome has no report yet, so it also points at the workspace.
  const actionLabel =
    (!kid.reportStatus && !kid.hasEvidence) || batchEntry?.status === 'manual'
      ? 'Tulis manual'
      : 'Buka laporan';

  return (
    <Item variant="outline">
      <ItemContent>
        <ItemTitle>{kid.name}</ItemTitle>
        {kid.nickName && <ItemDescription>{kid.nickName}</ItemDescription>}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {batchEntry ? (
            <BatchBadge entry={batchEntry} />
          ) : kid.reportStatus ? (
            getStatusBadge(kid.reportStatus)
          ) : (
            <Badge variant="secondary">Belum ada laporan</Badge>
          )}
          {kid.isEdited && <Badge variant="secondary">Diedit manual</Badge>}
          {kid.snapshotInvalid && (
            <Badge
              variant="outline"
              className="border-destructive/30 text-destructive"
            >
              Data ringkasan tidak valid
            </Badge>
          )}
        </div>
        {kid.sendBlockedReason && (
          <ItemDescription className="pt-1">
            {kid.sendBlockedReason}
          </ItemDescription>
        )}
        {batchEntry?.status === 'skipped' && (
          <ItemDescription className="pt-1">Laporan sudah ada.</ItemDescription>
        )}
        {batchEntry?.status === 'manual' && batchEntry.message && (
          <ItemDescription className="pt-1 text-warning">
            {batchEntry.message}
          </ItemDescription>
        )}
        {batchEntry?.status === 'failed' && batchEntry.message && (
          <ItemDescription className="pt-1 text-destructive">
            {batchEntry.message}
          </ItemDescription>
        )}
      </ItemContent>
      {batchEntry?.status === 'success' || batchEntry?.status === 'skipped' ? (
        <ItemActions>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={href} />}
          >
            Buka laporan
          </Button>
        </ItemActions>
      ) : batchEntry?.status === 'manual' ? (
        <ItemActions>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={href} />}
          >
            Tulis manual
          </Button>
        </ItemActions>
      ) : batchEntry?.status === 'failed' ? (
        <ItemActions>
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={retryDisabled}
          >
            Coba lagi
          </Button>
        </ItemActions>
      ) : (
        <ItemActions>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={href} />}
          >
            {actionLabel}
          </Button>
        </ItemActions>
      )}
    </Item>
  );
}

export function TermlyReportListClient({
  terms,
  currentTermId,
  classSessions,
  currentClassSessionId,
  overview,
}: TermlyReportListClientProps) {
  const router = useRouter();
  const term = terms.find((t) => t.id === currentTermId);
  const { kids, summary } = overview;

  const [showBatchConfirm, setShowBatchConfirm] = useState(false);
  const [batchEntries, setBatchEntries] = useState<Record<string, BatchEntry>>(
    {}
  );
  // Batch state belongs to one term/class pair. A selection change must not
  // carry old successes (or failures) into a different scope.
  const batchScope = `${currentTermId}:${currentClassSessionId}`;
  const [batchState, setBatchState] = useState<{ scope: string }>({
    scope: batchScope,
  });
  // Null when idle; {current,total,name} while a batch runs.
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    name: string;
  } | null>(null);
  if (batchState.scope !== batchScope) {
    setBatchState({ scope: batchScope });
    setBatchEntries({});
    setShowBatchConfirm(false);
    setBatchProgress(null);
  }
  // A run started under a previous scope must stop writing into the new one.
  const batchScopeRef = useRef(batchScope);
  useEffect(() => {
    batchScopeRef.current = batchScope;
  }, [batchScope]);
  const isBatchRunning = batchProgress !== null;

  // Candidates are a composition heuristic, never an eligibility promise:
  // no report yet, some evidence, the window is open, and not already
  // produced by this run. The server revalidates every child.
  const candidates = kids.filter(
    (kid) =>
      !kid.reportStatus &&
      kid.hasEvidence &&
      overview.generationWindowOpen &&
      batchEntries[kid.kidId]?.status !== 'success'
  );

  const countStatus = (status: BatchStatus) =>
    Object.values(batchEntries).filter((entry) => entry.status === status)
      .length;
  const successCount = countStatus('success');
  const skippedCount = countStatus('skipped');
  const manualCount = countStatus('manual');
  const failedCount = countStatus('failed');
  const batchFinished =
    !isBatchRunning &&
    successCount + skippedCount + manualCount + failedCount > 0;

  const classLabel =
    classSessions.find((session) => session.id === currentClassSessionId)
      ?.name ?? 'Semua kelas';
  const periodLabel = `${classLabel}, ${term?.name ?? ''}`;

  // Sequential, client-orchestrated: one server request per child, each
  // awaited before the next. A failure is recorded and the run continues.
  async function runBatch(kidIds: string[]) {
    // Snapshot the scope this run belongs to; a selection change during the
    // run resets batch state, and stale results must not repopulate it.
    const runScope = batchScope;
    const inRunScope = () => batchScopeRef.current === runScope;
    const nameOf = (kidId: string) =>
      kids.find((kid) => kid.kidId === kidId)?.name ?? '';
    const runCounts = { success: 0, skipped: 0, manual: 0, failed: 0 };
    setBatchProgress({ current: 0, total: kidIds.length, name: '' });
    setBatchEntries((prev) => {
      const next = { ...prev };
      for (const kidId of kidIds) next[kidId] = { status: 'waiting' };
      return next;
    });

    for (const [index, kidId] of kidIds.entries()) {
      if (!inRunScope()) break;
      setBatchProgress({
        current: index + 1,
        total: kidIds.length,
        name: nameOf(kidId),
      });
      setBatchEntries((prev) => ({
        ...prev,
        [kidId]: { status: 'generating' },
      }));
      let outcome: BatchEntry;
      try {
        const result = await termlyReportAction.generateTermlyReportForBatch({
          kidId,
          termId: currentTermId,
        });
        if (!inRunScope()) break;
        outcome = result.success
          ? { status: 'success' }
          : result.error?.type === 'conflict'
            ? // Created concurrently or already persisted — not a failure.
              { status: 'skipped' }
            : result.error?.type === 'insufficient'
              ? // Cannot be AI-generated; the teacher can still write it by
                // hand. A retry would fail identically, so never offer one.
                { status: 'manual', message: result.message }
              : { status: 'failed', message: result.message };
      } catch {
        if (!inRunScope()) break;
        outcome = {
          status: 'failed',
          message: 'Terjadi kesalahan. Silahkan coba lagi',
        };
      }
      setBatchEntries((prev) => ({ ...prev, [kidId]: outcome }));
      switch (outcome.status) {
        case 'success':
          runCounts.success += 1;
          break;
        case 'skipped':
          runCounts.skipped += 1;
          break;
        case 'manual':
          runCounts.manual += 1;
          break;
        case 'failed':
          runCounts.failed += 1;
          break;
      }
    }

    if (!inRunScope()) return;
    setBatchProgress(null);
    // Persisted reports and readiness now come from the server.
    router.refresh();
    const summaryLine = `${runCounts.success} dibuat · ${runCounts.skipped} dilewati · ${runCounts.manual} perlu manual · ${runCounts.failed} gagal`;
    if (runCounts.success > 0 || runCounts.skipped > 0) {
      toast.success(`Pembuatan laporan massal selesai. ${summaryLine}`);
    } else {
      toast.error(`Tidak ada laporan yang berhasil dibuat. ${summaryLine}`);
    }
  }

  function handleConfirmBatch() {
    setShowBatchConfirm(false);
    if (candidates.length === 0) return;
    void runBatch(candidates.map((kid) => kid.kidId));
  }

  return (
    <div>
      <TermAndClassSessionSelector
        termProps={{
          terms,
          value: currentTermId,
        }}
        csProps={{
          classSessions,
          value: currentClassSessionId,
        }}
        router={router}
      />
      {kids.length === 0 ? (
        <EmptyState
          title="Belum ada anak di kelas ini"
          description="Tidak ada anak terdaftar pada batch dan sesi kelas yang dipilih."
        />
      ) : (
        <div className="flex flex-col gap-4 pt-4">
          <div className="flex flex-col gap-2">
            {term && (
              <p className="text-sm font-medium text-foreground">
                {term.name} · {formatDate(term.startDate)} –{' '}
                {formatDate(term.endDate)}
              </p>
            )}
            {overview.isTermEnded ? (
              <p className="rounded-lg border bg-muted p-3 text-sm text-muted-foreground">
                Batch sudah berakhir. Laporan yang dibuat sekarang mencakup
                seluruh periode batch.
              </p>
            ) : (
              !overview.generationWindowOpen && (
                <p className="rounded-lg border bg-muted p-3 text-sm text-muted-foreground">
                  Laporan AI dapat dibuat mulai{' '}
                  {formatDate(overview.generationOpensOn)}.
                </p>
              )
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryStat label="Total anak" value={summary.totalKids} />
            <SummaryStat label="Laporan ada" value={summary.withReport} />
            <SummaryStat
              label="Berdata tanpa laporan"
              value={summary.hasEvidenceWithoutReport}
            />
            <SummaryStat
              label="Tanpa data"
              value={summary.noEvidenceWithoutReport}
            />
          </div>

          {(isBatchRunning || batchFinished || candidates.length > 0) && (
            <Card size="sm">
              <CardContent className="flex flex-col gap-2">
                {isBatchRunning && batchProgress ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <HugeiconsIcon
                      icon={Loading03Icon}
                      className="size-4 animate-spin"
                    />
                    Membuat laporan {batchProgress.current} dari{' '}
                    {batchProgress.total}
                    {batchProgress.name ? ` · ${batchProgress.name}` : ''}
                  </div>
                ) : candidates.length > 0 ? (
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                    <Button
                      className="w-full sm:w-fit"
                      onClick={() => setShowBatchConfirm(true)}
                    >
                      Buat laporan tersisa ({candidates.length})
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      {summary.withReport} dilewati karena laporannya sudah ada
                      · {summary.noEvidenceWithoutReport} tanpa data perlu
                      ditulis manual.
                    </p>
                  </div>
                ) : null}

                {batchFinished && (
                  <p className="text-sm font-medium text-foreground">
                    Selesai: {successCount} dibuat · {skippedCount} dilewati ·{' '}
                    {manualCount} perlu manual · {failedCount} gagal.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          <ConfirmDialog
            open={showBatchConfirm}
            onOpenChange={setShowBatchConfirm}
            onConfirm={handleConfirmBatch}
            title="Buat laporan yang belum ada?"
            description={`AI akan membuat draft untuk ${candidates.length} anak yang belum punya laporan. Proses berjalan satu per satu; mengubah batch atau kelas akan menghentikan proses. ${summary.withReport} dilewati karena laporannya sudah ada · ${summary.noEvidenceWithoutReport} tanpa data perlu ditulis manual. ${periodLabel}.`}
            confirmText={`Ya, Buat ${candidates.length} Laporan`}
            cancelText="Batal"
            variant="default"
          />

          <ItemGroup>
            {kids.map((kid) => (
              <ChildItem
                key={kid.kidId}
                kid={kid}
                termId={currentTermId}
                batchEntry={batchEntries[kid.kidId]}
                onRetry={() => void runBatch([kid.kidId])}
                retryDisabled={isBatchRunning}
              />
            ))}
          </ItemGroup>
        </div>
      )}
    </div>
  );
}
