'use client';

import {
  KID_APPETITE_LABELS,
  KID_APPETITE_VALUES,
  KID_ATTENDANCE_LABELS,
  KID_ATTENDANCE_VALUES,
  KID_MOOD_LABELS,
  KID_MOOD_VALUES,
} from '@/features/daily-class-report/constants';
import type { TermlyReportSnapshot } from '@/features/report/kid/termly/types';
import { formatDate } from '@/utils/date';
import { Copy01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export interface GuardianSection {
  label: string;
  value: string;
}

const NO_DATA = 'Belum ada data.';
const COVERAGE_LABEL = 'Cakupan observasi';
const COVERAGE_CAVEAT =
  'Dihitung dari hari laporan kelas yang tercatat, bukan seluruh hari batch.';

/** Rounded int, or null when the denominator is zero. */
function percentOf(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;

  return Math.round((numerator / denominator) * 100);
}

/** `Label count · Label count`, or null when every count is zero. */
function countList<T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
  counts: Record<T, number>
): string | null {
  const parts = values
    .filter((value) => counts[value] > 0)
    .map((value) => `${labels[value]} ${counts[value]}`);

  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * The one deterministic description of the persisted snapshot, shared by the
 * guardian block and the copied text so the on-screen and copied numbers
 * cannot diverge (TR-04 §3.1/§3.2). Only nonzero groups render counts; empty
 * groups render "Belum ada data." — runs have no empty meaning and are
 * omitted entirely when absent.
 */
export function guardianSummarySections(
  snapshot: TermlyReportSnapshot
): GuardianSection[] {
  const { coverage, attendance, mood, appetite, coOccurrence, patterns } =
    snapshot;

  const sections: GuardianSection[] = [
    {
      label: COVERAGE_LABEL,
      value: `${coverage.kidObservationDays}/${coverage.dcrOpportunityDays} hari laporan kelas tercatat (${coverage.capturePercent}%)`,
    },
  ];

  // Shares use the spec denominators: attendance over observation days,
  // mood/appetite over present days, co-occurrence over its own total.
  const attendanceList = countList(
    KID_ATTENDANCE_VALUES,
    KID_ATTENDANCE_LABELS,
    attendance
  );
  const presentShare = percentOf(
    coverage.presentDays,
    coverage.kidObservationDays
  );
  sections.push({
    label: 'Kehadiran',
    value: attendanceList
      ? `${attendanceList}${presentShare === null ? '' : ` (hadir pada ${presentShare}% hari)`}`
      : NO_DATA,
  });

  const moodList = countList(KID_MOOD_VALUES, KID_MOOD_LABELS, mood);
  sections.push({
    label: 'Perasaan',
    value: moodList
      ? `${moodList}${coverage.presentDays > 0 ? ` (dari ${coverage.presentDays} hari hadir)` : ''}`
      : NO_DATA,
  });

  const appetiteList = countList(
    KID_APPETITE_VALUES,
    KID_APPETITE_LABELS,
    appetite
  );
  sections.push({
    label: 'Nafsu makan',
    value: appetiteList
      ? `${appetiteList}${coverage.presentDays > 0 ? ` (dari ${coverage.presentDays} hari hadir)` : ''}`
      : NO_DATA,
  });

  // D6: every nonzero pair, no top-N truncation.
  const pairs = coOccurrence.pairs
    .map(
      (pair) =>
        `${KID_MOOD_LABELS[pair.mood]} + ${KID_APPETITE_LABELS[pair.appetite]} ${pair.count}`
    )
    .join(' · ');
  sections.push({
    label: 'Kombinasi perasaan & nafsu makan',
    value: pairs
      ? `${pairs} (dari ${coOccurrence.total} hari dengan keduanya)`
      : NO_DATA,
  });

  // R-5: runs as prose, never raw observation dates.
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
  if (runs.length > 0) {
    sections.push({ label: 'Rentetan', value: runs.join(' · ') });
  }

  return sections;
}

/**
 * The guardian-facing clipboard text (TR-04 §3.2, D10): the persisted
 * narrative plus the same sections the block renders. A projection of stored
 * data — it recomputes nothing and triggers no server call.
 */
export function buildGuardianSummaryText({
  kidName,
  narrative,
  snapshot,
}: {
  kidName: string;
  narrative: string;
  snapshot: TermlyReportSnapshot;
}): string {
  const { period, aggregatedAt } = snapshot;

  return [
    `Laporan Triwulanan · ${kidName}`,
    `${period.termName} · ${formatDate(period.start)} – ${formatDate(period.end)}`,
    `Data per ${formatDate(aggregatedAt)}`,
    '',
    narrative.trim(),
    '',
    'Ringkasan Data Perkembangan',
    ...guardianSummarySections(snapshot).map(
      (section) => `${section.label}: ${section.value}`
    ),
    'Catatan: dihitung dari hari laporan kelas yang tercatat, bukan seluruh hari batch.',
  ].join('\n');
}

interface GuardianSummaryProps {
  /** The persisted snapshot, already parsed by TR-05A — never live data. */
  snapshot: TermlyReportSnapshot;
  kidName: string;
  /** The persisted narrative; unsaved editor text is never shared. */
  narrative: string;
}

/** Guardian-facing quantitative block, visually separate from the narrative. */
export function GuardianSummary({
  snapshot,
  kidName,
  narrative,
}: GuardianSummaryProps) {
  const sections = guardianSummarySections(snapshot);

  async function handleShare() {
    try {
      await navigator.clipboard.writeText(
        buildGuardianSummaryText({ kidName, narrative, snapshot })
      );
      toast.success(`Laporan ${kidName} disalin ke clipboard.`);
    } catch {
      toast.error('Gagal menyalin. Silakan salin manual.');
    }
  }

  return (
    <Card className="bg-brand-mint">
      <CardHeader>
        <CardTitle>Ringkasan Data Perkembangan</CardTitle>
        <p className="text-xs text-muted-foreground">
          Untuk orang tua · Data per {formatDate(snapshot.aggregatedAt)}
        </p>
        <p className="text-xs text-muted-foreground">
          {snapshot.period.termName} · {formatDate(snapshot.period.start)} –{' '}
          {formatDate(snapshot.period.end)}
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        <dl className="space-y-2 text-sm">
          {sections.map((section) => (
            <div key={section.label}>
              <dt className="text-muted-foreground">{section.label}</dt>
              <dd className="break-words">{section.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">{COVERAGE_CAVEAT}</p>
        <p className="text-xs text-muted-foreground">
          Angka dari data yang tersimpan saat laporan dibuat.
        </p>
        <Button
          onClick={handleShare}
          variant="outline"
          size="sm"
          className="max-sm:w-full"
        >
          <HugeiconsIcon icon={Copy01Icon} data-icon="inline-start" />
          Salin untuk Orang Tua
        </Button>
      </CardContent>
    </Card>
  );
}

/** A15: invalid persisted snapshot — the block is replaced, share disabled. */
export function GuardianSummaryUnavailable() {
  return (
    <Card className="bg-brand-mint">
      <CardHeader>
        <CardTitle>Ringkasan data tidak tersedia</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Data ringkasan laporan tidak valid. Buat ulang laporan untuk
          memperbaikinya.
        </p>
        <Button variant="outline" size="sm" disabled className="max-sm:w-full">
          <HugeiconsIcon icon={Copy01Icon} data-icon="inline-start" />
          Salin untuk Orang Tua
        </Button>
      </CardContent>
    </Card>
  );
}
