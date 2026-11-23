# Task Packet — TR-09A Manual report creation and narrative persistence

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 6
- Size: M
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A teacher can write a termly narrative by hand for a child with no usable AI evidence (long
absence, no DCRs, manual tier) and save it. The first save creates the row **with a snapshot**
(zeroed aggregation is well-defined), flags `isEdited`, and later edits persist the narrative
without replacing the snapshot. A later AI regeneration (TR-08) still works on that row.

## Scope

### In scope

- `src/features/report/kid/termly/services.ts` — `saveTermlyReportNarrative({kidId, termId,
narrative})`:
  - Term exists and has started → else `FutureTermReportError`. **D5 (approved):** manual save is
    allowed from term start and is not gated by D1 — only AI generation is. No owner override is
    pending.
  - No row yet → aggregate (zero-safe), build snapshot, `upsertTermlyReport` with `isEdited: true`.
  - Existing row: sent → `ReportAlreadySentError`; unchanged narrative → return existing (no-op,
    must not flag edits or invalidate review); changed → `updateTermlyReport` with narrative,
    `isEdited: true`, `reportStatus: draft`, `reviewedAt: null` (D3).
- `src/features/report/kid/termly/actions.ts` — `saveTermlyReportNarrative` action: owner gate,
  `parseInput` with a non-empty narrative schema, discriminated union result.
- Tests: new row created with snapshot + `isEdited`; unchanged content is a no-op; edit
  invalidates review; sent row refused; existing snapshot preserved on narrative edit (org repo test
  already asserts the SQL path — the service test asserts it is not passed).

### Explicitly out of scope

- Review (TR-09B), send (TR-09C), evidence refresh (TR-09D).
- UI.
- Changing the repo contract.

## Existing evidence and context

- Write contract tests (accepted): `tests/unit/features/report/termly/write-contract.test.ts`
  — every create path persists a snapshot; edits do not replace it.
- Monthly analogue: `saveMonthlyReportNarrative` (`src/features/report/kid/monthly/services.ts:96`)
  — same no-op and review-invalidation pattern; termly adds the mandatory snapshot.
- Spec: §3.2 ("Manual save skips 3–4"), §7.1 (manual first save writes a snapshot).

## Acceptance criteria

- [x] Manual first save with zero DCRs/observations succeeds and persists a snapshot whose
      coverage is all zeros and `capturePercent = 0`.
- [x] Manual first save on an existing draft replaces the narrative, keeps the stored snapshot,
      sets `isEdited = true`, returns to draft, clears `reviewedAt`.
- [x] Saving identical content performs no write and does not flag `isEdited`.
- [x] Sent report refused server-side with the standard message.
- [x] Not-started term refused with `FutureTermReportError`.
- [x] Tests pass; typecheck, lint pass.

## Domain and data

- The snapshot records the evidence behind the draft; narrative edits never refresh it (as-of
  honesty). TR-09D exists precisely to refresh it deliberately.
- Manual tier only blocks AI generation; teacher-authored reporting is always allowed.

## Project constraints

- Actions parse-only; discriminated union with `as const`.
- No `any`, no `console.*`.

## Required approvals and gates

| Gate                         | Required? | Owner | Evidence                       | Status           |
| ---------------------------- | --------- | ----- | ------------------------------ | ---------------- |
| Intent and scope             | Yes       | Human | This packet                    | approved (TR-00) |
| Existing-state investigation | Yes       | Agent | Code cited                     | passed           |
| UX                           | N/A       | —     | No UI                          | not_applicable   |
| Domain/data                  | N/A       | —     | Approved (spec §3.2, §7.1)     | not_applicable   |
| Execution authorization      | Yes       | Agent | Plan                           | passed           |
| Quality evidence             | Yes       | Agent | Tests                          | passed           |
| Human acceptance             | No        | —     | Exercised via TR-10A–F / TR-14 | not_applicable   |

## Execution plan and stop conditions

- Dependencies: TR-08 (same `services.ts` / `actions.ts`; avoids concurrent edits to one file).
- Verification: `bunx vitest run tests/unit/features/report/termly`, typecheck, lint.
- Stop and ask if: saving an unchanged narrative must still invalidate a review (contract says no).
  Manual-save timing is settled by D5.

## Completion

- Status: complete 2026-11-23
- Delivery evidence: `saveTermlyReportNarrative` service + action (commit f7e3f37);
  `tests/integration/report/termly/manual-save-lifecycle.test.ts` (10 tests). 95 termly tests pass,
  typecheck/prettier clean, lint 0 errors. Review fix: no-op message uses an explicit `changed`
  flag (a persisted `isEdited` cannot signal it); edit path now enforces live enrollment (§3.2
  step 2 retained).
- Human verification handoff: none beyond TR-10's smoke test.
- Working-memory update: manual path built; TR-09B/TR-09D executable.
- Next action: TR-09B.
