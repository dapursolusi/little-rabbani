# Task Packet — TR-09B Review operation

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 7
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A teacher can mark a termly draft as reviewed. Review eligibility is decided from the
**persisted snapshot** (never a live recomputation), and an assisted-tier report is refused until
the teacher has edited it.

## Scope

### In scope

- `src/features/report/kid/termly/services.ts` — `markTermlyReportReviewed({kidId, termId})`:
  1. Load the row (`findTermlyReportRow`) → missing → `ReportNotFoundError`; sent →
     `ReportAlreadySentError`.
  2. Narrative non-empty → else `ReportEmptyError`.
  3. Parse the persisted snapshot with `parseTermlyReportSnapshot` (TR-05A) → invalid →
     `TermlySnapshotInvalidError` (no write).
  4. Read `snapshot.coverage.tier` (D4, persisted, never a live recomputation):
     - `assisted` and `!row.isEdited` → new `TermlyReviewRequiresEditError`
       ("Laporan ini perlu diedit guru terlebih dahulu sebelum direview").
     - `manual` → allowed (manual tier blocks AI generation only).
     - `full` → allowed.
  5. `updateTermlyReport` with `reportStatus: reviewed`, `reviewedAt: new Date()`.
- `src/lib/errors/business-error.ts` — add `TermlyReviewRequiresEditError`
  (`TermlySnapshotInvalidError` comes from TR-05A).
- `src/features/report/kid/termly/actions.ts` — `reviewTermlyReport` action (owner gate,
  `parseInput` with `{kidId, termId}` UUIDs, discriminated union).
- Tests: full tier reviews; assisted unedited refused; assisted edited reviews; manual reviews;
  missing narrative refused; sent refused; invalid snapshot refused; tier read comes from the row
  snapshot even when a live aggregation would differ (mock the aggregation service and assert it
  is not called).

### Explicitly out of scope

- Send (TR-09C), refresh (TR-09D), UI.
- Recomputing or refreshing the snapshot at review time (explicitly forbidden by D4).

## Existing evidence and context

- Repo: `findTermlyReportRow`, `updateTermlyReport` (sent-refusing) in
  `src/features/report/kid/termly/repositories.ts`.
- Snapshot carries `coverage.tier` — `src/features/report/kid/termly/types.ts:37-47`.
- Monthly analogue: `markMonthlyReportReviewed` (`src/features/report/kid/monthly/services.ts:144`)
  — same shape without tier logic.
- Spec: §3 (assisted tier review rule), §3.1 (review allowed when report exists, not sent).
  D4 in the backlog.

## Acceptance criteria

- [x] Review succeeds for `full` and `manual` tiers with a non-empty narrative.
- [x] `assisted` + `isEdited = false` is refused with the specific message; no write occurs.
- [x] `assisted` + `isEdited = true` succeeds.
- [x] Review never recomputes tier from current data (test asserts the aggregation collaborator is
      not invoked).
- [x] An invalid persisted snapshot is refused with `TermlySnapshotInvalidError`, no write.
- [x] Sent report refused; empty narrative refused; missing report refused.
- [x] Tests, typecheck, lint pass.

## Domain and data

- State transition: `draft → reviewed`, recorded with `reviewedAt`. No other field changes.
- Editing after review returns the report to draft (TR-09A, D3) — review is not sticky.

## Project constraints

- Actions parse-only; discriminated union; no `any`; no `console.*`.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                       | Status           |
| ----------------------- | --------- | ----- | ------------------------------ | ---------------- |
| Intent and scope        | Yes       | Human | This packet                    | approved (TR-00) |
| Domain/data             | N/A       | —     | Approved (spec §3, D4)         | not_applicable   |
| UX                      | N/A       | —     | No UI                          | not_applicable   |
| Execution authorization | Yes       | Agent | Plan                           | pending          |
| Quality evidence        | Yes       | Agent | Tests                          | pending          |
| Human acceptance        | No        | —     | Exercised via TR-10A–F / TR-14 | not_applicable   |

## Execution plan and stop conditions

- Dependencies: TR-09A (same service/action files), TR-05A (snapshot parser).
- Verification: `bunx vitest run tests/unit/features/report/termly`, typecheck, lint.
- Stop and ask if: the persisted `coverage.tier` is absent on legacy rows (none exist — new table);
  any rule would require recomputation at review time.

## Completion

- Status: complete (implementation + agent verification), 2026-11-23
- Delivery evidence: commit `1f3e823`. Files: `termly/services.ts` (`markTermlyReportReviewed`),
  `termly/actions.ts` (`reviewTermlyReport`), `business-error.ts`
  (`TermlyReviewRequiresEditError`; `ReportNotFoundError` internal message generalized to
  "Report not found"). Tests: `tests/integration/report/termly/review-lifecycle.test.ts`
  (11 tests). Verified: 106 termly tests green, `tsc --noEmit` clean, eslint 0 errors (2
  pre-existing complexity warnings in the same file). Full suite: 451 passed, 4 pre-existing
  failures out of campaign scope. Code review (standards + spec, parallel): one real finding
  (concurrent-send null path now throws `ReportAlreadySentError`), applied; nits applied.
- Human verification handoff: none beyond TR-10.
- Working-memory update: review built; TR-09C executable.
- Next action: TR-09C (send).
