# Task Packet — TR-12A Term report overview read model

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 10
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A service that returns, for one term (optionally one class), every enrolled child with their
termly report situation: whether a report exists, its lifecycle and validated snapshot state, the
term-level generation window, and — for existing unsent reports — the exact send-blocking reason.
One read feeds the class list UI (TR-12B) and its summary counts. The overview **never invents a
tier or an eligibility claim for a child without a persisted report**: actual eligibility belongs
to the server generation guard (TR-08), which re-evaluates it from source data at generation time.

## Scope

### In scope

- `src/features/report/term/services.ts` — `getTermlyReportOverview({termId, classSessionId?})`
  (same location convention as `report/month/services.ts`):
  1. Validate input (`parseInput` with `termId` UUID, `classSessionId` UUID | `'all'` | `''`,
     mirroring monthly's `classOverviewSchema`).
  2. Term exists → else `AppError` "Batch tidak ditemukan".
  3. Enrollments for the term (and class) via `kidEnrollmentService.getKidsEnrollments` — the
     authorization scope, exactly like monthly.
  4. Window: `term.startDate → min(term.endDate, today)` (Asia/Jakarta), plus
     `generationWindowOpen = today >= generationOpensOn(term)` (TR-08 helper), `isTermEnded =
today > term.endDate`.
  5. **Bulk reads only — one enrollment query, one report query, one counts read:**
     - add `findManyByTerm({termId, kidIds})` to `src/features/report/kid/termly/repositories.ts`
       (mirror `findManyByTermMonth`), returning `kidId, reportStatus, isEdited, aggregation`;
     - add one window-generic bulk counts function to the DCR layer (e.g.
       `findObservationCountsByKidSessions({classSessionIds, startDate, endDate})`) issuing **two**
       aggregate queries total regardless of class count — DCR day count grouped by
       `classSessionId`, and observation count grouped by `kidId`. Do **not** loop one counts
       query per class session (the monthly overview's per-session loop is not a pattern to copy
       here), and never one query per child.
  6. Per child derive — exactly these facts, nothing speculative:
     - `reportStatus: TermlyReportStatus | null`, `isEdited: boolean`;
     - `snapshotInvalid: boolean` — `parseTermlyReportSnapshot` (TR-05A) refused; `false` when no
       report exists;
     - `snapshotComplete: boolean` — `snapshot.period.end === term.endDate`; `false` when absent
       or invalid;
     - `hasEvidence: boolean` — the child has ≥ 1 observation row in the window (what the
       overview can honestly say before generation);
     - `sendBlockedReason: string | null` — only for existing, non-sent reports, in the **TR-09C
       server guard precedence**: term not ended → not reviewed → invalid snapshot → snapshot not
       full-term. Sent reports get `null`.
     - For report-less children: **no tier field**. The list shows "Belum ada laporan" plus
       evidence/generation-window facts. Actual eligibility (percentage + volume gates) is
       determined by TR-08's guard, which re-reads source data — the overview does not duplicate
       that computation.
- Types in `src/features/report/types.ts` (alongside `ClassReportKid` — the established
  report-overview location): `TermlyOverviewKid`, `TermlyOverviewSummary`, `TermlyOverview`.
- Tests: summary counts derived from the same rows the list uses (cannot disagree); class filter;
  children with no enrollment excluded; `sendBlockedReason` precedence fixtures (one per guard,
  each producing its own message); invalid snapshot flagged; `snapshotComplete` false for an
  invalid snapshot; **query-count assertion** — the service issues one report read and one counts
  read regardless of child count and class count (mocked collaborators, call counts asserted);
  empty term returns empty lists plus the term-level flags.

### Explicitly out of scope

- Any UI (TR-12B).
- Batch generation (TR-13A).
- Persisting or projecting a tier for report-less children.
- Eligibility pre-computation per child (server generation guard owns it).

## Existing evidence and context

- Monthly read-model precedent: `getClassMonthlyReportOverview` (`src/features/report/month/services.ts`)
  — same shape, same one-bulk-report-query rule, summary derived from rows. Its per-class-session
  counts loop is deliberately **not** mirrored (correction 5).
- Existing bulk counts implementation to extend: `findObservationCountsByKid`
  (`src/features/daily-class-report/repositories/dcr.ts:46`) — currently one class session per
  call; the term overview needs the session-array variant described above.
- Report statuses: `TERMLY_REPORT_STATUS`; snapshot type `TermlyReportSnapshot`; parser
  `parseTermlyReportSnapshot` (TR-05A).
- Send guard source of truth: TR-09C (precedence mirrored from its numbered steps).
- Generation availability: `generationOpensOn(term)` (TR-08).
- Correction record: TR-00A correction 5 — the old `eligibleWithoutReport` summary was a
  misleading claim; it is replaced by a truthful metric.

## Acceptance criteria

- [ ] Returns every enrolled child of the term (and class filter when given) with
      `reportStatus | null`, `isEdited`, `snapshotInvalid`, `snapshotComplete`, `hasEvidence`, and
      `sendBlockedReason` for existing unsent reports.
- [ ] No per-child tier and no eligibility claim for report-less children.
- [ ] Summary: `totalKids`, `withReport`, `hasEvidenceWithoutReport`,
      `noEvidenceWithoutReport` — derived from the same rows the list uses; totals sum to
      `totalKids`.
- [ ] `sendBlockedReason` matches the TR-09C guard precedence exactly (term not ended → not
      reviewed → invalid snapshot → stale snapshot); sent reports have none.
- [ ] Bulk reads only: one enrollment read, one report read, one counts read (two SQL statements);
      asserted in tests.
- [ ] Tests, typecheck, lint pass.

## Domain and data

- The overview is authorization-scoped by the enrollment query (term/class), like monthly.
- It never writes; it never triggers generation.
- "Ready" is not exposed: whether generation will succeed is decided by TR-08 at call time
  (coverage percentage, volume floor, provider).

## Project constraints

- Validation at the boundary via `parseInput`; `'all'`/`''` mean "every class".
- No `any`; no `console.*`; follow repository conventions (`repositories.ts` flat file).

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                                                           | Status                  |
| ----------------------- | --------- | ----- | ------------------------------------------------------------------ | ----------------------- |
| Intent and scope        | Yes       | Human | This packet                                                        | approved (TR-00/TR-00A) |
| Domain/data             | N/A       | —     | No contract change; truthful-metric policy approved (correction 5) | not_applicable          |
| UX                      | N/A       | —     | No UI                                                              | not_applicable          |
| Execution authorization | Yes       | Agent | Plan                                                               | pending                 |
| Quality evidence        | Yes       | Agent | Tests incl. query counts                                           | pending                 |
| Human acceptance        | No        | —     | Exercised via TR-12B                                               | not_applicable          |

## Execution plan and stop conditions

- Dependencies: TR-08 (generation helper), TR-05A (snapshot parser).
- Verification: `bunx vitest run tests/unit/features/report tests/unit/features/report/termly`,
  typecheck, lint.
- Stop and ask if: an honest overview would require present-day or capture-percentage data beyond
  the two bulk aggregates — do not add queries; the overview may simply say less and let the
  workspace show the full picture.

## Completion

- Status: implementation complete (read model; no human UI step — exercised via TR-12B)
- Delivery evidence (2026-12-02): `getTermlyReportOverview` (`src/features/report/term/services.ts`) —
  input validation mirroring monthly; term flags (`generationWindowOpen`, `generationOpensOn`,
  `isTermEnded`); enrollment-scoped rows; **bulk reads only** — `findManyByTerm` (new,
  `kid/termly/repositories.ts`) + `getObservationCountsByKidSessions` (new repo/service, two
  aggregate SQL statements regardless of class count). Per-child facts: `reportStatus`,
  `isEdited`, `snapshotInvalid`, `snapshotComplete` (valid + full-term), `hasEvidence`, and
  `sendBlockedReason` built from the TR-09C guard error messages themselves (term not ended →
  not reviewed → invalid snapshot → stale snapshot; sent → null). No tier/eligibility claim.
  Summary `totalKids/withReport/hasEvidenceWithoutReport/noEvidenceWithoutReport` reduced from the
  same rows. Types in `src/features/report/types.ts` (`TermlyOverviewKid/Summary/Overview`).
  Tests: 18 in `tests/unit/features/report/term/overview.test.ts` — scoping, window clipping,
  query-count assertion (one report read, one counts read for 4 kids / 2 classes), summary/list
  agreement, snapshot flags, one fixture per send-guard step, sent → null, empty term. Full suite
  600/600, typecheck clean, prettier clean, lint 0 errors (pre-existing warnings only).
- Human verification handoff: none beyond TR-12B.
- Working-memory update: overview read model built; TR-12B executable.
- Next action: TR-12B.
