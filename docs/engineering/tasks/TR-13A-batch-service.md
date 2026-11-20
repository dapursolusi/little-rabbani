# Task Packet — TR-13A Batch generation orchestration

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 13
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A server-side insert-only batch entry point exists: generating a termly report for a child that
already has a row is a *skip* (no provider call, no overwrite, no error), and a concurrent
duplicate request yields exactly one report.

## Scope

### In scope

- `src/features/report/kid/termly/services.ts` — `generateTermlyReportIfMissing({kidId, termId})`:
  - Same guards as TR-08 steps 1–6.
  - Existing row → `ReportAlreadyExistsError` **before** the provider call (cheap skip).
  - Insert-only persistence via `insertTermlyReportIfMissing` with narrative **and snapshot**
    (the repository requires the snapshot — it is not optional here).
  - Empty insert result (lost race) → `ReportAlreadyExistsError`.
- `src/features/report/kid/termly/actions.ts` — `generateTermlyReportForBatch` action: owner gate,
  `parseInput`, and the monthly batch convention — `ReportAlreadyExistsError` maps to
  `{ success: false, error: { type: 'conflict' } }` so the client treats it as skipped, not failed.
- Tests: skips when a row exists without calling the provider; lost race returns conflict;
  guards still apply (manual tier, zero DCRs, pre-open date); successful insert writes narrative +
  snapshot together.

### Explicitly out of scope

- Batch UI (TR-13B).
- Regeneration (TR-08).
- Server-side multi-child orchestration (the client orchestrates one request per child, same as
  monthly).

## Existing evidence and context

- Monthly batch: `generateMonthlyReportIfMissing` (`src/features/report/kid/monthly/services.ts:75`)
  and `generateMonthlyReportForBatch` (`kid/monthly/actions.ts:80`) — mirror exactly, plus the
  snapshot argument.
- Insert-only repository (accepted): `insertTermlyReportIfMissing` — revive-only upsert.
- Spec: §3.2 guard order; batch generation is insert-only (TR-00 §3).

## Acceptance criteria

- [ ] Existing report → conflict result; provider never called (asserted).
- [ ] Concurrent duplicate → exactly one row; the loser gets conflict.
- [ ] A successful batch insert persists narrative + snapshot in one write; `isEdited = false`.
- [ ] Every generation guard from TR-08 applies identically.
- [ ] Tests, typecheck, lint pass.

## Domain and data

- Insert-only: never overwrites a live row; revives a soft-deleted one (repository behavior).
- No lifecycle change beyond what creation implies (draft).

## Project constraints

- Actions parse-only; discriminated union; conflict convention identical to monthly.

## Required approvals and gates

| Gate | Required? | Owner | Evidence | Status |
| --- | --- | --- | --- | --- |
| Intent and scope | Yes | Human | This packet | approved (TR-00) |
| Domain/data | N/A | — | Approved (insert-only batch) | not_applicable |
| UX | N/A | — | No UI | not_applicable |
| Execution authorization | Yes | Agent | Plan | pending |
| Quality evidence | Yes | Agent | Tests | pending |
| Human acceptance | No | — | Exercised via TR-13B/TR-14 | not_applicable |

## Execution plan and stop conditions

- Dependencies: TR-08.
- Verification: `bunx vitest run tests/unit/features/report/termly tests/integration/report`,
  typecheck, lint.
- Stop and ask if: the snapshot argument cannot be built before the existence check without
  duplicating work (order: existence check → aggregate → AI → insert is acceptable; building
  evidence before the existence check is not).

## Completion

- Status:
- Delivery evidence:
- Human verification handoff: none beyond TR-13B.
- Working-memory update: batch service built; TR-13B executable.
- Next action: TR-13B.
