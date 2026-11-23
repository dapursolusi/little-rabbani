# Spec: Termly Report V1 (Chunk A — contract, rev. 2)

Status: **contract approved** — schema shape (§7) approved and implemented in Chunk B
(2026-11-18); the branch migration is generated once in TR-14. The contract is amended by
Rev. 3 (D1–D4) and Rev. 4 (D5–D10). `MIN_PRESENT_OBSERVATIONS` was approved on
2026-11-20 as `10` (TR-01, provisional; revisit January 2027) — no owner decision is
pending. Execution source of truth:
[`docs/engineering/SEQUENTIAL_BACKLOG.md`](../engineering/SEQUENTIAL_BACKLOG.md).

Rev. 2 applies owner decisions: guardian-facing quantitative block, mood×appetite
co-occurrence, renamed capture coverage, dual eligibility gate, persisted
aggregation snapshot, generation in final month with send gated on term end,
four top-level narrative sections.

## 0. Evidence base

| What                     | Where                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Observation table        | `src/db/schema/daily.ts:72` (`dcr_observation`), migration `drizzle/0006_material_mentor.sql:16-33`                 |
| Attendance/mood/appetite | `src/features/daily-class-report/constants.ts:2-61`                                                                 |
| Present ⇒ mood+appetite  | DB CHECK `attendance_requirement_check` (`daily.ts:97-104`)                                                         |
| Monthly aggregation      | `src/features/report/month/services.ts:195` (`aggregateMonthlyKidReportData`), `src/utils/aggregate.ts:33`          |
| Monthly AI               | `src/features/report/kid/monthly/ai/{prompt,output.schema,generate,model}.ts`                                       |
| Monthly persistence      | `src/features/report/kid/monthly/repositories.ts`, `src/db/schema/report.ts:38`                                     |
| Monthly lifecycle        | `src/features/report/kid/monthly/services.ts:40-190`                                                                |
| Monthly eligibility      | `src/features/report/kid/monthly/services.ts:297-341`, `src/features/report/utils/eligibility.ts`                   |
| Route context            | `src/app/(auth)/dashboard/report/loaders/page-context.ts`, `src/features/report/components/term-class-selector.tsx` |
| Term window math         | `src/features/report/utils/eligibility.ts:146` (`monthWindowInTerm`)                                                |
| Actions/auth             | `src/features/report/kid/monthly/actions.ts:33` (`requireReportEditor`)                                             |
| Term / enrollment        | `src/db/schema/enrollment.ts:22,72`                                                                                 |
| Scaffolded routes        | `src/app/(auth)/dashboard/report/term/page.tsx`, `.../report/kid/[id]/termly/page.tsx`                              |

**Hard constraint found:** there is no school-calendar / holiday table in `src/`
(zero hits for `holiday|libur`). Expected school days cannot be derived
independently — a day is a recorded opportunity only if a `daily_class_report`
row exists for it. Every denominator below follows from that.

---

## 1. Narrative content contract (A1)

Progress summary for the guardian. Plain text, Indonesian, warm register.
**Four top-level sections**; school/home recommendations are subsections of the
fourth.

| Section (output key)     | Purpose                                      | Evidence allowed                                                                 | Must avoid                                                                               |
| ------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `overall`                | 2–4 sentence arc of the term for this child  | distributions, capture coverage, teacher notes                                   | scores, percentiles, "stages", age norms, diagnosis, certainty ("selalu"/"tidak pernah") |
| `progress`               | Concrete observed gains, as bullets          | dated teacher notes, dominant mood shifts, improved attendance/appetite patterns | claiming a skill was mastered; inferring ability from attendance alone                   |
| `needsAttention`         | Observed patterns worth watching, as bullets | recurring moods/appetite, frequent absence/excuse/sick                           | causal explanations, parenting blame, clinical or behavioral labels                      |
| `recommendations.school` | Practical classroom adjustments, as bullets  | the same observed patterns                                                       | generic curriculum advice unrelated to evidence                                          |
| `recommendations.home`   | Practical home suggestions, as bullets       | the same observed patterns                                                       | medical advice, feeding/sleep prescriptions, discipline instructions                     |

Rules the prompt enforces: evidence-only; distinguish observation from
interpretation; state when evidence is thin rather than filling; empty sections
and empty recommendation lists are omitted from the formatted narrative.
Quantitative context is **not** narrated as scores inside the report — it is a
separate deterministic block (§5).

Formatted text (`formatTermlyDraft`, app code) uses plain headings:

```
Ringkasan Perkembangan
…
Kemajuan dan Pencapaian
- …
Hal yang Perlu Diperhatikan
- …
Rekomendasi untuk Sekolah dan Rumah
Untuk Sekolah:
- …
Untuk Rumah:
- …
```

An empty recommendations subsection omits its label; both empty omits the
section heading. Mirrors `report/utils/format.ts:7`.

---

## 2. Term-level aggregation contract (A2)

Pure, deterministic, computed in app code
(`src/features/report/kid/termly/aggregation.ts`). Reuses
`observationAggregator` (`src/utils/aggregate.ts:33`) unchanged and adds
co-occurrence and capture coverage.

### 2.1 Window

```
start = term.startDate
end   = min(term.endDate, today)        // today = getLocalDateString(), Asia/Jakarta
```

If `today < term.startDate` the term has not started: no aggregation, no
generation. No clipping by enrollment date — `kid_enrollment` has no start date
(`enrollment.ts:72`), so partial enrollment is not representable (§8).

### 2.2 Base counts (one query)

`dcrService.getDcrsWithObservationsByKidAndMonth({kidId, termId, startDate, endDate})`
already returns every live DCR in the kid's **live-enrollment class** in any date
range, each with that kid's observations filtered (`repositories/dcr.ts:97`).
Reused as-is for the term window.

```
dcrOpportunityDays = dcrs.length                                   // recorded class-report days
kidObservationDays = dcrs.filter(d => d.observations.length > 0).length
presentDays        = observations where attendance === 'present'
```

### 2.3 Observation capture coverage (renamed)

```
capturePercent = round(kidObservationDays / dcrOpportunityDays * 100)   // 0 when no DCRs
```

- Name and label: **capture coverage / cakupan pencatatan observasi** — it
  measures recorded opportunities, not complete term coverage. The UI and the
  guardian block must show numerator/denominator and the caveat
  "dihitung dari hari laporan kelas yang tercatat", never a bare percentage.
- Absent / excused / sick days are recorded evidence: they count in
  `kidObservationDays` and in the attendance distribution, and are **excluded**
  from mood/appetite denominators. The DB CHECK guarantees
  `present ⇒ mood IS NOT NULL AND appetite IS NOT NULL` (`daily.ts:97`), and
  capture only renders mood/appetite when present
  (`daily-class-report/fields.ts:50-90`).

### 2.4 Distributions

`observationAggregator({observations})` → `attendance`, `mood`, `appetite`
counts over enum values. No weighting, no scores.

Mood and appetite are additionally reported as **recorded on present days**:

```
moodRecordedDays     = presentDays with mood / presentDays
appetiteRecordedDays = presentDays with appetite / presentDays
```

Both are structurally 100% today (DB CHECK). Kept in the DTO so the rule
survives future capture changes; documented as a limitation, not sold as a
quality metric.

### 2.5 Mood × appetite co-occurrence (new)

Deterministic counts only:

```
total = presentDays with BOTH mood and appetite recorded
pairs = every (mood, appetite) combination with count > 0,
        ordered by mood enum order then appetite enum order
        { mood, appetite, count }
```

- Denominator is `total`; counts sum to it.
- No expected counts, no chi-square, no correlation coefficient, no ranking by
  "significance". Sparse cells stay sparse and visible.
- The AI may mention a combination only as an observed repetition ("beberapa
  hari anak tampak senang dan makan banyak"), never as a correlation or cause.
  The prompt forbids inferential language.
- No minimum-support threshold is introduced here; thresholds come only from
  the volume gate in §3 and owner review of real distributions.

### 2.6 Recurring patterns (deterministic only)

```
dominantMood     = highest-count mood value, ties → null (no claim)
dominantAppetite = highest-count appetite value, ties → null
longestMoodRun   = longest run of the SAME mood over consecutive present
                   observation dates; reported only when length >= 3
longestAppetiteRun = same rule over appetite
```

Runs are exact-value repeats, not a "negative mood" judgement.

**Not in V1:** inferential statistics of any kind. ~60 samples with no control
baseline; a correlation number would be a claim the data cannot support.

### 2.7 Qualitative evidence

Every non-blank `notes` value as `{date, note}`, chronological, capped at 200
entries (a ~60-day term with daily notes fits; the cap only guards malformed
data). No keyword extraction, no sentiment scoring. Notes are evidence for the AI
and are **not** part of the guardian-facing block.

### 2.8 Class context

Distinct theme names (and sub-theme names) across the window, ordered by first
appearance — compact, from the same rows.

---

## 3. Data completeness & eligibility (A4)

Eligibility has **two independent gates**: capture percentage and absolute
observed volume. Generation evaluates both from live aggregated evidence and
persists the resulting tier inside the snapshot (§7.1); the tier is not a
lifecycle state. Review validates the snapshot and reads the persisted tier; it
does **not** recompute eligibility (D4).

```
capturePercent = §2.3
presentDays    = §2.2   // usable qualitative/quantitative evidence exists only on present days
```

| Gate result                                                     | Tier       | Behaviour                                                                                     |
| --------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------- |
| `capture ≥ 75` **and** `presentDays ≥ MIN_PRESENT_OBSERVATIONS` | `full`     | AI generation enabled; normal edit → review → send                                            |
| `capture ≥ 50` **and** `presentDays ≥ MIN_PRESENT_OBSERVATIONS` | `assisted` | AI generation enabled; draft flagged; **review refused server-side until `is_edited = true`** |
| otherwise (incl. zero observations)                             | `manual`   | AI generation refused; teacher writes narrative manually                                      |

Server-side edit-before-review for the assisted tier is approved (former §8
question 3): the review gate reads the persisted snapshot tier, with no
recomputation (D4).

`MIN_PRESENT_OBSERVATIONS` was **approved on 2026-11-20 as `10`** (TR-01;
[`termly-volume-analysis.md`](termly-volume-analysis.md)), applied in TR-08. It is a
provisional operational minimum — not a statistically calibrated threshold and not proof
of full-term evidence completeness — with a marked revisit in January 2027 after Batch II
2026 completes. `constants.ts` remains `null` until TR-08 applies it.

Thresholds live in `src/features/report/kid/termly/constants.ts`
(`TERMLY_COVERAGE = { FULL_MIN: 75, ASSISTED_MIN: 50 }`,
`MIN_PRESENT_OBSERVATIONS = 10` applied by TR-08).

### 3.1 Lifecycle timing (decision 6)

| Action     | Allowed when                                                             |
| ---------- | ------------------------------------------------------------------------ |
| Generate   | term started (`today >= term.startDate`) — **including the final month** |
| Regenerate | same as generate, and report not sent                                    |
| Review     | report exists, not sent                                                  |
| Send       | report reviewed **and** term ended (`today > term.endDate`)              |

Send guard: new `TermNotEndedError` ("Batch belum berakhir…"), server-side in
`markTermlyReportSent`, in addition to the reviewed guard. Generating during the
final month is expected; the UI should prompt regeneration after term end so the
snapshot includes the closing days (regeneration stays allowed until sent).

**Superseded by Rev. 3/Rev. 4:** D1 opens generation/regeneration on the later of
`term.startDate` and the first day of the month containing `term.endDate`; D2 adds the
full-term-snapshot requirement to Send; D5 keeps manual first save from `term.startDate`.
The table above is preserved as the original timing decision.

### 3.2 Guard order (generation)

1. Term exists and has started → else `FutureTermReportError` (new class).
2. Live enrollment for `(kidId, termId)` → else `KidNotEnrolledError`.
3. `dcrOpportunityDays > 0` → else `NoDcrsError({term:true})` (existing shape).
4. Tier `manual` → `TermlyInsufficientCoverageError` (new class).
5. Otherwise generate.

(TR-08 additionally inserts the D1 generation-window guard after step 1; manual save
skips the DCR/coverage guards per §3.2, and its timing is settled by D5.)

Manual save (`saveTermlyReportNarrative`) skips 3–4: a teacher may write a report
for a child with no observations (long absence). Intentional divergence from
monthly, where generation and manual save share one gate
(`kid/monthly/services.ts:96-142`).

### 3.3 Edge cases

- **No observations** → tier `manual`; UI shows "Belum ada observasi" plus the
  editor, not a dead end. Manual save still computes a zeroed snapshot.
- **Partial enrollment** (joined after term start): indistinguishable from
  absence; capture coverage under-reads. Documented limitation (§8).
- **Kid changed class mid-term**: reads use the live enrollment's class, so days
  in the old class are invisible (inherited from monthly). §8.
- **Term not started** → no reports; list shows empty state.
- **Term ended** → observations are immutable after the 7-day edit window
  (`src/utils/date.ts:23`); recomputed aggregation equals the sent snapshot in
  practice.
- **Final-month monthly page**: termly now exists, so the disabled
  "Laporan triwulanan belum tersedia" button
  (`monthly/components/client.tsx:186-199`) becomes a real link (Chunk D).

---

## 4. AI input/output contract (A3)

### 4.1 Input evidence DTO

```ts
// src/features/report/kid/termly/types.ts
export interface TermlyReportEvidence {
  child: { name: string; nickName: string | null };
  period: { termName: string; start: string; end: string; asOf: string };
  coverage: {
    dcrOpportunityDays: number;
    kidObservationDays: number;
    presentDays: number;
    capturePercent: number; // rounded int
    moodRecordedDays: number; // numerator, denominator = presentDays
    appetiteRecordedDays: number;
    tier: 'full' | 'assisted' | 'manual';
  };
  attendance: Record<KidAttendance, number>;
  mood: Record<KidMood, number>;
  appetite: Record<KidAppetite, number>;
  coOccurrence: {
    total: number; // present observations with both mood and appetite
    pairs: { mood: KidMood; appetite: KidAppetite; count: number }[]; // count > 0
  };
  patterns: {
    dominantMood: KidMood | null;
    dominantAppetite: KidAppetite | null;
    longestMoodRun: {
      value: KidMood;
      days: number;
      from: string;
      to: string;
    } | null;
    longestAppetiteRun: {
      value: KidAppetite;
      days: number;
      from: string;
      to: string;
    } | null;
  };
  notes: { date: string; note: string }[];
  themes: string[];
}
```

`child`/`period` reuse the monthly shapes (`month/services.ts:245-254`).

### 4.2 Output schema (four top-level sections)

```ts
// src/features/report/kid/termly/ai/output.schema.ts
export const termlyReportOutputSchema = z.object({
  overall: z.string(),
  progress: z.array(z.string()),
  needsAttention: z.array(z.string()),
  recommendations: z.object({
    school: z.array(z.string()),
    home: z.array(z.string()),
  }),
});
```

### 4.3 Prompt

Instructions constant in `termly/ai/prompt.ts`, same shape as
`monthly/ai/prompt.ts:1-13`, plus: no scores/percentiles/stages; no diagnosis;
no causal claim from sequence; describe co-occurrence only as observed
repetition, never correlation; omit sections without evidence; Indonesian for
guardians; practical school + home suggestions. User prompt is
`JSON.stringify(evidence)`; model `generateReportModel`, `maxRetries: 1`,
`totalMs: 90_000`, page `maxDuration = 120`. Prompt tuning deferred.

### 4.4 Future assessment extension point

Only this: `TermlyReportEvidence` is a named-section object, so a future
`assessment?: { … }` block plus an optional output section can be added without
reshaping the contract or the table. No assessment type, column, or UI in V1.

---

## 5. Guardian-facing quantitative context (decision 1)

The report the guardian sees is **narrative + deterministic quantitative block +
as-of date**, rendered from the persisted snapshot. It is never AI-generated and
never mixed into the narrative text.

The block contains:

1. Period — term name, start–end, "data per {aggregatedAt}".
2. Capture coverage — `kidObservationDays / dcrOpportunityDays` and percent,
   with the recorded-opportunities caveat; no implication of full term coverage.
3. Attendance distribution — counts per status and present share of observation
   days.
4. Mood distribution — counts (and share of present days).
5. Appetite distribution — counts (and share of present days).
6. Mood × appetite observed combinations — pair counts over `total`.
7. Long recurring mood/appetite stretches, when present (§2.6).

Teacher UI shows the **live** aggregation (computed at page load); the guardian
block shows the **snapshot**. The as-of label keeps the difference honest.
`notes` and raw dates of individual observations are not shown in the guardian
block.

---

## 6. Reuse map — monthly vs termly-specific

**Reused unchanged:** `resolveReportPageContext`; `TermAndClassSessionSelector`;
`SelectTermMessage`; `buildReportableMonths` (month display if needed);
`getKidEnrolledTerms`; `verifyKidEnrollment`;
`getDcrsWithObservationsByKidAndMonth`; `getObservationCountsByKid` (any date
range); `observationAggregator`; `getStatusBadge`; `requireReportEditor` shape;
`parseInput`/`handleActionError`; `EmptyState`; the in-memory-store test pattern
(`tests/helpers/monthly-report-store.ts`).

**Monthly-specific, do not copy:** month column + picker,
`termsOverlappingMonth`/`resolveTermForMonth`, final-month deferral
(`FinalMonthUsesTermlyReportError`), `monthWindowInTerm` clipping, monthly prompt
sections, `MonthlyReportOutput`.

**One small prep refactor:** move `generateReportModel` from
`kid/monthly/ai/model.ts` to `src/features/report/ai/model.ts`; monthly's import
updates (1 line).

---

## 7. Persistence — schema shape (approved; implemented in Chunk B)

One row per `(kid, term)`. Own enum so the monthly table is not coupled to a
second consumer. **Snapshot column added** (decision 5): the deterministic
aggregation used for generation, including the guardian block, so supporting
context cannot drift from the evidence behind a sent report.

```sql
CREATE TYPE "public"."termly_report_status" AS ENUM('draft', 'reviewed', 'sent');

CREATE TABLE "termly_kid_report" (
  "id"            uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kid_id"        uuid NOT NULL REFERENCES "public"."kid"("id")  ON DELETE cascade,
  "term_id"       uuid NOT NULL REFERENCES "public"."term"("id") ON DELETE cascade,
  "narrative"     text,
  "report_status" "termly_report_status" DEFAULT 'draft' NOT NULL,
  "is_edited"     boolean DEFAULT false NOT NULL,
  "aggregation"   jsonb NOT NULL,          -- aggregation snapshot (§7.1)
  "reviewed_at"   timestamp with time zone,
  "sent_at"       timestamp with time zone,
  "sent_by"       text REFERENCES "public"."user"("id") ON DELETE set null,
  "created_at"    timestamp DEFAULT now() NOT NULL,
  "updated_at"    timestamp DEFAULT now() NOT NULL,
  "deleted_at"    timestamp
);

CREATE INDEX        "tkr_kid_id_idx"  ON "termly_kid_report" ("kid_id");
CREATE INDEX        "tkr_term_id_idx" ON "termly_kid_report" ("term_id");
CREATE INDEX        "tkr_sent_by_idx" ON "termly_kid_report" ("sent_by");
CREATE UNIQUE INDEX "termly_kid_report_kid_term_uniq"
  ON "termly_kid_report" ("kid_id", "term_id");
```

Drizzle: new export in `src/db/schema/report.ts` (same file as
`monthlyKidReport`), array-style third arg, constants in `termly/constants.ts` →
schema imports `_VALUES`. Schema sync via `bun run db:push` during dev; the
single branch migration is generated once with `bun run db:generate` in the
final slice (per `docs/patterns/database.md`).

### 7.1 Snapshot contents & write rules

```ts
export interface TermlyReportSnapshot {
  version: 1;
  aggregatedAt: string; // ISO — shown as the guardian block's as-of date
  period: { termName: string; start: string; end: string };
  coverage: TermlyReportEvidence['coverage'];
  attendance: TermlyReportEvidence['attendance'];
  mood: TermlyReportEvidence['mood'];
  appetite: TermlyReportEvidence['appetite'];
  coOccurrence: TermlyReportEvidence['coOccurrence'];
  patterns: TermlyReportEvidence['patterns'];
  themes: string[];
  provenance: { dcrDays: number; observationDays: number; noteCount: number };
}
```

- Written by generation/regeneration, atomically with the narrative in the same
  upsert; regeneration replaces it.
- A manual first save (no prior generation) also writes a snapshot — the
  guardian block must exist for manual reports too. Zero-DCR aggregation is
  well-defined (0/0 → 0%, zero counts), so `NOT NULL` holds on every create path.
- Editing the narrative does **not** replace the snapshot: it records the
  evidence behind the draft, not the latest data. The as-of date communicates
  this.
- `notes` themselves are not duplicated into the snapshot — they stay in
  `dcr_observation`; only `provenance.noteCount` records that they were used.
- `tier` is stored inside `coverage` for audit; lifecycle remains
  `report_status`.

Repo contract copied from monthly (`repositories.ts:123-239`): conflict-safe
insert-if-missing (revive soft-deleted only), upsert regeneration with
`setWhere: ne(report_status, 'sent')`, updates refuse sent rows at SQL level.

### 7.2 Schema changes vs rev. 1

Only one column: `aggregation jsonb NOT NULL` on `termly_kid_report`. Nothing
else in the table changes; no existing table is altered; no backfill (new table).

---

## 8. Assumptions, limitations, unresolved decisions

**Assumptions / limitations**

1. "Recorded opportunity days" ≡ DCR days. No calendar exists; unrecorded class
   days are invisible. Capture coverage is not complete term coverage, by design.
2. Enrollment has no start/end date, so partial enrollment is treated as
   full-term.
3. Capture coverage is computed over the live enrollment's class only; a
   mid-term class move hides the earlier class's days (inherited from monthly).
4. Mood/appetite recorded coverage is structurally 100% on present rows (DB
   CHECK); only missing observation rows create gaps.
5. Co-occurrence is descriptive only. Sparse cells are expected (~60 days over
   24 combinations) and no inferential statistic is computed.
6. Snapshot is the authority for the guardian block; teacher UI shows live data.
   They can differ after post-generation observation edits (within the 7-day
   window) — the as-of date surfaces this.
7. `MIN_PRESENT_OBSERVATIONS = 10` (approved 2026-11-20, provisional; revisit Jan 2027)
   is applied in TR-08 together with the percentage gates.
8. Deleting a term cascades its termly reports (same as monthly).

**Owner questions — status**

| #      | Question                                                      | Status                                                                                                                                                                      |
| ------ | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Approve §7 table shape (now incl. `aggregation jsonb`)?       | **Resolved** — approved and implemented in Chunk B; migration generation deferred to TR-14.                                                                                 |
| 2      | Absolute volume floor value (`MIN_PRESENT_OBSERVATIONS`)?     | **Resolved 2026-11-20 — approved `10`** as a provisional operational minimum (not a calibrated threshold); applied in TR-08; revisit January 2027 after Batch II completes. |
| 3      | Assisted tier: enforce edit-before-review server-side?        | **Resolved — approved,** reading the persisted snapshot tier with no recomputation (D4).                                                                                    |
| 4 (A2) | Guardian block: all observed co-occurrence pairs, or a top-N? | **Resolved by D6** — every nonzero pair; no top-N.                                                                                                                          |
| 5 (A1) | Manual first save timing before the final month?              | **Resolved by D5** — allowed from `term.startDate`; only AI generation/regeneration is D1-gated.                                                                            |

---

## 9. Recommended implementation sequence (historical — superseded)

**Superseded.** The execution source of truth is
[`docs/engineering/SEQUENTIAL_BACKLOG.md`](../engineering/SEQUENTIAL_BACKLOG.md), which carries the
21-slice campaign (TR-01 … TR-14, including TR-05A and the TR-10A–TR-10F split). The chunk plan
below is preserved as the original decomposition.

- **Chunk B — data layer:** schema + migration (after approval), constants
  (incl. placeholder `MIN_PRESENT_OBSERVATIONS`), types, `aggregation.ts` +
  unit tests (capture-coverage denominators, absent-only days, in-progress term,
  zero observations, ties, co-occurrence totals), snapshot DTO + repositories,
  **plus the read-only volume distribution analysis** to propose the absolute
  floor.
- **Chunk C — AI + lifecycle:** prompt, output schema, format, service, actions
  (incl. `TermNotEndedError` send guard), unit + lifecycle integration tests
  (mirror `tests/integration/report/monthly-report-lifecycle.test.ts` with a
  termly store helper), shared model move.
- **Chunk D — kid page:** `getKidTermlyReportPage`, editor/panel/preview +
  guardian block rendered from the snapshot, enable the final-month link in
  `monthly/components/client.tsx:186-199`.
- **Chunk E — list page:** `features/report/term/services.ts` overview (reuse
  `getObservationCountsByKid`), list client with tiers + statuses + send-blocked
  state, batch generate (insert-only).
- **Chunk F:** human smoke test (generate in final month → edit → review →
  attempted send blocked → term end → send → regenerate guard), then reindex
  `codegraph` / `graphify` per `docs/patterns/graphify-codegraph.md`.

---

## 10. Chunk B — volume distribution analysis (read-only, 2026-11-18)

Measured against the dev Neon database. Present observation days per child per
term, computed from `dcr_observation` (attendance = `present`) joined to live
DCRs in the kid's live-enrollment class, window clipped to
`min(term.end_date, today)`.

| Metric                                        | Value                       |
| --------------------------------------------- | --------------------------- |
| Kid-terms examined                            | 9 (Batch I: 4, Batch II: 5) |
| Kid-terms with ≥ 1 present day                | 9                           |
| Present days — min / median / p75 / p90 / max | 1 / 6 / 7 / 9 / 9           |
| Recorded DCR days per term (opportunity days) | 4 (Batch I), 11 (Batch II)  |
| Total recorded opportunity days               | 71                          |

**Conclusion:** the dev data is an artifact of a partially backfilled term, not
a term's real observation rhythm — Batch I has only 4 recorded DCR days across a
three-month term, and the largest kid-term volume observed is 9 present days.
A floor calibrated on this would either be trivially satisfiable (≤ 4) or would
gate real children out once a full term of daily reports exists.

**Recommendation — provisional `MIN_PRESENT_OBSERVATIONS = 10`**, to be confirmed
by the owner after one complete term of daily reporting. It sits just above the
largest currently observed volume (9) and at roughly 1/6 of a ~60-day term, so
it is meaningless for a genuinely sparse term but trivially satisfied by a well
recorded one. Until the owner confirms, the constant stays `null` in
`src/features/report/kid/termly/constants.ts` and only the percentage gates
apply — the known gap stays visible rather than being papered over.

Chunk B implementation notes that diverge from or clarify this spec:

- `aggregateTermlyReport` takes structural inputs (`TermlyDcrInput`) and an
  injected `today`, so it is pure and unit-testable without the DB.
  `observationAggregator`'s parameter was widened to `AggregatableObservation`
  (`Pick<DcrObservationData, 'attendance' | 'mood' | 'appetite'>`) — same
  behaviour, structural acceptance.
- `kidObservationDays` counts days with an observation, not observation rows:
  identical in practice (`dcr_observation` is unique per `(dcr, kid)`) but the
  numerator can then never exceed `dcrOpportunityDays`.
- A not-yet-started term aggregates to zeros (not an error), so the manual
  first-save path can always build a valid snapshot; lifecycle guards refuse a
  not-started term before any write, as specified in §3.2.

## Rev. 3 decisions (owner, 2026-11-20 — TR-00 campaign reconciliation)

These override the text above where they differ. Campaign plan:
[`docs/engineering/SEQUENTIAL_BACKLOG.md`](../engineering/SEQUENTIAL_BACKLOG.md).

- **D1 — Generation window.** Generation/regeneration opens on the later of
  `term.startDate` and the first day of the calendar month containing
  `term.endDate` (Asia/Jakarta), with no upper bound. Supersedes §3.1's
  "Generate: term started".
- **D2 — Full-term snapshot before send.** Sending additionally requires
  `aggregation.period.end === term.endDate`. A preliminary final-month snapshot
  must be refreshed (manual reports, TR-09D) or regenerated (AI reports, TR-08)
  before sending.
- **D3 — Snapshot replacement invalidates review.** Regeneration and evidence
  refresh return the report to draft and clear `reviewedAt`. Evidence refresh
  preserves the teacher-authored narrative; regeneration replaces it.
- **D4 — Review reads the persisted snapshot.** Tier for the assisted-tier
  review gate comes from `aggregation.coverage.tier`, never a live recomputation.

## Rev. 4 decisions (owner review, 2026-11-20 — TR-00A corrections)

These override the text above where they differ. Correction record:
[`docs/engineering/TR-00-reconciliation.md`](../engineering/TR-00-reconciliation.md) §5.

- **D5 — Manual save from term start.** §8 question A1 remains as recorded but is
  approved: manual first save is allowed from `term.startDate`; only AI
  generation/regeneration is D1-gated.
- **D6 — All observed co-occurrence pairs.** §8 unresolved question 4 is
  resolved: the guardian block shows every nonzero mood × appetite pair; no
  top-N. Snapshot counts stay complete.
- **D7 — No undo-send.** Undo follows the actual monthly lifecycle: a
  single-level editor content restore before send. Sent reports are terminal;
  no sent → draft transition exists or is added.
- **D8 — Runtime snapshot validation.** One shared parser validates every
  persisted `aggregation` read (review, send, overview, workspace, guardian
  block/share). Invalid snapshots refuse lifecycle actions and render an
  explicit unavailable state — never a crash.
- **D9 — Four batch outcomes.** Batch generation distinguishes generated,
  skipped (already exists), manual creation required (insufficient data) and
  failed (real error); manual-required is not rendered as a failure.
- **D10 — Guardian share output.** The share output is the narrative + the
  persisted quantitative block + as-of date + coverage numerator/denominator
  with caveat, copied through the established clipboard mechanism (daily
  report); no new portal or channel.

`MIN_PRESENT_OBSERVATIONS = 10` was approved on 2026-11-20 (TR-01, provisional; revisit
January 2027 after Batch II completes) and is applied in TR-08. No owner decision remains
open.
