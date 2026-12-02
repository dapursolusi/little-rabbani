# Task Packet — TR-13A Batch generation orchestration

## Classification

- Project: Little Rabbani
- Type: `feature_slice`
- Mode: `autonomous`
- Priority: 19
- Size: S
- Cost ceiling: one implementation pass, one correction cycle
- Branch / worktree: `feat/term-report`

## Outcome

A server-side insert-only batch entry point exists, and its result contract distinguishes four
outcomes so the client can render each truthfully:

| Outcome             | Meaning                                                                                                                                                                                   | Action result                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **generated**       | A new report was created                                                                                                                                                                  | `success: true`                                                    |
| **skipped**         | A report already exists (including a concurrent winner); nothing was overwritten                                                                                                          | `success: false`, `error.type: 'conflict'`                         |
| **manual required** | AI generation is not possible for this child because the evidence is insufficient (manual tier, no DCRs, generation window not yet open) — the teacher can still write the report by hand | `success: false`, `error.type: 'insufficient'`                     |
| **failed**          | A real error (provider failure, unexpected)                                                                                                                                               | `success: false`, `error.type: 'internal'` or the standard message |

"Manual required" is not a failure: the child is reportable manually, and the client must not
offer a retry that will fail identically.

`FutureTermReportError` (term not started) is **not** a manual-required case: TR-09A refuses
manual save for a not-started term too, so nothing is reportable yet. It is a guard error and
falls through to `handleActionError` (failed); it is unreachable from the list anyway, since
candidates require an open generation window.

## Scope

### In scope

- `src/types/index.ts` — approved minimal contract extension: add `'insufficient'` to the
  `ActionError` non-validation union (`'not_found' | 'conflict' | 'insufficient' | 'internal'`).
  No other consumer changes; `handleActionError` stays untouched (it does not set `error.type`).
- `src/features/report/kid/termly/services.ts` — `generateTermlyReportIfMissing({kidId, termId})`:
  - Same guards as TR-08 steps 1–6.
  - Existing row → `ReportAlreadyExistsError` **before** the provider call (cheap skip).
  - Insert-only persistence via `insertTermlyReportIfMissing` with narrative **and snapshot**.
  - Empty insert result (lost race) → `ReportAlreadyExistsError`.
  - Insufficient evidence surfaces as `TermlyInsufficientCoverageError` / `NoDcrsError` /
    `TermlyGenerationNotOpenError` from the shared guards (unchanged classes).
- `src/features/report/kid/termly/actions.ts` — `generateTermlyReportForBatch` action: owner gate,
  `parseInput`, and an explicit outcome mapping (the only place the mapping lives):
  - `ReportAlreadyExistsError` → `{ success: false, message, error: { type: 'conflict' } }`;
  - `TermlyInsufficientCoverageError` | `NoDcrsError` | `TermlyGenerationNotOpenError` →
    `{ success: false, message, error: { type: 'insufficient' } }`;
  - everything else (including `FutureTermReportError`, which manual creation cannot bypass
    either) → `handleActionError(error)`.
- Tests: skips when a row exists without calling the provider (conflict); lost race → conflict;
  manual tier / zero DCRs / pre-open date map to `insufficient` (**asserted per error class**);
  provider failure maps to failed; successful insert writes narrative + snapshot together
  (`isEdited = false`); every TR-08 guard applies identically.

### Explicitly out of scope

- Batch UI (TR-13B).
- Regeneration (TR-08).
- Server-side multi-child orchestration (the client orchestrates one request per child, same as
  monthly).
- Any change to `handleActionError` or to other features' action results.

## Existing evidence and context

- Monthly batch: `generateMonthlyReportIfMissing` (`src/features/report/kid/monthly/services.ts:75`)
  and `generateMonthlyReportForBatch` (`kid/monthly/actions.ts:80`) — mirror the shape, plus the
  snapshot argument and the extra `insufficient` mapping.
- Current `ActionResult`/`ActionError`: `src/types/index.ts:48-63` — the union is
  `validation` | `not_found` | `conflict` | `internal`; AppError-based failures return no
  `error.type`, which is exactly why "manual required" currently collapses into "failed" in the UI.
  TR-00A correction 6 approves distinguishing it; the additive literal is the minimal change.
- Insert-only repository (accepted): `insertTermlyReportIfMissing` — revive-only upsert.
- Spec: §3.2 guard order; batch generation is insert-only (TR-00 §3); D9 in the backlog.

## Acceptance criteria

- [ ] Existing report → `conflict`; provider never called (asserted).
- [ ] Concurrent duplicate → exactly one row; the loser gets `conflict`.
- [ ] Manual tier, zero DCRs, and generation-window-closed each return `error.type:
'insufficient'` with the guard's public message (three tests).
- [ ] Provider/unexpected failure returns no `insufficient`/`conflict` type (rendered as failed).
- [ ] A successful batch insert persists narrative + snapshot in one write; `isEdited = false`.
- [ ] Every generation guard from TR-08 applies identically.
- [ ] `ActionError` union change compiles for all existing consumers (monthly untouched).
- [ ] Tests, typecheck, lint pass.

## Domain and data

- Insert-only: never overwrites a live row; revives a soft-deleted one (repository behavior).
- No lifecycle change beyond what creation implies (draft).
- "Manual required" communicates a product fact (the teacher must write it), not an error.

## Project constraints

- Actions parse-only; discriminated union; the four-outcome mapping lives in the batch action only.

## Required approvals and gates

| Gate                    | Required? | Owner | Evidence                                              | Status               |
| ----------------------- | --------- | ----- | ----------------------------------------------------- | -------------------- |
| Intent and scope        | Yes       | Human | This packet                                           | approved (TR-00A D9) |
| Domain/data             | Yes       | Human | `ActionError` additive literal approved as part of D9 | approved (TR-00A)    |
| UX                      | N/A       | —     | No UI                                                 | not_applicable       |
| Execution authorization | Yes       | Agent | Plan                                                  | approved             |
| Quality evidence        | Yes       | Agent | Tests                                                 | passed               |
| Human acceptance        | No        | —     | Exercised via TR-13B/TR-14                            | not_applicable       |

## Execution plan and stop conditions

- Dependencies: TR-08.
- Verification: `bunx vitest run tests/unit/features/report/termly tests/integration/report`,
  typecheck, lint.
- Stop and ask if: the additive `ActionError` literal is judged too invasive for the shared type
  (then propose an alternative contract before implementing — do not silently collapse the
  outcomes); the snapshot cannot be built before the existence check without wasting an AI call
  (order: existence check → aggregate → AI → insert is required).

## Completion

- Status: complete (commit `e651bf4`); human acceptance via TR-13B/TR-14.
- Delivery evidence:
  - `src/types/index.ts` — `ActionError` non-validation union now
    `'not_found' | 'conflict' | 'insufficient' | 'internal'`.
  - `src/features/report/kid/termly/services.ts` — `generateTermlyReportIfMissing`.
  - `src/features/report/kid/termly/actions.ts` — `generateTermlyReportForBatch`
    (owner gate, parse, explicit four-outcome mapping; `FutureTermReportError`
    falls through to `handleActionError`).
  - `tests/integration/report/termly/batch-lifecycle.test.ts` — 13 tests
    (conflict before provider, concurrent loser, per-class `insufficient`,
    failed, snapshot+`isEdited = false`, shared guards, auth, input).
  - Verification: `bunx vitest run tests/unit/features/report/termly
    tests/integration/report` → 265/265 passed; `bunx tsc --noEmit` exit 0;
    `bun run lint` 0 errors (no new warnings in touched files).
- Human verification handoff: none beyond TR-13B.
- Working-memory update: done (batch service built; TR-13B executable).
- Next action: TR-13B.
