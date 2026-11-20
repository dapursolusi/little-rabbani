# TR-00 — Termly Report Campaign Reconciliation Report

Date: 2026-11-20
Branch: `feat/term-report` at `8abfc6d` (+ uncommitted planning docs from TR-00)
Canonical specification: [`docs/specs/009-termly-report-v1.md`](../specs/009-termly-report-v1.md) rev. 2
Method: read-only inspection of source, schema, tests, git history and project docs. No source,
schema, migration or database changes were made.

## 1. Verification performed

| Check | Command / method | Result |
| --- | --- | --- |
| Termly unit tests | `bunx vitest run tests/unit/features/report/termly` | 3 files, 38 tests, all pass |
| Pre-existing failures claim | `bunx vitest run tests/unit/app/report/kid/page.test.tsx tests/unit/features/report/month/client.test.tsx` | 4 failures confirmed — stale link expectations (`/dashboard/report/kid/{id}?…` vs actual `/…/{id}/monthly?…`); unrelated to termly data layer |
| Migration presence | `grep termly drizzle/*.sql`, `drizzle/meta/_journal.json` | **No termly migration** — schema synced via `db:push` only (expected per `docs/patterns/database.md`) |
| Schema shape vs spec §7 | `src/db/schema/report.ts:101-165` | Matches: enum, `aggregation jsonb NOT NULL`, 4 indexes, cascade FKs, audit triplet |
| Placeholder surfaces | termly page/client, term page/client | Two placeholders remain (`Laporan Term belum tersedia`, `This is Termly Kid Report Page`, stray link `…/kid/whatever/termly`) |

## 2. Classification of existing work

### TR-02 — Schema and migration → **accepted-existing** (migration deferred by convention)

Evidence:

- `src/db/schema/report.ts:101` `termlyKidReportEnum('termly_report_status')`.
- `src/db/schema/report.ts:106` `termlyKidReport` pgTable: `narrative`, `reportStatus`, `isEdited`,
  `aggregation` (`jsonb().$type<TermlyReportSnapshot>().notNull()`), `reviewedAt`, `sentAt`,
  `sentBy`, audit triplet, `deletedAt`.
- Indexes `tkr_kid_id_idx`, `tkr_term_id_idx`, `tkr_sent_by_idx`, unique
  `termly_kid_report_kid_term_uniq` — exactly spec §7.
- Constants ownership correct: schema imports `TERMLY_REPORT_STATUS_VALUES` from
  `src/features/report/kid/termly/constants.ts` (`docs/patterns/database.md` convention).
- Relations declared (`termlyKidReportRelations`).

Gap: no `bun run db:generate` migration file exists. This is not a defect — the project generates
one migration per feature branch at PR time (`docs/patterns/database.md`). Ownership moved to TR-14.

### TR-03 — Aggregation engine and tests → **accepted-existing**

Evidence (all verified against spec §2 and the approved deltas):

- `src/features/report/kid/termly/aggregation.ts`
  - `termWindow` (`:35`): start = term start, end = `min(term.endDate, today)`, null before start.
  - `eligibilityTier` (`:53`): percentage gates 75/50; volume gate disabled while
    `MIN_PRESENT_OBSERVATIONS === null`.
  - `capturePercentOf` (`:72`): `kidObservationDays / dcrOpportunityDays`, 0 when no DCRs.
  - `buildCoOccurrence` (`:86`): nonzero pairs only, enum-ordered, counts sum to `total`.
  - `dominantValue` (`:114`): tie → null.
  - `longestRun` (`:142`): same-value runs over present observation dates, ≥ 3 days, earliest on tie.
  - `aggregateTermlyReport` (`:212`): pure, injected `today`, per-day observation mapping,
    absent/excused/sick count in observation days but not present days, zero-safe not-started term.
  - `buildTermlyReportSnapshot` (`:318`): version 1, `aggregatedAt`, period, counts, patterns,
    themes, provenance; notes not duplicated.
- Tests: `tests/unit/features/report/termly/aggregation.test.ts` — 27 tests covering window
  clipping, capture coverage (including absent-only and zero-DCR), tier boundaries, distributions,
  dominant ties, co-occurrence ordering/total, runs (including absent-day non-interruption),
  notes/themes, snapshot shape.

No divergence from the approved contract found. `observationAggregator` widening to
`AggregatableObservation` is recorded in spec §10 and is behavior-preserving.

### TR-05 — Snapshot serialization and repository behavior → **accepted-existing, with one gap**

Evidence:

- `src/features/report/kid/termly/repositories.ts`
  - `findTermlyReportRow` (`:38`) — live rows only.
  - `insertTermlyReportIfMissing` (`:63`) — insert-only, revive soft-deleted only
    (`setWhere: isNotNull(deletedAt)`), mandatory snapshot.
  - `upsertTermlyReport` (`:109`) — narrative + snapshot together; refuses sent rows
    (`setWhere: ne(reportStatus, 'sent')`).
  - `updateTermlyReport` (`:157`) — narrative/lifecycle only; refuses sent rows in the write.
- Tests: `tests/unit/features/report/termly/repositories.test.ts` (6),
  `write-contract.test.ts` (5) — cover revive, immutability, snapshot atomicity, edits not
  replacing the snapshot. In-memory fake `tests/helpers/termly-report-store.ts` mirrors the SQL
  contract and documents the drift rule.

Gap: **no runtime validation of the persisted jsonb** on read. Drizzle `$type<>` is compile-time
only. This was not a rev. 2 requirement, but the TR-00 scope asked it to be checked; a zod parse
on the read path is folded into TR-11B (the sole consumer that renders snapshot content) rather
than adding a standalone slice.

### TR-06 — Eligibility classifier and policy → **partial**

Classifier implemented and tested (above). Policy incomplete by design:

- `MIN_PRESENT_OBSERVATIONS = null` (`constants.ts:37`) — volume gate disabled.
- Owner decided not to guess the value; TR-01 measures, owner approves, TR-08 applies.

No separate slice needed: the classifier exists; the policy value is TR-01 + TR-08 work.

### Everything else → **missing**

TR-04 (UX proposal), TR-07 (AI layer), TR-08/09A–D (lifecycle), TR-10 (workspace), TR-11B
(guardian block), TR-12A/B (overview/list), TR-13A/B (batch), TR-14 (integration):

- No termly `services.ts` or `actions.ts` exists (`src/features/report/kid/termly/` has only
  `aggregation.ts`, `constants.ts`, `repositories.ts`, `types.ts`, `components/client.tsx`).
- No termly AI modules.
- No termly pages beyond placeholders.
- Monthly final-month branch still renders a disabled button
  (`src/features/report/kid/monthly/components/client.tsx:186-199`).

### needs-rework

None found. No accepted implementation conflicts with the approved contract.

## 3. Discrepancies found

1. **Spec §3.1 vs owner decision D1.** Rev. 2 allowed generation from the first term day; the TR-00
   owner decision opens generation in the final calendar month. Packets and the backlog follow D1;
   a "Rev. 3 decisions" note is appended to the spec. No code depends on the old rule yet.
2. **Spec §3.1 send guard vs D2.** Spec required "reviewed + term ended"; owner adds the
   full-term-snapshot requirement. TR-09C implements the stricter rule.
3. **Assisted-tier review rule ambiguity.** Spec table says review is "refused server-side until
   `is_edited = true`"; the owner decision adds that review eligibility reads the persisted
   snapshot (D4). TR-09B implements both.
4. **Manual save timing not specified.** Spec §3.2 implies manual save shares lifecycle timing
   guards but skips DCR/coverage gates. A1 records: manual save allowed from term start (only AI
   generation is D1-gated). Owner may override.
5. **Spec §8 unresolved question 4 (co-occurrence display).** Still open. A2 records the default
   (all nonzero pairs) for TR-11B; owner may override.
6. **Snapshot read validation.** Drizzle `$type<>` provides no runtime guarantee; TR-11B adds the
   parse + fallback. Recorded, not a spec violation.
7. **Pre-existing failing tests** (`report/kid/page.test.tsx`, `report/month/client.test.tsx`)
   confirmed at branch HEAD. They predate the termly data layer and are explicitly out of the
   campaign scope (TR-14 only fixes regressions it introduces).

## 4. Slice mapping and decomposition rationale

| Proposed | Decision | Reason |
| --- | --- | --- |
| TR-02, TR-03, TR-05 | accepted; no packets | Already implemented and verified; redoing would duplicate work |
| TR-06 | merged into TR-08 | Classifier exists; only the policy value is missing |
| TR-09A–D, TR-10, TR-11B, TR-12A/B, TR-13A/B, TR-14 | packets created | One cohesive operation each |
| TR-11A | merged into TR-10 | A loader with no consumer has no observable behavior; splitting editor from loader would be a layer split, which the task forbids |
| TR-09D kept separate | yes | Separate operation with its own guards and its own user decision; not covered cleanly by regeneration (it preserves teacher narrative) |

TR-10 is the only L-sized packet; it carries an explicit split recommendation if the implementing
session finds two cohesion boundaries ("loader + read-only panel", "mutations wiring").

## 5. Deliverables

- `docs/engineering/SEQUENTIAL_BACKLOG.md` — campaign definition, deltas D1–D4, statuses, order,
  dependency graph, pending decisions.
- 14 task packets under `docs/engineering/tasks/`:
  TR-01, TR-04, TR-07, TR-08, TR-09A, TR-09B, TR-09C, TR-09D, TR-10, TR-11B, TR-12A, TR-12B,
  TR-13A, TR-13B, TR-14.
- Spec appendix: "Rev. 3 decisions" note linking the deltas.
- `temp/working-memory.md` updated.

## 6. Repository integrity

Only documentation was added/modified: the backlog, task packets, this report, the spec appendix
and working memory. No application source, schema, migration or database state was changed.
(Variables: the pre-existing uncommitted `docs/engineering/templates/SEQUENTIAL_BACKLOG_TEMPLATE.md`
change was present before TR-00 and was left untouched.)

## 7. Next exact action

Execute **TR-01** (`docs/engineering/tasks/TR-01-observation-volume.md`) in a fresh session:
read-only measurement against the development database, producing
`docs/specs/termly-volume-analysis.md` and the proposed `MIN_PRESENT_OBSERVATIONS` value for owner
approval. TR-04 may run in parallel only under the project's one-foreground-workstream rule — by
default it follows TR-01.
