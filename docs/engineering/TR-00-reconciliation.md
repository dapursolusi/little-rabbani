# TR-00 — Termly Report Campaign Reconciliation Report

Date: 2026-11-20
Branch: `feat/term-report` at `f496887` (+ TR-00A planning-doc corrections)
Canonical specification: [`docs/specs/009-termly-report-v1.md`](../specs/009-termly-report-v1.md) rev. 2
Method: read-only inspection of source, schema, tests, git history and project docs. No source,
schema, migration or database changes were made.
TR-00A amendment (2026-11-20): §4 updated, §5 rewritten as the correction record (§5.1–§5.10).

## 1. Verification performed

| Check                       | Command / method                                                                                           | Result                                                                                                                                        |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Termly unit tests           | `bunx vitest run tests/unit/features/report/termly`                                                        | 3 files, 38 tests, all pass                                                                                                                   |
| Pre-existing failures claim | `bunx vitest run tests/unit/app/report/kid/page.test.tsx tests/unit/features/report/month/client.test.tsx` | 4 failures confirmed — stale link expectations (`/dashboard/report/kid/{id}?…` vs actual `/…/{id}/monthly?…`); unrelated to termly data layer |
| Migration presence          | `grep termly drizzle/*.sql`, `drizzle/meta/_journal.json`                                                  | **No termly migration** — schema synced via `db:push` only (expected per `docs/patterns/database.md`)                                         |
| Schema shape vs spec §7     | `src/db/schema/report.ts:101-165`                                                                          | Matches: enum, `aggregation jsonb NOT NULL`, 4 indexes, cascade FKs, audit triplet                                                            |
| Placeholder surfaces        | termly page/client, term page/client                                                                       | Two placeholders remain (`Laporan Term belum tersedia`, `This is Termly Kid Report Page`, stray link `…/kid/whatever/termly`)                 |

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
only. TR-00 initially folded a zod parse into TR-11B; **TR-00A §5.4 lifts it into TR-05A** — one
shared parser used by review, send, overview, workspace, guardian block and share.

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

Corrections applied by TR-00A are recorded in §8 and supersede items 3–6 above where they differ.

## 4. Slice mapping and decomposition rationale

| Proposed                                              | Decision                          | Reason                                                                                                                                  |
| ----------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| TR-02, TR-03, TR-05                                   | accepted; no packets              | Already implemented and verified; redoing would duplicate work                                                                          |
| TR-06                                                 | merged into TR-08                 | Classifier exists; only the policy value is missing                                                                                     |
| TR-05A                                                | added (TR-00A)                    | One shared runtime parser protects every snapshot consumer; the original per-component validation exposed the others                    |
| TR-09A–D, TR-10A–F, TR-11B, TR-12A/B, TR-13A/B, TR-14 | packets created                   | One cohesive operation each                                                                                                             |
| TR-11A                                                | merged into TR-10A/TR-10B         | A loader with no consumer has no observable behavior; splitting editor from loader would be a layer split, which the task forbids       |
| TR-10                                                 | split into TR-10A–TR-10F (TR-00A) | L-sized; split by user-facing operation (page/read-only, editor, generation, review/send, refresh, undo/terminal), not by file or layer |
| TR-09D kept separate                                  | yes                               | Separate operation with its own guards; preserves teacher narrative                                                                     |

## 5. TR-00A owner-review corrections (2026-11-20)

Task: TR-00A, gated documentation-only. Scope: this backlog, the affected packets, this report.
No application source, schema, migration or database changes. Method: the same evidence discipline
as TR-00 — each correction was checked against source before the packet was edited.

### 5.1 Correction 1 — Undo-send operation: **no such operation exists; none added**

Required action: inspect the actual monthly implementation; add TR-09E only if undo-send is a
distinct operation.

Evidence (read 2026-11-20):

| Claim checked                  | File                                                                       | Finding                                                                                                                               |
| ------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Undo exists monthly            | `src/features/report/kid/monthly/components/report-panel.tsx:81-99`        | `undoNarrative` client state; `undoRestores = isDirty ? savedNarrative : undoNarrative`; `canUndo = !isSent && undoRestores !== null` |
| Undo writes to server          | `report-panel.tsx:145-155` (`handleUndo`)                                  | No — it restores text into the editor: "Perubahan dibatalkan. Simpan untuk menyimpan."                                                |
| Sent → draft transition exists | `monthly/services.ts`, `monthly/repositories.ts`, `termly/repositories.ts` | No — every update refuses `reportStatus = sent` in SQL (`ne(reportStatus, SENT)`)                                                     |
| Undo-send action/route         | grep across `src/features/report/**`, `src/app/**/report/**`               | None                                                                                                                                  |
| Undo introduced as             | git log `f3aba13`, `0eeb16b`                                               | "undo unsaved edits from the editor header" — editor undo only                                                                        |

Outcome:

- Working-memory's "save/review/send/undo lifecycle" for monthly refers to the **editor undo**,
  and this report records that interpretation explicitly (D7). There is no discrepancy between
  working memory and the implementation once "undo" is read as editor undo.
- **No TR-09E is created.** The correction's own condition ("if it is a distinct operation") is
  false. Sent-report immutability is preserved (SQL-backed).
- The requirement is instead represented as **TR-10F** (undo behavior + sent terminal state),
  whose packet cites the same evidence and mirrors the tested monthly semantics
  (`tests/unit/features/report/kid/client.test.tsx:372-432`).
- TR-14's smoke test now includes undo (step 5) and asserts there is no undo-send.
- Escalation note: if the owner intended a _new_ undo-send capability (not monthly parity),
  that is a lifecycle/domain decision requiring contract, repository and error design — it is not
  silently dropped, it is explicitly not started.

### 5.2 Correction 2 — A1 and A2 closed

| Item                                 | Decision          | Effect                                                                                              |
| ------------------------------------ | ----------------- | --------------------------------------------------------------------------------------------------- |
| A1 manual first save from term start | **Approved** (D5) | Removed from pending decisions; TR-09A wording now cites D5; TR-10B uses the approved behavior      |
| A2 all nonzero co-occurrence pairs   | **Approved** (D6) | Removed from pending decisions; TR-11B gate is `not_applicable`; TR-10A and TR-11B render all pairs |

Only `MIN_PRESENT_OBSERVATIONS` remains a pending product decision (TR-01 measures, owner
approves, TR-08 applies).

### 5.3 Correction 3 — TR-10 split

`TR-10-workspace.md` (L) was deleted and replaced by six S/M packets, split by user-facing
operation, each independently executable after its backend and workspace prerequisite:

| Packet | Operation                                   | Depends on                     |
| ------ | ------------------------------------------- | ------------------------------ |
| TR-10A | Page, loader, read-only workspace           | TR-08, TR-05A, TR-04           |
| TR-10B | Narrative editor + manual save              | TR-10A, TR-09A                 |
| TR-10C | AI generation + regeneration UI             | TR-10A, TR-10B, TR-08          |
| TR-10D | Review + send UI (guard-precedence reasons) | TR-10A, TR-10B, TR-09B, TR-09C |
| TR-10E | Post-term evidence refresh UI               | TR-10A, TR-10D, TR-09D         |
| TR-10F | Undo behavior + sent terminal state         | TR-10B, TR-10C, TR-10D         |

Each packet carries objective, scope, exclusions, dependencies, acceptance criteria, tests, stop
conditions and human handoff. TR-11A's merge rationale is preserved (TR-10A is not a bare loader).

### 5.4 Correction 4 — TR-05A snapshot runtime validation

- New packet `TR-05A-snapshot-validation.md`: one `parseTermlyReportSnapshot` + `TermlySnapshotInvalidError`.
- Consumers and behavior: review refuses (TR-09B), send refuses before the period check (TR-09C),
  overview flags `snapshotInvalid` (TR-12A), workspace shows unavailable state (TR-10A), guardian
  block unavailable + share disabled (TR-11B).
- The TR-00 packet comment that validation lives in the guardian component is removed; TR-11B no
  longer parses.
- Dependency graph updated: TR-05A feeds TR-09B, TR-09C, TR-12A, TR-10A, TR-11B.

### 5.5 Correction 5 — TR-12A/TR-12B eligibility truthfulness

Removed claims the read model cannot support:

- `eligibleWithoutReport` → replaced by `hasEvidenceWithoutReport` / `noEvidenceWithoutReport`
  (facts from bulk counts), plus per-child `hasEvidence`.
- No tier for report-less children; actual eligibility is TR-08's server guard, which re-reads
  source data.
- `sendBlockedReason` now follows the real TR-09C precedence: term not ended → not reviewed →
  invalid snapshot → stale snapshot.
- Query shape: one enrollment read, one report read, one counts read (two `GROUP BY` statements
  covering all class sessions), replacing the monthly per-session counts loop; tests assert call
  counts.
- TR-12B tile labels updated to the truthful metrics; "siap dibuat" wording is forbidden in the UI.

### 5.6 Correction 6 — Batch outcome handling

- TR-13A defines four outcomes and the exact action-result mapping; a minimal approved contract
  extension adds `'insufficient'` to `ActionError` (the only place the mapping lives).
- Insufficient = `TermlyInsufficientCoverageError` | `NoDcrsError` | `TermlyGenerationNotOpenError`.
  TR-00B removed `FutureTermReportError` from this set: a not-started term also refuses manual
  save (TR-09A), so it is not manual-required and falls through to the failed path.
- TR-13B renders generated / skipped / manual required (with workspace link, no retry) / failed
  (retry); tests cover one fixture per outcome and assert manual ≠ failure.

### 5.7 Correction 7 — Guardian-facing share output

- **Mechanism found by inspection:** the established sharing pattern is clipboard copy
  (`navigator.clipboard.writeText` + sonner toast) in
  `src/features/daily-class-report/components/report.tsx:157`. There is **no monthly copy/share
  implementation** — so the "established monthly sharing mechanism" named in the correction does
  not exist as monthly-specific code; the project-wide mechanism is the daily report's clipboard
  copy. This is reported as a discrepancy, not silently substituted: the packet reuses the
  clipboard pattern and creates no portal or channel.
- TR-11B now produces share text containing: four-section narrative, quantitative block, as-of
  date, coverage numerator/denominator + caveat, attendance/mood/appetite/co-occurrence summaries.
  On-screen block and copied text share one formatter so numbers cannot diverge.
- TR-04 lists the share states and copy; TR-14 smoke step 6 verifies the clipboard text.

### 5.8 Correction 8 — TR-09D terminology and rules

- `isEdited = true` is defined as **teacher-authored or teacher-edited** narrative.
- Both qualify for evidence refresh (narrative preserved byte-for-byte); unedited AI drafts are
  refused with `TermlyRegenerateRequiredError` and routed to regeneration.
- The former owner question ("refresh only for manually created reports?") is removed; D3 + this
  definition settle it.

### 5.9 Correction 9 — Packet gates and dependencies

- Every packet now has a gate table with `approved` only where the owner actually approved
  (intent/scope via TR-00/TR-00A, A1/A2 via D5/D6, batch contract via D9, undo via D7).
- Backend-only slices (TR-05A, TR-07, TR-08, TR-09A–D, TR-12A, TR-13A) carry
  `Human acceptance: No / not_applicable` and are exercised through dependent UI slices or TR-14;
  they are not blocked by artificial smoke tests.
- All UI packets (TR-04, TR-10A–F, TR-11B, TR-12B, TR-13B) reference the TR-04 UX artifact
  (`docs/specs/termly-report-ux.md`) as their G3 gate.
- TR-10 sub-slices are S/M; the only L was removed.
- No packet depends on conversation history: each cites its source evidence, delta IDs and the
  backlog.
- Default remains one fresh agent session per slice.

### 5.10 Remaining state

- Pending human decisions: **one** — `MIN_PRESENT_OBSERVATIONS` (TR-01 measurement + owner
  approval; TR-08 completion blocked until then).
- Next dependency-ready slice: **TR-01**; then TR-04 (or parallel only under the
  one-foreground-workstream rule); then TR-07 → TR-05A → TR-08 → …

## 6. Deliverables

- `docs/engineering/SEQUENTIAL_BACKLOG.md` — campaign definition, deltas D1–D10, statuses, order,
  dependency graph, pending decisions.
- Task packets under `docs/engineering/tasks/` (TR-00A state): TR-01, TR-04, TR-05A, TR-07, TR-08,
  TR-09A–D, TR-10A–F, TR-11B, TR-12A/B, TR-13A/B, TR-14. `TR-10-workspace.md` was replaced by
  the six TR-10x packets.
- Spec appendix: "Rev. 3 decisions" note linking deltas D1–D4.
- `temp/working-memory.md` updated.

## 7. Repository integrity

TR-00 and TR-00A modified only documentation: the backlog, task packets, this report and working
memory. No application source, schema, migration or database state was changed. TR-00A performed
read-only source inspection (monthly undo, daily-report clipboard share, monthly batch client,
monthly overview service, monthly repositories/services/actions) to ground the corrections.

## 8. Next exact action

Execute **TR-01** (`docs/engineering/tasks/TR-01-observation-volume.md`) in a fresh session:
read-only measurement against the development database, producing
`docs/specs/termly-volume-analysis.md` and the proposed `MIN_PRESENT_OBSERVATIONS` value for owner
approval. TR-04 may run in parallel only under the project's one-foreground-workstream rule — by
default it follows TR-01.
