'use client';

import { useRouter } from 'next/navigation';

import {
  KID_APPETITE_LABELS,
  KID_APPETITE_VALUES,
  KID_ATTENDANCE_LABELS,
  KID_ATTENDANCE_VALUES,
  KID_MOOD_LABELS,
  KID_MOOD_VALUES,
} from '@/features/daily-class-report/constants';
import {
  TERMLY_ELIGIBILITY_TIER,
  TermlyEligibilityTier,
} from '@/features/report/kid/termly/constants';
import type { TermlyAggregation } from '@/features/report/kid/termly/types';
import type { TermlySnapshotParseResult } from '@/features/report/kid/termly/validation';
import { Term } from '@/features/term/types';
import { formatDate, getLocalDateString } from '@/utils/date';

import TermSelectorBase from '@/components/features/term/term-selector';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

import {
  GuardianSummary,
  GuardianSummaryUnavailable,
} from './guardian-summary';
import TermlyReportPanel, { TermlyInitialReport } from './report-panel';

/** Teacher-facing tier badges and explainers (TR-04 §1.2, A6/A7). */
const TIER_BADGES: Record<
  TermlyEligibilityTier,
  { label: string; className: string }
> = {
  [TERMLY_ELIGIBILITY_TIER.FULL]: {
    label: 'Data lengkap',
    className: 'bg-success/10 text-success',
  },
  [TERMLY_ELIGIBILITY_TIER.ASSISTED]: {
    label: 'Berbantuan',
    className: '',
  },
  [TERMLY_ELIGIBILITY_TIER.MANUAL]: { label: 'Manual', className: '' },
};

const TIER_MESSAGES: Partial<Record<TermlyEligibilityTier, string>> = {
  [TERMLY_ELIGIBILITY_TIER.ASSISTED]:
    'Draft AI tersedia, tetapi wajib disunting guru sebelum direview.',
  [TERMLY_ELIGIBILITY_TIER.MANUAL]:
    'Data observasi belum cukup untuk draft AI. Laporan ditulis manual.',
};

interface TermlyKidReportClientProps {
  kid: { id: string; name: string; nickName: string | null };
  selectedTerm: Term;
  /** The kid's enrolled terms — the only terms this page may select. */
  enrolledTerms: Term[];
  aggregation: TermlyAggregation;
  report: TermlyInitialReport | null;
  /** The persisted snapshot did not parse — render the unavailable state. */
  snapshotInvalid: boolean;
  /** Parsed snapshot — the review/send gates read it (D4/R-7, D2). */
  parsedSnapshot: TermlySnapshotParseResult | null;
  /** D1: date AI generation opens for this term. */
  generationOpensOn: string;
  isTermEnded: boolean;
}

function CountRow<T extends string>({
  label,
  values,
  labels,
  counts,
}: {
  label: string;
  values: readonly T[];
  labels: Record<T, string>;
  counts: Record<T, number>;
}) {
  const entries = values.filter((value) => counts[value] > 0);
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">{label} </span>
      {entries.length === 0
        ? 'Belum ada data.'
        : entries
            .map((value) => `${labels[value]} ${counts[value]}`)
            .join(' · ')}
    </p>
  );
}

/** Live aggregation (teacher-facing, spec §5): computed at page load. */
function LiveSummary({
  aggregation,
  termNotStarted,
}: {
  aggregation: TermlyAggregation;
  termNotStarted: boolean;
}) {
  const { coverage, coOccurrence, patterns, themes } = aggregation;
  const runs: string[] = [];
  if (patterns.longestMoodRun) {
    runs.push(
      `${KID_MOOD_LABELS[patterns.longestMoodRun.value]} ${patterns.longestMoodRun.days} hari berturut-turut`
    );
  }
  if (patterns.longestAppetiteRun) {
    runs.push(
      `${KID_APPETITE_LABELS[patterns.longestAppetiteRun.value]} ${patterns.longestAppetiteRun.days} hari berturut-turut`
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ringkasan Data Terkini</CardTitle>
        {!termNotStarted && (
          <p className="text-xs text-muted-foreground">
            Dihitung saat halaman dibuka ·{' '}
            {formatDate(aggregation.window.start)} –{' '}
            {formatDate(aggregation.window.end)}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {termNotStarted ? (
          <p className="text-sm text-muted-foreground">Batch belum dimulai.</p>
        ) : coverage.dcrOpportunityDays === 0 ? (
          <p className="text-sm text-muted-foreground">
            Belum ada observasi pada periode ini.
          </p>
        ) : (
          <>
            <p className="text-sm">
              <span className="text-muted-foreground">
                Cakupan pencatatan observasi{' '}
              </span>
              {`${coverage.kidObservationDays}/${coverage.dcrOpportunityDays} hari laporan kelas tercatat (${coverage.capturePercent}%)`}
            </p>
            <p className="text-xs text-muted-foreground">
              Dihitung dari hari laporan kelas yang tercatat, bukan seluruh hari
              batch.
            </p>
          </>
        )}
        <CountRow
          label="Kehadiran"
          values={KID_ATTENDANCE_VALUES}
          labels={KID_ATTENDANCE_LABELS}
          counts={aggregation.attendance}
        />
        <CountRow
          label="Perasaan"
          values={KID_MOOD_VALUES}
          labels={KID_MOOD_LABELS}
          counts={aggregation.mood}
        />
        <CountRow
          label="Nafsu makan"
          values={KID_APPETITE_VALUES}
          labels={KID_APPETITE_LABELS}
          counts={aggregation.appetite}
        />
        <p className="text-sm">
          <span className="text-muted-foreground">Kombinasi </span>
          {coOccurrence.pairs.length === 0
            ? 'Belum ada data.'
            : coOccurrence.pairs
                .map(
                  (pair) =>
                    `${KID_MOOD_LABELS[pair.mood]} + ${KID_APPETITE_LABELS[pair.appetite]} ${pair.count}`
                )
                .join(' · ')}
        </p>
        {runs.length > 0 && (
          <p className="text-sm">
            <span className="text-muted-foreground">Rentetan </span>
            {runs.join(' · ')}
          </p>
        )}
        <p className="text-sm">
          <span className="text-muted-foreground">Tema </span>
          {themes.length === 0 ? 'Belum ada data.' : themes.join(' · ')}
        </p>
      </CardContent>
    </Card>
  );
}

export function TermlyKidReportClient({
  kid: kidInfo,
  selectedTerm,
  enrolledTerms,
  aggregation,
  report,
  snapshotInvalid,
  parsedSnapshot,
  generationOpensOn,
  isTermEnded,
}: TermlyKidReportClientProps) {
  const router = useRouter();
  const tier = aggregation.coverage.tier;
  const today = getLocalDateString();
  const generationOpen = today >= generationOpensOn;
  const termNotStarted = today < selectedTerm.startDate;

  return (
    <div className="mx-auto max-w-300">
      {/* Kid info & batch selector */}
      <div className="flex items-center justify-around gap-4 min-w-full w-full p-4 border-2 rounded-xl">
        <Avatar size="lg">
          <AvatarFallback>{kidInfo.name.charAt(0)}</AvatarFallback>
        </Avatar>
        <div />
        {`(${kidInfo.nickName}) ${kidInfo.name}`}
        <TermSelectorBase
          terms={enrolledTerms}
          value={selectedTerm.id}
          disabled={enrolledTerms.length < 2}
          onValueChange={(termId) => router.push(`?termId=${termId}`)}
        />
      </div>

      <div className="my-2 grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-2">
          {/* Tier line: live badge + explainer (R-7). */}
          <div className="flex flex-wrap items-center gap-2 p-4 border-2 rounded-xl">
            <Badge variant="outline" className={TIER_BADGES[tier].className}>
              {TIER_BADGES[tier].label}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Tingkat data saat ini
            </span>
            {TIER_MESSAGES[tier] && (
              <p className="w-full text-sm text-muted-foreground">
                {TIER_MESSAGES[tier]}
              </p>
            )}
            {isTermEnded && (
              <p className="w-full text-xs text-muted-foreground">
                Batch sudah berakhir. Laporan yang dibuat sekarang mencakup
                seluruh periode batch.
              </p>
            )}
          </div>

          <TermlyReportPanel
            kidId={kidInfo.id}
            termId={selectedTerm.id}
            termName={selectedTerm.name}
            report={report}
            snapshotInvalid={snapshotInvalid}
            persistedTier={
              parsedSnapshot?.ok ? parsedSnapshot.snapshot.coverage.tier : null
            }
            snapshotFullTerm={
              parsedSnapshot?.ok === true &&
              parsedSnapshot.snapshot.period.end === selectedTerm.endDate
            }
            aggregatedAt={
              parsedSnapshot?.ok ? parsedSnapshot.snapshot.aggregatedAt : null
            }
            termEnded={isTermEnded}
            tier={tier}
            generationOpen={generationOpen}
            generationOpensOn={generationOpensOn}
          />
        </div>

        <aside className="space-y-4">
          <LiveSummary
            aggregation={aggregation}
            termNotStarted={termNotStarted}
          />
          {/* Guardian block: persisted snapshot only (TR-04 §3.1). No report →
              absent; invalid snapshot → A15 unavailable card, share disabled. */}
          {report &&
            (snapshotInvalid ? (
              <GuardianSummaryUnavailable />
            ) : (
              parsedSnapshot?.ok && (
                <GuardianSummary
                  snapshot={parsedSnapshot.snapshot}
                  kidName={
                    kidInfo.nickName
                      ? `${kidInfo.name} (${kidInfo.nickName})`
                      : kidInfo.name
                  }
                  narrative={report.narrative ?? ''}
                />
              )
            ))}
        </aside>
      </div>
    </div>
  );
}
