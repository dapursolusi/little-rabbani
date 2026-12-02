'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { ClassSession } from '@/features/class-session/types';
import { TermlyOverview, TermlyOverviewKid } from '@/features/report/types';
import { Term } from '@/features/term/types';
import { formatDate } from '@/utils/date';

import { EmptyState } from '@/components/empty-state';
import { getStatusBadge } from '@/components/get-status-badge';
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
function ChildItem({
  kid,
  termId,
}: {
  kid: TermlyOverviewKid;
  termId: string;
}) {
  const href = `/dashboard/report/kid/${kid.kidId}/termly?termId=${termId}`;
  // "Tulis manual" only points a report-less, evidence-less child at hand
  // writing; no row action promises AI generation.
  const actionLabel =
    !kid.reportStatus && !kid.hasEvidence ? 'Tulis manual' : 'Buka laporan';

  return (
    <Item variant="outline">
      <ItemContent>
        <ItemTitle>{kid.name}</ItemTitle>
        {kid.nickName && <ItemDescription>{kid.nickName}</ItemDescription>}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {kid.reportStatus ? (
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
      </ItemContent>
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

          {/* TR-13B: the batch generation card slots in here, below the tiles. */}

          <ItemGroup>
            {kids.map((kid) => (
              <ChildItem key={kid.kidId} kid={kid} termId={currentTermId} />
            ))}
          </ItemGroup>
        </div>
      )}
    </div>
  );
}
